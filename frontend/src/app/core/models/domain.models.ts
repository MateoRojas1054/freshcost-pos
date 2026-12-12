export type UserRole = 'admin' | 'operator';
export type BillingCycleStatus = 'open' | 'closed' | 'paid';

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  is_active: boolean;
  created_at?: string;
}

export interface Vegetable {
  id: number;
  name: string;
  unit: string;
  category: string | null;
  is_active: boolean;
  latest_price?: string | null;
}

export interface BillingCycleSummary {
  id: number;
  starts_on: string;
  ends_on: string;
  payment_due_on: string;
  status: BillingCycleStatus;
  orders_count: number;
  calculated_total?: string;
  supplier_billed_amount?: string | null;
  difference?: string | null;
  paid_at?: string | null;
}

export interface WeeklyPriceRow {
  vegetable_id: number;
  name: string;
  unit: string;
  category: string | null;
  is_active: boolean;
  previous_price: string | null;
  unit_price: string;
  variation_pct: number | null;
  is_spike: boolean;
}

export interface DailyOrderItemDto {
  id: number;
  vegetable_id: number;
  vegetable_name: string;
  unit: string;
  category: string | null;
  quantity: string;
  unit_price?: string;
  price_overridden?: boolean;
  line_total?: string;
}

export interface DailyOrderDto {
  id: number;
  billing_cycle_id: number;
  order_date: string;
  notes: string | null;
  recorded_by: string | null;
  created_at: string;
  order_total?: string;
  items: DailyOrderItemDto[];
}

export interface ReconciliationSummary {
  cycle: {
    id: number;
    starts_on: string;
    ends_on: string;
    payment_due_on: string;
    status: BillingCycleStatus;
    calculated_total: string;
    supplier_billed_amount: string | null;
    difference: string | null;
    reconciliation_notes: string | null;
    paid_at: string | null;
    orders_count: number;
    days_count: number;
    vegetables_count: number;
  };
  by_vegetable: Array<{
    vegetable_id: number;
    name: string;
    unit: string;
    category: string | null;
    total_quantity: string;
    weekly_price: string;
    has_price_override: boolean;
    subtotal: string;
  }>;
  by_day: Array<{
    order_date: string;
    orders_count: number;
    day_total: string;
    orders: Array<{
      id: number;
      notes: string | null;
      recorded_by: string | null;
      order_total: string;
      items: Array<{
        id: number;
        vegetable_id: number;
        name: string;
        unit: string;
        quantity: string;
        unit_price: string;
        price_overridden: boolean;
        line_total: string;
      }>;
    }>;
  }>;
}

export interface AnalyticsOverview {
  current_cycle: {
    id: number;
    starts_on: string;
    ends_on: string;
    payment_due_on: string;
    status: BillingCycleStatus;
    total: string;
    previous_total: string;
    variation_pct: number | null;
  };
  next_sunday_due: {
    cycle_id: number;
    starts_on: string;
    ends_on: string;
    payment_due_on: string;
    status: BillingCycleStatus;
    total: string;
  };
  current_month: {
    month: string;
    total: string;
  };
  top_price_spike: {
    vegetable_id: number;
    name: string;
    unit: string;
    previous_price: string | null;
    unit_price: string;
    variation_pct: number;
    is_spike: boolean;
  } | null;
}

export interface SpendingPoint {
  cycle_id?: number;
  label: string;
  period?: string;
  starts_on?: string;
  ends_on?: string;
  status?: BillingCycleStatus;
  total: string;
}

export interface PriceHistoryResponse {
  vegetable: {
    id: number;
    name: string;
    unit: string;
    category: string | null;
  };
  stats: {
    min_price: string | null;
    max_price: string | null;
    avg_price: string | null;
    latest_price: string | null;
  };
  series: Array<{
    cycle_id: number;
    label: string;
    starts_on: string;
    ends_on: string;
    unit_price: string;
    variation_pct: number | null;
    is_spike: boolean;
  }>;
}

export interface TopVegetablesResponse {
  grand_total: string;
  ranking: Array<{
    vegetable_id: number;
    name: string;
    unit: string;
    category: string | null;
    total_quantity: string;
    subtotal: string;
    share_pct: number;
    variation_pct: number | null;
    is_spike: boolean;
  }>;
  price_alerts: WeeklyPriceRow[];
}
