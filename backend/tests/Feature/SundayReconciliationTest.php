<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\Vegetable;
use App\Services\BillingCycleService;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SundayReconciliationTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_can_reconcile_see_difference_export_csv_pay_and_reopen(): void
    {
        $admin = User::factory()->admin()->create();
        $operator = User::factory()->operator()->create();
        $papa = Vegetable::factory()->create(['name' => 'Papa pastusa', 'unit' => 'bulto']);
        $tomate = Vegetable::factory()->create(['name' => 'Tomate chonto', 'unit' => 'kg']);

        $service = app(BillingCycleService::class);
        $cycle = $service->ensureCycleForDate(CarbonImmutable::now('America/Bogota'));
        $service->updateWeeklyPrices($cycle, [
            ['vegetable_id' => $papa->id, 'unit_price' => 145000],
            ['vegetable_id' => $tomate->id, 'unit_price' => 4500],
        ], $admin, false);

        $this->actingAs($admin)->postJson('/api/orders', [
            'order_date' => $cycle->starts_on->toDateString(),
            'items' => [
                ['vegetable_id' => $papa->id, 'quantity' => 2],
                ['vegetable_id' => $tomate->id, 'quantity' => 10],
            ],
        ])->assertCreated();
        // Total = 2*145000 + 10*4500 = 290000 + 45000 = 335000.00

        // Operator blocked
        $this->actingAs($operator)->getJson("/api/cycles/{$cycle->id}/reconciliation")->assertForbidden();

        // Admin saves supplier billed = 350000 -> difference = +15000.00
        $res = $this->actingAs($admin)->postJson("/api/cycles/{$cycle->id}/reconcile", [
            'supplier_billed_amount' => 350000,
            'reconciliation_notes' => 'Revisar bulto de papa',
            'mark_as_paid' => false,
        ]);

        $res->assertOk()
            ->assertJsonPath('data.cycle.calculated_total', '335000.00')
            ->assertJsonPath('data.cycle.supplier_billed_amount', '350000.00')
            ->assertJsonPath('data.cycle.difference', '15000.00')
            ->assertJsonCount(2, 'data.by_vegetable')
            ->assertJsonCount(1, 'data.by_day');

        // Export CSV contains UTF-8 BOM & vegetable rows
        $csv = $this->actingAs($admin)->get("/api/cycles/{$cycle->id}/export.csv");
        $csv->assertOk();
        $content = $csv->streamedContent();
        $this->assertStringStartsWith("\xEF\xBB\xBF", $content);
        $this->assertStringContainsString('Papa pastusa', $content);
        $this->assertStringContainsString('335000.00', $content);

        // Pay & reopen
        $this->actingAs($admin)->postJson("/api/cycles/{$cycle->id}/reconcile", [
            'supplier_billed_amount' => 335000,
            'mark_as_paid' => true,
        ])->assertOk()->assertJsonPath('data.cycle.status', 'paid');

        $this->actingAs($admin)->postJson("/api/cycles/{$cycle->id}/reopen")
            ->assertOk()
            ->assertJsonPath('data.cycle.status', 'open')
            ->assertJsonPath('data.cycle.paid_at', null);
    }
}
