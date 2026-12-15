<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        DB::statement('ALTER TABLE billing_cycles DROP CONSTRAINT IF EXISTS chk_billing_cycles_dates');
        DB::statement('ALTER TABLE billing_cycles ADD CONSTRAINT chk_billing_cycles_dates CHECK (ends_on = starts_on + 6 AND payment_due_on = ends_on + 6)');
    }

    public function down(): void
    {
        DB::statement('ALTER TABLE billing_cycles DROP CONSTRAINT IF EXISTS chk_billing_cycles_dates');
        DB::statement('ALTER TABLE billing_cycles ADD CONSTRAINT chk_billing_cycles_dates CHECK (ends_on = starts_on + 4 AND payment_due_on = ends_on)');
    }
};
