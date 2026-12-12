<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('weekly_prices', function (Blueprint $table) {
            $table->id();
            $table->foreignId('billing_cycle_id')->constrained('billing_cycles')->cascadeOnDelete();
            $table->foreignId('vegetable_id')->constrained('vegetables')->restrictOnDelete();
            $table->decimal('unit_price', 12, 2);
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->unique(['billing_cycle_id', 'vegetable_id'], 'uq_weekly_prices_cycle_veg');
        });

        DB::statement('ALTER TABLE weekly_prices ADD CONSTRAINT chk_weekly_prices_unit_price CHECK (unit_price >= 0)');
    }

    public function down(): void
    {
        Schema::dropIfExists('weekly_prices');
    }
};
