<?php

namespace Tests\Feature;

use App\Models\User;
use App\Services\QzSigningService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\File;
use Tests\TestCase;

class QzSigningTest extends TestCase
{
    use RefreshDatabase;

    private string $tempDir;

    protected function setUp(): void
    {
        parent::setUp();
        $this->tempDir = sys_get_temp_dir().'/freshcost_qz_test_'.uniqid();
        File::ensureDirectoryExists($this->tempDir);
    }

    protected function tearDown(): void
    {
        File::deleteDirectory($this->tempDir);
        parent::tearDown();
    }

    public function test_unauthenticated_users_cannot_access_qz_endpoints(): void
    {
        $this->getJson('/api/qz/certificate')->assertUnauthorized();
        $this->getJson('/api/qz/override.crt')->assertUnauthorized();
        $this->postJson('/api/qz/sign', ['request' => 'test'])->assertUnauthorized();
    }

    public function test_returns_204_and_503_when_credentials_are_missing(): void
    {
        config([
            'services.qz.certificate_b64' => null,
            'services.qz.private_key_b64' => null,
            'services.qz.cert_path' => $this->tempDir.'/missing.crt',
            'services.qz.key_path' => $this->tempDir.'/missing.pem',
        ]);

        $operator = User::factory()->operator()->create();

        $this->actingAs($operator)->get('/api/qz/certificate')->assertNoContent();
        $this->actingAs($operator)->get('/api/qz/override.crt')->assertNotFound();
        $this->actingAs($operator)->call('POST', '/api/qz/sign', [], [], [], [
            'CONTENT_TYPE' => 'text/plain',
        ], 'qz-challenge-payload')->assertStatus(503);
    }

    public function test_admin_and_operator_can_fetch_certificate_and_sign_with_sha512(): void
    {
        $certPath = $this->tempDir.'/digital-certificate.crt';
        $keyPath = $this->tempDir.'/private-key.pem';

        $service = new QzSigningService;
        $generated = $service->generateSelfSignedPair('FreshCost Test', 365, $certPath, $keyPath);

        config([
            'services.qz.certificate_b64' => null,
            'services.qz.private_key_b64' => null,
            'services.qz.cert_path' => $certPath,
            'services.qz.key_path' => $keyPath,
        ]);

        $admin = User::factory()->admin()->create();
        $operator = User::factory()->operator()->create();

        $certResponse = $this->actingAs($admin)->get('/api/qz/certificate');
        $certResponse->assertOk();
        $this->assertStringContainsString('-----BEGIN CERTIFICATE-----', $certResponse->getContent());

        $downloadResponse = $this->actingAs($operator)->get('/api/qz/override.crt');
        $downloadResponse->assertOk();
        $this->assertSame('attachment; filename="override.crt"', $downloadResponse->headers->get('Content-Disposition'));

        $payload = 'test-qz-challenge-123456789';
        $signResponse = $this->actingAs($operator)->call('POST', '/api/qz/sign', [], [], [], [
            'CONTENT_TYPE' => 'text/plain',
        ], $payload);

        $signResponse->assertOk();
        $signatureBinary = base64_decode((string) $signResponse->getContent(), true);
        $this->assertNotFalse($signatureBinary);

        $publicKey = openssl_pkey_get_public($generated['certificate_pem']);
        $this->assertNotFalse($publicKey);
        $this->assertSame(1, openssl_verify($payload, $signatureBinary, $publicKey, OPENSSL_ALGO_SHA512));
    }

    public function test_invalid_payload_returns_422(): void
    {
        $certPath = $this->tempDir.'/digital-certificate.crt';
        $keyPath = $this->tempDir.'/private-key.pem';
        (new QzSigningService)->generateSelfSignedPair('FreshCost Test', 365, $certPath, $keyPath);

        config([
            'services.qz.certificate_b64' => null,
            'services.qz.private_key_b64' => null,
            'services.qz.cert_path' => $certPath,
            'services.qz.key_path' => $keyPath,
        ]);

        $admin = User::factory()->admin()->create();

        $this->actingAs($admin)->call('POST', '/api/qz/sign', [], [], [], [
            'CONTENT_TYPE' => 'text/plain',
        ], '')->assertUnprocessable();

        $this->actingAs($admin)->call('POST', '/api/qz/sign', [], [], [], [
            'CONTENT_TYPE' => 'text/plain',
        ], str_repeat('a', 9000))->assertUnprocessable();
    }
}
