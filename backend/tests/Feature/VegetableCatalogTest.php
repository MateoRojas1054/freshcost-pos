<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\Vegetable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class VegetableCatalogTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_can_crud_and_toggle_vegetables(): void
    {
        $admin = User::factory()->admin()->create();

        $create = $this->actingAs($admin)->postJson('/api/vegetables', [
            'name' => 'Tomate chonto',
            'unit' => 'kg',
            'category' => 'Frutos',
        ]);
        $create->assertCreated()->assertJsonPath('data.name', 'Tomate chonto');
        $vegId = $create->json('data.id');

        // Duplicate name rejected
        $this->actingAs($admin)->postJson('/api/vegetables', [
            'name' => 'Tomate chonto',
            'unit' => 'kg',
        ])->assertUnprocessable();

        // Update
        $this->actingAs($admin)->putJson("/api/vegetables/{$vegId}", [
            'name' => 'Tomate chonto maduro',
            'unit' => 'kg',
            'category' => 'Frutos',
        ])->assertOk()->assertJsonPath('data.name', 'Tomate chonto maduro');

        // Toggle inactive (never hard-deletes)
        $this->actingAs($admin)->patchJson("/api/vegetables/{$vegId}/toggle")
            ->assertOk()
            ->assertJsonPath('data.is_active', false);

        $this->assertDatabaseHas('vegetables', [
            'id' => $vegId,
            'is_active' => false,
        ]);
    }

    public function test_operator_cannot_modify_catalog_and_only_sees_active_without_prices(): void
    {
        $operator = User::factory()->operator()->create();
        Vegetable::factory()->create(['name' => 'Cilantro', 'is_active' => true]);
        Vegetable::factory()->inactive()->create(['name' => 'Espinaca vieja']);

        $this->actingAs($operator)->postJson('/api/vegetables', [
            'name' => 'No permitido',
            'unit' => 'kg',
        ])->assertForbidden();

        $list = $this->actingAs($operator)->getJson('/api/vegetables');
        $list->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.name', 'Cilantro')
            ->assertJsonMissingPath('data.0.latest_price');
    }
}
