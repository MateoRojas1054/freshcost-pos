import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, ElementRef, HostListener, inject, OnInit, signal, viewChild } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Vegetable } from '../../core/models/domain.models';
import { CopCurrencyPipe } from '../../core/pipes/cop-currency.pipe';
import { ApiService } from '../../core/services/api.service';

interface VegetableCategoryGroup {
  category: string;
  items: Vegetable[];
}

@Component({
  selector: 'app-vegetables',
  imports: [FormsModule, ReactiveFormsModule, CopCurrencyPipe],
  template: `
    <div class="max-w-7xl mx-auto flex flex-col gap-3 md:h-full">
      <div class="shrink-0 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 class="text-xl font-bold text-[#2A2C2B]">Catálogo de Verduras</h1>
          <p class="text-xs text-[#374140]">
            1 unidad fija por verdura para gráficas comparables · Desactivar nunca borra el historial.
          </p>
        </div>
        <button
          type="button"
          (click)="startCreate(true)"
          class="h-9 px-4 rounded-lg bg-[#3D190F] hover:bg-[#2C120B] text-white text-xs sm:text-sm font-semibold cursor-pointer"
        >
          + Nueva verdura
        </button>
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

      <div class="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <section class="lg:col-span-8 bg-white border border-[#BDC3C7] rounded-xl p-4 flex flex-col min-h-0 gap-3">
          <!-- Search Input + Status Filter Pills -->
          <div class="shrink-0 flex flex-col sm:flex-row sm:items-center gap-2">
            <div class="relative flex-1 min-w-0">
              <svg
                class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#596261]"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <circle cx="11" cy="11" r="8" />
                <path d="m21 21-4.3-4.3" />
              </svg>
              <input
                type="search"
                [ngModel]="search()"
                (ngModelChange)="search.set($event)"
                aria-label="Buscar en catálogo"
                placeholder="Buscar por verdura, categoría o unidad…"
                class="w-full h-9 pl-9 pr-8 rounded-lg border border-[#BDC3C7] focus:border-[#374140] bg-[#FAF9F5] text-xs sm:text-sm text-[#2A2C2B] focus:outline-none focus:ring-2 focus:ring-[#3D190F]/20"
              />
              @if (search().trim()) {
                <button
                  type="button"
                  (click)="search.set('')"
                  aria-label="Limpiar búsqueda"
                  class="absolute right-2 top-1/2 -translate-y-1/2 h-6 w-6 rounded-full text-xs text-[#596261] hover:bg-[#F3EFE2] flex items-center justify-center cursor-pointer"
                >
                  ✕
                </button>
              }
            </div>

            <div class="flex items-center gap-1.5 overflow-x-auto pb-0.5 shrink-0" role="group" aria-label="Filtrar por estado">
              <button
                type="button"
                (click)="statusFilter.set('all')"
                class="shrink-0 h-8 px-3 rounded-full text-xs font-semibold transition cursor-pointer"
                [class]="
                  statusFilter() === 'all'
                    ? 'bg-[#3D190F] text-white'
                    : 'bg-white border border-[#BDC3C7] text-[#374140] hover:bg-[#F3EFE2]'
                "
              >
                Todas ({{ items().length }})
              </button>
              <button
                type="button"
                (click)="statusFilter.set('active')"
                class="shrink-0 h-8 px-3 rounded-full text-xs font-semibold transition cursor-pointer"
                [class]="
                  statusFilter() === 'active'
                    ? 'bg-[#1F6F54] text-white'
                    : 'bg-white border border-[#BDC3C7] text-[#374140] hover:bg-[#ECFDF5]'
                "
              >
                Activas ({{ activeCount() }})
              </button>
              <button
                type="button"
                (click)="statusFilter.set('inactive')"
                class="shrink-0 h-8 px-3 rounded-full text-xs font-semibold transition cursor-pointer"
                [class]="
                  statusFilter() === 'inactive'
                    ? 'bg-[#92400E] text-white'
                    : 'bg-white border border-[#BDC3C7] text-[#374140] hover:bg-[#FEF3C7]'
                "
              >
                Inactivas ({{ inactiveCount() }})
              </button>
            </div>
          </div>

          <!-- Desktop Table -->
          <div class="hidden md:block flex-1 min-h-0 overflow-auto rounded-lg border border-[#BDC3C7]/60">
            <table class="w-full text-left border-collapse">
              <thead class="sticky top-0 z-10">
                <tr class="bg-[#F3EFE2] text-[11px] font-bold uppercase tracking-wide text-[#596261]">
                  <th class="py-2 px-3">Verdura</th>
                  <th class="py-2 px-3">Unidad</th>
                  <th class="py-2 px-3">Categoría</th>
                  <th class="py-2 px-3">Último precio</th>
                  <th class="py-2 px-3">Estado</th>
                  <th class="py-2 px-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#BDC3C7]">
                @if (loading()) {
                  @for (_ of skeletonEight; track $index) {
                    <tr aria-busy="true">
                      <td class="py-2 px-3"><div class="freshcost-skeleton h-4 w-32 rounded"></div></td>
                      <td class="py-2 px-3"><div class="freshcost-skeleton h-3.5 w-10 rounded"></div></td>
                      <td class="py-2 px-3"><div class="freshcost-skeleton h-3.5 w-20 rounded"></div></td>
                      <td class="py-2 px-3"><div class="freshcost-skeleton h-3.5 w-20 rounded"></div></td>
                      <td class="py-2 px-3"><div class="freshcost-skeleton h-5 w-16 rounded"></div></td>
                      <td class="py-2 px-3"><div class="freshcost-skeleton h-3.5 w-24 rounded ml-auto"></div></td>
                    </tr>
                  }
                } @else {
                  @for (v of filtered(); track v.id) {
                    <tr class="hover:bg-[#FAF9F5]">
                      <td class="py-1.5 px-3 text-sm font-medium text-[#2A2C2B]">{{ v.name }}</td>
                      <td class="py-1.5 px-3 font-ledger text-xs text-[#374140]">{{ v.unit }}</td>
                      <td class="py-1.5 px-3 text-xs text-[#596261]">{{ v.category ?? '—' }}</td>
                      <td class="py-1.5 px-3 font-ledger text-xs font-medium text-[#2A2C2B]">
                        {{ v.latest_price | copCurrency }}
                      </td>
                      <td class="py-1.5 px-3">
                        <span
                          class="px-2 py-0.5 rounded text-[11px] font-bold font-ledger"
                          [class]="v.is_active ? 'bg-[#ECFDF5] text-[#1F6F54]' : 'bg-[#FEF3C7] text-[#92400E]'"
                        >
                          {{ v.is_active ? 'ACTIVA' : 'INACTIVA' }}
                        </span>
                      </td>
                      <td class="py-1.5 px-3 text-right space-x-3 whitespace-nowrap">
                        <button
                          type="button"
                          (click)="startEdit(v)"
                          class="text-xs font-semibold text-[#3D190F] hover:underline cursor-pointer"
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          (click)="toggle(v)"
                          class="text-xs font-semibold text-[#374140] hover:underline cursor-pointer"
                        >
                          {{ v.is_active ? 'Desactivar' : 'Activar' }}
                        </button>
                      </td>
                    </tr>
                  } @empty {
                    <tr>
                      <td colspan="6" class="py-6 px-3 text-center text-xs text-[#596261]">
                        No encontramos verduras con esa búsqueda o filtro.
                      </td>
                    </tr>
                  }
                }
              </tbody>
            </table>
          </div>

          <!-- Mobile Grouped Collapsible Cards -->
          <div class="md:hidden space-y-4">
            @if (loading()) {
              <div class="space-y-2.5" aria-busy="true">
                @for (_ of skeletonFour; track $index) {
                  <div class="rounded-xl border border-[#BDC3C7]/70 p-3 flex items-center justify-between gap-3">
                    <div class="flex items-center gap-2.5">
                      <div class="freshcost-skeleton h-9 w-9 rounded-lg"></div>
                      <div class="space-y-1.5">
                        <div class="freshcost-skeleton h-3.5 w-28 rounded"></div>
                        <div class="freshcost-skeleton h-4 w-16 rounded-full"></div>
                      </div>
                    </div>
                    <div class="freshcost-skeleton h-4 w-20 rounded"></div>
                  </div>
                }
              </div>
            } @else if (groupedFiltered().length === 0) {
              <div class="rounded-xl border border-dashed border-[#BDC3C7] bg-[#FAF9F5] p-6 text-center space-y-2">
                <p class="text-xs font-medium text-[#596261]">
                  No encontramos verduras con esa búsqueda o filtro.
                </p>
                @if (search().trim() || statusFilter() !== 'all') {
                  <button
                    type="button"
                    (click)="resetFilters()"
                    class="px-3 py-1.5 rounded-lg bg-white border border-[#374140] text-xs font-semibold text-[#2A2C2B] cursor-pointer"
                  >
                    Mostrar todas
                  </button>
                }
              </div>
            } @else {
              @for (group of groupedFiltered(); track group.category) {
                <div class="space-y-2">
                  <div class="flex items-center justify-between px-0.5 text-xs font-semibold text-[#596261]">
                    <span>{{ group.category }}</span>
                    <span class="font-ledger text-[#374140]">
                      {{ group.items.length }} {{ group.items.length === 1 ? 'producto' : 'productos' }}
                    </span>
                  </div>

                  <div class="space-y-2">
                    @for (v of group.items; track v.id) {
                      <article class="rounded-xl border border-[#BDC3C7] bg-white transition">
                        <div
                          (click)="toggleCard(v.id)"
                          class="p-3 flex items-center justify-between gap-2.5 cursor-pointer select-none"
                        >
                          <div class="flex items-center gap-2.5 min-w-0 flex-1">
                            <div
                              class="h-9 w-9 shrink-0 rounded-lg flex items-center justify-center"
                              [class]="v.is_active ? 'bg-[#F3EFE2] text-[#3D190F]' : 'bg-[#FEF3C7] text-[#92400E]'"
                              aria-hidden="true"
                            >
                              <svg
                                class="h-4 w-4"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                stroke-width="2"
                                stroke-linecap="round"
                                stroke-linejoin="round"
                              >
                                <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
                                <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
                              </svg>
                            </div>

                            <div class="min-w-0">
                              <div class="text-sm font-semibold text-[#2A2C2B] truncate">{{ v.name }}</div>
                              <span
                                class="inline-flex items-center mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold"
                                [class]="v.is_active ? 'bg-[#ECFDF5] text-[#1F6F54]' : 'bg-[#FEF3C7] text-[#92400E]'"
                              >
                                {{ v.is_active ? 'Activa' : 'Inactiva' }}
                              </span>
                            </div>
                          </div>

                          <div class="flex items-center gap-1 shrink-0">
                            <div class="text-right font-ledger text-sm font-bold text-[#2A2C2B] mr-0.5">
                              {{ v.latest_price | copCurrency }}
                            </div>

                            <!-- 3-dot Menu -->
                            <div class="relative">
                              <button
                                type="button"
                                (click)="toggleMenu(v.id, $event)"
                                [attr.aria-expanded]="openMenuId() === v.id"
                                aria-haspopup="menu"
                                [attr.aria-label]="'Acciones para ' + v.name"
                                class="h-8 w-7 rounded-lg text-[#596261] hover:bg-[#F3EFE2] inline-flex items-center justify-center cursor-pointer"
                              >
                                <svg class="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                                  <circle cx="12" cy="5" r="2" />
                                  <circle cx="12" cy="12" r="2" />
                                  <circle cx="12" cy="19" r="2" />
                                </svg>
                              </button>

                              @if (openMenuId() === v.id) {
                                <div
                                  role="menu"
                                  (click)="$event.stopPropagation()"
                                  class="absolute right-0 mt-1 w-48 rounded-xl border border-[#BDC3C7] bg-white shadow-lg py-1 z-30 text-xs font-medium text-[#2A2C2B]"
                                >
                                  <button
                                    role="menuitem"
                                    type="button"
                                    (click)="startEdit(v)"
                                    class="w-full text-left px-3.5 py-2.5 hover:bg-[#F3EFE2] cursor-pointer"
                                  >
                                    Editar verdura
                                  </button>
                                  <button
                                    role="menuitem"
                                    type="button"
                                    (click)="toggle(v)"
                                    class="w-full text-left px-3.5 py-2.5 hover:bg-[#F3EFE2] cursor-pointer"
                                  >
                                    {{ v.is_active ? 'Desactivar verdura' : 'Activar verdura' }}
                                  </button>
                                </div>
                              }
                            </div>

                            <!-- Expand Chevron -->
                            <button
                              type="button"
                              (click)="$event.stopPropagation(); toggleCard(v.id)"
                              [attr.aria-expanded]="isExpanded(v.id)"
                              [attr.aria-label]="'Ver detalle de ' + v.name"
                              class="h-8 w-7 rounded-lg text-[#596261] hover:bg-[#F3EFE2] inline-flex items-center justify-center cursor-pointer"
                            >
                              <svg
                                class="h-4 w-4 transition-transform duration-150"
                                [class.rotate-180]="isExpanded(v.id)"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                stroke-width="2"
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                aria-hidden="true"
                              >
                                <path d="m6 9 6 6 6-6" />
                              </svg>
                            </button>
                          </div>
                        </div>

                        @if (isExpanded(v.id)) {
                          <div class="border-t border-[#BDC3C7]/70 bg-[#FAF9F5] rounded-b-xl px-3.5 py-2.5 grid grid-cols-2 gap-2.5 text-xs">
                            <div>
                              <div class="text-[11px] text-[#596261]">Unidad fija</div>
                              <div class="font-ledger font-bold text-[#2A2C2B] mt-0.5">{{ v.unit }}</div>
                            </div>
                            <div>
                              <div class="text-[11px] text-[#596261]">Categoría</div>
                              <div class="font-medium text-[#2A2C2B] mt-0.5">{{ v.category ?? 'Sin categoría' }}</div>
                            </div>
                            <div>
                              <div class="text-[11px] text-[#596261]">Último precio</div>
                              <div class="font-ledger font-bold text-[#2A2C2B] mt-0.5">{{ v.latest_price | copCurrency }}</div>
                            </div>
                            <div>
                              <div class="text-[11px] text-[#596261]">Estado</div>
                              <div class="font-medium text-[#2A2C2B] mt-0.5">
                                {{ v.is_active ? 'Activa en pedidos' : 'Inactiva (oculta en pedidos)' }}
                              </div>
                            </div>
                          </div>
                        }
                      </article>
                    }
                  </div>
                </div>
              }
            }
          </div>
        </section>

        <!-- Side Create / Edit Panel -->
        <aside #formPanel class="lg:col-span-4 bg-white border border-[#BDC3C7] rounded-xl p-4 space-y-3 overflow-y-auto">
          <div>
            <h2 class="text-base font-bold text-[#2A2C2B]">
              {{ editingId() ? 'Editar verdura' : 'Nueva verdura' }}
            </h2>
            <p class="text-xs text-[#596261]">La unidad define cómo se grafica su precio semanal.</p>
          </div>

          <form [formGroup]="form" (ngSubmit)="save()" class="space-y-3.5">
            <div>
              <label for="veg-name" class="block text-xs font-semibold text-[#2A2C2B] mb-1">Nombre</label>
              <input
                id="veg-name"
                type="text"
                formControlName="name"
                placeholder="Ej. Pimentón rojo"
                class="w-full h-10 px-3 rounded-lg border border-[#374140] text-sm"
              />
            </div>

            <div>
              <label for="veg-unit" class="block text-xs font-semibold text-[#2A2C2B] mb-1">Unidad estándar fija</label>
              <select
                id="veg-unit"
                formControlName="unit"
                class="w-full h-10 px-3 rounded-lg border border-[#374140] text-sm bg-white"
              >
                @for (u of units; track u) {
                  <option [value]="u">{{ u }}</option>
                }
              </select>
            </div>

            <div>
              <label for="veg-cat" class="block text-xs font-semibold text-[#2A2C2B] mb-1">Categoría (opcional)</label>
              <input
                id="veg-cat"
                type="text"
                formControlName="category"
                placeholder="Frutos, Hojas, Tubérculos..."
                class="w-full h-10 px-3 rounded-lg border border-[#374140] text-sm"
              />
            </div>

            <div class="flex gap-2 pt-1">
              <button
                type="submit"
                [disabled]="saving() || form.invalid"
                class="flex-1 h-10 rounded-lg bg-[#3D190F] hover:bg-[#2C120B] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
              >
                {{ saving() ? 'Guardando…' : editingId() ? 'Guardar cambios' : 'Guardar verdura' }}
              </button>
              @if (editingId()) {
                <button
                  type="button"
                  (click)="startCreate(false)"
                  class="h-10 px-3 rounded-lg border border-[#374140] text-xs font-medium cursor-pointer"
                >
                  Cancelar
                </button>
              }
            </div>
          </form>
        </aside>
      </div>
    </div>
  `,
})
export class VegetablesComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly fb = inject(FormBuilder);
  private readonly formPanel = viewChild<ElementRef<HTMLElement>>('formPanel');

  protected readonly units = ['kg', 'lb', 'unidad', 'atado', 'bolsa', 'bulto', 'caneca', 'caja', 'bandeja'];
  protected readonly items = signal<Vegetable[]>([]);
  protected readonly loading = signal(true);
  protected readonly skeletonEight = [1, 2, 3, 4, 5, 6, 7, 8];
  protected readonly skeletonFour = [1, 2, 3, 4];
  protected readonly search = signal('');
  protected readonly statusFilter = signal<'all' | 'active' | 'inactive'>('all');
  protected readonly expandedIds = signal<Set<number>>(new Set());
  protected readonly openMenuId = signal<number | null>(null);
  protected readonly editingId = signal<number | null>(null);
  protected readonly saving = signal(false);
  protected readonly message = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(120)]],
    unit: ['kg', [Validators.required]],
    category: [''],
  });

  protected readonly activeCount = computed(() => this.items().filter((v) => v.is_active).length);
  protected readonly inactiveCount = computed(() => this.items().filter((v) => !v.is_active).length);

  protected readonly filtered = computed(() => {
    const term = this.search().trim().toLowerCase();
    const st = this.statusFilter();
    return this.items().filter((v) => {
      if (st === 'active' && !v.is_active) return false;
      if (st === 'inactive' && v.is_active) return false;
      if (!term) return true;
      return (
        v.name.toLowerCase().includes(term) ||
        (v.category ?? '').toLowerCase().includes(term) ||
        v.unit.toLowerCase().includes(term)
      );
    });
  });

  protected readonly groupedFiltered = computed<VegetableCategoryGroup[]>(() => {
    const groups = new Map<string, Vegetable[]>();
    for (const v of this.filtered()) {
      const cat = v.category?.trim() || 'Otros';
      const existing = groups.get(cat);
      if (existing) {
        existing.push(v);
      } else {
        groups.set(cat, [v]);
      }
    }
    return Array.from(groups.entries()).map(([category, items]) => ({ category, items }));
  });

  @HostListener('document:click')
  onDocumentClick(): void {
    if (this.openMenuId() !== null) {
      this.openMenuId.set(null);
    }
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    this.openMenuId.set(null);
  }

  async ngOnInit(): Promise<void> {
    this.loading.set(true);
    try {
      await this.reload();
    } catch {
      this.error.set('No fue posible cargar el catálogo de verduras.');
    } finally {
      this.loading.set(false);
    }
  }

  private async reload(): Promise<void> {
    this.items.set(await this.api.getVegetables());
  }

  protected resetFilters(): void {
    this.search.set('');
    this.statusFilter.set('all');
  }

  protected toggleCard(id: number): void {
    this.closeMenus();
    this.expandedIds.update((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }

  protected isExpanded(id: number): boolean {
    return this.expandedIds().has(id);
  }

  protected toggleMenu(id: number, event?: Event): void {
    event?.stopPropagation();
    this.openMenuId.update((cur) => (cur === id ? null : id));
  }

  protected closeMenus(): void {
    this.openMenuId.set(null);
  }

  private scrollToForm(): void {
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      this.formPanel()?.nativeElement.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    }
  }

  protected startCreate(scroll = false): void {
    this.closeMenus();
    this.editingId.set(null);
    this.form.reset({ name: '', unit: 'kg', category: '' });
    if (scroll) {
      this.scrollToForm();
    }
  }

  protected startEdit(v: Vegetable): void {
    this.closeMenus();
    this.editingId.set(v.id);
    this.form.setValue({ name: v.name, unit: v.unit, category: v.category ?? '' });
    this.scrollToForm();
  }

  async save(): Promise<void> {
    if (this.form.invalid || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    this.message.set(null);
    try {
      const val = this.form.getRawValue();
      const id = this.editingId();
      if (id) {
        await this.api.updateVegetable(id, { ...val, category: val.category || null });
        this.message.set('Verdura actualizada.');
      } else {
        await this.api.createVegetable({ ...val, category: val.category || null });
        this.message.set('Verdura creada correctamente.');
      }
      await this.reload();
      this.startCreate(false);
    } catch (err: unknown) {
      this.error.set(
        err instanceof HttpErrorResponse
          ? (err.error?.message ?? 'No fue posible guardar la verdura.')
          : 'Error de conexión.',
      );
    } finally {
      this.saving.set(false);
    }
  }

  async toggle(v: Vegetable): Promise<void> {
    this.closeMenus();
    try {
      await this.api.toggleVegetable(v.id);
      await this.reload();
    } catch {
      this.error.set('No se pudo cambiar el estado de la verdura.');
    }
  }
}
