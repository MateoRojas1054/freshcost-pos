<?php

namespace Database\Seeders;

use App\Enums\BillingCycleStatus;
use App\Models\User;
use App\Models\Vegetable;
use App\Services\BillingCycleService;
use App\Services\DailyOrderService;
use Carbon\CarbonImmutable;
use Illuminate\Database\Seeder;

/**
 * Generates 4 synthetic weekly cycles (3 closed/reconciled + 1 active cycle)
 * for portfolio demonstration with realistic produce price fluctuations.
 */
class DemoHistorySeeder extends Seeder
{
    public function run(): void
    {
        $admin = User::where('email', 'admin')->firstOrFail();
        $operator = User::where('email', 'operador')->firstOrFail();

        $cycleService = app(BillingCycleService::class);
        $orderService = app(DailyOrderService::class);

        $vegs = Vegetable::all()->keyBy('name');
        $today = CarbonImmutable::now(config('app.timezone', 'America/Bogota'))->startOfDay();

        // Synthetic 4-week schedule: 3 historical closed weeks + 1 open current week
        $weeklyPlan = [
            3 => [
                'status' => BillingCycleStatus::Paid,
                'note' => 'Demo semana -3 · Conciliado exacto',
                'discrepancy' => 0,
                'prices' => [
                    'Tomate Chonto' => 3400,
                    'Cebolla Cabezona' => 2800,
                    'Papa Pastusa' => 118000,
                    'Zanahoria' => 1800,
                    'Lechuga Crespa' => 2500,
                    'Limón Tahití' => 3200,
                    'Cilantro' => 1500,
                    'Pimentón Rojo' => 4200,
                    'Pepino Cohombro' => 2400,
                    'Plátano Verde' => 2600,
                    'Aguacate Hass' => 6800,
                    'Ajo' => 14500,
                    'Piña Oro Miel' => 3600,
                    'Maracuyá' => 38000,
                ],
                'orders' => [
                    0 => ['Tomate Chonto' => 18, 'Cebolla Cabezona' => 15, 'Papa Pastusa' => 2, 'Zanahoria' => 14, 'Cilantro' => 8, 'Limón Tahití' => 10],
                    2 => ['Lechuga Crespa' => 12, 'Pimentón Rojo' => 6, 'Pepino Cohombro' => 8, 'Plátano Verde' => 10, 'Aguacate Hass' => 7, 'Ajo' => 2],
                    4 => ['Tomate Chonto' => 12, 'Piña Oro Miel' => 16, 'Maracuyá' => 2, 'Cilantro' => 6],
                ],
            ],
            2 => [
                'status' => BillingCycleStatus::Paid,
                'note' => 'Demo semana -2 · Ajuste menor por lluvia en tomate',
                'discrepancy' => 2000,
                'prices' => [
                    'Tomate Chonto' => 4100,
                    'Cebolla Cabezona' => 2900,
                    'Papa Pastusa' => 122000,
                    'Zanahoria' => 1900,
                    'Lechuga Crespa' => 2600,
                    'Limón Tahití' => 3600,
                    'Cilantro' => 1600,
                    'Pimentón Rojo' => 4400,
                    'Pepino Cohombro' => 2500,
                    'Plátano Verde' => 2600,
                    'Aguacate Hass' => 7200,
                    'Ajo' => 14500,
                    'Piña Oro Miel' => 3800,
                    'Maracuyá' => 40000,
                ],
                'orders' => [
                    1 => ['Tomate Chonto' => 20, 'Cebolla Cabezona' => 14, 'Papa Pastusa' => 3, 'Zanahoria' => 16, 'Limón Tahití' => 12, 'Ajo' => 2.5],
                    4 => ['Lechuga Crespa' => 14, 'Cilantro' => 10, 'Pimentón Rojo' => 5, 'Pepino Cohombro' => 9, 'Aguacate Hass' => 8, 'Piña Oro Miel' => 15],
                ],
            ],
            1 => [
                'status' => BillingCycleStatus::Closed,
                'note' => 'Demo semana -1 · Alza estacional en cítricos y cebolla',
                'discrepancy' => 0,
                'prices' => [
                    'Tomate Chonto' => 3900,
                    'Cebolla Cabezona' => 3500,
                    'Papa Pastusa' => 125000,
                    'Zanahoria' => 2000,
                    'Lechuga Crespa' => 2500,
                    'Limón Tahití' => 4500,
                    'Cilantro' => 2000,
                    'Pimentón Rojo' => 4600,
                    'Pepino Cohombro' => 2400,
                    'Plátano Verde' => 2800,
                    'Aguacate Hass' => 7000,
                    'Ajo' => 15000,
                    'Piña Oro Miel' => 3900,
                    'Maracuyá' => 42000,
                ],
                'orders' => [
                    0 => ['Tomate Chonto' => 22, 'Cebolla Cabezona' => 18, 'Papa Pastusa' => 2, 'Zanahoria' => 15, 'Limón Tahití' => 14, 'Cilantro' => 10],
                    2 => ['Pimentón Rojo' => 7, 'Pepino Cohombro' => 10, 'Plátano Verde' => 12, 'Aguacate Hass' => 9, 'Maracuyá' => 3],
                    4 => ['Tomate Chonto' => 10, 'Lechuga Crespa' => 10, 'Piña Oro Miel' => 18, 'Ajo' => 2],
                ],
            ],
            0 => [
                'status' => BillingCycleStatus::Open,
                'note' => 'Ciclo activo en curso',
                'discrepancy' => 0,
                'prices' => [
                    'Tomate Chonto' => 4200,
                    'Cebolla Cabezona' => 3400,
                    'Papa Pastusa' => 126000,
                    'Zanahoria' => 2100,
                    'Lechuga Crespa' => 2600,
                    'Limón Tahití' => 4300,
                    'Cilantro' => 1800,
                    'Pimentón Rojo' => 4500,
                    'Pepino Cohombro' => 2500,
                    'Plátano Verde' => 2700,
                    'Aguacate Hass' => 7400,
                    'Ajo' => 15000,
                    'Piña Oro Miel' => 3900,
                    'Maracuyá' => 41000,
                ],
                'orders' => [
                    0 => ['Tomate Chonto' => 16, 'Cebolla Cabezona' => 12, 'Papa Pastusa' => 2, 'Zanahoria' => 12, 'Limón Tahití' => 10, 'Cilantro' => 8],
                ],
            ],
        ];

        foreach ($weeklyPlan as $weeksAgo => $spec) {
            $anchorDate = $today->subWeeks($weeksAgo);
            $cycle = $cycleService->ensureCycleForDate($anchorDate);
            $cycle->status = BillingCycleStatus::Open;
            $cycle->save();

            $pricesPayload = [];
            foreach ($spec['prices'] as $vegName => $price) {
                if (! isset($vegs[$vegName])) {
                    continue;
                }
                $pricesPayload[] = [
                    'vegetable_id' => $vegs[$vegName]->id,
                    'unit_price' => $price,
                ];
            }

            $cycleService->updateWeeklyPrices($cycle, $pricesPayload, $admin, false);

            if ($cycle->dailyOrders()->count() === 0) {
                foreach ($spec['orders'] as $dayOffset => $itemsMap) {
                    $orderDate = $cycle->starts_on->addDays($dayOffset);
                    if ($weeksAgo === 0 && $orderDate->greaterThan($today)) {
                        $orderDate = $today;
                    }

                    $itemsPayload = [];
                    foreach ($itemsMap as $vegName => $qty) {
                        if (! isset($vegs[$vegName])) {
                            continue;
                        }
                        $itemsPayload[] = [
                            'vegetable_id' => $vegs[$vegName]->id,
                            'quantity' => $qty,
                            'unit_price' => $spec['prices'][$vegName] ?? 0,
                            'price_overridden' => false,
                        ];
                    }

                    if ($itemsPayload !== []) {
                        $orderService->createOrder([
                            'order_date' => $orderDate->toDateString(),
                            'notes' => 'Recepción demo · Turno cocina',
                            'items' => $itemsPayload,
                        ], $operator);
                    }
                }
            }

            if ($spec['status'] !== BillingCycleStatus::Open) {
                $summary = $cycleService->buildReconciliationSummary($cycle);
                $calculated = (float) $summary['cycle']['calculated_total'];
                $cycleService->reconcile(
                    $cycle,
                    $calculated + (float) $spec['discrepancy'],
                    $spec['note'],
                    $spec['status'] === BillingCycleStatus::Paid,
                    $admin
                );

                if ($spec['status'] === BillingCycleStatus::Closed) {
                    $cycle->status = BillingCycleStatus::Closed;
                    $cycle->save();
                }
            }
        }
    }
}
