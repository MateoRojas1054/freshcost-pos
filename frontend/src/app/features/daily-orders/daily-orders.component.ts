import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  BillingCycleSummary,
  DailyOrderDto,
  Vegetable,
  WeeklyPriceRow,
} from '../../core/models/domain.models';
import { CopCurrencyPipe } from '../../core/pipes/cop-currency.pipe';
import { QuantityPipe } from '../../core/pipes/quantity.pipe';
import { QzTrayService } from '../../core/printing/qz-tray.service';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';

interface EntryLine {
  vegetable: Vegetable;
  arrived: boolean;
  quantityText: string;
  weeklyPrice: number;
  customPriceText: string;
  priceOverridden: boolean;
}

@Component({
  selector: 'app-daily-orders',
  imports: [FormsModule, CopCurrencyPipe, QuantityPipe],
  template: `
    <div class="max-w-7xl mx-auto flex flex-col gap-3 md:h-full">
      <div class="shrink-0 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 class="text-xl font-bold text-[#2A2C2B]">
            {{ auth.isAdmin() ? 'Entregas Diarias (Vista Administrador)' : 'Registro de Entrega Diaria' }}
          </h1>
          <p class="text-xs text-[#374140]">
            @if (auth.isAdmin()) {
              Marca si cada verdura llegó hoy, ingresa la cantidad recibida y ajusta el precio unitario si cambió.
            } @else {
              Marca si cada verdura llegó hoy, ingresa la cantidad recibida y el precio unitario al que llegó (COP).
            }
          </p>
        </div>

        <div class="flex items-center gap-2.5">
          <span class="font-ledger text-xs font-bold text-[#3D190F]">
            Subtotal: {{ draftTotal() | copCurrency }}
          </span>
          @if (cycle(); as c) {
            <span
              class="px-2 py-1 rounded-md text-[11px] font-bold font-ledger uppercase"
              [class]="c.status === 'open' ? 'bg-[#D9CB9E] text-[#3D190F]' : 'bg-[#FEF3C7] text-[#92400E]'"
            >
              {{ c.status === 'open' ? 'Ciclo abierto' : c.status === 'closed' ? 'En corte' : 'Pagado' }}
            </span>
          }
        </div>
      </div>

      <!-- Day Selector Strip (Lun-Mar Excepción · Mié-Dom Ciclo Regular) -->
      @if (loading()) {
        <div class="shrink-0 flex flex-wrap gap-1.5" aria-busy="true">
          @for (_ of skeletonSeven; track $index) {
            <div class="freshcost-skeleton h-8 w-20 rounded-lg"></div>
          }
        </div>
      } @else if (cycleDays().length > 0) {
        <div class="shrink-0 space-y-2">
          <div class="flex flex-wrap gap-1.5">
            @for (day of cycleDays(); track day.iso) {
              <button
                type="button"
                (click)="selectDay(day.iso)"
                [title]="day.isException ? 'Día habitual sin pedido (solo por excepción)' : 'Día regular de pedido (Mié–Dom)'"
                class="px-2.5 py-1.5 rounded-lg text-xs font-medium border transition cursor-pointer"
                [class]="
                  selectedDate() === day.iso
                    ? day.isException
                      ? 'bg-[#92400E] text-white border-[#92400E] font-bold'
                      : 'bg-[#3D190F] text-white border-[#3D190F] font-bold'
                    : hasOrdersOnDay(day.iso)
                      ? 'bg-[#ECFDF5] text-[#1F6F54] border-[#1F6F54]'
                      : day.isException
                        ? 'bg-[#FAF9F5] text-[#596261] border-dashed border-[#BDC3C7] hover:bg-[#FEF3C7]/60'
                        : 'bg-white text-[#2A2C2B] border-[#BDC3C7] hover:bg-[#F3EFE2]'
                "
              >
                {{ day.label }}
                @if (day.isException) {
                  <span class="text-[10px] opacity-80">· Exc.</span>
                }
                @if (hasOrdersOnDay(day.iso)) {
                  <span>✓</span>
                }
                @if (selectedDate() === day.iso && hasUnsavedChanges()) {
                  <span>· Sin guardar</span>
                }
              </button>
            }
          </div>

          @if (selectedDayIsException()) {
            <div
              role="status"
              class="rounded-lg bg-[#FEF3C7] border border-[#F59E0B] px-3.5 py-2 text-xs font-medium text-[#92400E]"
            >
              ⚠ Normalmente entre domingo (cierre) y martes no se pide verdura (los pedidos regulares son de miércoles a domingo). Puedes registrar esta fecha como excepción.
            </div>
          }
        </div>
      }

      @if (message()) {
        <div class="shrink-0 rounded-lg bg-[#ECFDF5] border border-[#1F6F54] px-3.5 py-2 text-xs font-medium text-[#1F6F54] flex flex-wrap items-center justify-between gap-2">
          <span>✓ {{ message() }}</span>
          @if (lastSavedOrder(); as savedOrd) {
            <button
              type="button"
              (click)="printOrder(savedOrd)"
              [disabled]="qz.status() === 'printing'"
              class="hidden md:inline-flex items-center h-7 px-3 rounded-md bg-white border border-[#1F6F54] text-xs font-semibold text-[#1F6F54] hover:bg-[#D1FAE5] cursor-pointer disabled:opacity-50"
            >
              {{ qz.status() === 'printing' ? 'Imprimiendo…' : 'Imprimir tirilla' }}
            </button>
          }
        </div>
      }
      @if (error()) {
        <div role="alert" class="shrink-0 rounded-lg bg-[#FEE2E2] border border-[#B91C1C] px-3.5 py-2 text-xs font-medium text-[#B91C1C]">
          ▲ {{ error() }}
        </div>
      }

      <div class="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <!-- Main Entry Card -->
        <section class="lg:col-span-8 bg-white border border-[#BDC3C7] rounded-xl p-4 flex flex-col min-h-0 gap-3">
          <div class="shrink-0 flex flex-wrap items-center gap-2.5">
            <input
              type="search"
              [ngModel]="search()"
              (ngModelChange)="search.set($event)"
              placeholder="Buscar verdura (ej. tomate, cilantro)..."
              class="flex-1 min-w-[180px] h-9 px-3 rounded-lg border border-[#374140] text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#3D190F]"
            />
            <div class="inline-flex rounded-lg bg-[#F3EFE2] p-0.5 text-xs shrink-0">
              <button
                type="button"
                (click)="showOnlyArrived.set(false)"
                class="px-2.5 py-1.5 rounded-md font-semibold transition cursor-pointer"
                [class]="!showOnlyArrived() ? 'bg-white text-[#3D190F]' : 'text-[#374140]'"
              >
                Todas ({{ lines().length }})
              </button>
              <button
                type="button"
                (click)="showOnlyArrived.set(true)"
                class="px-2.5 py-1.5 rounded-md font-semibold transition cursor-pointer"
                [class]="showOnlyArrived() ? 'bg-white text-[#3D190F]' : 'text-[#374140]'"
              >
                Llegaron ({{ arrivedCount() }})
              </button>
            </div>
            <input
              type="text"
              [ngModel]="notes()"
              (ngModelChange)="onNoteChange($event)"
              placeholder="Nota opcional (ej. Entrega mañana 7:00 AM)"
              class="flex-1 min-w-[180px] h-9 px-3 rounded-lg border border-[#374140] text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#3D190F]"
            />
          </div>

          @if (loading()) {
            <div class="flex-1 min-h-0 overflow-hidden rounded-lg border border-[#BDC3C7]/60" aria-busy="true">
              <span class="sr-only">Cargando verduras del ciclo…</span>
              <table class="w-full text-left border-collapse">
                <thead>
                  <tr class="bg-[#F3EFE2] text-[11px] font-bold uppercase tracking-wide text-[#596261]">
                    <th class="py-2 px-3 w-20 text-center">Llegó</th>
                    <th class="py-2 px-3">Verdura</th>
                    <th class="py-2 px-3">Unidad</th>
                    <th class="py-2 px-3">Cantidad recibida</th>
                    <th class="py-2 px-3">Precio unit. (COP)</th>
                    <th class="py-2 px-3 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-[#BDC3C7]">
                  @for (_ of skeletonEight; track $index) {
                    <tr>
                      <td class="py-2 px-3 text-center">
                        <div class="freshcost-skeleton h-4 w-4 rounded mx-auto"></div>
                      </td>
                      <td class="py-2 px-3">
                        <div class="freshcost-skeleton h-4 w-32 rounded"></div>
                      </td>
                      <td class="py-2 px-3">
                        <div class="freshcost-skeleton h-3.5 w-10 rounded"></div>
                      </td>
                      <td class="py-2 px-3">
                        <div class="freshcost-skeleton h-8 w-28 rounded-lg"></div>
                      </td>
                      <td class="py-2 px-3">
                        <div class="freshcost-skeleton h-8 w-28 rounded-lg"></div>
                      </td>
                      <td class="py-2 px-3">
                        <div class="freshcost-skeleton h-4 w-20 rounded ml-auto"></div>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          } @else {
            <div class="flex-1 min-h-0 overflow-auto rounded-lg border border-[#BDC3C7]/60">
              <table class="w-full text-left border-collapse">
                <thead class="sticky top-0 z-10">
                  <tr class="bg-[#F3EFE2] text-[11px] font-bold uppercase tracking-wide text-[#596261]">
                    <th class="py-2 px-3 w-20 text-center">Llegó</th>
                    <th class="py-2 px-3">Verdura</th>
                    <th class="py-2 px-3">Unidad</th>
                    <th class="py-2 px-3">Cantidad recibida</th>
                    <th class="py-2 px-3">Precio unit. (COP)</th>
                    <th class="py-2 px-3 text-right">Subtotal</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-[#BDC3C7]">
                  @for (line of filteredLines(); track line.vegetable.id) {
                    <tr
                      class="transition"
                      [class]="line.arrived ? 'bg-[#ECFDF5]/40' : 'opacity-75 hover:bg-[#FAF9F5]'"
                    >
                      <td class="py-1.5 px-3 text-center">
                        <input
                          type="checkbox"
                          [checked]="line.arrived"
                          (change)="toggleArrived(line, $event)"
                          [disabled]="isLocked()"
                          [attr.aria-label]="'Llegó ' + line.vegetable.name"
                          class="h-4 w-4 accent-[#3D190F] cursor-pointer"
                        />
                      </td>
                      <td class="py-1.5 px-3">
                        <div class="text-sm font-medium text-[#2A2C2B]">{{ line.vegetable.name }}</div>
                        @if (line.vegetable.category) {
                          <div class="text-[11px] text-[#596261]">{{ line.vegetable.category }}</div>
                        }
                      </td>
                      <td class="py-1.5 px-3 font-ledger text-xs font-medium text-[#374140]">
                        {{ line.vegetable.unit }}
                      </td>
                      <td class="py-1.5 px-3">
                        <input
                          type="text"
                          inputmode="decimal"
                          [ngModel]="line.quantityText"
                          (ngModelChange)="onQtyChange(line, $event)"
                          [disabled]="isLocked()"
                          [placeholder]="line.arrived ? '0' : 'No llegó'"
                          class="w-28 h-8 px-2.5 rounded-lg border border-[#374140] bg-white font-ledger text-sm text-[#2A2C2B] disabled:bg-[#F3EFE2] focus:outline-none focus:ring-2 focus:ring-[#3D190F]"
                        />
                      </td>
                      <td class="py-1.5 px-3">
                        <div class="flex items-center gap-1.5">
                          <input
                            type="text"
                            inputmode="decimal"
                            [ngModel]="line.customPriceText"
                            (ngModelChange)="onPriceChange(line, $event)"
                            [disabled]="isLocked()"
                            class="w-28 h-8 px-2.5 rounded-lg border border-[#374140] bg-white font-ledger text-sm text-[#2A2C2B] disabled:bg-[#F3EFE2] focus:outline-none focus:ring-2 focus:ring-[#3D190F]"
                          />
                          @if (line.priceOverridden) {
                            <span class="px-1.5 py-0.5 rounded bg-[#FEF3C7] text-[#92400E] text-[10px] font-bold font-ledger">
                              AJUSTE
                            </span>
                          }
                        </div>
                      </td>
                      <td class="py-1.5 px-3 text-right font-ledger text-sm font-bold text-[#2A2C2B]">
                        {{ lineSubtotal(line) | copCurrency }}
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>

            <div class="shrink-0 flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-[#BDC3C7]">
              <div class="text-xs font-medium text-[#374140]">
                {{ arrivedCount() }} marcadas · {{ filledCount() }} con cantidad para {{ selectedDate() }}
                @if (missingQtyCount() > 0) {
                  · <span class="text-[#B91C1C] font-semibold">Falta cantidad en {{ missingQtyCount() }} marcada(s)</span>
                }
                @if (editingOrderId()) {
                  · <span class="text-[#3D190F] font-bold">Editando entrega #{{ editingOrderId() }}</span>
                  <button type="button" (click)="resetDraft()" class="underline ml-2 cursor-pointer">
                    Crear entrega nueva
                  </button>
                }
              </div>

              <button
                type="button"
                (click)="saveOrder()"
                [disabled]="saving() || isLocked() || filledCount() === 0"
                class="h-9 px-5 rounded-lg bg-[#3D190F] hover:bg-[#2C120B] disabled:opacity-50 text-white text-xs sm:text-sm font-semibold transition cursor-pointer"
              >
                {{ saving() ? 'Guardando…' : editingOrderId() ? 'Actualizar entrega' : 'Guardar entrega del día' }}
              </button>
            </div>
          }
        </section>

        <!-- Cycle Logged Deliveries Sidebar Card -->
        <aside class="lg:col-span-4 bg-white border border-[#BDC3C7] rounded-xl p-4 flex flex-col min-h-0 gap-2.5">
          <div class="shrink-0">
            <h2 class="text-sm font-bold text-[#2A2C2B]">Entregas registradas en el ciclo</h2>
            <p class="text-xs text-[#596261]">
              Haz clic para editar, revisar o imprimir tirilla
            </p>
          </div>

          @if (loading()) {
            <div class="space-y-2" aria-busy="true">
              @for (_ of skeletonThree; track $index) {
                <div class="rounded-lg bg-[#FAF9F5] border border-[#BDC3C7] p-3 space-y-2">
                  <div class="flex justify-between gap-2">
                    <div class="freshcost-skeleton h-3.5 w-24 rounded"></div>
                    <div class="freshcost-skeleton h-3.5 w-20 rounded"></div>
                  </div>
                  <div class="freshcost-skeleton h-3 w-full rounded"></div>
                  <div class="freshcost-skeleton h-3 w-28 rounded"></div>
                </div>
              }
            </div>
          } @else if (orders().length === 0) {
            <p class="text-xs text-[#596261] bg-[#FAF9F5] border border-[#BDC3C7] rounded-lg p-3">
              Aún no hay entregas registradas en este ciclo.
            </p>
          } @else {
            <div class="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
              @for (ord of orders(); track ord.id) {
                <div class="rounded-lg bg-[#FAF9F5] border border-[#BDC3C7] p-3 space-y-1.5">
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-xs font-bold text-[#2A2C2B] font-ledger">{{ ord.order_date }}</span>
                    @if (ord.order_total) {
                      <span class="text-xs font-bold text-[#3D190F] font-ledger">
                        {{ ord.order_total | copCurrency }}
                      </span>
                    } @else {
                      <span class="text-[11px] font-medium text-[#3D190F] font-ledger">
                        {{ ord.items.length }} verduras
                      </span>
                    }
                  </div>
                  @if (ord.notes) {
                    <div class="text-xs text-[#374140]">{{ ord.notes }}</div>
                  }
                  <div class="text-[11px] text-[#596261]">
                    @for (it of ord.items.slice(0, 3); track it.id) {
                      <span>{{ it.vegetable_name }} {{ it.quantity | quantity }} {{ it.unit }}{{ $last ? '' : ' · ' }}</span>
                    }
                    @if (ord.items.length > 3) {
                      <span> +{{ ord.items.length - 3 }} más</span>
                    }
                  </div>
                  <div class="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      (click)="printOrder(ord)"
                      [disabled]="qz.status() === 'printing'"
                      class="hidden md:inline text-xs font-semibold text-[#374140] hover:underline cursor-pointer disabled:opacity-50"
                    >
                      Imprimir tirilla
                    </button>
                    @if (!isLocked()) {
                      <button
                        type="button"
                        (click)="loadOrderIntoForm(ord)"
                        class="text-xs font-semibold text-[#3D190F] hover:underline cursor-pointer"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        (click)="deleteOrder(ord)"
                        class="text-xs font-semibold text-[#B91C1C] hover:underline cursor-pointer"
                      >
                        Eliminar
                      </button>
                    }
                  </div>
                </div>
              }
            </div>
          }
        </aside>
      </div>
    </div>
  `,
})
export class DailyOrdersComponent implements OnInit {
  protected readonly auth = inject(AuthService);
  protected readonly qz = inject(QzTrayService);
  private readonly api = inject(ApiService);

  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly skeletonThree = [1, 2, 3];
  protected readonly skeletonSeven = [1, 2, 3, 4, 5, 6, 7];
  protected readonly skeletonEight = [1, 2, 3, 4, 5, 6, 7, 8];
  protected readonly cycle = signal<BillingCycleSummary | null>(null);
  protected readonly orders = signal<DailyOrderDto[]>([]);
  protected readonly lastSavedOrder = signal<DailyOrderDto | null>(null);
  protected readonly lines = signal<EntryLine[]>([]);
  protected readonly selectedDate = signal('');
  protected readonly search = signal('');
  protected readonly showOnlyArrived = signal(false);
  protected readonly notes = signal('');
  protected readonly editingOrderId = signal<number | null>(null);
  protected readonly hasUnsavedChanges = signal(false);
  protected readonly message = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly isLocked = computed(() => {
    const c = this.cycle();
    if (!c) return true;
    if (c.status === 'paid') return true;
    return this.auth.isOperator() && c.status !== 'open';
  });

  protected readonly cycleDays = computed(() => {
    const c = this.cycle();
    if (!c) return [];
    const dayNames = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
    const result: Array<{ iso: string; label: string; isException: boolean }> = [];
    const [y, m, d] = c.starts_on.split('-').map(Number);
    for (let i = -2; i <= 4; i++) {
      const dt = new Date(y, m - 1, d + i);
      const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
      const isException = i < 0;
      const suffix = i === 4 ? ' (Pago)' : '';
      result.push({
        iso,
        label: `${dayNames[dt.getDay()]} ${String(dt.getDate()).padStart(2, '0')}${suffix}`,
        isException,
      });
    }
    return result;
  });

  protected readonly selectedDayIsException = computed(() => {
    const sel = this.selectedDate();
    return this.cycleDays().some((day) => day.iso === sel && day.isException);
  });

  protected readonly filteredLines = computed(() => {
    const term = this.search().trim().toLowerCase();
    const onlyArrived = this.showOnlyArrived();
    return this.lines().filter((l) => {
      if (onlyArrived && !l.arrived) return false;
      if (!term) return true;
      return (
        l.vegetable.name.toLowerCase().includes(term) ||
        (l.vegetable.category ?? '').toLowerCase().includes(term)
      );
    });
  });

  protected readonly arrivedCount = computed(() => this.lines().filter((l) => l.arrived).length);

  protected readonly filledCount = computed(
    () => this.lines().filter((l) => l.arrived && this.parseDecimal(l.quantityText) > 0).length,
  );

  protected readonly missingQtyCount = computed(
    () => this.lines().filter((l) => l.arrived && this.parseDecimal(l.quantityText) <= 0).length,
  );

  protected readonly draftTotal = computed(() =>
    this.lines().reduce((acc, l) => acc + (this.lineSubtotal(l) ?? 0), 0),
  );

  async ngOnInit(): Promise<void> {
    await this.loadAll();
  }

  private async loadAll(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const [cycle, vegs] = await Promise.all([
        this.api.getCurrentCycle(),
        this.api.getVegetables({ active_only: true }),
      ]);
      this.cycle.set(cycle);

      const todayIso = this.todayBogotaIso();
      const [sy, sm, sd] = cycle.starts_on.split('-').map(Number);
      const weekStartDt = new Date(sy, sm - 1, sd - 2);
      const weekStartIso = `${weekStartDt.getFullYear()}-${String(weekStartDt.getMonth() + 1).padStart(2, '0')}-${String(weekStartDt.getDate()).padStart(2, '0')}`;
      this.selectedDate.set(
        todayIso >= weekStartIso && todayIso <= cycle.ends_on ? todayIso : cycle.starts_on,
      );

      const pr = await this.api.getCyclePrices(cycle.id);
      const priceMap = new Map<number, number>(
        pr.data.map((p: WeeklyPriceRow) => [p.vegetable_id, Number(p.unit_price)]),
      );

      const orders = await this.api.getCycleOrders(cycle.id);
      this.orders.set(orders);

      this.lines.set(
        vegs.map((v) => {
          const wp = priceMap.get(v.id) ?? 0;
          return {
            vegetable: v,
            arrived: false,
            quantityText: '',
            weeklyPrice: wp,
            customPriceText: wp > 0 ? String(wp) : '0',
            priceOverridden: false,
          };
        }),
      );
      this.hasUnsavedChanges.set(false);
    } catch {
      this.error.set('No fue posible cargar las entregas del ciclo actual.');
    } finally {
      this.loading.set(false);
    }
  }

  protected hasOrdersOnDay(iso: string): boolean {
    return this.orders().some((o) => o.order_date === iso);
  }

  protected selectDay(iso: string): void {
    if (iso === this.selectedDate()) return;
    if (this.hasUnsavedChanges() && !window.confirm('Tienes cambios sin guardar en este día. ¿Cambiar de día y descartarlos?')) {
      return;
    }
    this.selectedDate.set(iso);
    this.resetDraft();
  }

  protected toggleArrived(line: EntryLine, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    line.arrived = checked;
    if (!checked) {
      line.quantityText = '';
      line.customPriceText = line.weeklyPrice > 0 ? String(line.weeklyPrice) : '0';
      line.priceOverridden = false;
    }
    this.lines.set([...this.lines()]);
    this.hasUnsavedChanges.set(true);
    this.message.set(null);
  }

  protected onQtyChange(line: EntryLine, val: string): void {
    line.quantityText = val;
    line.arrived = this.parseDecimal(val) > 0;
    this.lines.set([...this.lines()]);
    this.hasUnsavedChanges.set(true);
    this.message.set(null);
  }

  protected onPriceChange(line: EntryLine, val: string): void {
    line.customPriceText = val;
    const parsed = this.parseDecimal(val);
    line.priceOverridden = Math.abs(parsed - line.weeklyPrice) > 0.001;
    this.lines.set([...this.lines()]);
    this.hasUnsavedChanges.set(true);
  }

  protected onNoteChange(val: string): void {
    this.notes.set(val);
    this.hasUnsavedChanges.set(true);
  }

  protected lineSubtotal(line: EntryLine): number | null {
    const qty = this.parseDecimal(line.quantityText);
    if (qty <= 0) return null;
    const price = this.parseDecimal(line.customPriceText);
    return Math.round(qty * price * 100) / 100;
  }

  protected parseDecimal(raw: string): number {
    const cleaned = raw.trim().replace(',', '.');
    if (!cleaned) return 0;
    const n = Number(cleaned);
    return Number.isFinite(n) && n > 0 ? n : 0;
  }

  protected loadOrderIntoForm(order: DailyOrderDto): void {
    this.selectedDate.set(order.order_date);
    this.editingOrderId.set(order.id);
    this.notes.set(order.notes ?? '');

    const byVeg = new Map(order.items.map((it) => [it.vegetable_id, it]));
    this.lines.set(
      this.lines().map((l) => {
        const existing = byVeg.get(l.vegetable.id);
        return {
          ...l,
          arrived: Boolean(existing),
          quantityText: existing ? String(Number(existing.quantity)) : '',
          customPriceText: existing?.unit_price ? String(Number(existing.unit_price)) : String(l.weeklyPrice),
          priceOverridden: Boolean(existing?.price_overridden),
        };
      }),
    );
    this.hasUnsavedChanges.set(false);
    this.message.set(null);
  }

  protected resetDraft(): void {
    this.editingOrderId.set(null);
    this.notes.set('');
    this.lines.set(
      this.lines().map((l) => ({
        ...l,
        arrived: false,
        quantityText: '',
        customPriceText: String(l.weeklyPrice),
        priceOverridden: false,
      })),
    );
    this.hasUnsavedChanges.set(false);
  }

  async saveOrder(): Promise<void> {
    const items = this.lines()
      .filter((l) => l.arrived && this.parseDecimal(l.quantityText) > 0)
      .map((l) => ({
        vegetable_id: l.vegetable.id,
        quantity: this.parseDecimal(l.quantityText),
        unit_price: this.parseDecimal(l.customPriceText),
        price_overridden: l.priceOverridden,
      }));

    if (items.length === 0) return;

    this.saving.set(true);
    this.error.set(null);
    this.message.set(null);
    this.lastSavedOrder.set(null);
    try {
      const editId = this.editingOrderId();
      if (editId) {
        const updated = await this.api.updateOrder(editId, { notes: this.notes().trim() || null, items });
        this.lastSavedOrder.set(updated);
        this.message.set('Entrega actualizada correctamente.');
      } else {
        const created = await this.api.createOrder({
          order_date: this.selectedDate(),
          notes: this.notes().trim() || null,
          items,
        });
        this.lastSavedOrder.set(created);
        this.message.set(`Entrega del ${this.selectedDate()} guardada correctamente.`);
      }
      const c = this.cycle();
      if (c) {
        this.orders.set(await this.api.getCycleOrders(c.id));
      }
      this.resetDraft();
    } catch (err: unknown) {
      this.error.set(
        err instanceof HttpErrorResponse
          ? (err.error?.message ?? 'Error al guardar la entrega.')
          : 'Error de conexión al guardar.',
      );
    } finally {
      this.saving.set(false);
    }
  }

  async printOrder(order: DailyOrderDto): Promise<void> {
    this.error.set(null);
    try {
      const printed = await this.qz.printDailyOrder(order, this.cycle(), this.auth.user()?.name ?? null);
      if (printed) {
        this.lastSavedOrder.set(null);
        this.message.set(`Comprobante #${order.id} enviado directo a la impresora térmica.`);
      }
    } catch {
      this.error.set(this.qz.lastError() ?? 'No se pudo imprimir el comprobante en la impresora térmica.');
    }
  }

  async deleteOrder(order: DailyOrderDto): Promise<void> {
    if (!window.confirm(`¿Eliminar la entrega del ${order.order_date}?`)) return;
    try {
      await this.api.deleteOrder(order.id);
      if (this.lastSavedOrder()?.id === order.id) this.lastSavedOrder.set(null);
      const c = this.cycle();
      if (c) this.orders.set(await this.api.getCycleOrders(c.id));
      if (this.editingOrderId() === order.id) this.resetDraft();
      this.message.set('Entrega eliminada.');
    } catch (err: unknown) {
      this.error.set(
        err instanceof HttpErrorResponse
          ? (err.error?.message ?? 'No se pudo eliminar.')
          : 'Error de conexión.',
      );
    }
  }

  private todayBogotaIso(): string {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Bogota',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
    return `${get('year')}-${get('month')}-${get('day')}`;
  }
}
