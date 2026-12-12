<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class AuthAndRolesTest extends TestCase
{
    use RefreshDatabase;

    public function test_active_admin_can_login_fetch_me_and_logout(): void
    {
        $admin = User::factory()->admin()->create([
            'email' => 'admin@test.local',
            'password' => Hash::make('Secret123!'),
        ]);

        $login = $this->postJson('/api/auth/login', [
            'email' => 'admin@test.local',
            'password' => 'Secret123!',
        ]);

        $login->assertOk()->assertJsonPath('user.role', 'admin');

        $me = $this->actingAs($admin)->getJson('/api/auth/me');
        $me->assertOk()->assertJsonPath('user.email', 'admin@test.local');

        $logout = $this->actingAs($admin)->postJson('/api/auth/logout');
        $logout->assertNoContent();
    }

    public function test_inactive_user_cannot_login(): void
    {
        User::factory()->operator()->inactive()->create([
            'email' => 'inactive@test.local',
            'password' => Hash::make('Secret123!'),
        ]);

        $response = $this->postJson('/api/auth/login', [
            'email' => 'inactive@test.local',
            'password' => 'Secret123!',
        ]);

        $response->assertForbidden();
    }

    public function test_invalid_credentials_return_422(): void
    {
        User::factory()->admin()->create([
            'email' => 'admin@test.local',
            'password' => Hash::make('Secret123!'),
        ]);

        $response = $this->postJson('/api/auth/login', [
            'email' => 'admin@test.local',
            'password' => 'WrongPass!',
        ]);

        $response->assertUnprocessable();
    }

    public function test_short_username_and_four_char_password_can_login(): void
    {
        User::factory()->operator()->create([
            'name' => 'Operador de Turno',
            'email' => 'operador',
            'password' => Hash::make('demo1234'),
        ]);

        $response = $this->postJson('/api/auth/login', [
            'email' => 'operador',
            'password' => 'demo1234',
        ]);

        $response->assertOk()
            ->assertJsonPath('user.email', 'operador')
            ->assertJsonPath('user.role', 'operator');
    }
}
