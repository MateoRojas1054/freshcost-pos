<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\QzSigningService;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Http\JsonResponse;

class QzController extends Controller
{
    public function __construct(
        private readonly QzSigningService $signingService,
    ) {}

    public function certificate(): Response
    {
        $certificate = $this->signingService->getCertificatePem();
        if ($certificate === null) {
            return response('', 204);
        }

        return response($certificate, 200, [
            'Content-Type' => 'text/plain; charset=UTF-8',
            'Cache-Control' => 'private, max-age=300',
        ]);
    }

    public function downloadOverrideCert(): Response|JsonResponse
    {
        $certificate = $this->signingService->getCertificatePem();
        if ($certificate === null) {
            return response()->json([
                'message' => 'Certificado QZ no configurado en el servidor.',
            ], 404);
        }

        return response($certificate, 200, [
            'Content-Type' => 'application/x-x509-ca-cert',
            'Content-Disposition' => 'attachment; filename="override.crt"',
            'Cache-Control' => 'no-store',
        ]);
    }

    public function sign(Request $request): Response|JsonResponse
    {
        $payload = $request->getContent();
        if ($payload === '') {
            $payload = (string) $request->input('request', '');
        }

        if ($payload === '' || strlen($payload) > 8192) {
            return response()->json([
                'message' => 'El payload a firmar para QZ Tray es inválido.',
            ], 422);
        }

        if (! $this->signingService->hasCredentials()) {
            return response()->json([
                'message' => 'Credenciales de firma QZ Tray no configuradas en el servidor.',
            ], 503);
        }

        $signature = $this->signingService->sign($payload);

        return response($signature, 200, [
            'Content-Type' => 'text/plain; charset=UTF-8',
            'Cache-Control' => 'no-store',
        ]);
    }
}
