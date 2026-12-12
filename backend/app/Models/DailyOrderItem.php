<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'daily_order_id',
    'vegetable_id',
    'quantity',
    'unit_price',
    'price_overridden',
    'line_total',
])]
class DailyOrderItem extends Model
{
    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'quantity' => 'decimal:3',
            'unit_price' => 'decimal:2',
            'price_overridden' => 'boolean',
            'line_total' => 'decimal:2',
        ];
    }

    /**
     * @return BelongsTo<DailyOrder, $this>
     */
    public function dailyOrder(): BelongsTo
    {
        return $this->belongsTo(DailyOrder::class);
    }

    /**
     * @return BelongsTo<Vegetable, $this>
     */
    public function vegetable(): BelongsTo
    {
        return $this->belongsTo(Vegetable::class);
    }
}
