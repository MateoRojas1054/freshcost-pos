import { HttpClient, HttpResponse } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  BillingCycleSummary,
  DailyOrderDto,
  ReconciliationSummary,
} from '../models/domain.models';
import {
  buildDailyOrderTicket,
  buildReconciliationTicket,
  buildTestTicket,
  QzRawPayloadItem,
  ThermalColumns,
  ThermalCutMode,
  ThermalEncoding,
  ThermalTicketOptions,
} from './esc-pos-builder';

export interface ThermalPrinterConfig {
  printerName: string | null;
  columns: ThermalColumns;
  encoding: ThermalEncoding;
  printLogo: boolean;
  cutMode: ThermalCutMode;
}

export type QzConnectionStatus = 'idle' | 'connecting' | 'connected' | 'offline' | 'printing';

const STORAGE_KEY = 'freshcost_thermal_printer_v1';

const DEFAULT_CONFIG: ThermalPrinterConfig = {
  printerName: null,
  columns: 48,
  encoding: 'CP850',
  printLogo: true,
  cutMode: 'partial',
};

type QzModule = typeof import('qz-tray').default;

@Injectable({ providedIn: 'root' })
export class QzTrayService {
  private readonly http = inject(HttpClient);

  readonly config = signal<ThermalPrinterConfig>(this.loadConfig());
  readonly status = signal<QzConnectionStatus>('idle');
  readonly availablePrinters = signal<string[]>([]);
  readonly lastError = signal<string | null>(null);
  readonly modalOpen = signal(false);
  readonly signingAvailable = signal<boolean | null>(null);

  private qzInstance: QzModule | null = null;
  private securityConfigured = false;
  private cachedLogoBase64: string | null | undefined = undefined;

  openConfigModal(): void {
    this.lastError.set(null);
    this.modalOpen.set(true);
  }

  closeConfigModal(): void {
    this.modalOpen.set(false);
  }

  saveConfig(next: ThermalPrinterConfig): void {
    const normalized: ThermalPrinterConfig = {
      printerName: next.printerName?.trim() || null,
      columns: next.columns === 42 ? 42 : 48,
      encoding: next.encoding === 'Windows-1252' ? 'Windows-1252' : 'CP850',
      printLogo: Boolean(next.printLogo),
      cutMode: next.cutMode === 'full' ? 'full' : 'partial',
    };
    this.config.set(normalized);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // Ignorar si almacenamiento privado está bloqueado
    }
  }

  async connect(): Promise<QzModule> {
    const qz = await this.getQz();
    this.configureSecurity(qz);

    if (qz.websocket.isActive()) {
      this.status.set('connected');
      return qz;
    }

    this.status.set('connecting');
    this.lastError.set(null);
    try {
      try {
        await qz.websocket.connect({ retries: 1, delay: 0.4, usingSecure: true });
      } catch (secureErr) {
        if (typeof window !== 'undefined' && window.location.protocol === 'http:') {
          await qz.websocket.connect({ retries: 1, delay: 0.4, usingSecure: false });
        } else {
          throw secureErr;
        }
      }
      this.status.set('connected');
      return qz;
    } catch (err) {
      this.status.set('offline');
      const msg =
        'No se detectó QZ Tray activo en este PC. Abre QZ Tray junto al reloj de Windows o usa el botón PDF / Navegador.';
      this.lastError.set(msg);
      throw new Error(msg, { cause: err });
    }
  }

  async refreshPrinters(): Promise<{ printers: string[]; suggested: string | null }> {
    const qz = await this.connect();
    const raw = await qz.printers.find();
    const printers = (Array.isArray(raw) ? raw : [raw]).filter((p): p is string => Boolean(p && p.trim()));
    this.availablePrinters.set(printers);

    const current = this.config().printerName;
    if (current && printers.includes(current)) {
      return { printers, suggested: current };
    }

    const rptMatch = printers.find((name) => /rpt\s*004|3nstar|80\s*mm|pos-?80|thermal/i.test(name));
    return { printers, suggested: rptMatch ?? printers[0] ?? null };
  }

  async printReconciliation(
    summary: ReconciliationSummary,
    supplierBilledOverride: number | null,
    notesOverride: string | null,
    printedBy?: string | null,
  ): Promise<boolean> {
    if (!this.ensurePrinterConfigured()) return false;

    const opts = await this.buildRuntimeOptions(printedBy);
    const payload = buildReconciliationTicket(summary, supplierBilledOverride, notesOverride, opts);
    return this.sendPayload(payload);
  }

  async printDailyOrder(
    order: DailyOrderDto,
    cycle: BillingCycleSummary | null,
    printedBy?: string | null,
  ): Promise<boolean> {
    if (!this.ensurePrinterConfigured()) return false;

    const opts = await this.buildRuntimeOptions(printedBy);
    const payload = buildDailyOrderTicket(order, cycle, opts);
    return this.sendPayload(payload);
  }

  async printTestTicket(overrideConfig?: ThermalPrinterConfig): Promise<boolean> {
    const cfg = overrideConfig ?? this.config();
    if (!cfg.printerName) {
      this.lastError.set('Selecciona primero una impresora de Windows para imprimir la prueba.');
      return false;
    }

    const logoBase64 = cfg.printLogo ? await this.loadLogoBase64() : null;
    const payload = buildTestTicket({
      columns: cfg.columns,
      encoding: cfg.encoding,
      printLogo: cfg.printLogo,
      cutMode: cfg.cutMode,
      logoBase64,
      printedAt: new Date(),
    });

    return this.sendPayload(payload, cfg);
  }

  private ensurePrinterConfigured(): boolean {
    if (this.config().printerName) return true;
    this.lastError.set('Selecciona tu impresora 3nStar RPT004 por única vez para comenzar a imprimir.');
    this.modalOpen.set(true);
    return false;
  }

  private async buildRuntimeOptions(printedBy?: string | null): Promise<ThermalTicketOptions> {
    const cfg = this.config();
    const logoBase64 = cfg.printLogo ? await this.loadLogoBase64() : null;
    return {
      columns: cfg.columns,
      encoding: cfg.encoding,
      printLogo: cfg.printLogo,
      cutMode: cfg.cutMode,
      logoBase64,
      printedBy,
      printedAt: new Date(),
    };
  }

  private async sendPayload(payload: QzRawPayloadItem[], customConfig?: ThermalPrinterConfig): Promise<boolean> {
    const cfg = customConfig ?? this.config();
    if (!cfg.printerName) return false;

    const qz = await this.connect();
    this.status.set('printing');
    this.lastError.set(null);

    try {
      const qzConfig = qz.configs.create(cfg.printerName, {
        encoding: cfg.encoding,
      });
      await qz.print(qzConfig, payload);
      this.status.set('connected');
      return true;
    } catch (err) {
      this.status.set('connected');
      const detail = err instanceof Error ? err.message : 'Error desconocido enviando datos a QZ Tray.';
      this.lastError.set(`No se pudo imprimir en "${cfg.printerName}": ${detail}`);
      throw err;
    }
  }

  private async getQz(): Promise<QzModule> {
    if (this.qzInstance) return this.qzInstance;
    const imported = await import('qz-tray');
    const mod = (imported as unknown as { default?: QzModule }).default ?? (imported as unknown as QzModule);
    this.qzInstance = mod;
    return mod;
  }

  private configureSecurity(qz: QzModule): void {
    if (this.securityConfigured) return;
    this.securityConfigured = true;

    qz.security.setSignatureAlgorithm('SHA512');

    qz.security.setCertificatePromise((resolve) => {
      firstValueFrom(
        this.http.get('/api/qz/certificate', {
          observe: 'response',
          responseType: 'text',
        }),
      )
        .then((res: HttpResponse<string>) => {
          if (res.status === 200 && res.body?.trim()) {
            this.signingAvailable.set(true);
            resolve(res.body);
          } else {
            this.signingAvailable.set(false);
            resolve('');
          }
        })
        .catch(() => {
          this.signingAvailable.set(false);
          resolve('');
        });
    });

    qz.security.setSignaturePromise((toSign: string) => {
      return (resolve, reject) => {
        if (this.signingAvailable() === false) {
          resolve('');
          return;
        }
        firstValueFrom(
          this.http.post('/api/qz/sign', toSign, {
            responseType: 'text',
          }),
        )
          .then((sig) => resolve(sig))
          .catch((err) => reject(err));
      };
    });
  }

  private async loadLogoBase64(): Promise<string | null> {
    if (this.cachedLogoBase64 !== undefined) return this.cachedLogoBase64;
    try {
      const response = await fetch('assets/brand/logo-thermal.png');
      if (!response.ok) {
        this.cachedLogoBase64 = null;
        return null;
      }
      const blob = await response.blob();
      const base64 = await new Promise<string | null>((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => {
          const result = typeof reader.result === 'string' ? reader.result : '';
          const idx = result.indexOf(',');
          resolve(idx >= 0 ? result.slice(idx + 1) : null);
        };
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
      });
      this.cachedLogoBase64 = base64;
      return base64;
    } catch {
      this.cachedLogoBase64 = null;
      return null;
    }
  }

  private loadConfig(): ThermalPrinterConfig {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_CONFIG };
      const parsed = JSON.parse(raw) as Partial<ThermalPrinterConfig>;
      return {
        printerName: typeof parsed.printerName === 'string' && parsed.printerName.trim() ? parsed.printerName : null,
        columns: parsed.columns === 42 ? 42 : 48,
        encoding: parsed.encoding === 'Windows-1252' ? 'Windows-1252' : 'CP850',
        printLogo: parsed.printLogo !== false,
        cutMode: parsed.cutMode === 'full' ? 'full' : 'partial',
      };
    } catch {
      return { ...DEFAULT_CONFIG };
    }
  }
}
