import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, HostListener, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BillingCycleSummary, ReconciliationSummary } from '../../core/models/domain.models';
import { CopCurrencyPipe } from '../../core/pipes/cop-currency.pipe';
import { QuantityPipe } from '../../core/pipes/quantity.pipe';
import { QzTrayService } from '../../core/printing/qz-tray.service';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';

export type ReconciliationFilter = 'all' | 'base' | 'override';

export type ReconciliationVegRow = ReconciliationSummary['by_vegetable'][number];
export type ReconciliationDayGroup = ReconciliationSummary['by_day'][number];
export type ReconciliationOrderRow = ReconciliationDayGroup['orders'][number];

export interface VegetableCategoryGroup {
  category: string;
  subtotal: number;
  items: ReconciliationVegRow[];
}

const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

@Component({
  selector: 'app-reconciliation',
  imports: [FormsModule, CopCurrencyPipe, QuantityPipe],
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

        <div class="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
          <select
            [ngModel]="selectedCycleId()"
            (ngModelChange)="selectCycle(+$event)"
            aria-label="Seleccionar ciclo a conciliar"
            class="flex-1 sm:flex-initial min-w-0 h-9 px-2.5 rounded-lg border border-[#374140] bg-white text-xs sm:text-sm font-medium text-[#2A2C2B]"
          >
            @for (c of cycles(); track c.id) {
              <option [value]="c.id">
                {{ c.starts_on }} – {{ c.ends_on }} · Pago Dom {{ c.payment_due_on }} ({{ c.status }})
              </option>
            }
          </select>

          @if (summary(); as s) {
            <span
              class="shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold font-ledger uppercase"
              [class]="cycleStatusBadgeClass(s.cycle.status)"
            >
              {{ cycleStatusLabel(s.cycle.status) }}
            </span>

            <!-- Desktop Actions -->
            <a
              [href]="'/api/cycles/' + s.cycle.id + '/export.csv'"
              class="hidden md:inline-flex h-9 px-3 rounded-lg bg-white border border-[#374140] text-xs font-semibold text-[#2A2C2B] items-center hover:bg-[#F3EFE2]"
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
              class="hidden md:inline-flex h-9 px-3 rounded-lg bg-white border border-[#374140] text-xs font-semibold text-[#2A2C2B] items-center hover:bg-[#F3EFE2] cursor-pointer"
            >
              PDF / Navegador
            </button>

            <!-- Mobile 3-dot Overflow Menu -->
            <div class="relative md:hidden shrink-0">
              <button
                type="button"
                (click)="toggleMenu('header', $event)"
                [attr.aria-expanded]="openMenuKey() === 'header'"
                aria-haspopup="menu"
                aria-label="Más acciones del ciclo"
                class="h-9 w-9 rounded-lg border border-[#374140] bg-white text-[#2A2C2B] inline-flex items-center justify-center hover:bg-[#F3EFE2] cursor-pointer"
              >
                <svg class="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <circle cx="12" cy="5" r="2" />
                  <circle cx="12" cy="12" r="2" />
                  <circle cx="12" cy="19" r="2" />
                </svg>
              </button>

              @if (openMenuKey() === 'header') {
                <div
                  role="menu"
                  (click)="$event.stopPropagation()"
                  class="absolute right-0 mt-1.5 w-52 rounded-xl border border-[#BDC3C7] bg-white shadow-lg py-1 z-30 text-xs font-medium text-[#2A2C2B]"
                >
                  <a
                    role="menuitem"
                    [href]="'/api/cycles/' + s.cycle.id + '/export.csv'"
                    (click)="closeMenus()"
                    class="flex items-center gap-2 px-3.5 py-2.5 hover:bg-[#F3EFE2]"
                  >
                    Descargar CSV del ciclo
                  </a>
                  <button
                    role="menuitem"
                    type="button"
                    (click)="closeMenus(); printPdf()"
                    class="w-full text-left flex items-center gap-2 px-3.5 py-2.5 hover:bg-[#F3EFE2] cursor-pointer"
                  >
                    Guardar / Imprimir PDF
                  </button>
                  @if (s.cycle.status === 'paid') {
                    <button
                      role="menuitem"
                      type="button"
                      (click)="closeMenus(); reopen()"
                      [disabled]="saving()"
                      class="w-full text-left flex items-center gap-2 px-3.5 py-2.5 text-[#92400E] hover:bg-[#FEF3C7]/60 border-t border-[#BDC3C7]/50 cursor-pointer"
                    >
                      Reabrir ciclo pagado
                    </button>
                  }
                </div>
              }
            </div>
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
              <div class="freshcost-skeleton h-8 w-44 rounded-lg"></div>
              <div class="freshcost-skeleton h-8 w-36 rounded-lg"></div>
            </div>
            <!-- Desktop Skeleton Table -->
            <div class="hidden md:block flex-1 min-h-0 overflow-hidden rounded-lg border border-[#BDC3C7]/60">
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
            <!-- Mobile Skeleton Cards -->
            <div class="md:hidden space-y-2.5">
              <div class="freshcost-skeleton h-9 w-full rounded-lg"></div>
              <div class="flex gap-2">
                <div class="freshcost-skeleton h-7 w-20 rounded-full"></div>
                <div class="freshcost-skeleton h-7 w-24 rounded-full"></div>
                <div class="freshcost-skeleton h-7 w-24 rounded-full"></div>
              </div>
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
                  class="hidden md:inline-flex items-center h-8 px-3 rounded-lg bg-white border border-[#374140] text-xs font-semibold text-[#2A2C2B] hover:bg-[#F3EFE2] cursor-pointer"
                >
                  Reabrir ciclo
                </button>
              }
            </div>
          </div>
        </div>

        <!-- Breakdown Section with Tabs, Search & Filters -->
        <section class="flex-1 min-h-0 bg-white border border-[#BDC3C7] rounded-xl p-3.5 sm:p-4 print-card print-scroll flex flex-col gap-3">
          <div class="no-print shrink-0 flex flex-col gap-2.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap gap-2">
                <button
                  type="button"
                  (click)="activeTab.set('vegetable'); closeMenus()"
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
                  (click)="activeTab.set('day'); closeMenus()"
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
            </div>

            <!-- Search Input + Status Filter Pills -->
            <div class="flex flex-col sm:flex-row sm:items-center gap-2">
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
                  [ngModel]="searchQuery()"
                  (ngModelChange)="searchQuery.set($event)"
                  aria-label="Buscar en conciliación"
                  placeholder="Buscar por verdura, categoría, fecha o nota…"
                  class="w-full h-9 pl-9 pr-8 rounded-lg border border-[#BDC3C7] focus:border-[#374140] bg-[#FAF9F5] text-xs sm:text-sm text-[#2A2C2B] focus:outline-none focus:ring-2 focus:ring-[#3D190F]/20"
                />
                @if (searchQuery().trim()) {
                  <button
                    type="button"
                    (click)="searchQuery.set('')"
                    aria-label="Limpiar búsqueda"
                    class="absolute right-2 top-1/2 -translate-y-1/2 h-6 w-6 rounded-full text-xs text-[#596261] hover:bg-[#F3EFE2] flex items-center justify-center cursor-pointer"
                  >
                    ✕
                  </button>
                }
              </div>

              <div class="flex items-center gap-1.5 overflow-x-auto pb-0.5 shrink-0" role="group" aria-label="Filtrar por tipo de tarifa">
                <button
                  type="button"
                  (click)="priceFilter.set('all')"
                  class="shrink-0 h-8 px-3 rounded-full text-xs font-semibold transition cursor-pointer"
                  [class]="
                    priceFilter() === 'all'
                      ? 'bg-[#3D190F] text-white'
                      : 'bg-white border border-[#BDC3C7] text-[#374140] hover:bg-[#F3EFE2]'
                  "
                >
                  Todas ({{ s.by_vegetable.length }})
                </button>
                <button
                  type="button"
                  (click)="priceFilter.set('base')"
                  class="shrink-0 h-8 px-3 rounded-full text-xs font-semibold transition cursor-pointer"
                  [class]="
                    priceFilter() === 'base'
                      ? 'bg-[#1F6F54] text-white'
                      : 'bg-white border border-[#BDC3C7] text-[#374140] hover:bg-[#ECFDF5]'
                  "
                >
                  Tarifa base ({{ basePriceCount() }})
                </button>
                <button
                  type="button"
                  (click)="priceFilter.set('override')"
                  class="shrink-0 h-8 px-3 rounded-full text-xs font-semibold transition cursor-pointer"
                  [class]="
                    priceFilter() === 'override'
                      ? 'bg-[#92400E] text-white'
                      : 'bg-white border border-[#BDC3C7] text-[#374140] hover:bg-[#FEF3C7]'
                  "
                >
                  Con ajuste ({{ overrideCount() }})
                </button>
              </div>
            </div>
          </div>

          @if (activeTab() === 'vegetable') {
            <!-- Desktop & Print Table -->
            <div class="hidden md:block print:block flex-1 min-h-0 overflow-auto print-scroll rounded-lg border border-[#BDC3C7]/60">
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
                  @if (filteredVegetables().length === 0) {
                    <tr>
                      <td colspan="5" class="py-8 px-3 text-center text-xs text-[#596261]">
                        No hay productos que coincidan con el filtro actual.
                      </td>
                    </tr>
                  } @else {
                    @for (row of filteredVegetables(); track row.vegetable_id) {
                      <tr>
                        <td class="py-1.5 px-3 text-sm font-medium text-[#2A2C2B]">
                          {{ row.name }}
                          @if (row.has_price_override) {
                            <span class="ml-1.5 px-1.5 py-0.5 rounded bg-[#FEF3C7] text-[#92400E] text-[10px] font-bold font-ledger">
                              * AJUSTE DÍA
                            </span>
                          }
                        </td>
                        <td class="py-1.5 px-3 font-ledger text-xs text-[#2A2C2B]">{{ row.total_quantity | quantity }}</td>
                        <td class="py-1.5 px-3 font-ledger text-xs text-[#374140]">{{ row.unit }}</td>
                        <td class="py-1.5 px-3 font-ledger text-xs text-[#374140]">{{ row.weekly_price | copCurrency }}</td>
                        <td class="py-1.5 px-3 text-right font-ledger text-sm font-bold text-[#2A2C2B]">
                          {{ row.subtotal | copCurrency }}
                        </td>
                      </tr>
                    }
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

            <!-- Mobile Grouped Collapsible Cards -->
            <div class="md:hidden no-print space-y-4">
              @if (groupedVegetables().length === 0) {
                <div class="rounded-xl border border-dashed border-[#BDC3C7] bg-[#FAF9F5] p-6 text-center space-y-2">
                  <p class="text-xs font-medium text-[#596261]">
                    No encontramos verduras con esa búsqueda o filtro.
                  </p>
                  @if (searchQuery().trim() || priceFilter() !== 'all') {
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
                @for (group of groupedVegetables(); track group.category) {
                  <div class="space-y-2">
                    <div class="flex items-center justify-between px-0.5 text-xs font-semibold text-[#596261]">
                      <span>{{ group.category }} ({{ group.items.length }})</span>
                      <span class="font-ledger text-[#374140]">{{ group.subtotal | copCurrency }}</span>
                    </div>

                    <div class="space-y-2">
                      @for (row of group.items; track row.vegetable_id) {
                        <article class="rounded-xl border border-[#BDC3C7] bg-white transition">
                          <div
                            (click)="toggleVeg(row.vegetable_id)"
                            class="p-3 flex items-center justify-between gap-2.5 cursor-pointer select-none"
                          >
                            <div class="flex items-center gap-2.5 min-w-0 flex-1">
                              <div
                                class="h-9 w-9 shrink-0 rounded-lg bg-[#F3EFE2] text-[#3D190F] flex items-center justify-center"
                                aria-hidden="true"
                              >
                                <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                  <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
                                  <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
                                </svg>
                              </div>

                              <div class="min-w-0">
                                <div class="text-sm font-semibold text-[#2A2C2B] truncate">{{ row.name }}</div>
                                <span
                                  class="inline-flex items-center mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold"
                                  [class]="
                                    row.has_price_override
                                      ? 'bg-[#FEF3C7] text-[#92400E]'
                                      : 'bg-[#ECFDF5] text-[#1F6F54]'
                                  "
                                >
                                  {{ row.has_price_override ? 'Con ajuste' : 'Tarifa base' }}
                                </span>
                              </div>
                            </div>

                            <div class="flex items-center gap-1 shrink-0">
                              <div class="text-right font-ledger text-sm font-bold text-[#2A2C2B] mr-0.5">
                                {{ row.subtotal | copCurrency }}
                              </div>

                              <!-- 3-dot Menu -->
                              <div class="relative">
                                <button
                                  type="button"
                                  (click)="toggleMenu('veg-' + row.vegetable_id, $event)"
                                  [attr.aria-expanded]="openMenuKey() === 'veg-' + row.vegetable_id"
                                  aria-haspopup="menu"
                                  [attr.aria-label]="'Acciones para ' + row.name"
                                  class="h-8 w-7 rounded-lg text-[#596261] hover:bg-[#F3EFE2] inline-flex items-center justify-center cursor-pointer"
                                >
                                  <svg class="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                                    <circle cx="12" cy="5" r="2" />
                                    <circle cx="12" cy="12" r="2" />
                                    <circle cx="12" cy="19" r="2" />
                                  </svg>
                                </button>

                                @if (openMenuKey() === 'veg-' + row.vegetable_id) {
                                  <div
                                    role="menu"
                                    (click)="$event.stopPropagation()"
                                    class="absolute right-0 mt-1 w-52 rounded-xl border border-[#BDC3C7] bg-white shadow-lg py-1 z-30 text-xs font-medium text-[#2A2C2B]"
                                  >
                                    <button
                                      role="menuitem"
                                      type="button"
                                      (click)="inspectVegetableInDays(row.name)"
                                      class="w-full text-left px-3.5 py-2.5 hover:bg-[#F3EFE2] cursor-pointer"
                                    >
                                      Ver entregas de {{ row.name }}
                                    </button>
                                    <a
                                      role="menuitem"
                                      [href]="'/api/cycles/' + s.cycle.id + '/export.csv'"
                                      (click)="closeMenus()"
                                      class="block px-3.5 py-2.5 hover:bg-[#F3EFE2]"
                                    >
                                      Descargar CSV del ciclo
                                    </a>
                                    <button
                                      role="menuitem"
                                      type="button"
                                      (click)="closeMenus(); printPdf()"
                                      class="w-full text-left px-3.5 py-2.5 hover:bg-[#F3EFE2] cursor-pointer"
                                    >
                                      Guardar / Imprimir PDF
                                    </button>
                                  </div>
                                }
                              </div>

                              <!-- Expand Chevron -->
                              <button
                                type="button"
                                (click)="$event.stopPropagation(); toggleVeg(row.vegetable_id)"
                                [attr.aria-expanded]="isVegExpanded(row.vegetable_id)"
                                [attr.aria-label]="'Ver detalle de ' + row.name"
                                class="h-8 w-7 rounded-lg text-[#596261] hover:bg-[#F3EFE2] inline-flex items-center justify-center cursor-pointer"
                              >
                                <svg
                                  class="h-4 w-4 transition-transform duration-150"
                                  [class.rotate-180]="isVegExpanded(row.vegetable_id)"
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

                          @if (isVegExpanded(row.vegetable_id)) {
                            <div class="border-t border-[#BDC3C7]/70 bg-[#FAF9F5] rounded-b-xl px-3.5 py-2.5 grid grid-cols-2 gap-2.5 text-xs">
                              <div>
                                <div class="text-[11px] text-[#596261]">Cantidad total</div>
                                <div class="font-ledger font-bold text-[#2A2C2B] mt-0.5">
                                  {{ row.total_quantity | quantity }} {{ row.unit }}
                                </div>
                              </div>
                              <div class="text-right">
                                <div class="text-[11px] text-[#596261]">Precio semanal</div>
                                <div class="font-ledger font-bold text-[#2A2C2B] mt-0.5">
                                  {{ row.weekly_price | copCurrency }}
                                </div>
                              </div>
                              <div class="col-span-2 flex items-center justify-between pt-1.5 border-t border-[#BDC3C7]/50 text-[11px] text-[#374140]">
                                <span>{{ row.has_price_override ? 'Incluye ajuste puntual en entrega' : 'Liquidado con tarifa semanal vigente' }}</span>
                                <button
                                  type="button"
                                  (click)="inspectVegetableInDays(row.name)"
                                  class="font-semibold text-[#3D190F] underline cursor-pointer"
                                >
                                  Ver días
                                </button>
                              </div>
                            </div>
                          }
                        </article>
                      }
                    </div>
                  </div>
                }

                <!-- Mobile Sticky Summary Footer -->
                <div class="rounded-xl bg-[#F3EFE2] px-3.5 py-3 flex items-center justify-between gap-2">
                  <div>
                    <div class="text-[11px] font-bold uppercase text-[#374140]">Total consolidado</div>
                    @if (searchQuery().trim() || priceFilter() !== 'all') {
                      <div class="text-[11px] text-[#596261]">
                        Mostrando {{ filteredVegetables().length }} de {{ s.by_vegetable.length }} ({{ filteredVegetablesTotal() | copCurrency }})
                      </div>
                    }
                  </div>
                  <div class="font-ledger text-base font-bold text-[#3D190F]">
                    {{ s.cycle.calculated_total | copCurrency }}
                  </div>
                </div>
              }
            </div>
          } @else {
            <!-- Tab 2: Day-by-day Grouped Accordion Cards -->
            <div class="flex-1 min-h-0 overflow-y-auto print-scroll space-y-4 pr-0.5">
              @if (filteredDays().length === 0) {
                <div class="rounded-xl border border-dashed border-[#BDC3C7] bg-[#FAF9F5] p-6 text-center space-y-2">
                  <p class="text-xs font-medium text-[#596261]">
                    No hay entregas que coincidan con tu búsqueda o filtro.
                  </p>
                  @if (searchQuery().trim() || priceFilter() !== 'all') {
                    <button
                      type="button"
                      (click)="resetFilters()"
                      class="px-3 py-1.5 rounded-lg bg-white border border-[#374140] text-xs font-semibold text-[#2A2C2B] cursor-pointer"
                    >
                      Limpiar filtros
                    </button>
                  }
                </div>
              } @else {
                @for (day of filteredDays(); track day.order_date) {
                  <div class="space-y-2">
                    <div class="flex items-center justify-between px-0.5 text-xs font-semibold text-[#596261]">
                      <span>{{ formatGroupDate(day.order_date) }}</span>
                      <span class="font-ledger text-[#374140]">{{ day.day_total | copCurrency }}</span>
                    </div>

                    <div class="space-y-2">
                      @for (ord of day.orders; track ord.id) {
                        <article class="rounded-xl border border-[#BDC3C7] bg-white">
                          <div
                            (click)="toggleOrder(ord.id)"
                            class="p-3 flex items-center justify-between gap-2.5 cursor-pointer select-none"
                          >
                            <div class="flex items-center gap-2.5 min-w-0 flex-1">
                              <div
                                class="h-9 w-9 shrink-0 rounded-lg bg-[#F3EFE2] text-[#3D190F] flex items-center justify-center"
                                aria-hidden="true"
                              >
                                <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                                  <path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z" />
                                  <path d="M8 7h8" />
                                  <path d="M8 11h8" />
                                  <path d="M8 15h5" />
                                </svg>
                              </div>

                              <div class="min-w-0">
                                <div class="text-sm font-semibold text-[#2A2C2B] truncate">
                                  {{ ord.notes || 'Entrega #' + ord.id }}
                                </div>
                                <div class="flex flex-wrap items-center gap-1.5 mt-0.5">
                                  <span
                                    class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold"
                                    [class]="cycleStatusBadgeClass(s.cycle.status)"
                                  >
                                    {{ cycleStatusLabel(s.cycle.status) }}
                                  </span>
                                  @if (orderHasOverride(ord)) {
                                    <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FEF3C7] text-[#92400E]">
                                      Con ajuste
                                    </span>
                                  }
                                </div>
                              </div>
                            </div>

                            <div class="flex items-center gap-1 shrink-0">
                              <div class="text-right font-ledger text-sm font-bold text-[#2A2C2B] mr-0.5">
                                {{ ord.order_total | copCurrency }}
                              </div>

                              <!-- 3-dot Menu -->
                              <div class="relative">
                                <button
                                  type="button"
                                  (click)="toggleMenu('ord-' + ord.id, $event)"
                                  [attr.aria-expanded]="openMenuKey() === 'ord-' + ord.id"
                                  aria-haspopup="menu"
                                  [attr.aria-label]="'Acciones entrega ' + ord.id"
                                  class="h-8 w-7 rounded-lg text-[#596261] hover:bg-[#F3EFE2] inline-flex items-center justify-center cursor-pointer"
                                >
                                  <svg class="h-4 w-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                                    <circle cx="12" cy="5" r="2" />
                                    <circle cx="12" cy="12" r="2" />
                                    <circle cx="12" cy="19" r="2" />
                                  </svg>
                                </button>

                                @if (openMenuKey() === 'ord-' + ord.id) {
                                  <div
                                    role="menu"
                                    (click)="$event.stopPropagation()"
                                    class="absolute right-0 mt-1 w-48 rounded-xl border border-[#BDC3C7] bg-white shadow-lg py-1 z-30 text-xs font-medium text-[#2A2C2B]"
                                  >
                                    <button
                                      role="menuitem"
                                      type="button"
                                      (click)="closeMenus(); toggleOrder(ord.id)"
                                      class="w-full text-left px-3.5 py-2.5 hover:bg-[#F3EFE2] cursor-pointer"
                                    >
                                      {{ isOrderExpanded(ord.id) ? 'Ocultar detalle' : 'Ver detalle (' + ord.items.length + ' ítems)' }}
                                    </button>
                                    <a
                                      role="menuitem"
                                      [href]="'/api/cycles/' + s.cycle.id + '/export.csv'"
                                      (click)="closeMenus()"
                                      class="block px-3.5 py-2.5 hover:bg-[#F3EFE2]"
                                    >
                                      Descargar CSV del ciclo
                                    </a>
                                    <button
                                      role="menuitem"
                                      type="button"
                                      (click)="closeMenus(); printPdf()"
                                      class="w-full text-left px-3.5 py-2.5 hover:bg-[#F3EFE2] cursor-pointer"
                                    >
                                      Guardar / Imprimir PDF
                                    </button>
                                  </div>
                                }
                              </div>

                              <!-- Expand Chevron -->
                              <button
                                type="button"
                                (click)="$event.stopPropagation(); toggleOrder(ord.id)"
                                [attr.aria-expanded]="isOrderExpanded(ord.id)"
                                [attr.aria-label]="'Expandir entrega ' + ord.id"
                                class="h-8 w-7 rounded-lg text-[#596261] hover:bg-[#F3EFE2] inline-flex items-center justify-center cursor-pointer"
                              >
                                <svg
                                  class="h-4 w-4 transition-transform duration-150"
                                  [class.rotate-180]="isOrderExpanded(ord.id)"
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

                          @if (isOrderExpanded(ord.id)) {
                            <div class="border-t border-[#BDC3C7]/70 bg-[#FAF9F5] rounded-b-xl p-3 space-y-2">
                              <div class="flex items-center justify-between text-[11px] text-[#596261]">
                                <span>Registró: <strong class="text-[#2A2C2B]">{{ ord.recorded_by || 'Operador' }}</strong></span>
                                <span class="font-ledger">{{ ord.items.length }} ítems</span>
                              </div>
                              <div class="grid grid-cols-1 md:grid-cols-2 gap-1.5 text-xs">
                                @for (it of ord.items; track it.id) {
                                  <div class="flex items-center justify-between gap-2 bg-white border border-[#BDC3C7]/60 px-2.5 py-1.5 rounded-lg">
                                    <div class="min-w-0">
                                      <span class="font-medium text-[#2A2C2B]">{{ it.name }}</span>
                                      <span class="text-[#596261] ml-1">
                                        ({{ it.quantity | quantity }} {{ it.unit }} × {{ it.unit_price | copCurrency }})
                                      </span>
                                    </div>
                                    <span class="shrink-0 font-ledger font-semibold text-[#2A2C2B]">
                                      {{ it.line_total | copCurrency }}
                                    </span>
                                  </div>
                                }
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
  protected readonly skeletonFour = [1, 2, 3, 4];
  protected readonly cycles = signal<BillingCycleSummary[]>([]);
  protected readonly selectedCycleId = signal<number | null>(null);
  protected readonly summary = signal<ReconciliationSummary | null>(null);
  protected readonly activeTab = signal<'vegetable' | 'day'>('vegetable');
  protected readonly supplierBilledText = signal('');
  protected readonly notesText = signal('');
  protected readonly message = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);

  protected readonly searchQuery = signal('');
  protected readonly priceFilter = signal<ReconciliationFilter>('all');
  protected readonly expandedVegIds = signal<Set<number>>(new Set());
  protected readonly expandedOrderIds = signal<Set<number>>(new Set());
  protected readonly openMenuKey = signal<string | null>(null);

  protected readonly liveDifference = computed<number | null>(() => {
    const s = this.summary();
    const raw = this.supplierBilledText().trim();
    if (!s || raw === '') return null;
    const billed = Number(raw);
    if (Number.isNaN(billed)) return null;
    return Math.round((billed - Number(s.cycle.calculated_total)) * 100) / 100;
  });

  protected readonly basePriceCount = computed(() => {
    const s = this.summary();
    return s ? s.by_vegetable.filter((row) => !row.has_price_override).length : 0;
  });

  protected readonly overrideCount = computed(() => {
    const s = this.summary();
    return s ? s.by_vegetable.filter((row) => row.has_price_override).length : 0;
  });

  protected readonly filteredVegetables = computed<ReconciliationVegRow[]>(() => {
    const s = this.summary();
    if (!s) return [];
    const q = this.searchQuery().trim().toLowerCase();
    const filter = this.priceFilter();

    return s.by_vegetable.filter((row) => {
      if (filter === 'base' && row.has_price_override) return false;
      if (filter === 'override' && !row.has_price_override) return false;
      if (!q) return true;
      return (
        row.name.toLowerCase().includes(q) ||
        (row.category ?? '').toLowerCase().includes(q) ||
        row.unit.toLowerCase().includes(q)
      );
    });
  });

  protected readonly groupedVegetables = computed<VegetableCategoryGroup[]>(() => {
    const groups = new Map<string, VegetableCategoryGroup>();
    for (const row of this.filteredVegetables()) {
      const cat = row.category?.trim() || 'Otros';
      const existing = groups.get(cat);
      if (existing) {
        existing.items.push(row);
        existing.subtotal += Number(row.subtotal);
      } else {
        groups.set(cat, {
          category: cat,
          subtotal: Number(row.subtotal),
          items: [row],
        });
      }
    }
    return Array.from(groups.values());
  });

  protected readonly filteredVegetablesTotal = computed(() =>
    this.filteredVegetables().reduce((acc, row) => acc + Number(row.subtotal), 0),
  );

  protected readonly filteredDays = computed<ReconciliationDayGroup[]>(() => {
    const s = this.summary();
    if (!s) return [];
    const q = this.searchQuery().trim().toLowerCase();
    const filter = this.priceFilter();

    return s.by_day
      .map((day) => {
        const formattedDate = this.formatGroupDate(day.order_date).toLowerCase();
        const matchingOrders = day.orders.filter((ord) => {
          const hasOverride = this.orderHasOverride(ord);
          if (filter === 'override' && !hasOverride) return false;
          if (filter === 'base' && hasOverride) return false;
          if (!q) return true;
          return (
            day.order_date.toLowerCase().includes(q) ||
            formattedDate.includes(q) ||
            (ord.notes ?? '').toLowerCase().includes(q) ||
            (ord.recorded_by ?? '').toLowerCase().includes(q) ||
            ord.items.some((it) => it.name.toLowerCase().includes(q))
          );
        });
        return { ...day, orders: matchingOrders };
      })
      .filter((day) => day.orders.length > 0);
  });

  @HostListener('document:click')
  onDocumentClick(): void {
    if (this.openMenuKey() !== null) {
      this.openMenuKey.set(null);
    }
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    this.openMenuKey.set(null);
  }

  async ngOnInit(): Promise<void> {
    this.loading.set(true);
    try {
      await this.api.getCurrentCycle();
      const cycles = await this.api.getCycles();
      this.cycles.set(cycles);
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
    this.resetFilters();
    this.expandedVegIds.set(new Set());
    this.expandedOrderIds.set(new Set());
    this.openMenuKey.set(null);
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

  protected resetFilters(): void {
    this.searchQuery.set('');
    this.priceFilter.set('all');
  }

  protected toggleVeg(vegetableId: number): void {
    this.closeMenus();
    this.expandedVegIds.update((prev) => {
      const next = new Set(prev);
      if (next.has(vegetableId)) {
        next.delete(vegetableId);
      } else {
        next.add(vegetableId);
      }
      return next;
    });
  }

  protected isVegExpanded(vegetableId: number): boolean {
    return this.expandedVegIds().has(vegetableId);
  }

  protected toggleOrder(orderId: number): void {
    this.closeMenus();
    this.expandedOrderIds.update((prev) => {
      const next = new Set(prev);
      if (next.has(orderId)) {
        next.delete(orderId);
      } else {
        next.add(orderId);
      }
      return next;
    });
  }

  protected isOrderExpanded(orderId: number): boolean {
    return this.expandedOrderIds().has(orderId);
  }

  protected toggleMenu(key: string, event?: Event): void {
    event?.stopPropagation();
    this.openMenuKey.update((cur) => (cur === key ? null : key));
  }

  protected closeMenus(): void {
    this.openMenuKey.set(null);
  }

  protected inspectVegetableInDays(vegName: string): void {
    this.closeMenus();
    this.priceFilter.set('all');
    this.searchQuery.set(vegName);
    this.activeTab.set('day');
    const matchingOrderIds = new Set<number>();
    for (const day of this.filteredDays()) {
      for (const ord of day.orders) {
        matchingOrderIds.add(ord.id);
      }
    }
    this.expandedOrderIds.set(matchingOrderIds);
  }

  protected orderHasOverride(ord: ReconciliationOrderRow): boolean {
    return ord.items.some((it) => it.price_overridden);
  }

  protected cycleStatusLabel(status: string): string {
    if (status === 'paid') return 'Pagado';
    if (status === 'closed') return 'Pendiente';
    return 'Abierto';
  }

  protected cycleStatusBadgeClass(status: string): string {
    if (status === 'paid') return 'bg-[#ECFDF5] text-[#1F6F54]';
    if (status === 'closed') return 'bg-[#FEF3C7] text-[#92400E]';
    return 'bg-[#F3EFE2] text-[#3D190F]';
  }

  protected formatGroupDate(isoDate: string): string {
    const parts = isoDate.split('-').map(Number);
    if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
    const [y, m, d] = parts;
    const monthLabel = MONTHS_SHORT[m - 1] ?? String(m).padStart(2, '0');
    return `${String(d).padStart(2, '0')} ${monthLabel} ${y}`;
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
