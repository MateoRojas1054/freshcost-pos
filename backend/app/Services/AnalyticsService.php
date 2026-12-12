<?php

namespace App\Services;

use App\Enums\BillingCycleStatus;
use App\Models\BillingCycle;
use App\Models\DailyOrderItem;
use App\Models\Vegetable;
use App\Models\WeeklyPrice;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

class AnalyticsService
{
    public function __construct(
        private readonly BillingCycleService $cycleService,
    ) {}

    /**
     * Bloque 1: 4 KPIs principales del Dashboard.
     *
     * @return array<string, mixed>
     */
    public function overview(): array
    {
        $this->cycleService->closePastOpenCycles();
        $tz = config('app.timezone', 'America/Bogota');
        $today = CarbonImmutable::now($tz);

        $currentCycle = $this->cycleService->ensureCycleForDate($today);
        $currentTotal = (float) $currentCycle->items()->sum('line_total');

        $previousCycle = BillingCycle::whereDate('starts_on', '<', $currentCycle->starts_on->toDateString())
            ->orderByDesc('starts_on')
            ->first();

        $previousTotal = $previousCycle ? (float) $previousCycle->items()->sum('line_total') : 0.0;
        $variationPct = $previousTotal > 0
            ? round((($currentTotal - $previousTotal) / $previousTotal) * 100, 2)
            : null;

        // Próximo domingo pendiente de pago (prioriza el ciclo cerrado más reciente sin pagar; si no hay, el actual)
        $dueCycle = BillingCycle::where('status', BillingCycleStatus::Closed->value)
            ->orderByDesc('starts_on')
            ->first() ?? $currentCycle;
        $dueTotal = (float) $dueCycle->items()->sum('line_total');

        // Acumulado del mes calendario actual (por order_date)
        $monthStart = $today->startOfMonth()->toDateString();
        $monthEnd = $today->endOfMonth()->toDateString();
        $currentMonthTotal = (float) DailyOrderItem::query()
            ->whereHas('dailyOrder', fn ($q) => $q->whereBetween('order_date', [$monthStart, $monthEnd]))
            ->sum('line_total');

        // Mayor alza semanal en el ciclo actual respecto al ciclo previo
        $pricesWithVar = $this->cycleService->getCyclePricesWithVariation($currentCycle);
        $topSpike = $pricesWithVar
            ->filter(fn (array $row) => $row['variation_pct'] !== null && $row['variation_pct'] > 0)
            ->sortByDesc('variation_pct')
            ->first();

        return [
            'current_cycle' => [
                'id' => $currentCycle->id,
                'starts_on' => $currentCycle->starts_on->toDateString(),
                'ends_on' => $currentCycle->ends_on->toDateString(),
                'payment_due_on' => $currentCycle->payment_due_on->toDateString(),
                'status' => $currentCycle->status->value,
                'total' => number_format($currentTotal, 2, '.', ''),
                'previous_total' => number_format($previousTotal, 2, '.', ''),
                'variation_pct' => $variationPct,
            ],
            'next_sunday_due' => [
                'cycle_id' => $dueCycle->id,
                'starts_on' => $dueCycle->starts_on->toDateString(),
                'ends_on' => $dueCycle->ends_on->toDateString(),
                'payment_due_on' => $dueCycle->payment_due_on->toDateString(),
                'status' => $dueCycle->status->value,
                'total' => number_format($dueTotal, 2, '.', ''),
            ],
            'current_month' => [
                'month' => $today->format('Y-m'),
                'total' => number_format($currentMonthTotal, 2, '.', ''),
            ],
            'top_price_spike' => $topSpike ? [
                'vegetable_id' => $topSpike['vegetable_id'],
                'name' => $topSpike['name'],
                'unit' => $topSpike['unit'],
                'previous_price' => $topSpike['previous_price'],
                'unit_price' => $topSpike['unit_price'],
                'variation_pct' => $topSpike['variation_pct'],
                'is_spike' => $topSpike['is_spike'],
            ] : null,
        ];
    }

    /**
     * Bloque 2: Serie histórica de gasto semanal o mensual.
     *
     * @return array<int, array<string, mixed>>
     */
    public function spending(string $granularity = 'weekly', int $limit = 12): array
    {
        $limit = max(1, min($limit, 52));

        if ($granularity === 'monthly') {
            $rows = DB::table('daily_order_items as doi')
                ->join('daily_orders as o', 'o.id', '=', 'doi.daily_order_id')
                ->selectRaw("to_char(date_trunc('month', o.order_date), 'YYYY-MM') as period_key")
                ->selectRaw('COALESCE(SUM(doi.line_total), 0) as total')
                ->groupBy('period_key')
                ->orderByDesc('period_key')
                ->limit($limit)
                ->get()
                ->reverse()
                ->values();

            return $rows->map(fn ($r): array => [
                'label' => $r->period_key,
                'period' => $r->period_key,
                'total' => number_format((float) $r->total, 2, '.', ''),
            ])->all();
        }

        $cycles = BillingCycle::query()
            ->withSum('items', 'line_total')
            ->orderByDesc('starts_on')
            ->limit($limit)
            ->get()
            ->reverse()
            ->values();

        return $cycles->map(fn (BillingCycle $c): array => [
            'cycle_id' => $c->id,
            'label' => $c->starts_on->format('d M').'–'.$c->ends_on->format('d M'),
            'starts_on' => $c->starts_on->toDateString(),
            'ends_on' => $c->ends_on->toDateString(),
            'status' => $c->status->value,
            'total' => number_format((float) ($c->items_sum_line_total ?? 0), 2, '.', ''),
        ])->all();
    }

    /**
     * Bloque 3: Curva histórica de precio semanal de una verdura específica.
     *
     * @return array<string, mixed>
     */
    public function priceHistory(int $vegetableId, int $limit = 12): array
    {
        $limit = max(1, min($limit, 52));
        $vegetable = Vegetable::findOrFail($vegetableId);

        $rows = WeeklyPrice::query()
            ->where('vegetable_id', $vegetable->id)
            ->join('billing_cycles as bc', 'bc.id', '=', 'weekly_prices.billing_cycle_id')
            ->select([
                'bc.id as cycle_id',
                'bc.starts_on',
                'bc.ends_on',
                'weekly_prices.unit_price',
            ])
            ->orderByDesc('bc.starts_on')
            ->limit($limit)
            ->get()
            ->reverse()
            ->values();

        $series = [];
        $prev = null;
        $values = [];

        foreach ($rows as $row) {
            $price = (float) $row->unit_price;
            $values[] = $price;
            $varPct = ($prev !== null && $prev > 0)
                ? round((($price - $prev) / $prev) * 100, 2)
                : null;

            $startsOn = CarbonImmutable::parse($row->starts_on);
            $series[] = [
                'cycle_id' => $row->cycle_id,
                'label' => $startsOn->format('d M'),
                'starts_on' => $startsOn->toDateString(),
                'ends_on' => CarbonImmutable::parse($row->ends_on)->toDateString(),
                'unit_price' => number_format($price, 2, '.', ''),
                'variation_pct' => $varPct,
                'is_spike' => $varPct !== null && $varPct >= 15.0,
            ];
            $prev = $price;
        }

        return [
            'vegetable' => [
                'id' => $vegetable->id,
                'name' => $vegetable->name,
                'unit' => $vegetable->unit,
                'category' => $vegetable->category,
            ],
            'stats' => [
                'min_price' => $values !== [] ? number_format(min($values), 2, '.', '') : null,
                'max_price' => $values !== [] ? number_format(max($values), 2, '.', '') : null,
                'avg_price' => $values !== [] ? number_format(array_sum($values) / count($values), 2, '.', '') : null,
                'latest_price' => $values !== [] ? number_format(end($values), 2, '.', '') : null,
            ],
            'series' => $series,
        ];
    }

    /**
     * Bloque 4: Ranking Top verduras por gasto + alertas de alza (>= 15% frente al ciclo anterior).
     *
     * @return array<string, mixed>
     */
    public function topVegetables(?string $from = null, ?string $to = null, int $limit = 10): array
    {
        $limit = max(1, min($limit, 30));

        $query = DB::table('daily_order_items as doi')
            ->join('daily_orders as o', 'o.id', '=', 'doi.daily_order_id')
            ->join('vegetables as v', 'v.id', '=', 'doi.vegetable_id')
            ->select([
                'v.id as vegetable_id',
                'v.name',
                'v.unit',
                'v.category',
            ])
            ->selectRaw('COALESCE(SUM(doi.quantity), 0) as total_quantity')
            ->selectRaw('COALESCE(SUM(doi.line_total), 0) as subtotal')
            ->groupBy('v.id', 'v.name', 'v.unit', 'v.category')
            ->orderByDesc('subtotal');

        if ($from) {
            $query->whereDate('o.order_date', '>=', $from);
        }
        if ($to) {
            $query->whereDate('o.order_date', '<=', $to);
        }

        $all = $query->get();
        $grandTotal = (float) $all->sum('subtotal');

        $tz = config('app.timezone', 'America/Bogota');
        $currentCycle = $this->cycleService->ensureCycleForDate(CarbonImmutable::now($tz));
        $variations = $this->cycleService->getCyclePricesWithVariation($currentCycle)->keyBy('vegetable_id');

        $ranking = $all->take($limit)->map(function ($row) use ($grandTotal, $variations): array {
            $sub = (float) $row->subtotal;
            $var = $variations->get($row->vegetable_id);

            return [
                'vegetable_id' => $row->vegetable_id,
                'name' => $row->name,
                'unit' => $row->unit,
                'category' => $row->category,
                'total_quantity' => number_format((float) $row->total_quantity, 3, '.', ''),
                'subtotal' => number_format($sub, 2, '.', ''),
                'share_pct' => $grandTotal > 0 ? round(($sub / $grandTotal) * 100, 1) : 0.0,
                'variation_pct' => $var['variation_pct'] ?? null,
                'is_spike' => (bool) ($var['is_spike'] ?? false),
            ];
        })->values()->all();

        $priceAlerts = $variations
            ->filter(fn (array $row) => $row['is_spike'])
            ->sortByDesc('variation_pct')
            ->values()
            ->all();

        return [
            'grand_total' => number_format($grandTotal, 2, '.', ''),
            'ranking' => $ranking,
            'price_alerts' => $priceAlerts,
        ];
    }
}
