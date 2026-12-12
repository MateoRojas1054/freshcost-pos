<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('billing_cycles', function (Blueprint $table) {
            $table->id();
            $table->date('starts_on');
            $table->date('ends_on');
            $table->date('payment_due_on')->index();
            $table->string('status', 20)->default('open')->index();
            $table->decimal('supplier_billed_amount', 12, 2)->nullable();
            $table->text('reconciliation_notes')->nullable();
            $table->timestamp('paid_at')->nullable();
            $table->foreignId('paid_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();

            $table->unique(['starts_on', 'ends_on'], 'uq_billing_cycles_window');
        });

        DB::statement("ALTER TABLE billing_cycles ADD CONSTRAINT chk_billing_cycles_status CHECK (status IN ('open', 'closed', 'paid'))");
        DB::statement('ALTER TABLE billing_cycles ADD CONSTRAINT chk_billing_cycles_dates CHECK (ends_on = starts_on + 6 AND payment_due_on = ends_on + 5)');
        DB::statement('ALTER TABLE billing_cycles ADD CONSTRAINT chk_billing_cycles_billed CHECK (supplier_billed_amount IS NULL OR supplier_billed_amount >= 0)');
    }

    public function down(): void
    {
        Schema::dropIfExists('billing_cycles');
    }
};
