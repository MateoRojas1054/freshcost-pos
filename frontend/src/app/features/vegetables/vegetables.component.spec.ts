import { provideHttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Vegetable } from '../../core/models/domain.models';
import { ApiService } from '../../core/services/api.service';
import { VegetablesComponent } from './vegetables.component';

const mockVegetables: Vegetable[] = [
  {
    id: 1,
    name: 'Papa',
    unit: 'bulto',
    category: 'Tubérculos',
    is_active: true,
    latest_price: '152000.00',
  },
  {
    id: 2,
    name: 'Criolla',
    unit: 'kg',
    category: 'Tubérculos',
    is_active: true,
    latest_price: '4500.00',
  },
  {
    id: 3,
    name: 'Mora',
    unit: 'kg',
    category: 'Frutas',
    is_active: false,
    latest_price: '8000.00',
  },
  {
    id: 4,
    name: 'Aceite',
    unit: 'caneca',
    category: null,
    is_active: true,
    latest_price: '128000.00',
  },
];

class ExposedVegetables extends VegetablesComponent {
  get groups() {
    return this.groupedFiltered();
  }
  setSearchQuery(term: string) {
    this.search.set(term);
  }
  setStatus(status: 'all' | 'active' | 'inactive') {
    this.statusFilter.set(status);
  }
  clearFilters() {
    this.resetFilters();
  }
  cardExpanded(id: number) {
    return this.isExpanded(id);
  }
  get currentMenuId() {
    return this.openMenuId();
  }
  get currentEditingId() {
    return this.editingId();
  }
}

describe('VegetablesComponent (mobile grouped cards)', () => {
  let fixture: ComponentFixture<ExposedVegetables>;
  let cmp: ExposedVegetables;
  let apiStub: {
    getVegetables: ReturnType<typeof vi.fn>;
    toggleVegetable: ReturnType<typeof vi.fn>;
    createVegetable: ReturnType<typeof vi.fn>;
    updateVegetable: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    apiStub = {
      getVegetables: vi.fn().mockResolvedValue(mockVegetables),
      toggleVegetable: vi.fn().mockResolvedValue({ ...mockVegetables[0], is_active: false }),
      createVegetable: vi.fn(),
      updateVegetable: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [ExposedVegetables],
      providers: [provideHttpClient(), { provide: ApiService, useValue: apiStub }],
    }).compileComponents();

    fixture = TestBed.createComponent(ExposedVegetables);
    cmp = fixture.componentInstance;
    fixture.detectChanges();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('groups vegetables by category with null grouped as Otros and starts with collapsed cards', () => {
    expect(cmp.groups.map((g) => g.category)).toEqual(['Tubérculos', 'Frutas', 'Otros']);
    expect(cmp.groups[0].items.map((v) => v.name)).toEqual(['Papa', 'Criolla']);
    expect(cmp.cardExpanded(1)).toBe(false);
    expect(cmp.cardExpanded(3)).toBe(false);

    const mobileContainer = fixture.nativeElement.querySelector('.md\\:hidden') as HTMLElement;
    expect(mobileContainer.textContent).toContain('Tubérculos');
    expect(mobileContainer.textContent).toContain('2 productos');
    expect(mobileContainer.textContent).toContain('Otros');
    expect(mobileContainer.textContent).toContain('1 producto');
    expect(mobileContainer.textContent).not.toContain('Unidad fija');
  });

  it('expands a mobile card on tap to show detail fields and collapses on second tap', () => {
    const mobileContainer = fixture.nativeElement.querySelector('.md\\:hidden') as HTMLElement;
    const firstHeader = mobileContainer.querySelector('article > div') as HTMLElement;

    firstHeader.click();
    fixture.detectChanges();

    expect(cmp.cardExpanded(1)).toBe(true);
    expect(mobileContainer.textContent).toContain('Unidad fija');
    expect(mobileContainer.textContent).toContain('bulto');
    expect(mobileContainer.textContent).toContain('Activa en pedidos');

    firstHeader.click();
    fixture.detectChanges();

    expect(cmp.cardExpanded(1)).toBe(false);
    expect(mobileContainer.textContent).not.toContain('Unidad fija');
  });

  it('filters cards by search term and status pills and shows Mostrar todas reset button on empty match', () => {
    const mobileContainer = fixture.nativeElement.querySelector('.md\\:hidden') as HTMLElement;

    cmp.setStatus('inactive');
    fixture.detectChanges();
    expect(cmp.groups).toHaveLength(1);
    expect(cmp.groups[0].items.map((v) => v.name)).toEqual(['Mora']);

    cmp.setStatus('active');
    cmp.setSearchQuery('caneca');
    fixture.detectChanges();
    expect(cmp.groups).toHaveLength(1);
    expect(cmp.groups[0].items[0].name).toBe('Aceite');

    cmp.setSearchQuery('inexistente');
    fixture.detectChanges();
    expect(cmp.groups).toHaveLength(0);
    expect(mobileContainer.textContent).toContain('No encontramos verduras con esa búsqueda o filtro.');

    const resetBtn = Array.from(mobileContainer.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Mostrar todas'),
    ) as HTMLButtonElement;
    expect(resetBtn).toBeTruthy();
    resetBtn.click();
    fixture.detectChanges();

    expect(cmp.groups).toHaveLength(3);
  });

  it('opens the 3-dot menu and supports editing or toggling vegetable status', async () => {
    const mobileContainer = fixture.nativeElement.querySelector('.md\\:hidden') as HTMLElement;
    const menuTrigger = mobileContainer.querySelector('button[aria-label="Acciones para Papa"]') as HTMLButtonElement;
    expect(menuTrigger).toBeTruthy();

    menuTrigger.click();
    fixture.detectChanges();
    expect(cmp.currentMenuId).toBe(1);

    const editBtn = Array.from(mobileContainer.querySelectorAll('button[role="menuitem"]')).find((b) =>
      b.textContent?.includes('Editar verdura'),
    ) as HTMLButtonElement;
    expect(editBtn).toBeTruthy();
    editBtn.click();
    fixture.detectChanges();

    expect(cmp.currentEditingId).toBe(1);
    expect(cmp.currentMenuId).toBeNull();

    menuTrigger.click();
    fixture.detectChanges();
    const toggleBtn = Array.from(mobileContainer.querySelectorAll('button[role="menuitem"]')).find((b) =>
      b.textContent?.includes('Desactivar verdura'),
    ) as HTMLButtonElement;
    expect(toggleBtn).toBeTruthy();
    toggleBtn.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(apiStub.toggleVegetable).toHaveBeenCalledWith(1);
    expect(cmp.currentMenuId).toBeNull();
  });
});
