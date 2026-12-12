import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BillingCycleSummary, ReconciliationSummary } from '../../core/models/domain.models';
import { CopCurrencyPipe } from '../../core/pipes/cop-currency.pipe';
import { QzTrayService } from '../../core/printing/qz-tray.service';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-reconciliation',
  imports: [FormsModule, CopCurrencyPipe],
  template: `
    <div class="max-w-7xl mx-auto flex flex-col gap-3 md:h-full print-shell">
      <!-- Print-only Header -->
      @if (summary(); as s) {
        <div class="hidden print-only border-b-2 border-[#3D190F] pb-3 mb-4">
          <div class="flex items-center justify-between">
            <div>
              <h1 class="text-xl font-bold text-[#3D190F]">FreshCost — Conciliación Semanal</h1>
              <p class="text-xs">Ciclo Mié {{ s.cycle.starts_on }} a Dom {{ s.cycle.ends_on }} · Pago Domingo {{ s.cycle.payment_due_on }}</p>
            </div>
            <div class="text-right font-ledger text-xs">
              <div>Total calculado: {{ s.cycle.calculated_total | copCurrency }}</div>
              <div>Cobro proveedor: {{ supplierBilledText() ? (+supplierBilledText() | copCurrency) : '—' }}</div>
            </div>
          </div>
        </div>
      }

      <!-- Screen Header -->
      <div class="no-print shrink-0 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 class="text-xl font-bold text-[#2A2C2B]">Conciliación y Pago del Domingo</h1>
          <p class="text-xs text-[#374140]">
            Corte Miércoles a Domingo · Contraste contra la cuenta que cobra el proveedor.
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <select
            [ngModel]="selectedCycleId()"
            (ngModelChange)="selectCycle(+$event)"
            aria-label="Seleccionar ciclo a conciliar"
            class="h-9 px-2.5 rounded-lg border border-[#374140] bg-white text-xs sm:text-sm font-medium text-[#2A2C2B]"
          >
            @for (c of cycles(); track c.id) {
              <option [value]="c.id">
                {{ c.starts_on }} – {{ c.ends_on }} · Pago Dom {{ c.payment_due_on }} ({{ c.status }})
              </option>
            }
          </select>

          @if (summary(); as s) {
            <span
              class="px-2 py-1 rounded-md text-[11px] font-bold font-ledger uppercase"
              [class]="
                s.cycle.status === 'paid'
                  ? 'bg-[#ECFDF5] text-[#1F6F54]'
                  : s.cycle.status === 'closed'
                    ? 'bg-[#FEF3C7] text-[#92400E]'
                    : 'bg-[#D9CB9E] text-[#3D190F]'
              "
            >
              {{ s.cycle.status === 'paid' ? 'Pagado' : s.cycle.status === 'closed' ? 'En corte' : 'Abierto' }}
            </span>

            <a
              [href]="'/api/cycles/' + s.cycle.id + '/export.csv'"
              class="h-9 px-3 rounded-lg bg-white border border-[#374140] text-xs font-semibold text-[#2A2C2B] inline-flex items-center hover:bg-[#F3EFE2]"
            >
              Descargar CSV
            </a>
            <button
              type="button"
              (click)="printThermal()"
              [disabled]="qz.status() === 'printing'"
              class="hidden md:inline-flex items-center h-9 px-3.5 rounded-lg bg-[#3D190F] hover:bg-[#2C120B] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
            >
              {{ qz.status() === 'printing' ? 'Imprimiendo…' : 'Imprimir tirilla' }}
            </button>
            <button
              type="button"
              (click)="printPdf()"
              class="h-9 px-3 rounded-lg bg-white border border-[#374140] text-xs font-semibold text-[#2A2C2B] hover:bg-[#F3EFE2] cursor-pointer"
            >
              PDF / Navegador
            </button>
          }
        </div>
      </div>

      @if (message()) {
        <div class="no-print shrink-0 rounded-lg bg-[#ECFDF5] border border-[#1F6F54] px-3.5 py-2 text-xs font-medium text-[#1F6F54]">
          ✓ {{ message() }}
        </div>
      }
      @if (error()) {
        <div role="alert" class="no-print shrink-0 rounded-lg bg-[#FEE2E2] border border-[#B91C1C] px-3.5 py-2 text-xs font-medium text-[#B91C1C]">
          ▲ {{ error() }}
        </div>
      }

      @if (loading()) {
        <div class="flex-1 min-h-0 flex flex-col gap-3.5" aria-busy="true">
          <span class="sr-only">Cargando resumen de conciliación…</span>
          <div class="shrink-0 grid grid-cols-1 lg:grid-cols-12 gap-3.5">
            <div class="lg:col-span-5 bg-white border border-[#BDC3C7] rounded-xl p-3.5 space-y-2.5">
              <div class="freshcost-skeleton h-3 w-40 rounded"></div>
              <div class="freshcost-skeleton h-9 w-48 rounded"></div>
              <div class="freshcost-skeleton h-3 w-56 rounded"></div>
              <div class="freshcost-skeleton h-3 w-44 rounded"></div>
            </div>
            <div class="lg:col-span-7 bg-white border border-[#BDC3C7] rounded-xl p-3.5 space-y-3">
              <div class="flex justify-between gap-2">
                <div class="freshcost-skeleton h-3 w-48 rounded"></div>
                <div class="freshcost-skeleton h-5 w-28 rounded"></div>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div class="sm:col-span-5 freshcost-skeleton h-9 rounded-lg"></div>
                <div class="sm:col-span-7 freshcost-skeleton h-9 rounded-lg"></div>
              </div>
              <div class="flex gap-2.5">
                <div class="freshcost-skeleton h-8 w-32 rounded-lg"></div>
                <div class="freshcost-skeleton h-8 w-44 rounded-lg"></div>
              </div>
            </div>
          </div>
          <div class="flex-1 min-h-0 bg-white border border-[#BDC3C7] rounded-xl p-4 flex flex-col gap-3">
            <div class="flex gap-2">
              <div class="freshcost-skeleton h-8 w-48 rounded-lg"></div>
              <div class="freshcost-skeleton h-8 w-40 rounded-lg"></div>
            </div>
            <div class="flex-1 min-h-0 overflow-hidden rounded-lg border border-[#BDC3C7]/60">
              <table class="w-full text-left border-collapse">
                <thead>
                  <tr class="bg-[#F3EFE2] text-[11px] font-bold uppercase tracking-wide text-[#596261]">
                    <th class="py-2 px-3">Verdura</th>
                    <th class="py-2 px-3">Cant. total</th>
                    <th class="py-2 px-3">Unidad</th>
                    <th class="py-2 px-3">Precio semanal</th>
                    <th class="py-2 px-3 text-right">Subtotal (COP)</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-[#BDC3C7]">
                  @for (_ of skeletonSeven; track $index) {
                    <tr>
                      <td class="py-2 px-3"><div class="freshcost-skeleton h-4 w-36 rounded"></div></td>
                      <td class="py-2 px-3"><div class="freshcost-skeleton h-3.5 w-14 rounded"></div></td>
                      <td class="py-2 px-3"><div class="freshcost-skeleton h-3.5 w-10 rounded"></div></td>
                      <td class="py-2 px-3"><div class="freshcost-skeleton h-3.5 w-20 rounded"></div></td>
                      <td class="py-2 px-3"><div class="freshcost-skeleton h-4 w-24 rounded ml-auto"></div></td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        </div>
      } @else if (summary(); as s) {
        <!-- Dual Comparison Hero -->
        <div class="shrink-0 grid grid-cols-1 lg:grid-cols-12 gap-3.5">
          <div class="lg:col-span-5 bg-white border border-[#BDC3C7] rounded-xl p-3.5 print-card space-y-1">
            <div class="text-[11px] font-bold uppercase tracking-wide text-[#596261]">
              Total calculado por la app
            </div>
            <div class="text-2xl sm:text-3xl font-bold text-[#3D190F] font-ledger">
              {{ s.cycle.calculated_total | copCurrency }}
            </div>
            <div class="text-xs font-medium text-[#374140]">
              Corte {{ s.cycle.starts_on }} a {{ s.cycle.ends_on }} · {{ s.cycle.days_count }} días · {{ s.cycle.orders_count }} entregas
            </div>
            <div class="text-[11px] text-[#596261]">
              {{ s.cycle.vegetables_count }} verduras distintas · Pago domingo {{ s.cycle.payment_due_on }}
            </div>
          </div>

          <div class="lg:col-span-7 bg-white border border-[#BDC3C7] rounded-xl p-3.5 print-card space-y-2.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <span class="text-[11px] font-bold uppercase tracking-wide text-[#596261]">
                Contraste contra cobro del proveedor
              </span>

              @if (liveDifference() !== null) {
                @if (liveDifference() === 0) {
                  <span class="px-2 py-0.5 rounded-md bg-[#ECFDF5] text-[#1F6F54] font-ledger text-xs font-bold">
                    ✓ CUADRADO ($ 0)
                  </span>
                } @else {
                  <span class="px-2 py-0.5 rounded-md bg-[#FEE2E2] text-[#B91C1C] font-ledger text-xs font-bold">
                    ▲ DESCUADRE: {{ liveDifference() | copCurrency : true }}
                  </span>
                }
              }
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div class="sm:col-span-5">
                <label for="supplier-billed" class="block text-xs font-semibold text-[#2A2C2B] mb-1">
                  Cobro del proveedor (COP)
                </label>
                <input
                  id="supplier-billed"
                  type="number"
                  min="0"
                  step="100"
                  [ngModel]="supplierBilledText()"
                  (ngModelChange)="supplierBilledText.set(String($event ?? ''))"
                  [disabled]="s.cycle.status === 'paid'"
                  placeholder="Ej. 1250000"
                  class="w-full h-9 px-3 rounded-lg border border-[#374140] bg-white font-ledger text-sm font-bold text-[#2A2C2B] disabled:bg-[#F3EFE2]"
                />
              </div>

              <div class="sm:col-span-7">
                <label for="recon-notes" class="block text-xs font-semibold text-[#2A2C2B] mb-1">
                  Nota de conciliación
                </label>
                <input
                  id="recon-notes"
                  type="text"
                  [ngModel]="notesText()"
                  (ngModelChange)="notesText.set($event)"
                  [disabled]="s.cycle.status === 'paid'"
                  placeholder="Ej. Revisar diferencia en tomate del jueves"
                  class="w-full h-9 px-3 rounded-lg border border-[#374140] bg-white text-sm text-[#2A2C2B] disabled:bg-[#F3EFE2]"
                />
              </div>
            </div>

            <div class="no-print flex flex-wrap items-center gap-2.5 pt-0.5">
              @if (s.cycle.status !== 'paid') {
                <button
                  type="button"
                  (click)="saveReconciliation(false)"
                  [disabled]="saving()"
                  class="h-8 px-3.5 rounded-lg bg-white border border-[#374140] text-xs font-semibold text-[#2A2C2B] hover:bg-[#F3EFE2] cursor-pointer"
                >
                  Guardar borrador
                </button>
                <button
                  type="button"
                  (click)="saveReconciliation(true)"
                  [disabled]="saving()"
                  class="h-8 px-4 rounded-lg bg-[#3D190F] hover:bg-[#2C120B] text-white text-xs font-semibold cursor-pointer"
                >
                  {{ saving() ? 'Procesando…' : 'Marcar ciclo como Pagado' }}
                </button>
                <span class="text-[11px] text-[#596261]">
                  Bloquea ediciones · Reabrible por Admin si hay error
                </span>
              } @else {
                <span class="text-xs font-semibold text-[#1F6F54]">
                  ✓ Pagado y bloqueado contra cambios accidentales.
                </span>
                <button
                  type="button"
                  (click)="reopen()"
                  [disabled]="saving()"
                  class="h-8 px-3 rounded-lg bg-white border border-[#374140] text-xs font-semibold text-[#2A2C2B] hover:bg-[#F3EFE2] cursor-pointer"
                >
                  Reabrir ciclo
                </button>
              }
            </div>
          </div>
        </div>

        <!-- Breakdown Section with Tabs -->
        <section class="flex-1 min-h-0 bg-white border border-[#BDC3C7] rounded-xl p-4 print-card print-scroll flex flex-col gap-3">
          <div class="no-print shrink-0 flex flex-wrap gap-2">
            <button
              type="button"
              (click)="activeTab.set('vegetable')"
              class="px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer"
              [class]="
                activeTab() === 'vegetable'
                  ? 'bg-[#3D190F] text-white'
                  : 'bg-[#F3EFE2] text-[#374140] hover:bg-[#D9CB9E]'
              "
            >
              Consolidado por Verdura ({{ s.by_vegetable.length }})
            </button>
            <button
              type="button"
              (click)="activeTab.set('day')"
              class="px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer"
              [class]="
                activeTab() === 'day'
                  ? 'bg-[#3D190F] text-white'
                  : 'bg-[#F3EFE2] text-[#374140] hover:bg-[#D9CB9E]'
              "
            >
              Detalle Día por Día ({{ s.by_day.length }})
            </button>
          </div>

          @if (activeTab() === 'vegetable') {
            <div class="flex-1 min-h-0 overflow-auto print-scroll rounded-lg border border-[#BDC3C7]/60">
              <table class="w-full text-left border-collapse">
                <thead class="sticky top-0 z-10">
                  <tr class="bg-[#F3EFE2] text-[11px] font-bold uppercase tracking-wide text-[#596261]">
                    <th class="py-2 px-3">Verdura</th>
                    <th class="py-2 px-3">Cant. total</th>
                    <th class="py-2 px-3">Unidad</th>
                    <th class="py-2 px-3">Precio semanal</th>
                    <th class="py-2 px-3 text-right">Subtotal (COP)</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-[#BDC3C7]">
                  @for (row of s.by_vegetable; track row.vegetable_id) {
                    <tr>
                      <td class="py-1.5 px-3 text-sm font-medium text-[#2A2C2B]">
                        {{ row.name }}
                        @if (row.has_price_override) {
                          <span class="ml-1.5 px-1.5 py-0.5 rounded bg-[#FEF3C7] text-[#92400E] text-[10px] font-bold font-ledger">
                            * AJUSTE DÍA
                          </span>
                        }
                      </td>
                      <td class="py-1.5 px-3 font-ledger text-xs text-[#2A2C2B]">{{ row.total_quantity }}</td>
                      <td class="py-1.5 px-3 font-ledger text-xs text-[#374140]">{{ row.unit }}</td>
                      <td class="py-1.5 px-3 font-ledger text-xs text-[#374140]">{{ row.weekly_price | copCurrency }}</td>
                      <td class="py-1.5 px-3 text-right font-ledger text-sm font-bold text-[#2A2C2B]">
                        {{ row.subtotal | copCurrency }}
                      </td>
                    </tr>
                  }
                </tbody>
                <tfoot class="sticky bottom-0 z-10">
                  <tr class="bg-[#F3EFE2] font-bold">
                    <td colspan="4" class="py-2 px-3 text-xs uppercase text-[#374140]">Total consolidado del ciclo</td>
                    <td class="py-2 px-3 text-right font-ledger text-base text-[#3D190F]">
                      {{ s.cycle.calculated_total | copCurrency }}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          } @else {
            <div class="flex-1 min-h-0 overflow-y-auto print-scroll space-y-3 pr-1">
              @for (day of s.by_day; track day.order_date) {
                <div class="rounded-lg border border-[#BDC3C7] overflow-hidden">
                  <div class="bg-[#F3EFE2] px-4 py-2.5 flex items-center justify-between">
                    <span class="text-sm font-bold text-[#2A2C2B] font-ledger">{{ day.order_date }}</span>
                    <span class="text-sm font-bold text-[#3D190F] font-ledger">{{ day.day_total | copCurrency }}</span>
                  </div>
                  <div class="divide-y divide-[#BDC3C7]">
                    @for (ord of day.orders; track ord.id) {
                      <div class="p-3.5 space-y-2">
                        <div class="flex items-center justify-between text-xs text-[#596261]">
                          <span>{{ ord.notes || 'Entrega registrada' }} · {{ ord.recorded_by }}</span>
                          <span class="font-ledger font-bold text-[#2A2C2B]">{{ ord.order_total | copCurrency }}</span>
                        </div>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                          @for (it of ord.items; track it.id) {
                            <div class="flex items-center justify-between bg-[#FAF9F5] px-2.5 py-1.5 rounded">
                              <span class="text-[#2A2C2B]">
                                {{ it.name }} ({{ it.quantity }} {{ it.unit }} × {{ it.unit_price | copCurrency }})
                              </span>
                              <span class="font-ledger font-semibold text-[#2A2C2B]">
                                {{ it.line_total | copCurrency }}
                              </span>
                            </div>
                          }
                        </div>
                      </div>
                    }
                  </div>
                </div>
              }
            </div>
          }
        </section>
      }
    </div>
  `,
})
export class ReconciliationComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  protected readonly qz = inject(QzTrayService);
  protected readonly String = String;

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly skeletonSeven = [1, 2, 3, 4, 5, 6, 7];
  protected readonly cycles = signal<BillingCycleSummary[]>([]);
  protected readonly selectedCycleId = signal<number | null>(null);
  protected readonly summary = signal<ReconciliationSummary | null>(null);
  protected readonly activeTab = signal<'vegetable' | 'day'>('vegetable');
  protected readonly supplierBilledText = signal('');
  protected readonly notesText = signal('');
  protected readonly message = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly liveDifference = computed<number | null>(() => {
    const s = this.summary();
    const raw = this.supplierBilledText().trim();
    if (!s || raw === '') return null;
    const billed = Number(raw);
    if (Number.isNaN(billed)) return null;
    return Math.round((billed - Number(s.cycle.calculated_total)) * 100) / 100;
  });

  async ngOnInit(): Promise<void> {
    this.loading.set(true);
    try {
      await this.api.getCurrentCycle();
      const cycles = await this.api.getCycles();
      this.cycles.set(cycles);
      // Prioriza el ciclo "closed" pendiente del domingo; si no hay, el más reciente
      const preferred = cycles.find((c) => c.status === 'closed') ?? cycles[0];
      if (preferred) {
        await this.selectCycle(preferred.id);
      }
    } catch {
      this.error.set('No fue posible cargar los ciclos para conciliación.');
    } finally {
      this.loading.set(false);
    }
  }

  async selectCycle(cycleId: number): Promise<void> {
    this.selectedCycleId.set(cycleId);
    this.loading.set(true);
    this.message.set(null);
    this.error.set(null);
    try {
      const s = await this.api.getReconciliation(cycleId);
      this.summary.set(s);
      this.supplierBilledText.set(
        s.cycle.supplier_billed_amount !== null ? String(Math.round(Number(s.cycle.supplier_billed_amount))) : '',
      );
      this.notesText.set(s.cycle.reconciliation_notes ?? '');
    } catch {
      this.error.set('Error al cargar el detalle de conciliación.');
    } finally {
      this.loading.set(false);
    }
  }

  async saveReconciliation(markAsPaid: boolean): Promise<void> {
    const id = this.selectedCycleId();
    if (!id) return;

    const diff = this.liveDifference();
    if (markAsPaid && diff !== null && diff !== 0) {
      const confirmed = window.confirm(
        `Hay un descuadre de ${diff > 0 ? '+' : ''}$ ${Math.round(diff).toLocaleString('es-CO')} frente al cobro del proveedor. ¿Seguro que deseas marcar el ciclo como Pagado?`,
      );
      if (!confirmed) return;
    }

    this.saving.set(true);
    this.error.set(null);
    this.message.set(null);
    try {
      const rawBilled = this.supplierBilledText().trim();
      const updated = await this.api.reconcileCycle(id, {
        supplier_billed_amount: rawBilled !== '' ? Number(rawBilled) : null,
        reconciliation_notes: this.notesText().trim() || null,
        mark_as_paid: markAsPaid,
      });
      this.summary.set(updated);
      this.cycles.set(await this.api.getCycles());
      this.message.set(
        markAsPaid
          ? 'Ciclo marcado como Pagado y bloqueado contra edición.'
          : 'Borrador de conciliación guardado.',
      );
    } catch (err: unknown) {
      this.error.set(
        err instanceof HttpErrorResponse
          ? (err.error?.message ?? 'Error al guardar conciliación.')
          : 'Error de conexión.',
      );
    } finally {
      this.saving.set(false);
    }
  }

  async reopen(): Promise<void> {
    const id = this.selectedCycleId();
    if (!id || !window.confirm('¿Reabrir este ciclo pagado para permitir correcciones?')) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      const updated = await this.api.reopenCycle(id);
      this.summary.set(updated);
      this.cycles.set(await this.api.getCycles());
      this.message.set('Ciclo reabierto correctamente.');
    } catch (err: unknown) {
      this.error.set(
        err instanceof HttpErrorResponse ? (err.error?.message ?? 'No se pudo reabrir.') : 'Error de conexión.',
      );
    } finally {
      this.saving.set(false);
    }
  }

  protected async printThermal(): Promise<void> {
    const s = this.summary();
    if (!s) return;

    this.message.set(null);
    this.error.set(null);

    const rawBilled = this.supplierBilledText().trim();
    const billedNumber = rawBilled !== '' && Number.isFinite(Number(rawBilled)) ? Number(rawBilled) : null;
    const noteText = this.notesText().trim() || null;

    try {
      const printed = await this.qz.printReconciliation(
        s,
        billedNumber,
        noteText,
        this.auth.user()?.name ?? null,
      );
      if (printed) {
        this.message.set('Tirilla de conciliación enviada directo a la impresora térmica.');
      }
    } catch {
      this.error.set(
        this.qz.lastError() ?? 'No se pudo imprimir la tirilla térmica. Usa PDF / Navegador como respaldo.',
      );
    }
  }

  protected printPdf(): void {
    window.print();
  }
}
