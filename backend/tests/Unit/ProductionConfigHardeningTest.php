<?php

declare(strict_types=1);

use App\Contracts\Payment\PaymentGatewayInterface;
use App\Services\Config\ProductionConfigGuard;
use Illuminate\Support\Facades\Storage;
use League\Flysystem\AwsS3V3\AwsS3V3Adapter;

it('removes hardcoded dev fallback webhook tokens from config/services.php and enforces ProductionConfigGuard (L2-OPS-02)', function (): void {
    $servicesSource = file_get_contents(dirname(__DIR__, 2).'/config/services.php');
    expect($servicesSource)->not->toBeFalse()
        ->and($servicesSource)->not->toContain('japra_xendit_dev_callback_token')
        ->and($servicesSource)->not->toContain('japra_shopee_dev_secret')
        ->and($servicesSource)->not->toContain('japra_tokopedia_dev_secret')
        ->and($servicesSource)->not->toContain('japra_tiktok_shop_dev_secret');

    expect(fn () => ProductionConfigGuard::assertProductionSecretsConfigured([
        'xendit' => ['secret_key' => '', 'callback_token' => ''],
        'channels' => [],
    ]))->toThrow(RuntimeException::class, 'XENDIT_SECRET_KEY');

    expect(fn () => ProductionConfigGuard::assertProductionSecretsConfigured([
        'xendit' => ['secret_key' => 'xnd_live_123', 'callback_token' => 'japra_xendit_dev_callback_token'],
        'channels' => [
            'shopee' => ['webhook_secret' => 'prod_shopee'],
            'tokopedia' => ['webhook_secret' => 'prod_tokped'],
            'tiktok_shop' => ['webhook_secret' => 'prod_tiktok'],
        ],
    ]))->toThrow(RuntimeException::class, 'XENDIT_CALLBACK_TOKEN');

    ProductionConfigGuard::assertProductionSecretsConfigured([
        'xendit' => ['secret_key' => 'xnd_live_123', 'callback_token' => 'prod_cb_token'],
        'channels' => [
            'shopee' => ['webhook_secret' => 'prod_shopee'],
            'tokopedia' => ['webhook_secret' => 'prod_tokped'],
            'tiktok_shop' => ['webhook_secret' => 'prod_tiktok'],
        ],
    ]);

    expect(true)->toBeTrue();
});

it('rejects insecure or wildcard CORS origins in production (L2-NET-04)', function (): void {
    expect(fn () => ProductionConfigGuard::assertProductionCorsOrigins([]))
        ->toThrow(RuntimeException::class, 'must not be empty');

    expect(fn () => ProductionConfigGuard::assertProductionCorsOrigins(['*']))
        ->toThrow(RuntimeException::class, 'forbidden in production');

    expect(fn () => ProductionConfigGuard::assertProductionCorsOrigins(['https://app.japra.com', 'http://localhost:3000']))
        ->toThrow(RuntimeException::class, 'localhost');

    expect(fn () => ProductionConfigGuard::assertProductionCorsOrigins(['https://app.japra.com', 'http://127.0.0.1:3000']))
        ->toThrow(RuntimeException::class, '127.0.0.1');

    expect(fn () => ProductionConfigGuard::assertProductionCorsOrigins(['https://app.japra.com', 'http://app.japra.local:3000']))
        ->toThrow(RuntimeException::class, '.local');

    ProductionConfigGuard::assertProductionCorsOrigins([
        'https://app.japra.com',
        'https://admin.japra.com',
        'https://pos.japra.com',
        'https://japra.com',
    ]);

    expect(true)->toBeTrue();
});

it('blocks FakePaymentService in production, sets queue after_commit=true, provides S3 flysystem & .env.production.example (L2-OPS-02)', function (): void {
    // 1. FakePaymentService MUST be blocked when APP_ENV=production and XENDIT_SECRET_KEY is empty
    $originalEnv = app()->environment();
    $originalSecret = config('services.xendit.secret_key');

    try {
        app()->detectEnvironment(static fn (): string => 'production');
        config(['services.xendit.secret_key' => '']);
        app()->forgetInstance(PaymentGatewayInterface::class);

        expect(fn () => app(PaymentGatewayInterface::class))
            ->toThrow(RuntimeException::class, 'FakePaymentService is forbidden in production');
    } finally {
        app()->detectEnvironment(static fn (): string => $originalEnv);
        config(['services.xendit.secret_key' => $originalSecret]);
        app()->forgetInstance(PaymentGatewayInterface::class);
    }

    // 2. Queue after_commit is enabled by default
    expect(config('queue.connections.database.after_commit'))->toBeTrue()
        ->and(config('queue.connections.redis.after_commit'))->toBeTrue()
        ->and(config('queue.connections.sqs.after_commit'))->toBeTrue();

    // 3. league/flysystem-aws-s3-v3 is installed and S3 disk builds cleanly
    expect(class_exists(AwsS3V3Adapter::class))->toBeTrue();
    $disk = Storage::build([
        'driver' => 's3',
        'key' => 'test-key',
        'secret' => 'test-secret',
        'region' => 'ap-southeast-3',
        'bucket' => 'japra-test-bucket',
    ]);
    expect($disk)->not->toBeNull();

    // 4. .env.production.example enforces hardened session, DB SSL, queue, and S3 settings
    $prodEnvExample = file_get_contents(dirname(__DIR__, 2).'/.env.production.example');
    expect($prodEnvExample)->not->toBeFalse()
        ->and($prodEnvExample)->toContain('APP_ENV=production')
        ->and($prodEnvExample)->toContain('APP_DEBUG=false')
        ->and($prodEnvExample)->toContain('DB_SSLMODE=verify-full')
        ->and($prodEnvExample)->toContain('SESSION_DRIVER=redis')
        ->and($prodEnvExample)->toContain('SESSION_ENCRYPT=true')
        ->and($prodEnvExample)->toContain('SESSION_SECURE_COOKIE=true')
        ->and($prodEnvExample)->toContain('QUEUE_CONNECTION=redis')
        ->and($prodEnvExample)->toContain('QUEUE_AFTER_COMMIT=true')
        ->and($prodEnvExample)->toContain('FILESYSTEM_DISK=s3');
});
