<?php

namespace App\Services;

use App\Enums\BillingCycleStatus;
use App\Models\BillingCycle;
use App\Models\DailyOrderItem;
use App\Models\User;
use App\Models\Vegetable;
use App\Models\WeeklyPrice;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;

class BillingCycleService
{
    /**
     * Calcula la ventana contable semanal del restaurante:
     * Pedidos regulares: Miércoles (starts_on) -> Domingo (ends_on, +4 días) con pago ese mismo Domingo (payment_due_on).
     * Pedidos excepcionales en Lunes/Martes se asignan al ciclo que cierra el Domingo siguiente.
     *
     * @return array{starts_on: CarbonImmutable, ends_on: CarbonImmutable, payment_due_on: CarbonImmutable}
     */
    public function resolveWindowForDate(CarbonInterface $date): array
    {
        $tz = config('app.timezone', 'America/Bogota');
        $local = CarbonImmutable::instance($date)->setTimezone($tz)->startOfDay();

        // ISO weekday: 1=Lun, 2=Mar, 3=Mié, 4=Jue, 5=Vie, 6=Sáb, 7=Dom
        $daysUntilSunday = 7 - $local->dayOfWeekIso;
        $endsOn = $local->addDays($daysUntilSunday);
        $startsOn = $endsOn->subDays(4);
        $paymentDueOn = $endsOn;

        return [
            'starts_on' => $startsOn,
            'ends_on' => $endsOn,
            'payment_due_on' => $paymentDueOn,
        ];
    }

    /**
     * Obtiene o crea el ciclo semanal correspondiente a una fecha y hereda tarifas del ciclo anterior.
     */
    public function ensureCycleForDate(CarbonInterface $date): BillingCycle
    {
        $window = $this->resolveWindowForDate($date);
        $startsOnStr = $window['starts_on']->toDateString();
        $endsOnStr = $window['ends_on']->toDateString();

        $existing = BillingCycle::whereDate('starts_on', $startsOnStr)
            ->whereDate('ends_on', $endsOnStr)
            ->first();

        if ($existing) {
            return $existing;
        }

        return DB::transaction(function () use ($window, $startsOnStr, $endsOnStr): BillingCycle {
            $today = CarbonImmutable::now(config('app.timezone', 'America/Bogota'))->startOfDay();
            $initialStatus = $window['ends_on']->lt($today)
                ? BillingCycleStatus::Closed
                : BillingCycleStatus::Open;

            $cycle = BillingCycle::create([
                'starts_on' => $startsOnStr,
                'ends_on' => $endsOnStr,
                'payment_due_on' => $window['payment_due_on']->toDateString(),
                'status' => $initialStatus,
            ]);

            $this->inheritPreviousPrices($cycle);

            return $cycle;
        });
    }

    /**
     * Cierra automáticamente ciclos abiertos cuya fecha de cierre (domingo) ya pasó.
     */
    public function closePastOpenCycles(): void
    {
        $today = CarbonImmutable::now(config('app.timezone', 'America/Bogota'))->toDateString();

        BillingCycle::where('status', BillingCycleStatus::Open->value)
            ->whereDate('ends_on', '<', $today)
            ->update(['status' => BillingCycleStatus::Closed->value]);
    }

    /**
     * Clona precios del ciclo previo más reciente para cada verdura activa.
     */
    public function inheritPreviousPrices(BillingCycle $cycle): void
    {
        $previousCycle = BillingCycle::whereDate('starts_on', '<', $cycle->starts_on->toDateString())
            ->orderByDesc('starts_on')
            ->first();

        $prevPrices = $previousCycle
            ? WeeklyPrice::where('billing_cycle_id', $previousCycle->id)->pluck('unit_price', 'vegetable_id')
            : collect();

        $activeVegetableIds = Vegetable::where('is_active', true)->pluck('id');
        $now = now();
        $rows = [];

        foreach ($activeVegetableIds as $vegId) {
            $rows[] = [
                'billing_cycle_id' => $cycle->id,
                'vegetable_id' => $vegId,
                'unit_price' => $prevPrices->get($vegId, '0.00'),
                'updated_by' => null,
                'created_at' => $now,
                'updated_at' => $now,
            ];
        }

        if ($rows !== []) {
            WeeklyPrice::upsert($rows, ['billing_cycle_id', 'vegetable_id'], ['unit_price', 'updated_at']);
        }
    }

    /**
     * Obtiene la tarifa de un ciclo junto con el precio del ciclo previo y el % de variación.
     *
     * @return Collection<int, array<string, mixed>>
     */
    public function getCyclePricesWithVariation(BillingCycle $cycle): Collection
    {
        $previousCycle = BillingCycle::whereDate('starts_on', '<', $cycle->starts_on->toDateString())
            ->orderByDesc('starts_on')
            ->first();

        $currentMap = WeeklyPrice::where('billing_cycle_id', $cycle->id)
            ->pluck('unit_price', 'vegetable_id');

        $previousMap = $previousCycle
            ? WeeklyPrice::where('billing_cycle_id', $previousCycle->id)->pluck('unit_price', 'vegetable_id')
            : collect();

        $vegetables = Vegetable::query()
            ->where(function ($q) use ($currentMap) {
                $q->where('is_active', true)
                    ->orWhereIn('id', $currentMap->keys());
            })
            ->orderBy('name')
            ->get();

        return $vegetables->map(function (Vegetable $veg) use ($currentMap, $previousMap): array {
            $current = $currentMap->has($veg->id) ? (string) $currentMap->get($veg->id) : '0.00';
            $previous = $previousMap->has($veg->id) ? (string) $previousMap->get($veg->id) : null;

            $variationPct = null;
            if ($previous !== null && (float) $previous > 0) {
                $variationPct = round((((float) $current - (float) $previous) / (float) $previous) * 100, 2);
            }

            return [
                'vegetable_id' => $veg->id,
                'name' => $veg->name,
                'unit' => $veg->unit,
                'category' => $veg->category,
                'is_active' => $veg->is_active,
                'previous_price' => $previous,
                'unit_price' => number_format((float) $current, 2, '.', ''),
                'variation_pct' => $variationPct,
                'is_spike' => $variationPct !== null && $variationPct >= 15.0,
            ];
        });
    }

    /**
     * Actualiza la tarifa semanal en lote y opcionalmente recalcula líneas no sobrescritas si el ciclo está abierto.
     *
     * @param  array<int, array{vegetable_id: int, unit_price: numeric}>  $prices
     * @return array{updated_count: int, recalculated_items_count: int}
     */
    public function updateWeeklyPrices(
        BillingCycle $cycle,
        array $prices,
        User $actor,
        bool $syncOpenItems = true
    ): array {
        if ($cycle->isPaid()) {
            throw new ConflictHttpException('No se pueden editar tarifas de un ciclo ya pagado. Reábrelo primero.');
        }

        return DB::transaction(function () use ($cycle, $prices, $actor, $syncOpenItems): array {
            $recalculated = 0;

            foreach ($prices as $entry) {
                $vegId = (int) $entry['vegetable_id'];
                $price = number_format((float) $entry['unit_price'], 2, '.', '');

                WeeklyPrice::updateOrCreate(
                    [
                        'billing_cycle_id' => $cycle->id,
                        'vegetable_id' => $vegId,
                    ],
                    [
                        'unit_price' => $price,
                        'updated_by' => $actor->id,
                    ]
                );

                if ($syncOpenItems && $cycle->isOpen()) {
                    $items = DailyOrderItem::query()
                        ->where('vegetable_id', $vegId)
                        ->where('price_overridden', false)
                        ->whereHas('dailyOrder', fn ($q) => $q->where('billing_cycle_id', $cycle->id))
                        ->get();

                    foreach ($items as $item) {
                        $lineTotal = $this->multiplyMoney((string) $item->quantity, $price);
                        $item->update([
                            'unit_price' => $price,
                            'line_total' => $lineTotal,
                        ]);
                        $recalculated++;
                    }
                }
            }

            return [
                'updated_count' => count($prices),
                'recalculated_items_count' => $recalculated,
            ];
        });
    }

    /**
     * Construye el resumen completo de conciliación del domingo (por verdura y día por día).
     *
     * @return array<string, mixed>
     */
    public function buildReconciliationSummary(BillingCycle $cycle): array
    {
        $orders = $cycle->dailyOrders()
            ->with(['items.vegetable', 'recordedByUser:id,name'])
            ->orderBy('order_date')
            ->orderBy('id')
            ->get();

        $weeklyPriceMap = WeeklyPrice::where('billing_cycle_id', $cycle->id)
            ->pluck('unit_price', 'vegetable_id');

        $calculatedCents = 0;
        $byVegetable = [];
        $byDay = [];

        foreach ($orders as $order) {
            $dateKey = $order->order_date->toDateString();

            if (! isset($byDay[$dateKey])) {
                $byDay[$dateKey] = [
                    'order_date' => $dateKey,
                    'orders_count' => 0,
                    'day_total_cents' => 0,
                    'orders' => [],
                ];
            }

            $orderCents = 0;
            $orderItems = [];

            foreach ($order->items as $item) {
                $lineCents = (int) round(((float) $item->line_total) * 100);
                $orderCents += $lineCents;
                $calculatedCents += $lineCents;

                $veg = $item->vegetable;
                $orderItems[] = [
                    'id' => $item->id,
                    'vegetable_id' => $item->vegetable_id,
                    'name' => $veg->name,
                    'unit' => $veg->unit,
                    'quantity' => (string) $item->quantity,
                    'unit_price' => (string) $item->unit_price,
                    'price_overridden' => (bool) $item->price_overridden,
                    'line_total' => (string) $item->line_total,
                ];

                if (! isset($byVegetable[$veg->id])) {
                    $byVegetable[$veg->id] = [
                        'vegetable_id' => $veg->id,
                        'name' => $veg->name,
                        'unit' => $veg->unit,
                        'category' => $veg->category,
                        'total_quantity_milli' => 0,
                        'weekly_price' => (string) ($weeklyPriceMap->get($veg->id, $item->unit_price)),
                        'has_price_override' => false,
                        'subtotal_cents' => 0,
                    ];
                }

                $byVegetable[$veg->id]['total_quantity_milli'] += (int) round(((float) $item->quantity) * 1000);
                $byVegetable[$veg->id]['subtotal_cents'] += $lineCents;
                if ($item->price_overridden) {
                    $byVegetable[$veg->id]['has_price_override'] = true;
                }
            }

            $byDay[$dateKey]['orders_count']++;
            $byDay[$dateKey]['day_total_cents'] += $orderCents;
            $byDay[$dateKey]['orders'][] = [
                'id' => $order->id,
                'notes' => $order->notes,
                'recorded_by' => $order->recordedByUser?->name,
                'order_total' => number_format($orderCents / 100, 2, '.', ''),
                'items' => $orderItems,
            ];
        }

        $calculatedTotal = number_format($calculatedCents / 100, 2, '.', '');
        $supplierBilled = $cycle->supplier_billed_amount !== null
            ? number_format((float) $cycle->supplier_billed_amount, 2, '.', '')
            : null;
        $difference = $supplierBilled !== null
            ? number_format(((int) round((float) $supplierBilled * 100) - $calculatedCents) / 100, 2, '.', '')
            : null;

        $vegList = collect($byVegetable)
            ->sortByDesc('subtotal_cents')
            ->values()
            ->map(fn (array $row): array => [
                'vegetable_id' => $row['vegetable_id'],
                'name' => $row['name'],
                'unit' => $row['unit'],
                'category' => $row['category'],
                'total_quantity' => number_format($row['total_quantity_milli'] / 1000, 3, '.', ''),
                'weekly_price' => number_format((float) $row['weekly_price'], 2, '.', ''),
                'has_price_override' => $row['has_price_override'],
                'subtotal' => number_format($row['subtotal_cents'] / 100, 2, '.', ''),
            ])
            ->all();

        $dayList = collect($byDay)
            ->values()
            ->map(fn (array $day): array => [
                'order_date' => $day['order_date'],
                'orders_count' => $day['orders_count'],
                'day_total' => number_format($day['day_total_cents'] / 100, 2, '.', ''),
                'orders' => $day['orders'],
            ])
            ->all();

        return [
            'cycle' => [
                'id' => $cycle->id,
                'starts_on' => $cycle->starts_on->toDateString(),
                'ends_on' => $cycle->ends_on->toDateString(),
                'payment_due_on' => $cycle->payment_due_on->toDateString(),
                'status' => $cycle->status->value,
                'calculated_total' => $calculatedTotal,
                'supplier_billed_amount' => $supplierBilled,
                'difference' => $difference,
                'reconciliation_notes' => $cycle->reconciliation_notes,
                'paid_at' => $cycle->paid_at?->toIso8601String(),
                'orders_count' => $orders->count(),
                'days_count' => count($dayList),
                'vegetables_count' => count($vegList),
            ],
            'by_vegetable' => $vegList,
            'by_day' => $dayList,
        ];
    }

    public function reconcile(
        BillingCycle $cycle,
        ?float $supplierBilledAmount,
        ?string $notes,
        bool $markAsPaid,
        User $actor
    ): BillingCycle {
        if ($cycle->isPaid()) {
            throw new ConflictHttpException('Este ciclo ya está pagado. Reábrelo primero para modificarlo.');
        }

        $cycle->supplier_billed_amount = $supplierBilledAmount !== null
            ? number_format($supplierBilledAmount, 2, '.', '')
            : $cycle->supplier_billed_amount;
        $cycle->reconciliation_notes = $notes;

        if ($markAsPaid) {
            $cycle->status = BillingCycleStatus::Paid;
            $cycle->paid_at = now();
            $cycle->paid_by = $actor->id;
        }

        $cycle->save();

        return $cycle->fresh();
    }

    public function reopen(BillingCycle $cycle): BillingCycle
    {
        if (! $cycle->isPaid()) {
            throw new ConflictHttpException('Solo se pueden reabrir ciclos marcados como pagados.');
        }

        $today = CarbonImmutable::now(config('app.timezone', 'America/Bogota'))->startOfDay();
        $cycle->status = $cycle->ends_on->lt($today)
            ? BillingCycleStatus::Closed
            : BillingCycleStatus::Open;
        $cycle->paid_at = null;
        $cycle->paid_by = null;
        $cycle->save();

        return $cycle->fresh();
    }

    public function multiplyMoney(string $quantity, string $unitPrice): string
    {
        $qtyMilli = (int) round((float) $quantity * 1000);
        $priceCents = (int) round((float) $unitPrice * 100);
        $totalCents = (int) round(($qtyMilli * $priceCents) / 1000);

        return number_format($totalCents / 100, 2, '.', '');
    }
}
