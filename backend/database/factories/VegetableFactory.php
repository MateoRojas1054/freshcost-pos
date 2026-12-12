<?php

namespace Database\Factories;

use App\Models\Vegetable;
use Illuminate\Database\Eloquent\Factories\Factory;

/**
 * @extends Factory<Vegetable>
 */
class VegetableFactory extends Factory
{
    /**
     * @return array<string, mixed>
     */
    public function definition(): array
    {
        return [
            'name' => fake()->unique()->words(2, true),
            'unit' => fake()->randomElement(['kg', 'lb', 'unidad', 'atado', 'bulto', 'caja']),
            'category' => fake()->randomElement(['Frutos', 'Hojas', 'Raíces y bulbos', 'Tubérculos', 'Cítricos']),
            'is_active' => true,
        ];
    }

    public function inactive(): static
    {
        return $this->state(fn () => ['is_active' => false]);
    }
}
