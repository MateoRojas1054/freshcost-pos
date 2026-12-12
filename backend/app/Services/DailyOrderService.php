<?php

namespace App\Services;

use App\Models\BillingCycle;
use App\Models\DailyOrder;
use App\Models\DailyOrderItem;
use App\Models\User;
use App\Models\WeeklyPrice;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;

class DailyOrderService
{
    public function __construct(
        private readonly BillingCycleService $cycleService,
    ) {}

    /**
     * @param  array{order_date: string, notes?: ?string, items: array<int, array<string, mixed>>}  $data
     */
    public function createOrder(array $data, User $actor): DailyOrder
    {
        $orderDate = CarbonImmutable::parse($data['order_date'], config('app.timezone', 'America/Bogota'));
        $cycle = $this->cycleService->ensureCycleForDate($orderDate);

        $this->assertCycleWritable($cycle, $actor);

        return DB::transaction(function () use ($cycle, $orderDate, $data, $actor): DailyOrder {
            $order = DailyOrder::create([
                'billing_cycle_id' => $cycle->id,
                'order_date' => $orderDate->toDateString(),
                'notes' => $data['notes'] ?? null,
                'recorded_by' => $actor->id,
            ]);

            $this->syncItems($order, $cycle, $data['items']);

            return $order->load(['items.vegetable', 'recordedByUser:id,name']);
        });
    }

    /**
     * @param  array{notes?: ?string, items: array<int, array<string, mixed>>}  $data
     */
    public function updateOrder(DailyOrder $order, array $data, User $actor): DailyOrder
    {
        $cycle = $order->billingCycle;
        $this->assertCycleWritable($cycle, $actor);

        return DB::transaction(function () use ($order, $cycle, $data, $actor): DailyOrder {
            if (array_key_exists('notes', $data)) {
                $order->notes = $data['notes'];
                $order->save();
            }

            $order->items()->delete();
            $this->syncItems($order, $cycle, $data['items']);

            return $order->fresh(['items.vegetable', 'recordedByUser:id,name']);
        });
    }

    public function deleteOrder(DailyOrder $order, User $actor): void
    {
        $this->assertCycleWritable($order->billingCycle, $actor);
        $order->delete();
    }

    private function assertCycleWritable(BillingCycle $cycle, User $actor): void
    {
        if ($cycle->isPaid()) {
            throw new ConflictHttpException('No se pueden modificar entregas de un ciclo ya pagado.');
        }

        if ($actor->isOperator() && ! $cycle->isOpen()) {
            throw new ConflictHttpException('El ciclo ya está en corte; solo un administrador puede modificar entregas.');
        }
    }

    /**
     * @param  array<int, array<string, mixed>>  $items
     */
    private function syncItems(DailyOrder $order, BillingCycle $cycle, array $items): void
    {
        $weeklyPrices = WeeklyPrice::where('billing_cycle_id', $cycle->id)
            ->pluck('unit_price', 'vegetable_id');

        foreach ($items as $entry) {
            $vegId = (int) $entry['vegetable_id'];
            $qty = number_format((float) $entry['quantity'], 3, '.', '');

            $weeklyPrice = number_format((float) $weeklyPrices->get($vegId, '0.00'), 2, '.', '');
            $hasSubmittedPrice = array_key_exists('unit_price', $entry)
                && $entry['unit_price'] !== null
                && $entry['unit_price'] !== '';

            $unitPrice = $hasSubmittedPrice
                ? number_format((float) $entry['unit_price'], 2, '.', '')
                : $weeklyPrice;

            $priceOverridden = $hasSubmittedPrice
                && (! empty($entry['price_overridden']) || abs((float) $unitPrice - (float) $weeklyPrice) > 0.001);

            $lineTotal = $this->cycleService->multiplyMoney($qty, $unitPrice);

            DailyOrderItem::create([
                'daily_order_id' => $order->id,
                'vegetable_id' => $vegId,
                'quantity' => $qty,
                'unit_price' => $unitPrice,
                'price_overridden' => $priceOverridden,
                'line_total' => $lineTotal,
            ]);
        }
    }
}
