<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Vegetable;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class VegetableController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $isAdmin = (bool) $request->user()?->isAdmin();

        $query = Vegetable::query()->orderBy('name');

        if (! $isAdmin || $request->boolean('active_only')) {
            $query->where('is_active', true);
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where('name', 'ILIKE', "%{$search}%");
        }

        if ($category = trim((string) $request->query('category', ''))) {
            $query->where('category', $category);
        }

        $vegetables = $query->get();

        $latestPrices = $isAdmin
            ? \App\Models\WeeklyPrice::query()
                ->selectRaw('DISTINCT ON (vegetable_id) vegetable_id, unit_price')
                ->orderBy('vegetable_id')
                ->orderByDesc('billing_cycle_id')
                ->pluck('unit_price', 'vegetable_id')
            : collect();

        $data = $vegetables->map(function (Vegetable $veg) use ($isAdmin, $latestPrices): array {
            $row = [
                'id' => $veg->id,
                'name' => $veg->name,
                'unit' => $veg->unit,
                'category' => $veg->category,
                'is_active' => $veg->is_active,
            ];

            if ($isAdmin) {
                $row['latest_price'] = $latestPrices->has($veg->id)
                    ? number_format((float) $latestPrices->get($veg->id), 2, '.', '')
                    : null;
            }

            return $row;
        })->values();

        return response()->json(['data' => $data]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120', 'unique:vegetables,name'],
            'unit' => ['required', 'string', 'max:30'],
            'category' => ['nullable', 'string', 'max:60'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $vegetable = Vegetable::create([
            'name' => trim($validated['name']),
            'unit' => trim($validated['unit']),
            'category' => isset($validated['category']) && trim($validated['category']) !== ''
                ? trim($validated['category'])
                : null,
            'is_active' => $validated['is_active'] ?? true,
        ]);

        return response()->json(['data' => $vegetable], 201);
    }

    public function update(Request $request, Vegetable $vegetable): JsonResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:120', Rule::unique('vegetables', 'name')->ignore($vegetable->id)],
            'unit' => ['required', 'string', 'max:30'],
            'category' => ['nullable', 'string', 'max:60'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $vegetable->update([
            'name' => trim($validated['name']),
            'unit' => trim($validated['unit']),
            'category' => isset($validated['category']) && trim($validated['category']) !== ''
                ? trim($validated['category'])
                : null,
            'is_active' => $validated['is_active'] ?? $vegetable->is_active,
        ]);

        return response()->json(['data' => $vegetable->fresh()]);
    }

    public function toggle(Vegetable $vegetable): JsonResponse
    {
        $vegetable->is_active = ! $vegetable->is_active;
        $vegetable->save();

        return response()->json(['data' => $vegetable]);
    }
}
