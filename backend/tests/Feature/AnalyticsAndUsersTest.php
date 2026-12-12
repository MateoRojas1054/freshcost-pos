<?php

namespace Tests\Feature;

use App\Enums\BillingCycleStatus;
use App\Models\User;
use App\Models\Vegetable;
use App\Services\BillingCycleService;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AnalyticsAndUsersTest extends TestCase
{
    use RefreshDatabase;

    public function test_analytics_returns_kpis_spending_price_history_and_spike_alerts(): void
    {
        $admin = User::factory()->admin()->create();
        $operator = User::factory()->operator()->create();
        $tomate = Vegetable::factory()->create(['name' => 'Tomate chonto', 'unit' => 'kg']);

        $service = app(BillingCycleService::class);
        $today = CarbonImmutable::now('America/Bogota');

        // Previous cycle: 3800
        $prev = $service->ensureCycleForDate($today->subWeek());
        $prev->update(['status' => BillingCycleStatus::Open]);
        $service->updateWeeklyPrices($prev, [['vegetable_id' => $tomate->id, 'unit_price' => 3800]], $admin, false);
        $this->actingAs($admin)->postJson('/api/orders', [
            'order_date' => $prev->starts_on->toDateString(),
            'items' => [['vegetable_id' => $tomate->id, 'quantity' => 10]],
        ])->assertCreated();
        $prev->update(['status' => BillingCycleStatus::Closed]);

        // Current cycle: 4500 (+18.42% spike!)
        $cur = $service->ensureCycleForDate($today);
        $service->updateWeeklyPrices($cur, [['vegetable_id' => $tomate->id, 'unit_price' => 4500]], $admin, false);
        $this->actingAs($admin)->postJson('/api/orders', [
            'order_date' => $cur->starts_on->toDateString(),
            'items' => [['vegetable_id' => $tomate->id, 'quantity' => 10]],
        ])->assertCreated();

        // Operator blocked from analytics
        $this->actingAs($operator)->getJson('/api/analytics/overview')->assertForbidden();

        // Overview KPIs
        $this->actingAs($admin)->getJson('/api/analytics/overview')
            ->assertOk()
            ->assertJsonPath('data.current_cycle.total', '45000.00')
            ->assertJsonPath('data.top_price_spike.name', 'Tomate chonto')
            ->assertJsonPath('data.top_price_spike.is_spike', true);

        // Spending weekly & monthly
        $this->actingAs($admin)->getJson('/api/analytics/spending?granularity=weekly&limit=8')
            ->assertOk()
            ->assertJsonCount(2, 'data');

        $this->actingAs($admin)->getJson('/api/analytics/spending?granularity=monthly&limit=6')
            ->assertOk();

        // Price history
        $this->actingAs($admin)->getJson("/api/analytics/price-history?vegetable_id={$tomate->id}")
            ->assertOk()
            ->assertJsonPath('data.stats.min_price', '3800.00')
            ->assertJsonPath('data.stats.max_price', '4500.00')
            ->assertJsonCount(2, 'data.series');

        // Top vegetables + spike alert
        $this->actingAs($admin)->getJson('/api/analytics/top-vegetables')
            ->assertOk()
            ->assertJsonPath('data.ranking.0.name', 'Tomate chonto')
            ->assertJsonCount(1, 'data.price_alerts');
    }

    public function test_admin_can_manage_users_and_cannot_deactivate_self(): void
    {
        $admin = User::factory()->admin()->create();
        $operator = User::factory()->operator()->create();

        $this->actingAs($operator)->getJson('/api/users')->assertForbidden();

        $created = $this->actingAs($admin)->postJson('/api/users', [
            'name' => 'Nuevo Operador',
            'email' => 'nuevo@freshcost.local',
            'role' => 'operator',
            'password' => 'ClaveSegura123',
        ]);
        $created->assertCreated()->assertJsonPath('data.role', 'operator');
        $newId = $created->json('data.id');

        $this->actingAs($admin)->patchJson("/api/users/{$newId}/toggle")
            ->assertOk()
            ->assertJsonPath('data.is_active', false);

        // Cannot self-deactivate
        $this->actingAs($admin)->patchJson("/api/users/{$admin->id}/toggle")
            ->assertStatus(409);
    }
}
