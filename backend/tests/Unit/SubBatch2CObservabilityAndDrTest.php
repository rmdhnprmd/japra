<?php

declare(strict_types=1);

use App\Logging\PiiRedactingLogProcessor;
use App\Support\Observability\PiiScrubber;
use App\Support\Observability\SentryPiiScrubber;
use Illuminate\Log\Context\ContextLogProcessor;
use Illuminate\Support\Facades\Context;
use Monolog\Formatter\JsonFormatter;
use Monolog\Handler\StreamHandler;
use Monolog\Logger;
use Sentry\Breadcrumb;
use Sentry\Event;
use Sentry\ExceptionDataBag;
use Sentry\UserDataBag;

it('enforces UU PDP PII scrubbing and correlation tags in Sentry config and beforeSend (L2-OBS-01)', function (): void {
    expect(config('sentry.send_default_pii'))->toBeFalse()
        ->and(config('sentry.breadcrumbs.sql_bindings'))->toBeFalse()
        ->and(config('sentry.tracing.sql_bindings'))->toBeFalse()
        ->and(config('sentry.before_send'))->toBe([SentryPiiScrubber::class, 'beforeSend'])
        ->and(config('sentry.before_send_transaction'))->toBe([SentryPiiScrubber::class, 'beforeSendTransaction']);

    Context::flush();
    Context::add([
        'request_id' => '01950000-0000-7000-8000-000000000001',
        'tenant_id' => '01950000-0000-7000-8000-000000000099',
    ]);

    try {
        $event = Event::createEvent();
        $event->setUser(new UserDataBag(
            id: 'user-uuid-123',
            email: 'kasir@example.test',
            ipAddress: '203.0.113.10',
            username: 'budi.kasir',
        ));
        $event->setRequest([
            'headers' => [
                'Authorization' => 'Bearer super-secret-jwt-token-value',
                'DPoP' => 'DPoP eyJhbGciOiJFUzI1NiJ9.eyJqdGkiOiIxMjMifQ.signaturepart',
                'X-CSRF-TOKEN' => 'csrf-secret-123',
                'X-CALLBACK-TOKEN' => 'xnd-callback-secret',
                'Cookie' => 'japra_erp_session=secretcookie; XSRF-TOKEN=xsrfval',
                'X-Request-Id' => '01950000-0000-7000-8000-000000000001',
            ],
            'cookies' => [
                'japra_erp_session' => 'secretcookie',
                'XSRF-TOKEN' => 'xsrfval',
            ],
            'query_string' => 'nik=3174012345678901&npwp=01.234.567.8-901.000&token=abc12345',
            'data' => [
                'nik' => '3174012345678901',
                'npwp' => '01.234.567.8-901.000',
                'password' => 'SuperSecretPass!99',
                'pos_pin' => '654321',
                'online_pin' => '123456',
                'payroll' => [
                    'gaji_pokok' => 15000000,
                    'take_home_pay' => 14250000,
                    'no_rekening' => '1234567890',
                ],
                'tenant_id' => '01950000-0000-7000-8000-000000000099',
            ],
        ]);
        $event->setExtra([
            'employee_salary' => 12000000,
            'request_id' => '01950000-0000-7000-8000-000000000001',
        ]);
        $event->setMessage('Auth failed for nik=3174012345678901 npwp=01.234.567.8-901.000 Bearer secretToken123');
        $event->setExceptions([
            new ExceptionDataBag(new RuntimeException('Failed with "password":"my-secret" and pin=112233')),
        ]);
        $event->setBreadcrumb([
            new Breadcrumb('info', 'http', 'request', 'GET /api?dpop=secretDpopVal', [
                'authorization' => 'Bearer abcdef123456',
                'tenant_id' => '01950000-0000-7000-8000-000000000099',
            ]),
        ]);

        $scrubbed = SentryPiiScrubber::beforeSend($event);
        expect($scrubbed)->not->toBeNull();

        $tags = $scrubbed->getTags();
        expect($tags['request_id'])->toBe('01950000-0000-7000-8000-000000000001')
            ->and($tags['tenant_id'])->toBe('01950000-0000-7000-8000-000000000099');

        $user = $scrubbed->getUser();
        expect($user?->getId())->toBe('user-uuid-123')
            ->and($user?->getEmail())->toBeNull()
            ->and($user?->getIpAddress())->toBeNull()
            ->and($user?->getUsername())->toBeNull();

        $req = $scrubbed->getRequest();
        expect($req['headers']['Authorization'])->toBe(PiiScrubber::REDACTED)
            ->and($req['headers']['DPoP'])->toBe(PiiScrubber::REDACTED)
            ->and($req['headers']['X-CSRF-TOKEN'])->toBe(PiiScrubber::REDACTED)
            ->and($req['headers']['X-CALLBACK-TOKEN'])->toBe(PiiScrubber::REDACTED)
            ->and($req['headers']['Cookie'])->toBe(PiiScrubber::REDACTED)
            ->and($req['headers']['X-Request-Id'])->toBe('01950000-0000-7000-8000-000000000001')
            ->and($req['cookies']['japra_erp_session'])->toBe(PiiScrubber::REDACTED)
            ->and($req['query_string'])->not->toContain('3174012345678901')
            ->and($req['query_string'])->not->toContain('01.234.567.8-901.000')
            ->and($req['data']['nik'])->toBe(PiiScrubber::REDACTED)
            ->and($req['data']['npwp'])->toBe(PiiScrubber::REDACTED)
            ->and($req['data']['password'])->toBe(PiiScrubber::REDACTED)
            ->and($req['data']['pos_pin'])->toBe(PiiScrubber::REDACTED)
            ->and($req['data']['online_pin'])->toBe(PiiScrubber::REDACTED)
            ->and($req['data']['payroll'])->toBe(PiiScrubber::REDACTED)
            ->and($req['data']['tenant_id'])->toBe('01950000-0000-7000-8000-000000000099');

        $extra = $scrubbed->getExtra();
        expect($extra['employee_salary'])->toBe(PiiScrubber::REDACTED)
            ->and($extra['request_id'])->toBe('01950000-0000-7000-8000-000000000001');

        expect($scrubbed->getMessage())->not->toContain('3174012345678901')
            ->and($scrubbed->getMessage())->not->toContain('01.234.567.8-901.000')
            ->and($scrubbed->getMessage())->not->toContain('secretToken123')
            ->and($scrubbed->getExceptions()[0]->getValue())->not->toContain('my-secret')
            ->and($scrubbed->getExceptions()[0]->getValue())->not->toContain('112233')
            ->and($scrubbed->getBreadcrumbs()[0]->getMessage())->not->toContain('secretDpopVal')
            ->and($scrubbed->getBreadcrumbs()[0]->getMetadata()['authorization'])->toBe(PiiScrubber::REDACTED);
    } finally {
        Context::flush();
    }
});

it('formats production stderr/json logs as valid JSON with Context and PII redaction (L2-OBS-02)', function (): void {
    expect(config('logging.channels.stderr.formatter'))->toBe(JsonFormatter::class)
        ->and(config('logging.channels.stderr.processors'))->toContain(PiiRedactingLogProcessor::class)
        ->and(config('logging.channels.json.formatter'))->toBe(JsonFormatter::class)
        ->and(config('logging.channels.json.processors'))->toContain(PiiRedactingLogProcessor::class);

    $stream = fopen('php://memory', 'r+');
    expect($stream)->not->toBeFalse();

    Context::flush();
    Context::add([
        'request_id' => 'req-json-001',
        'tenant_id' => 'ten-json-002',
    ]);

    try {
        $handler = new StreamHandler($stream);
        $handler->setFormatter(new JsonFormatter);

        $logger = new Logger('japra-test', [$handler], [
            app(ContextLogProcessor::class),
            new PiiRedactingLogProcessor,
        ]);

        $logger->info('payment.webhook.processed', [
            'nik' => '3174012345678901',
            'password' => 'secret123',
            'gaji_pokok' => 9500000,
            'authorization' => 'Bearer top-secret-token',
            'webhook_event_id' => 'evt-001',
        ]);

        rewind($stream);
        $rawLine = trim((string) stream_get_contents($stream));
        $decoded = json_decode($rawLine, true, 512, JSON_THROW_ON_ERROR);

        expect($decoded['message'])->toBe('payment.webhook.processed')
            ->and($decoded['extra']['request_id'])->toBe('req-json-001')
            ->and($decoded['extra']['tenant_id'])->toBe('ten-json-002')
            ->and($decoded['context']['webhook_event_id'])->toBe('evt-001')
            ->and($decoded['context']['nik'])->toBe(PiiScrubber::REDACTED)
            ->and($decoded['context']['password'])->toBe(PiiScrubber::REDACTED)
            ->and($decoded['context']['gaji_pokok'])->toBe(PiiScrubber::REDACTED)
            ->and($decoded['context']['authorization'])->toBe(PiiScrubber::REDACTED);
    } finally {
        Context::flush();
        fclose($stream);
    }
});

it('verifies pgBackRest PITR backup/restore drill artifacts and expanded k6 suite (L2-DR-01 & L2-DR-02)', function (): void {
    $root = dirname(__DIR__, 3);

    $pgDockerfile = file_get_contents($root.'/docker/postgres/Dockerfile');
    $initPitr = file_get_contents($root.'/docker/postgres/01_init_pitr.sh');
    $pgBackRestTmpl = file_get_contents($root.'/docker/postgres/pgbackrest.conf.tmpl');
    $backupScript = file_get_contents($root.'/docker/postgres/scripts/backup.sh');
    $restoreScript = file_get_contents($root.'/docker/postgres/scripts/pitr-restore.sh');
    $drillScript = file_get_contents($root.'/docker/postgres/scripts/restore-drill.sh');
    $drillWorkflow = file_get_contents($root.'/.github/workflows/backup-restore-drill.yml');
    $prodEnv = file_get_contents($root.'/backend/.env.production.example');

    expect($pgDockerfile)->toContain('pgbackrest')
        ->and($initPitr)->toContain('archive_timeout = 300')
        ->and($initPitr)->toContain('wal_level = replica')
        ->and($pgBackRestTmpl)->toContain('repo1-type=s3')
        ->and($pgBackRestTmpl)->toContain('repo1-cipher-type=aes-256-cbc')
        ->and($pgBackRestTmpl)->not->toContain('AKIA')
        ->and($backupScript)->toContain('stanza-create')
        ->and($restoreScript)->toContain('MAX_RTO_SECONDS')
        ->and($drillScript)->toContain('app_migrator')
        ->and($drillScript)->toContain('relforcerowsecurity')
        ->and($drillWorkflow)->toContain('restore-drill.sh')
        ->and($prodEnv)->toContain('PGBACKREST_REPO1_S3_BUCKET')
        ->and($prodEnv)->toContain('SENTRY_LARAVEL_DSN');

    $posK6 = file_get_contents($root.'/backend/tests/Load/pos_sync_and_approval_k6.js');
    expect($posK6)->toContain('/api/approvals')
        ->and($posK6)->not->toContain('/api/approvals/inbox')
        ->and($posK6)->toContain("unexpected_404_or_5xx_rate: ['rate==0']");

    foreach ([
        'auth_login_k6.js',
        'gl_journal_posting_k6.js',
        'financial_reports_k6.js',
        'webhook_burst_k6.js',
        'soak_test_k6.js',
        'README.md',
    ] as $file) {
        $path = $root.'/backend/tests/Load/'.$file;
        expect(file_exists($path))->toBeTrue();
        if (str_ends_with($file, '.js')) {
            $content = file_get_contents($path);
            expect($content)->toContain("unexpected_404_or_5xx_rate: ['rate==0']")
                ->and($content)->toContain('p(95)');
        }
    }
});
