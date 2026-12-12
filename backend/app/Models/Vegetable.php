<?php

namespace App\Models;

use Database\Factories\VegetableFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

#[Fillable(['name', 'unit', 'category', 'is_active'])]
class Vegetable extends Model
{
    /** @use HasFactory<VegetableFactory> */
    use HasFactory;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
        ];
    }

    /**
     * @return HasMany<WeeklyPrice, $this>
     */
    public function weeklyPrices(): HasMany
    {
        return $this->hasMany(WeeklyPrice::class);
    }

    /**
     * @return HasMany<DailyOrderItem, $this>
     */
    public function dailyOrderItems(): HasMany
    {
        return $this->hasMany(DailyOrderItem::class);
    }
}
