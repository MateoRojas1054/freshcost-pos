<?php

namespace Database\Seeders;

use App\Enums\UserRole;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class UserSeeder extends Seeder
{
    public function run(): void
    {
        User::updateOrCreate(
            ['email' => 'admin'],
            [
                'name' => 'Administrador FreshCost',
                'password' => Hash::make('demo1234'),
                'role' => UserRole::Admin,
                'is_active' => true,
            ]
        );

        User::updateOrCreate(
            ['email' => 'operador'],
            [
                'name' => 'Operador de Turno',
                'password' => Hash::make('demo1234'),
                'role' => UserRole::Operator,
                'is_active' => true,
            ]
        );
    }
}
