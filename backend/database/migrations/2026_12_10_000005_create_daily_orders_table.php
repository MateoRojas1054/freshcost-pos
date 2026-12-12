<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('daily_orders', function (Blueprint $table) {
            $table->id();
            $table->foreignId('billing_cycle_id')->constrained('billing_cycles')->cascadeOnDelete();
            $table->date('order_date');
            $table->text('notes')->nullable();
            $table->foreignId('recorded_by')->constrained('users')->restrictOnDelete();
            $table->timestamps();

            $table->index(['billing_cycle_id', 'order_date'], 'idx_daily_orders_cycle_date');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('daily_orders');
    }
};
