import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { PwaInstallService } from './core/services/pwa-install.service';
import { AuthService } from './core/services/auth.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: `
    @if (showSplash()) {
      <div
        class="no-print fixed inset-0 z-50 bg-[#FAF9F5] flex flex-col items-center justify-center p-6 text-center select-none"
        role="status"
        aria-live="polite"
        aria-label="Iniciando FreshCost"
      >
        <img
          src="assets/brand/logo-light.png"
          alt="FreshCost"
          class="h-28 w-auto object-contain mb-3.5"
        />
        <div class="text-base font-bold text-[#3D190F] tracking-tight">FreshCost · Control de Insumos</div>
        <div class="text-xs text-[#596261] mt-1">Control semanal de costos de insumos</div>

        <div class="w-44 h-1.5 rounded-full bg-[#D9CB9E] overflow-hidden mt-5">
          <div class="freshcost-loader-bar"></div>
        </div>

        <p class="text-[11px] font-medium text-[#374140] mt-3 min-h-[16px]">
          {{ auth.coldStartNotice() ? 'Despertando el servidor… puede tardar unos segundos.' : 'Verificando sesión…' }}
        </p>
      </div>
    }

    <router-outlet />
  `,
})
export class App implements OnInit {
  protected readonly auth = inject(AuthService);
  private readonly _pwa = inject(PwaInstallService);

  protected readonly minHoldDone = signal(false);
  protected readonly showSplash = computed(() => !this.auth.initialized() || !this.minHoldDone());

  ngOnInit(): void {
    void this.auth.init();
    setTimeout(() => this.minHoldDone.set(true), 450);
  }
}
