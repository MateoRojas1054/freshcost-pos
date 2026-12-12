<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\AnalyticsService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AnalyticsController extends Controller
{
    public function __construct(
        private readonly AnalyticsService $analytics,
    ) {}

    public function overview(): JsonResponse
    {
        return response()->json(['data' => $this->analytics->overview()]);
    }

    public function spending(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'granularity' => ['sometimes', 'in:weekly,monthly'],
            'limit' => ['sometimes', 'integer', 'min:1', 'max:52'],
        ]);

        return response()->json([
            'data' => $this->analytics->spending(
                $validated['granularity'] ?? 'weekly',
                (int) ($validated['limit'] ?? 12),
            ),
        ]);
    }

    public function priceHistory(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'vegetable_id' => ['required', 'integer', 'exists:vegetables,id'],
            'limit' => ['sometimes', 'integer', 'min:1', 'max:52'],
        ]);

        return response()->json([
            'data' => $this->analytics->priceHistory(
                (int) $validated['vegetable_id'],
                (int) ($validated['limit'] ?? 12),
            ),
        ]);
    }

    public function topVegetables(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d'],
            'limit' => ['sometimes', 'integer', 'min:1', 'max:30'],
        ]);

        return response()->json([
            'data' => $this->analytics->topVegetables(
                $validated['from'] ?? null,
                $validated['to'] ?? null,
                (int) ($validated['limit'] ?? 10),
            ),
        ]);
    }
}
