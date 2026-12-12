import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthUser, UserRole } from '../../core/models/domain.models';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-users',
  imports: [ReactiveFormsModule],
  template: `
    <div class="max-w-7xl mx-auto flex flex-col gap-3 md:h-full">
      <div class="shrink-0 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 class="text-xl font-bold text-[#2A2C2B]">Gestión de Usuarios y Permisos</h1>
          <p class="text-xs text-[#374140]">
            Acceso privado con 2 roles: Administrador (PC + móvil) y Operador (solo cantidades en PC).
          </p>
        </div>
        <button
          type="button"
          (click)="startCreate()"
          class="h-9 px-4 rounded-lg bg-[#3D190F] hover:bg-[#2C120B] text-white text-xs sm:text-sm font-semibold cursor-pointer"
        >
          + Nuevo usuario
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
          <div class="flex-1 min-h-0 overflow-auto rounded-lg border border-[#BDC3C7]/60">
            <table class="w-full text-left border-collapse">
              <thead class="sticky top-0 z-10">
                <tr class="bg-[#F3EFE2] text-[11px] font-bold uppercase tracking-wide text-[#596261]">
                  <th class="py-2 px-3">Nombre</th>
                  <th class="py-2 px-3">Usuario</th>
                  <th class="py-2 px-3">Rol</th>
                  <th class="py-2 px-3">Estado</th>
                  <th class="py-2 px-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-[#BDC3C7]">
                @if (loading()) {
                  @for (_ of skeletonFour; track $index) {
                    <tr aria-busy="true">
                      <td class="py-2 px-3"><div class="freshcost-skeleton h-4 w-36 rounded"></div></td>
                      <td class="py-2 px-3"><div class="freshcost-skeleton h-3.5 w-20 rounded"></div></td>
                      <td class="py-2 px-3"><div class="freshcost-skeleton h-5 w-16 rounded"></div></td>
                      <td class="py-2 px-3"><div class="freshcost-skeleton h-5 w-16 rounded"></div></td>
                      <td class="py-2 px-3"><div class="freshcost-skeleton h-3.5 w-24 rounded ml-auto"></div></td>
                    </tr>
                  }
                } @else {
                  @for (u of users(); track u.id) {
                    <tr>
                      <td class="py-1.5 px-3 text-sm font-medium text-[#2A2C2B]">{{ u.name }}</td>
                      <td class="py-1.5 px-3 text-xs text-[#374140]">{{ u.email }}</td>
                      <td class="py-1.5 px-3">
                        <span
                          class="px-2 py-0.5 rounded text-[11px] font-bold font-ledger uppercase"
                          [class]="u.role === 'admin' ? 'bg-[#D9CB9E] text-[#3D190F]' : 'bg-[#FEF3C7] text-[#92400E]'"
                        >
                          {{ u.role === 'admin' ? 'Admin' : 'Operador' }}
                        </span>
                      </td>
                      <td class="py-1.5 px-3">
                        <span
                          class="px-2 py-0.5 rounded text-[11px] font-bold font-ledger"
                          [class]="u.is_active ? 'bg-[#ECFDF5] text-[#1F6F54]' : 'bg-[#FEE2E2] text-[#B91C1C]'"
                        >
                          {{ u.is_active ? 'ACTIVO' : 'INACTIVO' }}
                        </span>
                      </td>
                      <td class="py-1.5 px-3 text-right space-x-3 whitespace-nowrap">
                        <button
                          type="button"
                          (click)="startEdit(u)"
                          class="text-xs font-semibold text-[#3D190F] hover:underline cursor-pointer"
                        >
                          Editar
                        </button>
                        @if (u.id !== auth.user()?.id) {
                          <button
                            type="button"
                            (click)="toggle(u)"
                            class="text-xs font-semibold text-[#374140] hover:underline cursor-pointer"
                          >
                            {{ u.is_active ? 'Desactivar' : 'Activar' }}
                          </button>
                        }
                      </td>
                    </tr>
                  }
                }
              </tbody>
            </table>
          </div>

          <div class="shrink-0 rounded-lg bg-[#F3EFE2] p-3 space-y-1 text-xs text-[#2A2C2B]">
            <div class="font-bold text-[#3D190F]">Resumen de permisos por rol</div>
            <p>• <strong>Administrador:</strong> Dashboard, Tarifas semanales, Entregas con ajuste de precio, Conciliación dominical, Catálogo y Usuarios (PC + Móvil).</p>
            <p>• <strong>Operador:</strong> Registro y edición de entregas diarias (selección de verduras recibidas, cantidades y precio unitario); sin acceso a Dashboard, Tarifas globales, Conciliación, Catálogo ni Usuarios.</p>
          </div>
        </section>

        <aside class="lg:col-span-4 bg-white border border-[#BDC3C7] rounded-xl p-4 space-y-3 overflow-y-auto">
          <h2 class="text-base font-bold text-[#2A2C2B]">
            {{ editingId() ? 'Editar usuario' : 'Crear usuario' }}
          </h2>

          <form [formGroup]="form" (ngSubmit)="save()" class="space-y-3.5">
            <div>
              <label for="u-name" class="block text-xs font-semibold text-[#2A2C2B] mb-1">Nombre completo</label>
              <input
                id="u-name"
                type="text"
                formControlName="name"
                class="w-full h-10 px-3 rounded-lg border border-[#374140] text-sm"
              />
            </div>

            <div>
              <label for="u-email" class="block text-xs font-semibold text-[#2A2C2B] mb-1">Usuario</label>
              <input
                id="u-email"
                type="text"
                formControlName="email"
                class="w-full h-10 px-3 rounded-lg border border-[#374140] text-sm"
              />
            </div>

            <div>
              <label for="u-role" class="block text-xs font-semibold text-[#2A2C2B] mb-1">Rol asignado</label>
              <select
                id="u-role"
                formControlName="role"
                class="w-full h-10 px-3 rounded-lg border border-[#374140] text-sm bg-white"
              >
                <option value="operator">Operador (Solo cantidades)</option>
                <option value="admin">Administrador (Acceso total)</option>
              </select>
            </div>

            <div>
              <label for="u-pass" class="block text-xs font-semibold text-[#2A2C2B] mb-1">
                {{ editingId() ? 'Nueva contraseña (opcional)' : 'Contraseña inicial (mín. 4 caracteres)' }}
              </label>
              <input
                id="u-pass"
                type="password"
                formControlName="password"
                class="w-full h-10 px-3 rounded-lg border border-[#374140] text-sm font-ledger"
              />
            </div>

            <div class="flex gap-2 pt-1">
              <button
                type="submit"
                [disabled]="saving() || form.invalid"
                class="flex-1 h-10 rounded-lg bg-[#3D190F] hover:bg-[#2C120B] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
              >
                {{ saving() ? 'Guardando…' : editingId() ? 'Guardar cambios' : 'Crear cuenta' }}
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
export class UsersComponent implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(ApiService);
  private readonly fb = inject(FormBuilder);

  protected readonly users = signal<AuthUser[]>([]);
  protected readonly loading = signal(true);
  protected readonly skeletonFour = [1, 2, 3, 4];
  protected readonly editingId = signal<number | null>(null);
  protected readonly saving = signal(false);
  protected readonly message = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    name: ['', [Validators.required]],
    email: ['', [Validators.required]],
    role: ['operator' as UserRole, [Validators.required]],
    password: [''],
  });

  async ngOnInit(): Promise<void> {
    this.loading.set(true);
    try {
      await this.reload();
    } catch {
      this.error.set('No fue posible cargar la lista de usuarios.');
    } finally {
      this.loading.set(false);
    }
  }

  private async reload(): Promise<void> {
    this.users.set(await this.api.getUsers());
  }

  protected startCreate(): void {
    this.editingId.set(null);
    this.form.reset({ name: '', email: '', role: 'operator', password: '' });
  }

  protected startEdit(u: AuthUser): void {
    this.editingId.set(u.id);
    this.form.setValue({ name: u.name, email: u.email, role: u.role, password: '' });
  }

  async save(): Promise<void> {
    if (this.form.invalid || this.saving()) return;
    const val = this.form.getRawValue();
    const id = this.editingId();
    if (!id && val.password.length < 4) {
      this.error.set('La contraseña inicial debe tener al menos 4 caracteres.');
      return;
    }

    this.saving.set(true);
    this.error.set(null);
    this.message.set(null);
    try {
      if (id) {
        await this.api.updateUser(id, {
          name: val.name,
          email: val.email,
          role: val.role,
          ...(val.password ? { password: val.password } : {}),
        });
        this.message.set('Usuario actualizado.');
      } else {
        await this.api.createUser({
          name: val.name,
          email: val.email,
          role: val.role,
          password: val.password,
        });
        this.message.set('Cuenta creada correctamente.');
      }
      await this.reload();
      this.startCreate();
    } catch (err: unknown) {
      this.error.set(
        err instanceof HttpErrorResponse
          ? (err.error?.message ?? 'No fue posible guardar el usuario.')
          : 'Error de conexión.',
      );
    } finally {
      this.saving.set(false);
    }
  }

  async toggle(u: AuthUser): Promise<void> {
    try {
      await this.api.toggleUser(u.id);
      await this.reload();
    } catch (err: unknown) {
      this.error.set(
        err instanceof HttpErrorResponse ? (err.error?.message ?? 'No se pudo cambiar estado.') : 'Error.',
      );
    }
  }
}
