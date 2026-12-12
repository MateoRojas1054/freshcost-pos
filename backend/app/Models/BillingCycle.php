<?php

namespace App\Models;

use App\Enums\BillingCycleStatus;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasManyThrough;

#[Fillable([
    'starts_on',
    'ends_on',
    'payment_due_on',
    'status',
    'supplier_billed_amount',
    'reconciliation_notes',
    'paid_at',
    'paid_by',
])]
class BillingCycle extends Model
{
    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'starts_on' => 'date:Y-m-d',
            'ends_on' => 'date:Y-m-d',
            'payment_due_on' => 'date:Y-m-d',
            'status' => BillingCycleStatus::class,
            'supplier_billed_amount' => 'decimal:2',
            'paid_at' => 'datetime',
        ];
    }

    public function isPaid(): bool
    {
        return $this->status === BillingCycleStatus::Paid;
    }

    public function isOpen(): bool
    {
        return $this->status === BillingCycleStatus::Open;
    }

    /**
     * @return BelongsTo<User, $this>
     */
    public function paidByUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'paid_by');
    }

    /**
     * @return HasMany<WeeklyPrice, $this>
     */
    public function weeklyPrices(): HasMany
    {
        return $this->hasMany(WeeklyPrice::class);
    }

    /**
     * @return HasMany<DailyOrder, $this>
     */
    public function dailyOrders(): HasMany
    {
        return $this->hasMany(DailyOrder::class);
    }

    /**
     * @return HasManyThrough<DailyOrderItem, DailyOrder, $this>
     */
    public function items(): HasManyThrough
    {
        return $this->hasManyThrough(DailyOrderItem::class, DailyOrder::class);
    }
}
