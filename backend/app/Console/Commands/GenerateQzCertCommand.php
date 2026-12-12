<?php

namespace App\Console\Commands;

use App\Services\QzSigningService;
use Illuminate\Console\Command;

class GenerateQzCertCommand extends Command
{
    protected $signature = 'qz:generate-cert
        {--force : Sobrescribir certificado y llave existentes}
        {--show-env : Mostrar variables Base64 listas para copiar a Render}';

    protected $description = 'Genera el certificado X.509 y la llave privada RSA-2048 para impresión silenciosa con QZ Tray';

    public function handle(QzSigningService $signingService): int
    {
        $certPath = $signingService->certPath();
        $keyPath = $signingService->keyPath();

        if (! $this->option('force') && (is_file($certPath) || is_file($keyPath))) {
            $this->warn('Ya existen credenciales QZ Tray en storage/app/private/qz/.');
            $this->line("Certificado: {$certPath}");
            $this->line('Usa --force si deseas regenerarlas (requerirá actualizar override.crt en el PC).');

            if ($this->option('show-env')) {
                $certPem = $signingService->getCertificatePem();
                $keyPem = $signingService->getPrivateKeyPem();
                if ($certPem !== null && $keyPem !== null) {
                    $this->newLine();
                    $this->comment('Variables de entorno Base64 para Render:');
                    $this->line('QZ_CERTIFICATE_B64='.base64_encode($certPem));
                    $this->line('QZ_PRIVATE_KEY_B64='.base64_encode($keyPem));
                }
            }

            return self::SUCCESS;
        }

        $generated = $signingService->generateSelfSignedPair();

        $this->info('Par certificado/llave QZ Tray generado correctamente:');
        $this->line("  Certificado público: {$generated['cert_path']}");
        $this->line("  Llave privada (0600): {$generated['key_path']}");
        $this->newLine();
        $this->comment('Configuración única en el PC de Windows del restaurante:');
        $this->line('  1. Copia el certificado como C:\\Program Files\\QZ Tray\\override.crt (o descárgalo desde la app).');
        $this->line('  2. Reinicia QZ Tray desde la bandeja del sistema de Windows.');
        $this->line('  3. En la primera impresión, marca "Remember this decision" y acepta.');

        if ($this->option('show-env')) {
            $this->newLine();
            $this->comment('Variables de entorno Base64 para Render:');
            $this->line('QZ_CERTIFICATE_B64='.base64_encode($generated['certificate_pem']));
            $this->line('QZ_PRIVATE_KEY_B64='.base64_encode($generated['private_key_pem']));
        }

        return self::SUCCESS;
    }
}
