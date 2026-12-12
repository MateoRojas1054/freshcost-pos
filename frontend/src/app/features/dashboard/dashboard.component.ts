import {
  Component,
  ElementRef,
  inject,
  OnDestroy,
  OnInit,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  LinearScale,
  LineController,
  LineElement,
  PointElement,
  Tooltip,
} from 'chart.js';
import {
  AnalyticsOverview,
  PriceHistoryResponse,
  SpendingPoint,
  TopVegetablesResponse,
  Vegetable,
} from '../../core/models/domain.models';
import { CopCurrencyPipe } from '../../core/pipes/cop-currency.pipe';
import { ApiService } from '../../core/services/api.service';

Chart.register(
  BarController,
  BarElement,
  LineController,
  LineElement,
  PointElement,
  CategoryScale,
  LinearScale,
  Tooltip,
);

@Component({
  selector: 'app-dashboard',
  imports: [FormsModule, RouterLink, CopCurrencyPipe],
  template: `
    <div class="max-w-7xl mx-auto flex flex-col gap-3 md:h-full">
      <div class="shrink-0 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 class="text-xl font-bold text-[#2A2C2B]">Dashboard de Costos y Estadísticas</h1>
          <p class="text-xs text-[#374140]">
            Seguimiento semanal de precios y proyección de pago dominical.
          </p>
        </div>

        <div class="flex items-center gap-2">
          <select
            [ngModel]="limit()"
            (ngModelChange)="changeLimit(+$event)"
            aria-label="Rango de semanas"
            class="h-9 px-3 rounded-lg border border-[#374140] bg-white text-xs font-medium text-[#2A2C2B]"
          >
            <option [value]="6">Últimas 6 semanas</option>
            <option [value]="12">Últimas 12 semanas</option>
            <option [value]="24">Últimas 24 semanas</option>
          </select>
          <a
            routerLink="/conciliacion"
            class="h-9 px-3.5 rounded-lg bg-[#3D190F] hover:bg-[#2C120B] text-white text-xs font-semibold inline-flex items-center"
          >
            Ir a Conciliación
          </a>
        </div>
      </div>

      @if (error()) {
        <div role="alert" class="shrink-0 rounded-lg bg-[#FEE2E2] border border-[#B91C1C] px-4 py-2 text-xs font-medium text-[#B91C1C]">
          ▲ {{ error() }}
        </div>
      }

      <!-- Bloque 1: 4 KPIs -->
      @if (loading()) {
        <div class="shrink-0 grid grid-cols-2 lg:grid-cols-4 gap-3" aria-busy="true">
          <span class="sr-only">Cargando indicadores del dashboard…</span>
          @for (_ of skeletonFour; track $index) {
            <div class="bg-white border border-[#BDC3C7] rounded-xl p-3 space-y-2">
              <div class="freshcost-skeleton h-3 w-28 rounded"></div>
              <div class="freshcost-skeleton h-6 w-32 rounded"></div>
              <div class="freshcost-skeleton h-3 w-24 rounded"></div>
            </div>
          }
        </div>
      } @else if (overview(); as ov) {
        <div class="shrink-0 grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div class="bg-white border border-[#BDC3C7] rounded-xl p-3 space-y-0.5">
            <div class="text-[11px] font-medium text-[#374140]">
              Ciclo actual ({{ ov.current_cycle.starts_on.slice(5) }} – {{ ov.current_cycle.ends_on.slice(5) }})
            </div>
            <div class="text-lg sm:text-xl font-bold font-ledger text-[#2A2C2B]">
              {{ ov.current_cycle.total | copCurrency }}
            </div>
            <div class="text-[11px] font-medium text-[#92400E]">
              @if (ov.current_cycle.variation_pct !== null) {
                {{ ov.current_cycle.variation_pct > 0 ? '+' : '' }}{{ ov.current_cycle.variation_pct }}% vs sem. anterior
              } @else {
                Primer ciclo con registros
              }
            </div>
          </div>

          <div class="bg-white border border-[#BDC3C7] rounded-xl p-3 space-y-0.5">
            <div class="text-[11px] font-medium text-[#374140]">Pendiente pago domingo</div>
            <div class="text-lg sm:text-xl font-bold font-ledger text-[#3D190F]">
              {{ ov.next_sunday_due.total | copCurrency }}
            </div>
            <div class="text-[11px] font-medium text-[#B91C1C]">
              Dom {{ ov.next_sunday_due.payment_due_on }} · {{ ov.next_sunday_due.status === 'closed' ? 'En corte' : 'En curso' }}
            </div>
          </div>

          <div class="bg-white border border-[#BDC3C7] rounded-xl p-3 space-y-0.5">
            <div class="text-[11px] font-medium text-[#374140]">Acumulado {{ ov.current_month.month }}</div>
            <div class="text-lg sm:text-xl font-bold font-ledger text-[#2A2C2B]">
              {{ ov.current_month.total | copCurrency }}
            </div>
            <div class="text-[11px] text-[#596261]">Gasto real por fecha de entrega</div>
          </div>

          <div class="bg-white border border-[#BDC3C7] rounded-xl p-3 space-y-0.5">
            <div class="text-[11px] font-medium text-[#374140]">Mayor alza esta semana</div>
            @if (ov.top_price_spike; as sp) {
              <div class="text-lg sm:text-xl font-bold font-ledger text-[#2A2C2B]">
                ▲ +{{ sp.variation_pct }}%
              </div>
              <div class="text-[11px] font-medium text-[#B91C1C] truncate">
                {{ sp.name }} ({{ sp.previous_price | copCurrency }} → {{ sp.unit_price | copCurrency }})
              </div>
            } @else {
              <div class="text-lg sm:text-xl font-bold font-ledger text-[#1F6F54]">Estable</div>
              <div class="text-[11px] text-[#596261]">Sin alzas vs ciclo anterior</div>
            }
          </div>
        </div>
      }

      <!-- Bloque 2 & Bloque 4: Histórico de Gasto + Top Verduras & Alertas -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-3 md:flex-1 md:min-h-0">
        <section class="lg:col-span-7 bg-white border border-[#BDC3C7] rounded-xl p-3.5 flex flex-col min-h-0 gap-2">
          <div class="shrink-0 flex items-center justify-between gap-2">
            <h2 class="text-sm font-bold text-[#2A2C2B]">Histórico de Gasto (COP)</h2>
            <div class="inline-flex rounded-lg bg-[#F3EFE2] p-0.5 text-xs">
              <button
                type="button"
                (click)="setGranularity('weekly')"
                class="px-2.5 py-1 rounded-md font-semibold transition cursor-pointer"
                [class]="granularity() === 'weekly' ? 'bg-white text-[#3D190F]' : 'text-[#374140]'"
              >
                Semanal
              </button>
              <button
                type="button"
                (click)="setGranularity('monthly')"
                class="px-2.5 py-1 rounded-md font-semibold transition cursor-pointer"
                [class]="granularity() === 'monthly' ? 'bg-white text-[#3D190F]' : 'text-[#374140]'"
              >
                Mensual
              </button>
            </div>
          </div>

          <div class="h-44 md:h-auto md:flex-1 md:min-h-[140px] relative">
            @if (loading()) {
              <div class="h-full flex items-end justify-between gap-3 px-4 pb-3 pt-4" aria-busy="true">
                @for (h of ['h-1/2', 'h-2/3', 'h-3/5', 'h-4/5', 'h-3/4', 'h-full', 'h-5/6']; track $index) {
                  <div class="freshcost-skeleton flex-1 rounded-t-md" [class]="h"></div>
                }
              </div>
            } @else {
              <canvas #spendingCanvas></canvas>
            }
          </div>
        </section>

        <section class="lg:col-span-5 bg-white border border-[#BDC3C7] rounded-xl p-3.5 flex flex-col min-h-0 gap-2">
          <h2 class="shrink-0 text-sm font-bold text-[#2A2C2B]">
            Top Verduras por Gasto (Alertas ▲ vs sem. ant.)
          </h2>

          @if (loading()) {
            <div class="space-y-3 py-1" aria-busy="true">
              @for (_ of skeletonFive; track $index) {
                <div class="space-y-1.5">
                  <div class="flex justify-between gap-2">
                    <div class="freshcost-skeleton h-3 w-36 rounded"></div>
                    <div class="freshcost-skeleton h-3 w-20 rounded"></div>
                  </div>
                  <div class="freshcost-skeleton h-1.5 w-full rounded-full"></div>
                </div>
              }
            </div>
          } @else if (topVegetables(); as top) {
            @if (top.ranking.length === 0) {
              <p class="text-xs text-[#596261] py-4 text-center">Registra entregas para ver el ranking de gasto.</p>
            } @else {
              <div class="space-y-2 overflow-y-auto pr-1">
                @for (item of top.ranking.slice(0, 6); track item.vegetable_id) {
                  <div class="space-y-0.5">
                    <div class="flex items-center justify-between gap-2 text-xs">
                      <div class="flex items-center gap-1.5 min-w-0">
                        <span class="font-semibold text-[#2A2C2B] truncate">{{ item.name }} ({{ item.unit }})</span>
                        @if (item.is_spike && item.variation_pct !== null) {
                          <span class="shrink-0 px-1.5 py-0.5 rounded bg-[#FEE2E2] text-[#B91C1C] font-ledger text-[10px] font-bold">
                            ▲ +{{ item.variation_pct }}%
                          </span>
                        }
                      </div>
                      <span class="shrink-0 font-ledger font-bold text-[#2A2C2B]">
                        {{ item.subtotal | copCurrency }} ({{ item.share_pct }}%)
                      </span>
                    </div>
                    <div class="h-1.5 w-full rounded-full bg-[#F3EFE2] overflow-hidden">
                      <div
                        class="h-full rounded-full"
                        [style.width.%]="item.share_pct"
                        [class]="item.is_spike ? 'bg-[#B91C1C]' : 'bg-[#374140]'"
                      ></div>
                    </div>
                  </div>
                }
              </div>
            }
          }
        </section>
      </div>

      <!-- Bloque 3: Curva de Evolución de Precio por Verdura -->
      <section class="bg-white border border-[#BDC3C7] rounded-xl p-3.5 flex flex-col md:flex-1 md:min-h-0 gap-2">
        <div class="shrink-0 flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-2.5">
            <h2 class="text-sm font-bold text-[#2A2C2B]">Evolución de Precio Semanal:</h2>
            @if (loading()) {
              <div class="freshcost-skeleton h-8 w-44 rounded-lg"></div>
            } @else {
              <select
                [ngModel]="selectedVegId()"
                (ngModelChange)="loadPriceHistory(+$event)"
                aria-label="Seleccionar verdura para historial de precio"
                class="h-8 px-2.5 rounded-lg border border-[#374140] bg-white text-xs font-medium text-[#2A2C2B]"
              >
                @for (v of vegetables(); track v.id) {
                  <option [value]="v.id">{{ v.name }} ({{ v.unit }})</option>
                }
              </select>
            }
          </div>

          @if (loading() || loadingPrice()) {
            <div class="flex gap-3">
              <div class="freshcost-skeleton h-4 w-20 rounded"></div>
              <div class="freshcost-skeleton h-4 w-20 rounded"></div>
              <div class="freshcost-skeleton h-4 w-20 rounded"></div>
            </div>
          } @else if (priceHistory(); as ph) {
            <div class="flex flex-wrap gap-3 font-ledger text-xs">
              <span class="text-[#1F6F54] font-medium">Mín: {{ ph.stats.min_price | copCurrency }}</span>
              <span class="text-[#374140] font-medium">Prom: {{ ph.stats.avg_price | copCurrency }}</span>
              <span class="text-[#B91C1C] font-bold">Máx: {{ ph.stats.max_price | copCurrency }}</span>
            </div>
          }
        </div>

        <div class="h-40 md:h-auto md:flex-1 md:min-h-[130px] relative">
          @if (loading()) {
            <div class="h-full flex flex-col justify-between py-2" aria-busy="true">
              <div class="freshcost-skeleton h-px w-full"></div>
              <div class="freshcost-skeleton h-20 w-full rounded-lg opacity-80"></div>
              <div class="freshcost-skeleton h-px w-full"></div>
            </div>
          } @else {
            <canvas #priceCanvas></canvas>
            @if (loadingPrice()) {
              <div class="absolute inset-0 bg-white/80 flex items-center justify-center rounded-lg" aria-busy="true">
                <div class="freshcost-skeleton h-20 w-full rounded-lg"></div>
              </div>
            }
          }
        </div>
      </section>
    </div>
  `,
})
export class DashboardComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);

  private readonly spendingCanvas = viewChild<ElementRef<HTMLCanvasElement>>('spendingCanvas');
  private readonly priceCanvas = viewChild<ElementRef<HTMLCanvasElement>>('priceCanvas');

  private spendingChart: Chart | null = null;
  private priceChart: Chart | null = null;

  protected readonly loading = signal(true);
  protected readonly loadingPrice = signal(false);
  protected readonly skeletonFour = [1, 2, 3, 4];
  protected readonly skeletonFive = [1, 2, 3, 4, 5];

  protected readonly overview = signal<AnalyticsOverview | null>(null);
  protected readonly spending = signal<SpendingPoint[]>([]);
  protected readonly topVegetables = signal<TopVegetablesResponse | null>(null);
  protected readonly vegetables = signal<Vegetable[]>([]);
  protected readonly selectedVegId = signal<number | null>(null);
  protected readonly priceHistory = signal<PriceHistoryResponse | null>(null);
  protected readonly granularity = signal<'weekly' | 'monthly'>('weekly');
  protected readonly limit = signal(12);
  protected readonly error = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    this.loading.set(true);
    try {
      const [ov, sp, top, vegs] = await Promise.all([
        this.api.getAnalyticsOverview(),
        this.api.getAnalyticsSpending(this.granularity(), this.limit()),
        this.api.getTopVegetables(),
        this.api.getVegetables({ active_only: true }),
      ]);
      this.overview.set(ov);
      this.spending.set(sp);
      this.topVegetables.set(top);
      this.vegetables.set(vegs);
      this.loading.set(false);

      setTimeout(() => this.renderSpendingChart(), 0);

      const defaultVegId = ov.top_price_spike?.vegetable_id ?? vegs[0]?.id ?? null;
      if (defaultVegId) {
        await this.loadPriceHistory(defaultVegId);
      }
    } catch {
      this.error.set('No fue posible cargar las estadísticas del dashboard.');
      this.loading.set(false);
    }
  }

  ngOnDestroy(): void {
    this.spendingChart?.destroy();
    this.priceChart?.destroy();
  }

  async setGranularity(g: 'weekly' | 'monthly'): Promise<void> {
    this.granularity.set(g);
    const sp = await this.api.getAnalyticsSpending(g, this.limit());
    this.spending.set(sp);
    setTimeout(() => this.renderSpendingChart(), 0);
  }

  async changeLimit(newLimit: number): Promise<void> {
    this.limit.set(newLimit);
    const sp = await this.api.getAnalyticsSpending(this.granularity(), newLimit);
    this.spending.set(sp);
    setTimeout(() => this.renderSpendingChart(), 0);
    const vegId = this.selectedVegId();
    if (vegId) {
      await this.loadPriceHistory(vegId);
    }
  }

  async loadPriceHistory(vegId: number): Promise<void> {
    this.selectedVegId.set(vegId);
    this.loadingPrice.set(true);
    try {
      const ph = await this.api.getPriceHistory(vegId, this.limit());
      this.priceHistory.set(ph);
      setTimeout(() => this.renderPriceChart(), 0);
    } finally {
      this.loadingPrice.set(false);
    }
  }

  private renderSpendingChart(): void {
    const canvas = this.spendingCanvas()?.nativeElement;
    if (!canvas) return;
    this.spendingChart?.destroy();

    const pts = this.spending();
    const bgColors = pts.map((_, idx) => (idx === pts.length - 1 ? '#374140' : '#D9CB9E'));
    const borderColors = pts.map(() => '#374140');

    this.spendingChart = new Chart(canvas, {
      type: 'bar',
      data: {
        labels: pts.map((p) => p.label),
        datasets: [
          {
            label: 'Gasto (COP)',
            data: pts.map((p) => Number(p.total)),
            backgroundColor: bgColors,
            borderColor: borderColors,
            borderWidth: 1,
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => `$ ${Math.round(Number(ctx.raw ?? 0)).toLocaleString('es-CO')}`,
            },
          },
        },
        scales: {
          y: {
            beginAtZero: true,
            ticks: {
              callback: (v) => `$ ${Math.round(Number(v) / 1000)}k`,
            },
          },
        },
      },
    });
  }

  private renderPriceChart(): void {
    const canvas = this.priceCanvas()?.nativeElement;
    const ph = this.priceHistory();
    if (!canvas || !ph) return;
    this.priceChart?.destroy();

    this.priceChart = new Chart(canvas, {
      type: 'line',
      data: {
        labels: ph.series.map((s) => s.label),
        datasets: [
          {
            label: `${ph.vegetable.name} (COP / ${ph.vegetable.unit})`,
            data: ph.series.map((s) => Number(s.unit_price)),
            borderColor: '#374140',
            backgroundColor: '#D9CB9E',
            pointBackgroundColor: ph.series.map((s) => (s.is_spike ? '#B91C1C' : '#374140')),
            pointRadius: ph.series.map((s) => (s.is_spike ? 6 : 4)),
            tension: 0.2,
            borderWidth: 2.5,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => `$ ${Math.round(Number(ctx.raw ?? 0)).toLocaleString('es-CO')}`,
            },
          },
        },
        scales: {
          y: {
            ticks: {
              callback: (v) => `$ ${Math.round(Number(v)).toLocaleString('es-CO')}`,
            },
          },
        },
      },
    });
  }
}
