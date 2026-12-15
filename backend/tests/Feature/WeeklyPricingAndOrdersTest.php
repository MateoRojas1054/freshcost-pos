<?php

namespace Tests\Feature;

use App\Enums\BillingCycleStatus;
use App\Models\DailyOrderItem;
use App\Models\User;
use App\Models\Vegetable;
use App\Services\BillingCycleService;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class WeeklyPricingAndOrdersTest extends TestCase
{
    use RefreshDatabase;

    public function test_new_cycle_inherits_prices_and_operator_can_enter_delivery_unit_price_but_not_edit_weekly_tariff(): void
    {
        $admin = User::factory()->admin()->create();
        $operator = User::factory()->operator()->create();
        $tomate = Vegetable::factory()->create(['name' => 'Tomate chonto', 'unit' => 'kg']);
        $cebolla = Vegetable::factory()->create(['name' => 'Cebolla cabezona', 'unit' => 'kg']);

        $service = app(BillingCycleService::class);
        $today = CarbonImmutable::now('America/Bogota')->startOfDay();
        $prevCycle = $service->ensureCycleForDate($today->subWeek());
        $prevCycle->update(['status' => BillingCycleStatus::Open]);
        $service->updateWeeklyPrices($prevCycle, [
            ['vegetable_id' => $tomate->id, 'unit_price' => 3800],
            ['vegetable_id' => $cebolla->id, 'unit_price' => 3000],
        ], $admin, false);

        // Next cycle (current open Mar–Lun) inherits 3800 & 3000 automatically
        $curCycle = $service->ensureCycleForDate($today);
        $this->assertDatabaseHas('weekly_prices', [
            'billing_cycle_id' => $curCycle->id,
            'vegetable_id' => $tomate->id,
            'unit_price' => '3800.00',
        ]);

        // Operator CAN read reference prices for pre-fill, CANNOT bulk-edit weekly tariff
        $this->actingAs($operator)->getJson("/api/cycles/{$curCycle->id}/prices")->assertOk();
        $this->actingAs($operator)->putJson("/api/cycles/{$curCycle->id}/prices", [
            'prices' => [['vegetable_id' => $tomate->id, 'unit_price' => 5000]],
        ])->assertForbidden();

        // Operator enters quantity (2 kg) + custom unit_price (5000), plus another item inheriting 3000
        $orderRes = $this->actingAs($operator)->postJson('/api/orders', [
            'order_date' => $curCycle->starts_on->toDateString(),
            'notes' => 'Entrega mañana',
            'items' => [
                [
                    'vegetable_id' => $tomate->id,
                    'quantity' => 2,
                    'unit_price' => 5000,
                    'price_overridden' => true,
                ],
                [
                    'vegetable_id' => $cebolla->id,
                    'quantity' => 3,
                ],
            ],
        ]);

        $orderRes->assertCreated()
            ->assertJsonPath('data.items.0.quantity', '2.000')
            ->assertJsonPath('data.items.0.unit_price', '5000.00')
            ->assertJsonPath('data.items.0.line_total', '10000.00')
            ->assertJsonPath('data.items.1.unit_price', '3000.00')
            ->assertJsonPath('data.items.1.line_total', '9000.00')
            ->assertJsonPath('data.order_total', '19000.00');

        $this->assertDatabaseHas('daily_order_items', [
            'vegetable_id' => $tomate->id,
            'unit_price' => '5000.00',
            'price_overridden' => true,
            'line_total' => '10000.00',
        ]);

        $this->assertDatabaseHas('daily_order_items', [
            'vegetable_id' => $cebolla->id,
            'unit_price' => '3000.00',
            'price_overridden' => false,
            'line_total' => '9000.00',
        ]);
    }

    public function test_admin_price_update_recalculates_non_overridden_items_only_and_paid_cycle_is_locked(): void
    {
        $admin = User::factory()->admin()->create();
        $tomate = Vegetable::factory()->create(['name' => 'Tomate chonto', 'unit' => 'kg']);
        $service = app(BillingCycleService::class);

        $today = CarbonImmutable::now('America/Bogota');
        $cycle = $service->ensureCycleForDate($today);
        $service->updateWeeklyPrices($cycle, [
            ['vegetable_id' => $tomate->id, 'unit_price' => 4000],
        ], $admin, false);

        // Order 1: regular tariff
        $o1 = $this->actingAs($admin)->postJson('/api/orders', [
            'order_date' => $cycle->starts_on->toDateString(),
            'items' => [['vegetable_id' => $tomate->id, 'quantity' => 2.5]],
        ])->assertCreated();
        $this->assertSame('10000.00', $o1->json('data.order_total'));

        // Order 2: admin overrides day price to 4700
        $o2 = $this->actingAs($admin)->postJson('/api/orders', [
            'order_date' => $cycle->starts_on->addDay()->toDateString(),
            'items' => [[
                'vegetable_id' => $tomate->id,
                'quantity' => 2.0,
                'unit_price' => 4700,
                'price_overridden' => true,
            ]],
        ])->assertCreated();
        $this->assertSame('9400.00', $o2->json('data.order_total'));

        // Admin updates weekly tariff to 4500 with sync_open_items = true
        $this->actingAs($admin)->putJson("/api/cycles/{$cycle->id}/prices", [
            'sync_open_items' => true,
            'prices' => [['vegetable_id' => $tomate->id, 'unit_price' => 4500]],
        ])->assertOk()->assertJsonPath('meta.recalculated_items_count', 1);

        // Order 1 updated to 2.5 * 4500 = 11250.00; Order 2 stayed 9400.00!
        $this->assertSame('11250.00', (string) DailyOrderItem::where('daily_order_id', $o1->json('data.id'))->value('line_total'));
        $this->assertSame('9400.00', (string) DailyOrderItem::where('daily_order_id', $o2->json('data.id'))->value('line_total'));

        // Mark cycle as paid -> edits must return 409 Conflict
        $this->actingAs($admin)->postJson("/api/cycles/{$cycle->id}/reconcile", [
            'supplier_billed_amount' => 20650,
            'mark_as_paid' => true,
        ])->assertOk();

        $this->actingAs($admin)->putJson("/api/cycles/{$cycle->id}/prices", [
            'prices' => [['vegetable_id' => $tomate->id, 'unit_price' => 5000]],
        ])->assertStatus(409);

        $this->actingAs($admin)->postJson('/api/orders', [
            'order_date' => $cycle->starts_on->toDateString(),
            'items' => [['vegetable_id' => $tomate->id, 'quantity' => 1]],
        ])->assertStatus(409);
    }

    public function test_tuesday_starts_cycle_and_monday_closes_cycle_with_following_sunday_payment(): void
    {
        $operator = User::factory()->operator()->create();
        $tomate = Vegetable::factory()->create(['name' => 'Tomate chonto', 'unit' => 'kg']);

        $tuesday = CarbonImmutable::now('America/Bogota')->next(CarbonImmutable::TUESDAY);
        $expectedEnd = $tuesday->addDays(6);
        $expectedPayment = $expectedEnd->addDays(6);

        $resTue = $this->actingAs($operator)->postJson('/api/orders', [
            'order_date' => $tuesday->toDateString(),
            'notes' => 'Pedido inicio martes',
            'items' => [
                ['vegetable_id' => $tomate->id, 'quantity' => 5, 'unit_price' => 4000],
            ],
        ]);

        $resTue->assertCreated()
            ->assertJsonPath('data.order_date', $tuesday->toDateString())
            ->assertJsonPath('data.order_total', '20000.00');

        $resMon = $this->actingAs($operator)->postJson('/api/orders', [
            'order_date' => $expectedEnd->toDateString(),
            'notes' => 'Pedido cierre lunes',
            'items' => [
                ['vegetable_id' => $tomate->id, 'quantity' => 2, 'unit_price' => 4000],
            ],
        ]);

        $resMon->assertCreated();
        $this->assertSame($resTue->json('data.billing_cycle_id'), $resMon->json('data.billing_cycle_id'));

        $this->assertDatabaseHas('billing_cycles', [
            'id' => $resTue->json('data.billing_cycle_id'),
            'starts_on' => $tuesday->toDateString(),
            'ends_on' => $expectedEnd->toDateString(),
            'payment_due_on' => $expectedPayment->toDateString(),
        ]);
    }
}
