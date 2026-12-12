<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Resources\DailyOrderResource;
use App\Models\BillingCycle;
use App\Models\DailyOrder;
use App\Models\User;
use App\Services\DailyOrderService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class DailyOrderController extends Controller
{
    public function __construct(
        private readonly DailyOrderService $orderService,
    ) {}

    public function indexByCycle(Request $request, BillingCycle $cycle): JsonResponse
    {
        $orders = $cycle->dailyOrders()
            ->with(['items.vegetable', 'recordedByUser:id,name'])
            ->orderByDesc('order_date')
            ->orderByDesc('id')
            ->get();

        return DailyOrderResource::collection($orders)->response();
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'order_date' => ['required', 'date_format:Y-m-d'],
            'notes' => ['nullable', 'string', 'max:500'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.vegetable_id' => ['required', 'integer', 'exists:vegetables,id', 'distinct'],
            'items.*.quantity' => ['required', 'numeric', 'gt:0'],
            'items.*.unit_price' => ['nullable', 'numeric', 'min:0'],
            'items.*.price_overridden' => ['sometimes', 'boolean'],
        ]);

        /** @var User $actor */
        $actor = $request->user();
        $order = $this->orderService->createOrder($validated, $actor);

        return (new DailyOrderResource($order))
            ->response()
            ->setStatusCode(201);
    }

    public function update(Request $request, DailyOrder $order): JsonResponse
    {
        $validated = $request->validate([
            'notes' => ['nullable', 'string', 'max:500'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.vegetable_id' => ['required', 'integer', 'exists:vegetables,id', 'distinct'],
            'items.*.quantity' => ['required', 'numeric', 'gt:0'],
            'items.*.unit_price' => ['nullable', 'numeric', 'min:0'],
            'items.*.price_overridden' => ['sometimes', 'boolean'],
        ]);

        /** @var User $actor */
        $actor = $request->user();
        $updated = $this->orderService->updateOrder($order, $validated, $actor);

        return (new DailyOrderResource($updated))->response();
    }

    public function destroy(Request $request, DailyOrder $order): Response
    {
        /** @var User $actor */
        $actor = $request->user();
        $this->orderService->deleteOrder($order, $actor);

        return response()->noContent();
    }
}
