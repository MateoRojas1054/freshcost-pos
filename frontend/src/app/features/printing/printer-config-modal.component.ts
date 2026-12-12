import { Component, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  ThermalColumns,
  ThermalCutMode,
  ThermalEncoding,
} from '../../core/printing/esc-pos-builder';
import { QzTrayService, ThermalPrinterConfig } from '../../core/printing/qz-tray.service';

@Component({
  selector: 'app-printer-config-modal',
  imports: [FormsModule],
  template: `
    @if (qz.modalOpen()) {
      <div
        class="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="printer-modal-title"
        (click)="onBackdropClick($event)"
        (keydown.escape)="qz.closeConfigModal()"
      >
        <div class="w-full max-w-lg rounded-2xl bg-[#FAF9F5] border border-[#374140] shadow-xl overflow-hidden">
          <!-- Header -->
          <div class="bg-white border-b border-[#BDC3C7] px-5 py-4 flex items-start justify-between gap-3">
            <div>
              <h2 id="printer-modal-title" class="text-lg font-bold text-[#2A2C2B]">
                Impresora Térmica 3nStar RPT004
              </h2>
              <p class="text-xs text-[#374140] mt-0.5">
                Configuración única en este PC para imprimir tirillas de 80 mm sin el diálogo de Windows.
              </p>
            </div>
            <button
              type="button"
              (click)="qz.closeConfigModal()"
              aria-label="Cerrar configuración de impresora"
              class="h-8 px-2.5 rounded-lg border border-[#374140] text-xs font-semibold text-[#2A2C2B] hover:bg-[#F3EFE2] cursor-pointer"
            >
              Cerrar
            </button>
          </div>

          <div class="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
            <!-- QZ Tray Connection Status -->
            <div class="bg-white border border-[#BDC3C7] rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div class="flex items-center gap-2.5">
                <span
                  class="inline-block h-2.5 w-2.5 rounded-full"
                  [class]="
                    qz.status() === 'connected' || qz.status() === 'printing'
                      ? 'bg-[#1F6F54]'
                      : qz.status() === 'offline'
                        ? 'bg-[#B91C1C]'
                        : 'bg-[#D9CB9E]'
                  "
                ></span>
                <div>
                  <div class="text-xs font-bold text-[#2A2C2B]">
                    @if (qz.status() === 'connected' || qz.status() === 'printing') {
                      Conectado a QZ Tray local
                    } @else if (qz.status() === 'connecting') {
                      Conectando con QZ Tray…
                    } @else if (qz.status() === 'offline') {
                      QZ Tray no detectado en este PC
                    } @else {
                      Sin verificar conexión con QZ Tray
                    }
                  </div>
                  <div class="text-[11px] text-[#596261]">
                    WebSocket local · Puerto 8181/8182
                  </div>
                </div>
              </div>

              <button
                type="button"
                (click)="detectPrinters()"
                [disabled]="detecting()"
                class="h-9 px-3 rounded-lg bg-[#F3EFE2] hover:bg-[#D9CB9E] border border-[#374140] text-xs font-semibold text-[#3D190F] transition cursor-pointer disabled:opacity-50"
              >
                {{ detecting() ? 'Buscando…' : 'Detectar impresoras' }}
              </button>
            </div>

            @if (feedback()) {
              <div class="rounded-lg bg-[#ECFDF5] border border-[#1F6F54] px-3.5 py-2.5 text-xs font-medium text-[#1F6F54]">
                ✓ {{ feedback() }}
              </div>
            }
            @if (qz.lastError()) {
              <div role="alert" class="rounded-lg bg-[#FEE2E2] border border-[#B91C1C] px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]">
                ▲ {{ qz.lastError() }}
              </div>
            }

            <!-- Printer Form -->
            <div class="bg-white border border-[#BDC3C7] rounded-xl p-4 space-y-3.5">
              <div>
                <label for="qz-printer-select" class="block text-xs font-semibold text-[#2A2C2B] mb-1">
                  Impresora en Windows (USB o LAN)
                </label>
                <select
                  id="qz-printer-select"
                  [ngModel]="printerName()"
                  (ngModelChange)="printerName.set($event)"
                  class="w-full h-10 px-3 rounded-lg border border-[#374140] bg-white text-sm font-medium text-[#2A2C2B]"
                >
                  <option value="">— Selecciona una impresora —</option>
                  @for (p of printerOptions(); track p) {
                    <option [value]="p">{{ p }}</option>
                  }
                </select>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label for="qz-cols" class="block text-xs font-semibold text-[#2A2C2B] mb-1">
                    Ancho de tirilla
                  </label>
                  <select
                    id="qz-cols"
                    [ngModel]="columns()"
                    (ngModelChange)="columns.set(+$event === 42 ? 42 : 48)"
                    class="w-full h-10 px-2.5 rounded-lg border border-[#374140] bg-white text-xs font-medium text-[#2A2C2B]"
                  >
                    <option [value]="48">48 cols (80 mm estándar)</option>
                    <option [value]="42">42 cols (compacto)</option>
                  </select>
                </div>

                <div>
                  <label for="qz-enc" class="block text-xs font-semibold text-[#2A2C2B] mb-1">
                    Tildes / Ñ
                  </label>
                  <select
                    id="qz-enc"
                    [ngModel]="encoding()"
                    (ngModelChange)="encoding.set($event === 'Windows-1252' ? 'Windows-1252' : 'CP850')"
                    class="w-full h-10 px-2.5 rounded-lg border border-[#374140] bg-white text-xs font-medium text-[#2A2C2B]"
                  >
                    <option value="CP850">CP850 (Recomendado)</option>
                    <option value="Windows-1252">Windows-1252</option>
                  </select>
                </div>

                <div>
                  <label for="qz-cut" class="block text-xs font-semibold text-[#2A2C2B] mb-1">
                    Guillotina auto
                  </label>
                  <select
                    id="qz-cut"
                    [ngModel]="cutMode()"
                    (ngModelChange)="cutMode.set($event === 'full' ? 'full' : 'partial')"
                    class="w-full h-10 px-2.5 rounded-lg border border-[#374140] bg-white text-xs font-medium text-[#2A2C2B]"
                  >
                    <option value="partial">Corte parcial</option>
                    <option value="full">Corte total</option>
                  </select>
                </div>
              </div>

              <label class="flex items-center gap-2.5 text-xs font-medium text-[#2A2C2B] cursor-pointer pt-1">
                <input
                  type="checkbox"
                  [ngModel]="printLogo()"
                  (ngModelChange)="printLogo.set($event)"
                  class="h-4 w-4 accent-[#3D190F]"
                />
                <span>Imprimir logo monocromo en la cabecera</span>
              </label>
            </div>

            <!-- One-time silent certificate setup -->
            <details class="bg-white border border-[#BDC3C7] rounded-xl p-3.5 text-xs text-[#374140]">
              <summary class="font-bold text-[#2A2C2B] cursor-pointer select-none">
                Configuración de 1 sola vez para evitar avisos de QZ Tray en Windows
              </summary>
              <div class="mt-2.5 space-y-2 leading-relaxed">
                <p>
                  Para que QZ Tray habilite <strong>"Remember this decision"</strong> y nunca vuelva a pedir confirmación al imprimir:
                </p>
                <ol class="list-decimal pl-4 space-y-1">
                  <li>
                    Descarga el certificado de confianza del servidor:
                    <a
                      href="/api/qz/override.crt"
                      download="override.crt"
                      class="inline-block ml-1 font-bold text-[#3D190F] underline"
                    >
                      Descargar override.crt
                    </a>
                  </li>
                  <li>
                    Cópialo en <code class="font-ledger bg-[#F3EFE2] px-1 rounded">C:\Program Files\QZ Tray\override.crt</code>.
                  </li>
                  <li>
                    Reinicia QZ Tray (clic derecho en el icono junto al reloj → Exit / abrir de nuevo).
                  </li>
                  <li>
                    Imprime el <strong>Ticket de prueba</strong> abajo, marca <em>Remember this decision</em> y acepta una sola vez.
                  </li>
                </ol>
              </div>
            </details>
          </div>

          <!-- Footer Actions -->
          <div class="bg-white border-t border-[#BDC3C7] px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              (click)="runTestPrint()"
              [disabled]="testing() || !printerName()"
              class="h-10 px-4 rounded-lg bg-white border border-[#374140] text-xs font-semibold text-[#2A2C2B] hover:bg-[#F3EFE2] cursor-pointer disabled:opacity-50"
            >
              {{ testing() ? 'Imprimiendo prueba…' : 'Imprimir ticket de prueba' }}
            </button>

            <button
              type="button"
              (click)="saveAndClose()"
              [disabled]="!printerName()"
              class="h-10 px-5 rounded-lg bg-[#3D190F] hover:bg-[#2C120B] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              Guardar impresora
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class PrinterConfigModalComponent {
  protected readonly qz = inject(QzTrayService);

  protected readonly detecting = signal(false);
  protected readonly testing = signal(false);
  protected readonly feedback = signal<string | null>(null);

  protected readonly printerName = signal('');
  protected readonly columns = signal<ThermalColumns>(48);
  protected readonly encoding = signal<ThermalEncoding>('CP850');
  protected readonly cutMode = signal<ThermalCutMode>('partial');
  protected readonly printLogo = signal(true);

  constructor() {
    effect(() => {
      if (this.qz.modalOpen()) {
        const cfg = this.qz.config();
        this.printerName.set(cfg.printerName ?? '');
        this.columns.set(cfg.columns);
        this.encoding.set(cfg.encoding);
        this.cutMode.set(cfg.cutMode);
        this.printLogo.set(cfg.printLogo);
        this.feedback.set(null);
        void this.detectPrinters();
      }
    });
  }

  protected printerOptions(): string[] {
    const list = [...this.qz.availablePrinters()];
    const current = this.printerName().trim();
    if (current && !list.includes(current)) {
      list.unshift(current);
    }
    return list;
  }

  protected async detectPrinters(): Promise<void> {
    this.detecting.set(true);
    this.feedback.set(null);
    try {
      const { printers, suggested } = await this.qz.refreshPrinters();
      if (!this.printerName() && suggested) {
        this.printerName.set(suggested);
      }
      if (printers.length === 0) {
        this.feedback.set('QZ Tray conectado, pero Windows no reportó impresoras.');
      }
    } catch {
      // qz.lastError() ya muestra el mensaje amigable
    } finally {
      this.detecting.set(false);
    }
  }

  protected async runTestPrint(): Promise<void> {
    const draft = this.draftConfig();
    if (!draft.printerName) return;

    this.testing.set(true);
    this.feedback.set(null);
    try {
      const ok = await this.qz.printTestTicket(draft);
      if (ok) {
        this.qz.saveConfig(draft);
        this.feedback.set(`Ticket de prueba enviado a "${draft.printerName}".`);
      }
    } catch {
      // Error ya reflejado en qz.lastError()
    } finally {
      this.testing.set(false);
    }
  }

  protected saveAndClose(): void {
    const draft = this.draftConfig();
    if (!draft.printerName) return;
    this.qz.saveConfig(draft);
    this.qz.closeConfigModal();
  }

  protected onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.qz.closeConfigModal();
    }
  }

  private draftConfig(): ThermalPrinterConfig {
    return {
      printerName: this.printerName().trim() || null,
      columns: this.columns(),
      encoding: this.encoding(),
      printLogo: this.printLogo(),
      cutMode: this.cutMode(),
    };
  }
}
