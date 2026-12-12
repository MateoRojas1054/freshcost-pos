<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\BillingCycle;
use App\Models\User;
use App\Services\BillingCycleService;
use Carbon\CarbonImmutable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class BillingCycleController extends Controller
{
    public function __construct(
        private readonly BillingCycleService $cycleService,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $this->cycleService->closePastOpenCycles();

        $query = BillingCycle::query()
            ->withCount('dailyOrders')
            ->withSum('items', 'line_total')
            ->orderByDesc('starts_on');

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        $cycles = $query->limit(52)->get()->map(function (BillingCycle $cycle): array {
            $calculated = number_format((float) ($cycle->items_sum_line_total ?? 0), 2, '.', '');
            $billed = $cycle->supplier_billed_amount !== null
                ? number_format((float) $cycle->supplier_billed_amount, 2, '.', '')
                : null;
            $diff = $billed !== null
                ? number_format((float) $billed - (float) $calculated, 2, '.', '')
                : null;

            return [
                'id' => $cycle->id,
                'starts_on' => $cycle->starts_on->toDateString(),
                'ends_on' => $cycle->ends_on->toDateString(),
                'payment_due_on' => $cycle->payment_due_on->toDateString(),
                'status' => $cycle->status->value,
                'orders_count' => $cycle->daily_orders_count,
                'calculated_total' => $calculated,
                'supplier_billed_amount' => $billed,
                'difference' => $diff,
                'paid_at' => $cycle->paid_at?->toIso8601String(),
            ];
        })->values();

        return response()->json(['data' => $cycles]);
    }

    public function current(Request $request): JsonResponse
    {
        $this->cycleService->closePastOpenCycles();
        $today = CarbonImmutable::now(config('app.timezone', 'America/Bogota'));
        $cycle = $this->cycleService->ensureCycleForDate($today);

        $isAdmin = (bool) $request->user()?->isAdmin();

        $payload = [
            'id' => $cycle->id,
            'starts_on' => $cycle->starts_on->toDateString(),
            'ends_on' => $cycle->ends_on->toDateString(),
            'payment_due_on' => $cycle->payment_due_on->toDateString(),
            'status' => $cycle->status->value,
            'orders_count' => $cycle->dailyOrders()->count(),
        ];

        if ($isAdmin) {
            $calculated = (float) $cycle->items()->sum('line_total');
            $payload['calculated_total'] = number_format($calculated, 2, '.', '');
            $payload['supplier_billed_amount'] = $cycle->supplier_billed_amount !== null
                ? number_format((float) $cycle->supplier_billed_amount, 2, '.', '')
                : null;
        }

        return response()->json(['data' => $payload]);
    }

    public function show(BillingCycle $cycle): JsonResponse
    {
        return response()->json([
            'data' => $this->cycleService->buildReconciliationSummary($cycle),
        ]);
    }

    public function prices(BillingCycle $cycle): JsonResponse
    {
        $prices = $this->cycleService->getCyclePricesWithVariation($cycle);

        return response()->json([
            'cycle' => [
                'id' => $cycle->id,
                'starts_on' => $cycle->starts_on->toDateString(),
                'ends_on' => $cycle->ends_on->toDateString(),
                'payment_due_on' => $cycle->payment_due_on->toDateString(),
                'status' => $cycle->status->value,
            ],
            'data' => $prices,
        ]);
    }

    public function updatePrices(Request $request, BillingCycle $cycle): JsonResponse
    {
        $validated = $request->validate([
            'sync_open_items' => ['sometimes', 'boolean'],
            'prices' => ['required', 'array', 'min:1'],
            'prices.*.vegetable_id' => ['required', 'integer', 'exists:vegetables,id'],
            'prices.*.unit_price' => ['required', 'numeric', 'min:0'],
        ]);

        /** @var User $actor */
        $actor = $request->user();
        $result = $this->cycleService->updateWeeklyPrices(
            $cycle,
            $validated['prices'],
            $actor,
            (bool) ($validated['sync_open_items'] ?? true),
        );

        return response()->json([
            'message' => 'Tarifa semanal actualizada.',
            'meta' => $result,
            'data' => $this->cycleService->getCyclePricesWithVariation($cycle),
        ]);
    }
}
