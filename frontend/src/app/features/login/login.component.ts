import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { PwaInstallService } from '../../core/services/pwa-install.service';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule],
  template: `
    <div class="min-h-dvh bg-[#FAF9F5] flex items-center justify-center p-4">
      <div class="w-full max-w-[400px] bg-white border border-[#BDC3C7] rounded-xl p-6">
        <div class="flex flex-col items-center text-center mb-4">
          <img
            src="assets/brand/logo-light.png"
            alt="FreshCost"
            class="h-24 w-auto object-contain mb-2"
          />
          <p class="text-xs text-[#596261]">Control semanal de costos de insumos</p>
        </div>

        <form [formGroup]="form" (ngSubmit)="submit()" class="space-y-3" novalidate>
          <div>
            <label for="email" class="block text-xs font-semibold text-[#2A2C2B] mb-1.5">
              Usuario
            </label>
            <input
              id="email"
              type="text"
              formControlName="email"
              autocomplete="username"
              placeholder="admin"
              class="w-full h-10 px-3 rounded-lg border border-[#374140] bg-white text-sm text-[#2A2C2B] focus:outline-none focus:ring-2 focus:ring-[#3D190F]"
            />
          </div>

          <div>
            <label for="password" class="block text-xs font-semibold text-[#2A2C2B] mb-1.5">
              Contraseña
            </label>
            <input
              id="password"
              type="password"
              formControlName="password"
              autocomplete="current-password"
              placeholder="••••••••••••"
              class="w-full h-10 px-3 rounded-lg border border-[#374140] bg-white text-sm text-[#2A2C2B] font-ledger focus:outline-none focus:ring-2 focus:ring-[#3D190F]"
            />
          </div>

          @if (error()) {
            <div
              role="alert"
              class="rounded-lg bg-[#FEE2E2] px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]"
            >
              ▲ {{ error() }}
            </div>
          }

          @if (auth.coldStartNotice()) {
            <div class="rounded-lg bg-[#F3EFE2] px-3.5 py-2.5 text-xs text-[#374140]">
              Conectando con el servidor… si estuvo en reposo puede tardar unos segundos.
            </div>
          }

          <button
            type="submit"
            [disabled]="submitting() || form.invalid"
            class="w-full h-10 rounded-lg bg-[#3D190F] hover:bg-[#2C120B] disabled:opacity-50 text-white text-sm font-semibold transition cursor-pointer"
          >
            {{ submitting() ? 'Ingresando…' : 'Iniciar sesión' }}
          </button>
        </form>

        <div class="mt-4 rounded-lg bg-[#F3EFE2] px-3 py-2 text-center text-xs font-medium text-[#374140]">
          Demo público · Admin: <span class="font-ledger font-bold">admin</span> · Operador: <span class="font-ledger font-bold">operador</span> · Clave: <span class="font-ledger font-bold">demo1234</span>
        </div>

        @if (!pwa.isStandalone() && (pwa.canInstallPrompt() || pwa.showIosHint())) {
          <div class="md:hidden mt-3 pt-3 border-t border-[#BDC3C7]">
            @if (pwa.canInstallPrompt()) {
              <button
                type="button"
                (click)="pwa.promptInstall()"
                class="w-full h-9 rounded-lg bg-white border border-[#374140] text-xs font-semibold text-[#3D190F] hover:bg-[#F3EFE2] transition cursor-pointer"
              >
                + Instalar como aplicación en este celular
              </button>
            } @else if (pwa.showIosHint()) {
              <div class="rounded-lg bg-[#FAF9F5] border border-[#BDC3C7] px-3 py-2 text-[11px] text-[#374140] flex items-center justify-between gap-2">
                <span>Para instalar en iPhone: toca <strong>Compartir</strong> y <strong>Añadir a pantalla de inicio</strong>.</span>
                <button
                  type="button"
                  (click)="pwa.dismissIosHint()"
                  class="shrink-0 font-bold text-[#3D190F] px-1.5 cursor-pointer"
                  aria-label="Cerrar sugerencia"
                >
                  ✕
                </button>
              </div>
            }
          </div>
        }
      </div>
    </div>
  `,
})
export class LoginComponent {
  protected readonly auth = inject(AuthService);
  protected readonly pwa = inject(PwaInstallService);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);

  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);

  protected readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required]],
    password: ['', [Validators.required]],
  });

  async submit(): Promise<void> {
    if (this.form.invalid || this.submitting()) return;
    this.submitting.set(true);
    this.error.set(null);

    try {
      const { email, password } = this.form.getRawValue();
      const user = await this.auth.login(email.trim(), password);
      await this.router.navigate([user.role === 'admin' ? '/dashboard' : '/entregas']);
    } catch (err: unknown) {
      if (err instanceof HttpErrorResponse) {
        this.error.set(err.error?.message ?? 'No fue posible iniciar sesión. Revisa tus credenciales.');
      } else {
        this.error.set('Error de conexión con el servidor.');
      }
    } finally {
      this.submitting.set(false);
    }
  }
}
