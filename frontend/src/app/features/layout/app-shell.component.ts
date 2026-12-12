import { Component, inject, OnInit, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { BillingCycleSummary } from '../../core/models/domain.models';
import { QzTrayService } from '../../core/printing/qz-tray.service';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { PwaInstallService } from '../../core/services/pwa-install.service';
import { PrinterConfigModalComponent } from '../printing/printer-config-modal.component';

@Component({
  selector: 'app-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, PrinterConfigModalComponent],
  template: `
    <div class="min-h-dvh md:h-dvh md:overflow-hidden flex flex-col md:flex-row bg-[#FAF9F5] print-shell">
      <!-- Unified 224px Desktop Sidebar (Admin + Operator on Business PC) -->
      <aside
        class="no-print w-56 shrink-0 bg-white border-r border-[#BDC3C7] md:h-full md:overflow-hidden flex-col justify-between p-3"
        [class]="auth.isAdmin() ? 'hidden md:flex' : 'flex'"
      >
        <div class="flex flex-col min-h-0 flex-1 space-y-2.5">
          <div class="flex flex-col items-center pt-0.5 pb-1 shrink-0">
            <img
              src="assets/brand/logo-light.png"
              alt="FreshCost"
              class="h-14 w-auto object-contain mb-0.5"
            />
            <span class="text-[10px] font-medium text-[#596261]">Control de Costos</span>
          </div>

          @if (loadingCycle()) {
            <div class="shrink-0 rounded-lg bg-[#F3EFE2]/70 px-2.5 py-2 space-y-1.5" aria-busy="true">
              <div class="freshcost-skeleton h-2.5 w-24 rounded"></div>
              <div class="freshcost-skeleton h-3.5 w-36 rounded"></div>
              <div class="freshcost-skeleton h-2.5 w-28 rounded"></div>
            </div>
          } @else if (currentCycle(); as cycle) {
            <div class="shrink-0 rounded-lg bg-[#F3EFE2] px-2.5 py-1.5 space-y-0.5">
              <div class="text-[10px] font-semibold uppercase tracking-wide text-[#596261]">
                Ciclo activo (Mié–Dom)
              </div>
              <div class="text-[11px] font-bold text-[#2A2C2B] font-ledger">
                {{ cycle.starts_on }} – {{ cycle.ends_on }}
              </div>
              <div class="text-[10px] font-medium text-[#3D190F]">
                {{ auth.isAdmin() ? 'Pago Dom: ' + cycle.payment_due_on : 'Cierre Dom: ' + cycle.ends_on }}
              </div>
            </div>
          }

          <nav class="flex-1 min-h-0 overflow-y-auto space-y-0.5 py-1" aria-label="Navegación principal">
            @if (auth.isAdmin()) {
              <a
                routerLink="/dashboard"
                routerLinkActive="bg-[#D9CB9E] text-[#3D190F] font-bold"
                class="block px-3 py-1.5 rounded-lg text-[13px] font-medium text-[#374140] hover:bg-[#F3EFE2] transition"
              >
                Dashboard
              </a>
            }

            <a
              routerLink="/entregas"
              routerLinkActive="bg-[#D9CB9E] text-[#3D190F] font-bold"
              class="block px-3 py-1.5 rounded-lg text-[13px] font-medium text-[#374140] hover:bg-[#F3EFE2] transition"
            >
              Entregas diarias
            </a>

            @if (auth.isAdmin()) {
              <a
                routerLink="/precios"
                routerLinkActive="bg-[#D9CB9E] text-[#3D190F] font-bold"
                class="block px-3 py-1.5 rounded-lg text-[13px] font-medium text-[#374140] hover:bg-[#F3EFE2] transition"
              >
                Tarifa semanal
              </a>
              <a
                routerLink="/conciliacion"
                routerLinkActive="bg-[#D9CB9E] text-[#3D190F] font-bold"
                class="block px-3 py-1.5 rounded-lg text-[13px] font-medium text-[#374140] hover:bg-[#F3EFE2] transition"
              >
                Conciliación domingo
              </a>
              <a
                routerLink="/verduras"
                routerLinkActive="bg-[#D9CB9E] text-[#3D190F] font-bold"
                class="block px-3 py-1.5 rounded-lg text-[13px] font-medium text-[#374140] hover:bg-[#F3EFE2] transition"
              >
                Catálogo verduras
              </a>
              <a
                routerLink="/usuarios"
                routerLinkActive="bg-[#D9CB9E] text-[#3D190F] font-bold"
                class="block px-3 py-1.5 rounded-lg text-[13px] font-medium text-[#374140] hover:bg-[#F3EFE2] transition"
              >
                Usuarios
              </a>
            }
          </nav>
        </div>

        <div class="shrink-0 space-y-2 pt-2 border-t border-[#BDC3C7]">
          <div class="rounded-lg bg-[#F3EFE2] border border-[#BDC3C7] p-2 space-y-1">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[10px] font-semibold uppercase tracking-wide text-[#596261]">
                Impresora 80mm
              </span>
              <span
                class="inline-block h-2 w-2 rounded-full"
                [class]="qz.config().printerName ? 'bg-[#1F6F54]' : 'bg-[#D9CB9E]'"
              ></span>
            </div>
            <div class="text-[11px] font-bold text-[#2A2C2B] truncate font-ledger">
              {{ qz.config().printerName ?? 'Sin configurar' }}
            </div>
            <button
              type="button"
              (click)="qz.openConfigModal()"
              class="w-full h-7 rounded-md bg-white border border-[#374140] text-[11px] font-semibold text-[#3D190F] hover:bg-[#D9CB9E]/40 transition cursor-pointer"
            >
              {{ qz.config().printerName ? 'Cambiar / Probar' : 'Configurar impresora' }}
            </button>
          </div>

          <div class="rounded-lg bg-[#FAF9F5] border border-[#BDC3C7] p-2 flex items-center justify-between gap-2">
            <div class="min-w-0">
              <div class="text-xs font-bold text-[#2A2C2B] truncate">{{ auth.user()?.name }}</div>
              <div class="text-[10px] text-[#596261] truncate">
                {{ auth.isAdmin() ? 'Administrador' : 'Cocina · Operador' }}
              </div>
            </div>
            <button
              type="button"
              (click)="logout()"
              class="shrink-0 px-2.5 h-7 rounded-md bg-white border border-[#374140] text-[11px] font-medium text-[#2A2C2B] hover:bg-[#F3EFE2] transition cursor-pointer"
            >
              Salir
            </button>
          </div>
        </div>
      </aside>

      <!-- Mobile Header (EXCLUSIVELY for Admin role) -->
      @if (auth.isAdmin()) {
        <header class="no-print md:hidden sticky top-0 z-20 bg-white border-b border-[#BDC3C7] px-4 py-3 flex items-center justify-between">
          <div class="flex items-center gap-2.5">
            <img
              src="assets/brand/logo-dark.png"
              alt="FreshCost"
              class="h-9 w-9 rounded-lg object-cover"
            />
            <div>
              <div class="text-[10px] font-semibold text-[#3D190F]">FreshCost · Admin</div>
              <div class="text-sm font-bold text-[#2A2C2B]">Control de Costos</div>
            </div>
          </div>
          <div class="flex items-center gap-2">
            @if (pwa.canInstallPrompt() && !pwa.isStandalone()) {
              <button
                type="button"
                (click)="pwa.promptInstall()"
                class="px-2.5 py-1.5 rounded-md bg-[#3D190F] text-white text-xs font-semibold cursor-pointer"
              >
                Instalar
              </button>
            }
            <a
              routerLink="/verduras"
              class="px-2.5 py-1.5 rounded-md bg-[#F3EFE2] text-xs font-semibold text-[#3D190F]"
            >
              Catálogo
            </a>
            <button
              type="button"
              (click)="logout()"
              class="px-2.5 py-1.5 rounded-md border border-[#374140] text-xs font-medium text-[#2A2C2B]"
            >
              Salir
            </button>
          </div>
        </header>
      }

      <!-- Main Workspace -->
      <main
        class="freshcost-main flex-1 min-w-0 md:h-full md:flex md:flex-col md:overflow-y-auto p-3.5 md:p-4 print-scroll"
        [class.pb-20]="auth.isAdmin()"
        [class.md:pb-4]="auth.isAdmin()"
      >
        <router-outlet />
      </main>

      <!-- Mobile Bottom Navigation (EXCLUSIVELY for Admin role · 4 consistent nouns) -->
      @if (auth.isAdmin()) {
        <nav
          aria-label="Navegación móvil"
          class="no-print md:hidden fixed bottom-0 inset-x-0 z-20 bg-white border-t border-[#BDC3C7] grid grid-cols-4 min-h-16 pb-[env(safe-area-inset-bottom)]"
        >
          <a
            routerLink="/dashboard"
            routerLinkActive="text-[#3D190F] font-bold"
            class="flex flex-col items-center justify-center gap-1 py-1.5 text-[11px] font-medium text-[#596261]"
          >
            <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="3" y="12" width="4" height="9" rx="1" />
              <rect x="10" y="7" width="4" height="14" rx="1" />
              <rect x="17" y="3" width="4" height="18" rx="1" />
            </svg>
            <span>Resumen</span>
          </a>
          <a
            routerLink="/precios"
            routerLinkActive="text-[#3D190F] font-bold"
            class="flex flex-col items-center justify-center gap-1 py-1.5 text-[11px] font-medium text-[#596261]"
          >
            <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 2v20" />
              <path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6" />
            </svg>
            <span>Precios</span>
          </a>
          <a
            routerLink="/conciliacion"
            routerLinkActive="text-[#3D190F] font-bold"
            class="flex flex-col items-center justify-center gap-1 py-1.5 text-[11px] font-medium text-[#596261]"
          >
            <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M9 11l3 3L22 4" />
              <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
            </svg>
            <span>Conciliación</span>
          </a>
          <a
            routerLink="/entregas"
            routerLinkActive="text-[#3D190F] font-bold"
            class="flex flex-col items-center justify-center gap-1 py-1.5 text-[11px] font-medium text-[#596261]"
          >
            <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
              <path d="m3.3 7 8.7 5 8.7-5" />
              <path d="M12 22V12" />
            </svg>
            <span>Entregas</span>
          </a>
        </nav>
      }
      <!-- Modal de configuración de impresora térmica 3nStar RPT004 -->
      <app-printer-config-modal />
    </div>
  `,
})
export class AppShellComponent implements OnInit {
  protected readonly auth = inject(AuthService);
  protected readonly qz = inject(QzTrayService);
  protected readonly pwa = inject(PwaInstallService);
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);

  protected readonly currentCycle = signal<BillingCycleSummary | null>(null);
  protected readonly loadingCycle = signal(true);

  async ngOnInit(): Promise<void> {
    try {
      this.currentCycle.set(await this.api.getCurrentCycle());
    } catch {
      // Silencio si falla carga secundaria
    } finally {
      this.loadingCycle.set(false);
    }
  }

  async logout(): Promise<void> {
    await this.auth.logout();
    await this.router.navigate(['/login']);
  }
}
