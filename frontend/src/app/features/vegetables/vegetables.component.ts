import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Vegetable } from '../../core/models/domain.models';
import { CopCurrencyPipe } from '../../core/pipes/cop-currency.pipe';
import { ApiService } from '../../core/services/api.service';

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
          (click)="startCreate()"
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
          <div class="shrink-0 flex flex-wrap gap-2.5">
            <input
              type="search"
              [ngModel]="search()"
              (ngModelChange)="search.set($event)"
              placeholder="Buscar verdura..."
              class="flex-1 min-w-[180px] h-9 px-3 rounded-lg border border-[#374140] text-sm"
            />
            <select
              [ngModel]="statusFilter()"
              (ngModelChange)="statusFilter.set($event)"
              aria-label="Filtrar por estado"
              class="h-9 px-3 rounded-lg border border-[#374140] text-sm bg-white"
            >
              <option value="all">Estado: Todas</option>
              <option value="active">Solo activas</option>
              <option value="inactive">Solo inactivas</option>
            </select>
          </div>

          <div class="flex-1 min-h-0 overflow-auto rounded-lg border border-[#BDC3C7]/60">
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
                  }
                }
              </tbody>
            </table>
          </div>
        </section>

        <!-- Side Create / Edit Panel -->
        <aside class="lg:col-span-4 bg-white border border-[#BDC3C7] rounded-xl p-4 space-y-3 overflow-y-auto">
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
                  (click)="startCreate()"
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

  protected readonly units = ['kg', 'lb', 'unidad', 'atado', 'bolsa', 'bulto', 'caneca', 'caja', 'bandeja'];
  protected readonly items = signal<Vegetable[]>([]);
  protected readonly loading = signal(true);
  protected readonly skeletonEight = [1, 2, 3, 4, 5, 6, 7, 8];
  protected readonly search = signal('');
  protected readonly statusFilter = signal<'all' | 'active' | 'inactive'>('all');
  protected readonly editingId = signal<number | null>(null);
  protected readonly saving = signal(false);
  protected readonly message = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required, Validators.maxLength(120)]],
    unit: ['kg', [Validators.required]],
    category: [''],
  });

  protected readonly filtered = computed(() => {
    const term = this.search().trim().toLowerCase();
    const st = this.statusFilter();
    return this.items().filter((v) => {
      if (st === 'active' && !v.is_active) return false;
      if (st === 'inactive' && v.is_active) return false;
      if (!term) return true;
      return v.name.toLowerCase().includes(term) || (v.category ?? '').toLowerCase().includes(term);
    });
  });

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

  protected startCreate(): void {
    this.editingId.set(null);
    this.form.reset({ name: '', unit: 'kg', category: '' });
  }

  protected startEdit(v: Vegetable): void {
    this.editingId.set(v.id);
    this.form.setValue({ name: v.name, unit: v.unit, category: v.category ?? '' });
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
      this.startCreate();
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
    try {
      await this.api.toggleVegetable(v.id);
      await this.reload();
    } catch {
      this.error.set('No se pudo cambiar el estado de la verdura.');
    }
  }
}
