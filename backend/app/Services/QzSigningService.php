<?php

namespace App\Services;

use Illuminate\Support\Facades\File;
use RuntimeException;

class QzSigningService
{
    public function hasCredentials(): bool
    {
        return $this->getCertificatePem() !== null && $this->getPrivateKeyPem() !== null;
    }

    public function getCertificatePem(): ?string
    {
        return $this->resolvePem(
            config('services.qz.certificate_b64'),
            $this->certPath(),
        );
    }

    public function getPrivateKeyPem(): ?string
    {
        return $this->resolvePem(
            config('services.qz.private_key_b64'),
            $this->keyPath(),
        );
    }

    public function certPath(): string
    {
        return (string) config('services.qz.cert_path', storage_path('app/private/qz/digital-certificate.crt'));
    }

    public function keyPath(): string
    {
        return (string) config('services.qz.key_path', storage_path('app/private/qz/private-key.pem'));
    }

    /**
     * Sign the raw QZ Tray challenge payload using RSA + SHA-512.
     */
    public function sign(string $payload): string
    {
        $privatePem = $this->getPrivateKeyPem();
        if ($privatePem === null) {
            throw new RuntimeException('La llave privada QZ Tray no está configurada.');
        }

        $privateKey = openssl_pkey_get_private($privatePem);
        if ($privateKey === false) {
            throw new RuntimeException('No se pudo cargar la llave privada QZ Tray.');
        }

        $signature = '';
        $ok = openssl_sign($payload, $signature, $privateKey, OPENSSL_ALGO_SHA512);
        if (! $ok) {
            throw new RuntimeException('Error al firmar la solicitud QZ Tray con SHA-512.');
        }

        return base64_encode($signature);
    }

    /**
     * Generate a self-signed RSA 2048 X.509 certificate + private key pair for silent QZ Tray trust.
     *
     * @return array{cert_path: string, key_path: string, certificate_pem: string, private_key_pem: string}
     */
    public function generateSelfSignedPair(
        string $commonName = 'FreshCost QZ Local',
        int $days = 3650,
        ?string $certPath = null,
        ?string $keyPath = null,
    ): array {
        $targetCert = $certPath ?? $this->certPath();
        $targetKey = $keyPath ?? $this->keyPath();

        $privateKey = openssl_pkey_new([
            'private_key_bits' => 2048,
            'private_key_type' => OPENSSL_KEYTYPE_RSA,
        ]);

        if ($privateKey === false) {
            throw new RuntimeException('No se pudo generar la llave privada RSA: '.(openssl_error_string() ?: 'error desconocido'));
        }

        $dn = [
            'commonName' => $commonName,
            'organizationName' => 'FreshCost Demo',
            'countryName' => 'CO',
        ];

        $csr = openssl_csr_new($dn, $privateKey, ['digest_alg' => 'sha256']);
        if ($csr === false) {
            throw new RuntimeException('No se pudo crear el CSR X.509: '.(openssl_error_string() ?: 'error desconocido'));
        }

        $x509 = openssl_csr_sign($csr, null, $privateKey, $days, ['digest_alg' => 'sha256']);
        if ($x509 === false) {
            throw new RuntimeException('No se pudo firmar el certificado X.509: '.(openssl_error_string() ?: 'error desconocido'));
        }

        $certPem = '';
        $keyPem = '';
        if (! openssl_x509_export($x509, $certPem) || ! openssl_pkey_export($privateKey, $keyPem)) {
            throw new RuntimeException('No se pudo exportar el par certificado/llave QZ Tray.');
        }

        File::ensureDirectoryExists(dirname($targetCert), 0750, true);
        File::ensureDirectoryExists(dirname($targetKey), 0750, true);

        file_put_contents($targetCert, $certPem);
        chmod($targetCert, 0644);

        file_put_contents($targetKey, $keyPem);
        chmod($targetKey, 0600);

        return [
            'cert_path' => $targetCert,
            'key_path' => $targetKey,
            'certificate_pem' => trim($certPem),
            'private_key_pem' => trim($keyPem),
        ];
    }

    private function resolvePem(mixed $base64Env, string $filePath): ?string
    {
        if (is_string($base64Env) && trim($base64Env) !== '') {
            $decoded = base64_decode(trim($base64Env), true);
            if ($decoded !== false && trim($decoded) !== '') {
                return trim($decoded);
            }
        }

        if ($filePath !== '' && is_file($filePath) && is_readable($filePath)) {
            $content = file_get_contents($filePath);
            if ($content !== false && trim($content) !== '') {
                return trim($content);
            }
        }

        return null;
    }
}
