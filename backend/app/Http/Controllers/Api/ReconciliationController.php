<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\BillingCycle;
use App\Models\User;
use App\Services\BillingCycleService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ReconciliationController extends Controller
{
    public function __construct(
        private readonly BillingCycleService $cycleService,
    ) {}

    public function show(BillingCycle $cycle): JsonResponse
    {
        return response()->json([
            'data' => $this->cycleService->buildReconciliationSummary($cycle),
        ]);
    }

    public function reconcile(Request $request, BillingCycle $cycle): JsonResponse
    {
        $validated = $request->validate([
            'supplier_billed_amount' => ['nullable', 'numeric', 'min:0'],
            'reconciliation_notes' => ['nullable', 'string', 'max:1000'],
            'mark_as_paid' => ['sometimes', 'boolean'],
        ]);

        /** @var User $actor */
        $actor = $request->user();
        $updated = $this->cycleService->reconcile(
            $cycle,
            isset($validated['supplier_billed_amount']) ? (float) $validated['supplier_billed_amount'] : null,
            $validated['reconciliation_notes'] ?? null,
            (bool) ($validated['mark_as_paid'] ?? false),
            $actor,
        );

        return response()->json([
            'message' => $updated->isPaid() ? 'Ciclo marcado como pagado.' : 'Borrador de conciliación guardado.',
            'data' => $this->cycleService->buildReconciliationSummary($updated),
        ]);
    }

    public function reopen(BillingCycle $cycle): JsonResponse
    {
        $reopened = $this->cycleService->reopen($cycle);

        return response()->json([
            'message' => 'Ciclo reabierto correctamente.',
            'data' => $this->cycleService->buildReconciliationSummary($reopened),
        ]);
    }

    public function exportCsv(BillingCycle $cycle): StreamedResponse
    {
        $summary = $this->cycleService->buildReconciliationSummary($cycle);
        $fileName = sprintf(
            'conciliacion-freshcost-%s-a-%s.csv',
            $summary['cycle']['starts_on'],
            $summary['cycle']['ends_on']
        );

        return response()->streamDownload(function () use ($summary): void {
            $out = fopen('php://output', 'w');
            if ($out === false) {
                return;
            }

            // BOM UTF-8 para abrir tildes correctamente en Excel
            fwrite($out, "\xEF\xBB\xBF");

            fputcsv($out, ['FreshCost — Conciliación Semanal de Insumos']);
            fputcsv($out, ['Ciclo', $summary['cycle']['starts_on'].' a '.$summary['cycle']['ends_on']]);
            fputcsv($out, ['Fecha de pago (Domingo)', $summary['cycle']['payment_due_on']]);
            fputcsv($out, ['Estado', $summary['cycle']['status']]);
            fputcsv($out, ['Total calculado app (COP)', $summary['cycle']['calculated_total']]);
            fputcsv($out, ['Cobro proveedor (COP)', $summary['cycle']['supplier_billed_amount'] ?? '']);
            fputcsv($out, ['Diferencia (COP)', $summary['cycle']['difference'] ?? '']);
            fputcsv($out, ['Notas', $summary['cycle']['reconciliation_notes'] ?? '']);
            fputcsv($out, []);
            fputcsv($out, ['Verdura', 'Unidad', 'Cantidad total', 'Precio semanal (COP)', 'Tuvo ajuste puntual', 'Subtotal (COP)']);

            foreach ($summary['by_vegetable'] as $row) {
                $rawQty = (string) $row['total_quantity'];
                $qty = str_contains($rawQty, '.') ? rtrim(rtrim($rawQty, '0'), '.') : $rawQty;

                fputcsv($out, [
                    $row['name'],
                    $row['unit'],
                    $qty,
                    $row['weekly_price'],
                    $row['has_price_override'] ? 'Sí' : 'No',
                    $row['subtotal'],
                ]);
            }

            fclose($out);
        }, $fileName, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }
}
