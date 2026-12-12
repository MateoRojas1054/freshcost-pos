<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('daily_order_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('daily_order_id')->constrained('daily_orders')->cascadeOnDelete();
            $table->foreignId('vegetable_id')->constrained('vegetables')->restrictOnDelete()->index();
            $table->decimal('quantity', 10, 3);
            $table->decimal('unit_price', 12, 2);
            $table->boolean('price_overridden')->default(false);
            $table->decimal('line_total', 14, 2);
            $table->timestamps();

            $table->unique(['daily_order_id', 'vegetable_id'], 'uq_daily_order_items_order_veg');
        });

        DB::statement('ALTER TABLE daily_order_items ADD CONSTRAINT chk_daily_order_items_qty CHECK (quantity > 0)');
        DB::statement('ALTER TABLE daily_order_items ADD CONSTRAINT chk_daily_order_items_price CHECK (unit_price >= 0)');
        DB::statement('ALTER TABLE daily_order_items ADD CONSTRAINT chk_daily_order_items_total CHECK (line_total >= 0)');
    }

    public function down(): void
    {
        Schema::dropIfExists('daily_order_items');
    }
};
