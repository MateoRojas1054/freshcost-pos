<?php

namespace App\Http\Resources;

use App\Models\DailyOrder;
use App\Models\DailyOrderItem;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin DailyOrder
 */
class DailyOrderResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $items = $this->items->map(fn (DailyOrderItem $item): array => [
            'id' => $item->id,
            'vegetable_id' => $item->vegetable_id,
            'vegetable_name' => $item->vegetable?->name,
            'unit' => $item->vegetable?->unit,
            'category' => $item->vegetable?->category,
            'quantity' => (string) $item->quantity,
            'unit_price' => (string) $item->unit_price,
            'price_overridden' => (bool) $item->price_overridden,
            'line_total' => (string) $item->line_total,
        ])->values();

        $totalCents = $this->items->sum(fn (DailyOrderItem $item) => (int) round(((float) $item->line_total) * 100));

        return [
            'id' => $this->id,
            'billing_cycle_id' => $this->billing_cycle_id,
            'order_date' => $this->order_date->toDateString(),
            'notes' => $this->notes,
            'recorded_by' => $this->recordedByUser?->name,
            'created_at' => $this->created_at?->toIso8601String(),
            'order_total' => number_format($totalCents / 100, 2, '.', ''),
            'items' => $items,
        ];
    }
}
