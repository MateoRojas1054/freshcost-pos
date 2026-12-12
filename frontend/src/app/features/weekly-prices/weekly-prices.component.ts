import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BillingCycleSummary, WeeklyPriceRow } from '../../core/models/domain.models';
import { CopCurrencyPipe } from '../../core/pipes/cop-currency.pipe';
import { ApiService } from '../../core/services/api.service';

interface EditablePriceRow extends WeeklyPriceRow {
  draftPrice: string;
}

@Component({
  selector: 'app-weekly-prices',
  imports: [FormsModule, CopCurrencyPipe],
  template: `
    <div class="max-w-6xl mx-auto flex flex-col gap-3 md:h-full">
      <div class="shrink-0 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 class="text-xl font-bold text-[#2A2C2B]">Tarifa Semanal de Verduras</h1>
          <p class="text-xs text-[#374140]">
            Pre-llenada con los precios de la semana anterior · Modifica únicamente las verduras que cambiaron de costo.
          </p>
        </div>

        <div class="flex items-center gap-2">
          <select
            [ngModel]="selectedCycleId()"
            (ngModelChange)="selectCycle(+$event)"
            aria-label="Seleccionar ciclo semanal"
            class="h-9 px-3 rounded-lg border border-[#374140] bg-white text-xs sm:text-sm font-medium text-[#2A2C2B]"
          >
            @for (c of cycles(); track c.id) {
              <option [value]="c.id">
                {{ c.starts_on }} a {{ c.ends_on }} ({{ c.status }})
              </option>
            }
          </select>
          @if (activeCycle(); as ac) {
            <span
              class="px-2 py-1 rounded-md text-[11px] font-bold font-ledger uppercase"
              [class]="
                ac.status === 'paid'
                  ? 'bg-[#ECFDF5] text-[#1F6F54]'
                  : ac.status === 'closed'
                    ? 'bg-[#FEF3C7] text-[#92400E]'
                    : 'bg-[#D9CB9E] text-[#3D190F]'
              "
            >
              {{ ac.status === 'open' ? 'Abierto' : ac.status === 'closed' ? 'En corte' : 'Pagado' }}
            </span>
          }
        </div>
      </div>

      @if (message()) {
        <div class="shrink-0 rounded-lg bg-[#ECFDF5] border border-[#1F6F54] px-3.5 py-2 text-xs font-medium text-[#1F6F54]">
          ✓ {{ message() }}
        </div>
      }
      @if (error()) {
        <div role="alert" class="shrink-0 rounded-lg bg-[#FEE2E2] border border-[#B91C1C] px-3.5 py-2 text-xs font-medium text-[#B91C1C]">
          ▲ {{ error() }}
        </div>
      }

      <section class="flex-1 min-h-0 bg-white border border-[#BDC3C7] rounded-xl p-4 flex flex-col gap-3">
        <div class="shrink-0 flex flex-wrap items-center justify-between gap-2.5">
          <input
            type="search"
            [ngModel]="search()"
            (ngModelChange)="search.set($event)"
            placeholder="Filtrar verdura..."
            class="w-full sm:w-72 h-9 px-3 rounded-lg border border-[#374140] text-sm bg-white"
          />
          <label class="flex items-center gap-2 text-xs font-medium text-[#3D190F] cursor-pointer">
            <input
              type="checkbox"
              [ngModel]="syncOpenItems()"
              (ngModelChange)="syncOpenItems.set($event)"
              [disabled]="isPaid()"
              class="h-4 w-4 accent-[#3D190F]"
            />
            Aplicar cambios a esta semana (sin tocar precios editados a mano)
          </label>
        </div>

        @if (loading()) {
          <div class="hidden md:block flex-1 min-h-0 overflow-hidden rounded-lg border border-[#BDC3C7]/60" aria-busy="true">
            <span class="sr-only">Cargando tarifas…</span>
            <table class="w-full text-left border-collapse">
              <thead>
                <tr class="bg-[#F3EFE2] text-[11px] font-bold uppercase tracking-wide text-[#596261]">
                  <th class="py-2 px-3">Verdura</th>
                  <th class="py-2 px-3">Unidad</th>
                  <th class="py-2 px-3">Semana anterior</th>
                  <th class="py-2 px-3">Precio semanal (COP)</th>
                  <th class="py-2 px-3">Variación</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#BDC3C7]">
                @for (_ of skeletonEight; track $index) {
                  <tr>
                    <td class="py-2 px-3"><div class="freshcost-skeleton h-4 w-36 rounded"></div></td>
                    <td class="py-2 px-3"><div class="freshcost-skeleton h-3.5 w-10 rounded"></div></td>
                    <td class="py-2 px-3"><div class="freshcost-skeleton h-3.5 w-20 rounded"></div></td>
                    <td class="py-2 px-3"><div class="freshcost-skeleton h-8 w-36 rounded-lg"></div></td>
                    <td class="py-2 px-3"><div class="freshcost-skeleton h-4 w-16 rounded"></div></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <div class="md:hidden space-y-3" aria-busy="true">
            @for (_ of skeletonFour; track $index) {
              <div class="rounded-xl border border-[#BDC3C7] p-3.5 space-y-2.5">
                <div class="flex justify-between gap-2">
                  <div class="freshcost-skeleton h-4 w-32 rounded"></div>
                  <div class="freshcost-skeleton h-4 w-14 rounded"></div>
                </div>
                <div class="flex justify-between items-center gap-3">
                  <div class="freshcost-skeleton h-3.5 w-24 rounded"></div>
                  <div class="freshcost-skeleton h-10 w-36 rounded-lg"></div>
                </div>
              </div>
            }
          </div>
        } @else {
          <!-- Desktop Table -->
          <div class="hidden md:block flex-1 min-h-0 overflow-auto rounded-lg border border-[#BDC3C7]/60">
            <table class="w-full text-left border-collapse">
              <thead class="sticky top-0 z-10">
                <tr class="bg-[#F3EFE2] text-[11px] font-bold uppercase tracking-wide text-[#596261]">
                  <th class="py-2 px-3">Verdura</th>
                  <th class="py-2 px-3">Unidad</th>
                  <th class="py-2 px-3">Semana anterior</th>
                  <th class="py-2 px-3">Precio semanal (COP)</th>
                  <th class="py-2 px-3">Variación</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#BDC3C7]">
                @for (row of filteredRows(); track row.vegetable_id) {
                  <tr>
                    <td class="py-1.5 px-3 text-sm font-medium text-[#2A2C2B]">{{ row.name }}</td>
                    <td class="py-1.5 px-3 font-ledger text-xs text-[#374140]">{{ row.unit }}</td>
                    <td class="py-1.5 px-3 font-ledger text-xs text-[#596261]">
                      {{ row.previous_price | copCurrency }}
                    </td>
                    <td class="py-1.5 px-3">
                      <input
                        type="number"
                        min="0"
                        step="50"
                        [ngModel]="row.draftPrice"
                        (ngModelChange)="updateDraft(row, $event)"
                        [disabled]="isPaid()"
                        class="w-36 h-8 px-2.5 rounded-lg border border-[#374140] font-ledger text-sm font-medium text-[#2A2C2B] disabled:bg-[#F3EFE2]"
                      />
                    </td>
                    <td class="py-1.5 px-3">
                      @if (liveVariation(row); as pct) {
                        @if (pct >= 15) {
                          <span class="inline-flex px-2 py-0.5 rounded bg-[#FEE2E2] text-[#B91C1C] font-ledger text-xs font-bold">
                            ▲ ALZA +{{ pct }}%
                          </span>
                        } @else {
                          <span
                            class="font-ledger text-xs font-semibold"
                            [class]="pct < 0 ? 'text-[#1F6F54]' : 'text-[#374140]'"
                          >
                            {{ pct > 0 ? '+' + pct : pct }}%
                          </span>
                        }
                      } @else {
                        <span class="font-ledger text-xs text-[#596261]">—</span>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          <!-- Mobile Admin Cards -->
          <div class="md:hidden space-y-3">
            @for (row of filteredRows(); track row.vegetable_id) {
              <div class="rounded-xl border border-[#BDC3C7] p-3.5 space-y-2.5">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-sm font-bold text-[#2A2C2B]">{{ row.name }} ({{ row.unit }})</span>
                  @if (liveVariation(row); as pct) {
                    @if (pct >= 15) {
                      <span class="px-2 py-0.5 rounded bg-[#FEE2E2] text-[#B91C1C] font-ledger text-xs font-bold">
                        ▲ +{{ pct }}%
                      </span>
                    } @else {
                      <span
                        class="font-ledger text-xs font-semibold"
                        [class]="pct < 0 ? 'text-[#1F6F54]' : 'text-[#596261]'"
                      >
                        {{ pct > 0 ? '+' + pct : pct }}%
                      </span>
                    }
                  }
                </div>
                <div class="flex items-center justify-between gap-3">
                  <span class="font-ledger text-xs text-[#596261]">
                    Anterior: {{ row.previous_price | copCurrency }}
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="50"
                    [ngModel]="row.draftPrice"
                    (ngModelChange)="updateDraft(row, $event)"
                    [disabled]="isPaid()"
                    class="w-36 h-10 px-3 rounded-lg border border-[#374140] bg-[#FAF9F5] font-ledger text-sm font-bold text-[#2A2C2B]"
                  />
                </div>
              </div>
            }
          </div>

          <div class="shrink-0 flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-[#BDC3C7]">
            <div class="text-xs font-medium" [class]="spikeCount() > 0 ? 'text-[#B91C1C]' : 'text-[#596261]'">
              @if (spikeCount() > 0) {
                ▲ {{ spikeCount() }} verduras superan +15% de aumento frente al ciclo anterior
              } @else {
                Sin alertas de alza superior al 15% en este ciclo
              }
            </div>
            <button
              type="button"
              (click)="savePrices()"
              [disabled]="saving() || isPaid()"
              class="w-full sm:w-auto h-9 px-5 rounded-lg bg-[#3D190F] hover:bg-[#2C120B] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold transition cursor-pointer"
            >
              {{ saving() ? 'Guardando…' : 'Guardar tarifa semanal' }}
            </button>
          </div>
        }
      </section>
    </div>
  `,
})
export class WeeklyPricesComponent implements OnInit {
  private readonly api = inject(ApiService);

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly skeletonFour = [1, 2, 3, 4];
  protected readonly skeletonEight = [1, 2, 3, 4, 5, 6, 7, 8];
  protected readonly cycles = signal<BillingCycleSummary[]>([]);
  protected readonly selectedCycleId = signal<number | null>(null);
  protected readonly activeCycle = signal<BillingCycleSummary | null>(null);
  protected readonly rows = signal<EditablePriceRow[]>([]);
  protected readonly search = signal('');
  protected readonly syncOpenItems = signal(true);
  protected readonly message = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly isPaid = computed(() => this.activeCycle()?.status === 'paid');

  protected readonly filteredRows = computed(() => {
    const t = this.search().trim().toLowerCase();
    if (!t) return this.rows();
    return this.rows().filter((r) => r.name.toLowerCase().includes(t));
  });

  protected readonly spikeCount = computed(
    () => this.rows().filter((r) => (this.liveVariation(r) ?? 0) >= 15).length,
  );

  async ngOnInit(): Promise<void> {
    this.loading.set(true);
    try {
      const current = await this.api.getCurrentCycle();
      const cycles = await this.api.getCycles();
      this.cycles.set(cycles);
      const targetId = cycles.find((c) => c.id === current.id)?.id ?? cycles[0]?.id ?? null;
      if (targetId) {
        await this.selectCycle(targetId);
      }
    } catch {
      this.error.set('No fue posible cargar las tarifas semanales.');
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
      const res = await this.api.getCyclePrices(cycleId);
      this.activeCycle.set(res.cycle);
      this.rows.set(
        res.data.map((r) => ({
          ...r,
          draftPrice: String(Math.round(Number(r.unit_price))),
        })),
      );
    } catch {
      this.error.set('Error al cargar los precios del ciclo.');
    } finally {
      this.loading.set(false);
    }
  }

  protected updateDraft(row: EditablePriceRow, val: string): void {
    row.draftPrice = String(val);
    this.rows.set([...this.rows()]);
  }

  protected liveVariation(row: EditablePriceRow): number | null {
    const prev = row.previous_price !== null ? Number(row.previous_price) : 0;
    const cur = Number(row.draftPrice);
    if (!prev || prev <= 0 || Number.isNaN(cur)) return null;
    return Math.round(((cur - prev) / prev) * 1000) / 10;
  }

  async savePrices(): Promise<void> {
    const cycleId = this.selectedCycleId();
    if (!cycleId) return;

    this.saving.set(true);
    this.error.set(null);
    this.message.set(null);
    try {
      const payload = this.rows().map((r) => ({
        vegetable_id: r.vegetable_id,
        unit_price: Math.max(0, Number(r.draftPrice) || 0),
      }));
      const res = await this.api.updateCyclePrices(cycleId, payload, this.syncOpenItems());
      this.rows.set(
        res.data.map((r) => ({
          ...r,
          draftPrice: String(Math.round(Number(r.unit_price))),
        })),
      );
      const extra =
        res.meta.recalculated_items_count > 0
          ? ` (${res.meta.recalculated_items_count} líneas abiertas recalculadas)`
          : '';
      this.message.set(`Tarifa guardada correctamente${extra}.`);
    } catch (err: unknown) {
      this.error.set(
        err instanceof HttpErrorResponse
          ? (err.error?.message ?? 'Error al guardar tarifa.')
          : 'Error de conexión.',
      );
    } finally {
      this.saving.set(false);
    }
  }
}
