import { provideHttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BillingCycleSummary, ReconciliationSummary } from '../../core/models/domain.models';
import { QzTrayService } from '../../core/printing/qz-tray.service';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ReconciliationComponent } from './reconciliation.component';

const mockCycle: BillingCycleSummary = {
  id: 3,
  starts_on: '2026-11-11',
  ends_on: '2026-11-15',
  payment_due_on: '2026-11-15',
  status: 'closed',
  orders_count: 2,
};

const mockSummary: ReconciliationSummary = {
  cycle: {
    id: 3,
    starts_on: '2026-11-11',
    ends_on: '2026-11-15',
    payment_due_on: '2026-11-15',
    status: 'closed',
    calculated_total: '450000.00',
    supplier_billed_amount: null,
    difference: null,
    reconciliation_notes: null,
    paid_at: null,
    orders_count: 2,
    days_count: 2,
    vegetables_count: 3,
  },
  by_vegetable: [
    {
      vegetable_id: 1,
      name: 'Papa',
      unit: 'bulto',
      category: 'Tubérculos',
      total_quantity: '2.000',
      weekly_price: '150000.00',
      has_price_override: true,
      subtotal: '300000.00',
    },
    {
      vegetable_id: 2,
      name: 'Zanahoria',
      unit: 'kg',
      category: 'Raíces',
      total_quantity: '20.000',
      weekly_price: '2000.00',
      has_price_override: false,
      subtotal: '40000.00',
    },
    {
      vegetable_id: 3,
      name: 'Criolla',
      unit: 'kg',
      category: 'Tubérculos',
      total_quantity: '22.000',
      weekly_price: '5000.00',
      has_price_override: false,
      subtotal: '110000.00',
    },
  ],
  by_day: [
    {
      order_date: '2026-11-09',
      orders_count: 1,
      day_total: '300000.00',
      orders: [
        {
          id: 10,
          notes: 'Factura lunes',
          recorded_by: 'Operador de Turno',
          order_total: '300000.00',
          items: [
            {
              id: 101,
              vegetable_id: 1,
              name: 'Papa',
              unit: 'bulto',
              quantity: '2.000',
              unit_price: '150000.00',
              price_overridden: true,
              line_total: '300000.00',
            },
          ],
        },
      ],
    },
    {
      order_date: '2026-11-10',
      orders_count: 1,
      day_total: '150000.00',
      orders: [
        {
          id: 11,
          notes: 'Factura martes',
          recorded_by: 'Operador de Turno',
          order_total: '150000.00',
          items: [
            {
              id: 102,
              vegetable_id: 2,
              name: 'Zanahoria',
              unit: 'kg',
              quantity: '20.000',
              unit_price: '2000.00',
              price_overridden: false,
              line_total: '40000.00',
            },
            {
              id: 103,
              vegetable_id: 3,
              name: 'Criolla',
              unit: 'kg',
              quantity: '22.000',
              unit_price: '5000.00',
              price_overridden: false,
              line_total: '110000.00',
            },
          ],
        },
      ],
    },
  ],
};

class ExposedReconciliation extends ReconciliationComponent {
  get vegGroups() {
    return this.groupedVegetables();
  }
  get daysList() {
    return this.filteredDays();
  }
  setSearch(q: string) {
    this.searchQuery.set(q);
  }
  setFilter(f: 'all' | 'base' | 'override') {
    this.priceFilter.set(f);
  }
  toggleVegCard(id: number) {
    this.toggleVeg(id);
  }
  vegExpanded(id: number) {
    return this.isVegExpanded(id);
  }
  toggleOrderCard(id: number) {
    this.toggleOrder(id);
  }
  orderExpanded(id: number) {
    return this.isOrderExpanded(id);
  }
  inspectVeg(name: string) {
    this.inspectVegetableInDays(name);
  }
  get currentTab() {
    return this.activeTab();
  }
  toggleActionMenu(key: string) {
    this.toggleMenu(key);
  }
  get currentMenu() {
    return this.openMenuKey();
  }
  formatDayTitle(iso: string) {
    return this.formatGroupDate(iso);
  }
}

describe('ReconciliationComponent (mobile grouped cards)', () => {
  let fixture: ComponentFixture<ExposedReconciliation>;
  let cmp: ExposedReconciliation;

  beforeEach(async () => {
    const apiStub = {
      getCurrentCycle: vi.fn().mockResolvedValue(mockCycle),
      getCycles: vi.fn().mockResolvedValue([mockCycle]),
      getReconciliation: vi.fn().mockResolvedValue(mockSummary),
    };
    const authStub = {
      user: () => ({ id: 1, name: 'Admin', email: 'admin', role: 'admin', is_active: true }),
    };
    const qzStub = {
      status: () => 'idle',
      lastError: () => null,
      printReconciliation: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [ExposedReconciliation],
      providers: [
        provideHttpClient(),
        { provide: ApiService, useValue: apiStub },
        { provide: AuthService, useValue: authStub },
        { provide: QzTrayService, useValue: qzStub },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ExposedReconciliation);
    cmp = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('starts with all cards collapsed and groups vegetables by category', () => {
    expect(cmp.vegExpanded(1)).toBe(false);
    expect(cmp.vegExpanded(2)).toBe(false);
    expect(cmp.orderExpanded(10)).toBe(false);

    const groups = cmp.vegGroups;
    expect(groups.map((g) => g.category)).toEqual(['Tubérculos', 'Raíces']);
    expect(groups[0].items).toHaveLength(2);
    expect(groups[0].subtotal).toBe(410000);
    expect(cmp.formatDayTitle('2026-11-10')).toBe('10 nov 2026');
  });

  it('toggles card accordion expansion and 3-dot overflow menu', () => {
    cmp.toggleVegCard(1);
    expect(cmp.vegExpanded(1)).toBe(true);
    cmp.toggleVegCard(1);
    expect(cmp.vegExpanded(1)).toBe(false);

    cmp.toggleOrderCard(10);
    expect(cmp.orderExpanded(10)).toBe(true);

    cmp.toggleActionMenu('veg-1');
    expect(cmp.currentMenu).toBe('veg-1');
    cmp.toggleActionMenu('veg-1');
    expect(cmp.currentMenu).toBeNull();
  });

  it('filters grouped vegetables and daily orders by search query and tariff status', () => {
    cmp.setFilter('override');
    expect(cmp.vegGroups).toHaveLength(1);
    expect(cmp.vegGroups[0].items.map((i) => i.name)).toEqual(['Papa']);
    expect(cmp.daysList).toHaveLength(1);
    expect(cmp.daysList[0].order_date).toBe('2026-11-09');

    cmp.setFilter('base');
    expect(cmp.vegGroups.flatMap((g) => g.items).map((i) => i.name)).toEqual(['Zanahoria', 'Criolla']);

    cmp.setFilter('all');
    cmp.setSearch('Raíces');
    expect(cmp.vegGroups).toHaveLength(1);
    expect(cmp.vegGroups[0].items[0].name).toBe('Zanahoria');
  });

  it('inspectVegetableInDays switches to day tab, filters by vegetable, and expands matching orders', () => {
    cmp.inspectVeg('Papa');
    expect(cmp.currentTab).toBe('day');
    expect(cmp.daysList).toHaveLength(1);
    expect(cmp.daysList[0].orders[0].id).toBe(10);
    expect(cmp.orderExpanded(10)).toBe(true);
  });
});
