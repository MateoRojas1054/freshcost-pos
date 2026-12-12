import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  AnalyticsOverview,
  AuthUser,
  BillingCycleSummary,
  DailyOrderDto,
  PriceHistoryResponse,
  ReconciliationSummary,
  SpendingPoint,
  TopVegetablesResponse,
  UserRole,
  Vegetable,
  WeeklyPriceRow,
} from '../models/domain.models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);

  // --- Vegetables ---
  async getVegetables(params?: { active_only?: boolean; search?: string; category?: string }): Promise<Vegetable[]> {
    let hp = new HttpParams();
    if (params?.active_only) hp = hp.set('active_only', '1');
    if (params?.search) hp = hp.set('search', params.search);
    if (params?.category) hp = hp.set('category', params.category);
    const res = await firstValueFrom(this.http.get<{ data: Vegetable[] }>('/api/vegetables', { params: hp }));
    return res.data;
  }

  async createVegetable(payload: { name: string; unit: string; category?: string | null }): Promise<Vegetable> {
    const res = await firstValueFrom(this.http.post<{ data: Vegetable }>('/api/vegetables', payload));
    return res.data;
  }

  async updateVegetable(id: number, payload: { name: string; unit: string; category?: string | null }): Promise<Vegetable> {
    const res = await firstValueFrom(this.http.put<{ data: Vegetable }>(`/api/vegetables/${id}`, payload));
    return res.data;
  }

  async toggleVegetable(id: number): Promise<Vegetable> {
    const res = await firstValueFrom(this.http.patch<{ data: Vegetable }>(`/api/vegetables/${id}/toggle`, {}));
    return res.data;
  }

  // --- Cycles & Weekly Prices ---
  async getCycles(): Promise<BillingCycleSummary[]> {
    const res = await firstValueFrom(this.http.get<{ data: BillingCycleSummary[] }>('/api/cycles'));
    return res.data;
  }

  async getCurrentCycle(): Promise<BillingCycleSummary> {
    const res = await firstValueFrom(this.http.get<{ data: BillingCycleSummary }>('/api/cycles/current'));
    return res.data;
  }

  async getCyclePrices(cycleId: number): Promise<{ cycle: BillingCycleSummary; data: WeeklyPriceRow[] }> {
    return firstValueFrom(
      this.http.get<{ cycle: BillingCycleSummary; data: WeeklyPriceRow[] }>(`/api/cycles/${cycleId}/prices`),
    );
  }

  async updateCyclePrices(
    cycleId: number,
    prices: Array<{ vegetable_id: number; unit_price: number }>,
    syncOpenItems: boolean,
  ): Promise<{ meta: { updated_count: number; recalculated_items_count: number }; data: WeeklyPriceRow[] }> {
    return firstValueFrom(
      this.http.put<{ meta: { updated_count: number; recalculated_items_count: number }; data: WeeklyPriceRow[] }>(
        `/api/cycles/${cycleId}/prices`,
        { sync_open_items: syncOpenItems, prices },
      ),
    );
  }

  // --- Daily Orders ---
  async getCycleOrders(cycleId: number): Promise<DailyOrderDto[]> {
    const res = await firstValueFrom(this.http.get<{ data: DailyOrderDto[] }>(`/api/cycles/${cycleId}/orders`));
    return res.data;
  }

  async createOrder(payload: {
    order_date: string;
    notes?: string | null;
    items: Array<{ vegetable_id: number; quantity: number; unit_price?: number; price_overridden?: boolean }>;
  }): Promise<DailyOrderDto> {
    const res = await firstValueFrom(this.http.post<{ data: DailyOrderDto }>('/api/orders', payload));
    return res.data;
  }

  async updateOrder(
    orderId: number,
    payload: {
      notes?: string | null;
      items: Array<{ vegetable_id: number; quantity: number; unit_price?: number; price_overridden?: boolean }>;
    },
  ): Promise<DailyOrderDto> {
    const res = await firstValueFrom(this.http.put<{ data: DailyOrderDto }>(`/api/orders/${orderId}`, payload));
    return res.data;
  }

  async deleteOrder(orderId: number): Promise<void> {
    await firstValueFrom(this.http.delete(`/api/orders/${orderId}`));
  }

  // --- Sunday Reconciliation ---
  async getReconciliation(cycleId: number): Promise<ReconciliationSummary> {
    const res = await firstValueFrom(
      this.http.get<{ data: ReconciliationSummary }>(`/api/cycles/${cycleId}/reconciliation`),
    );
    return res.data;
  }

  async reconcileCycle(
    cycleId: number,
    payload: { supplier_billed_amount: number | null; reconciliation_notes: string | null; mark_as_paid: boolean },
  ): Promise<ReconciliationSummary> {
    const res = await firstValueFrom(
      this.http.post<{ data: ReconciliationSummary }>(`/api/cycles/${cycleId}/reconcile`, payload),
    );
    return res.data;
  }

  async reopenCycle(cycleId: number): Promise<ReconciliationSummary> {
    const res = await firstValueFrom(
      this.http.post<{ data: ReconciliationSummary }>(`/api/cycles/${cycleId}/reopen`, {}),
    );
    return res.data;
  }

  // --- Analytics ---
  async getAnalyticsOverview(): Promise<AnalyticsOverview> {
    const res = await firstValueFrom(this.http.get<{ data: AnalyticsOverview }>('/api/analytics/overview'));
    return res.data;
  }

  async getAnalyticsSpending(granularity: 'weekly' | 'monthly', limit = 12): Promise<SpendingPoint[]> {
    const params = new HttpParams().set('granularity', granularity).set('limit', String(limit));
    const res = await firstValueFrom(this.http.get<{ data: SpendingPoint[] }>('/api/analytics/spending', { params }));
    return res.data;
  }

  async getPriceHistory(vegetableId: number, limit = 12): Promise<PriceHistoryResponse> {
    const params = new HttpParams().set('vegetable_id', String(vegetableId)).set('limit', String(limit));
    const res = await firstValueFrom(
      this.http.get<{ data: PriceHistoryResponse }>('/api/analytics/price-history', { params }),
    );
    return res.data;
  }

  async getTopVegetables(from?: string, to?: string, limit = 10): Promise<TopVegetablesResponse> {
    let params = new HttpParams().set('limit', String(limit));
    if (from) params = params.set('from', from);
    if (to) params = params.set('to', to);
    const res = await firstValueFrom(
      this.http.get<{ data: TopVegetablesResponse }>('/api/analytics/top-vegetables', { params }),
    );
    return res.data;
  }

  // --- Users ---
  async getUsers(): Promise<AuthUser[]> {
    const res = await firstValueFrom(this.http.get<{ data: AuthUser[] }>('/api/users'));
    return res.data;
  }

  async createUser(payload: { name: string; email: string; role: UserRole; password: string }): Promise<AuthUser> {
    const res = await firstValueFrom(this.http.post<{ data: AuthUser }>('/api/users', payload));
    return res.data;
  }

  async updateUser(
    id: number,
    payload: { name: string; email: string; role: UserRole; password?: string },
  ): Promise<AuthUser> {
    const res = await firstValueFrom(this.http.put<{ data: AuthUser }>(`/api/users/${id}`, payload));
    return res.data;
  }

  async toggleUser(id: number): Promise<AuthUser> {
    const res = await firstValueFrom(this.http.patch<{ data: AuthUser }>(`/api/users/${id}/toggle`, {}));
    return res.data;
  }
}
