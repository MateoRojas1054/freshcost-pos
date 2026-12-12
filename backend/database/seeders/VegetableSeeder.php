<?php

namespace Database\Seeders;

use App\Models\Vegetable;
use Illuminate\Database\Seeder;

class VegetableSeeder extends Seeder
{
    public function run(): void
    {
        $catalog = [
            ['name' => 'Tomate Chonto', 'unit' => 'kg', 'category' => 'Frutos'],
            ['name' => 'Cebolla Cabezona', 'unit' => 'kg', 'category' => 'Bulbos'],
            ['name' => 'Papa Pastusa', 'unit' => 'bulto', 'category' => 'Tubérculos'],
            ['name' => 'Zanahoria', 'unit' => 'kg', 'category' => 'Raíces'],
            ['name' => 'Lechuga Crespa', 'unit' => 'unidad', 'category' => 'Hojas'],
            ['name' => 'Limón Tahití', 'unit' => 'kg', 'category' => 'Cítricos'],
            ['name' => 'Cilantro', 'unit' => 'atado', 'category' => 'Hierbas'],
            ['name' => 'Pimentón Rojo', 'unit' => 'kg', 'category' => 'Frutos'],
            ['name' => 'Pepino Cohombro', 'unit' => 'kg', 'category' => 'Frutos'],
            ['name' => 'Plátano Verde', 'unit' => 'kg', 'category' => 'Plátanos'],
            ['name' => 'Aguacate Hass', 'unit' => 'kg', 'category' => 'Frutas'],
            ['name' => 'Ajo', 'unit' => 'kg', 'category' => 'Bulbos'],
            ['name' => 'Piña Oro Miel', 'unit' => 'kg', 'category' => 'Frutas'],
            ['name' => 'Maracuyá', 'unit' => 'bolsa', 'category' => 'Frutas'],
        ];

        foreach ($catalog as $veg) {
            Vegetable::updateOrCreate(
                ['name' => $veg['name']],
                [
                    'unit' => $veg['unit'],
                    'category' => $veg['category'],
                    'is_active' => true,
                ]
            );
        }
    }
}
