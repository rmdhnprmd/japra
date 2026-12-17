<?php

declare(strict_types=1);

use App\Services\TenantContext;

it('verifies containerization, Next.js standalone, Nginx multi-host TLS, and zero dev secrets (L2-OPS-01)', function (): void {
    $root = dirname(__DIR__, 3);

    $backendDockerfile = file_get_contents($root.'/docker/backend/Dockerfile');
    $webErpDockerfile = file_get_contents($root.'/docker/frontend/web-erp.Dockerfile');
    $webPosDockerfile = file_get_contents($root.'/docker/frontend/web-pos.Dockerfile');
    $compose = file_get_contents($root.'/docker-compose.yml');
    $composeProd = file_get_contents($root.'/docker-compose.prod.yml');
    $nginxConf = file_get_contents($root.'/docker/nginx/conf.d/japra.conf');
    $pgInit = file_get_contents($root.'/docker/postgres/00_init_roles.sh');
    $webErpConfig = file_get_contents($root.'/frontend/apps/web-erp/next.config.ts');
    $webPosConfig = file_get_contents($root.'/frontend/apps/web-pos/next.config.ts');

    expect($backendDockerfile)->not->toBeFalse()
        ->and($backendDockerfile)->toContain('USER japra')
        ->and($backendDockerfile)->toContain('STOPSIGNAL SIGTERM')
        ->and($webErpDockerfile)->toContain('USER nextjs')
        ->and($webErpDockerfile)->toContain('.next/standalone')
        ->and($webPosDockerfile)->toContain('USER nextjs')
        ->and($webPosDockerfile)->toContain('.next/standalone')
        ->and($compose)->toContain('00_init_roles.sh')
        ->and($compose)->not->toContain('japra_xendit_dev_callback_token')
        ->and($compose)->not->toContain('FakePaymentService')
        ->and($composeProd)->not->toContain('japra_migrator_local')
        ->and($pgInit)->toContain('app_migrator')
        ->and($pgInit)->toContain('app_runtime')
        ->and($pgInit)->toContain('app_super_admin')
        ->and($nginxConf)->toContain('app.japra.com')
        ->and($nginxConf)->toContain('admin.japra.com')
        ->and($nginxConf)->toContain('pos.japra.com')
        ->and($nginxConf)->toContain('ws.japra.com')
        ->and($nginxConf)->toContain('TLSv1.3')
        ->and($webErpConfig)->toContain('output: "standalone"')
        ->and($webPosConfig)->toContain('output: "standalone"');
});

it('verifies Octane config, supervisord queues, Reverb, scheduler, and graceful SIGTERM (L2-OPS-03)', function (): void {
    $root = dirname(__DIR__, 3);

    expect(config('octane.server'))->toBe('frankenphp')
        ->and(config('octane.flush'))->toContain(TenantContext::class);

    $workersConf = file_get_contents($root.'/docker/backend/supervisor/conf.d/workers.conf');
    $octaneConf = file_get_contents($root.'/docker/backend/supervisor/conf.d/octane.conf');
    $reverbConf = file_get_contents($root.'/docker/backend/supervisor/conf.d/reverb-and-scheduler.conf');
    $entrypoint = file_get_contents($root.'/docker/backend/entrypoint.sh');
    $schedulerLoop = file_get_contents($root.'/docker/backend/scheduler-loop.sh');
    $crontab = file_get_contents($root.'/docker/backend/cron/japra-scheduler');

    expect($workersConf)->toContain('--queue=webhooks')
        ->and($workersConf)->toContain('--queue=pos-sync')
        ->and($workersConf)->toContain('--queue=default')
        ->and($workersConf)->toContain('stopsignal=TERM')
        ->and($octaneConf)->toContain('octane:start')
        ->and($octaneConf)->toContain('stopsignal=TERM')
        ->and($reverbConf)->toContain('reverb:start')
        ->and($reverbConf)->toContain('stopsignal=TERM')
        ->and($entrypoint)->toContain("trap 'forward_signal TERM' TERM")
        ->and($schedulerLoop)->toContain('schedule:run')
        ->and($schedulerLoop)->toContain('trap handle_term TERM INT')
        ->and($crontab)->toContain('* * * * * php /var/www/html/artisan schedule:run');
});

it('verifies GitHub Actions CI/CD, supply-chain gates, pint.json, and Makefile frontend-lint (L2-CICD-01 & L2-CICD-02)', function (): void {
    $root = dirname(__DIR__, 3);

    $ciYml = file_get_contents($root.'/.github/workflows/ci.yml');
    $deployYml = file_get_contents($root.'/.github/workflows/deploy.yml');
    $codeqlYml = file_get_contents($root.'/.github/workflows/codeql.yml');
    $dependabot = file_get_contents($root.'/.github/dependabot.yml');
    $pintJson = file_get_contents($root.'/backend/pint.json');
    $makefile = file_get_contents($root.'/Makefile');

    expect($ciYml)->toContain('00_bootstrap_roles.sql')
        ->and($ciYml)->toContain('pint --test')
        ->and($ciYml)->toContain('composer test')
        ->and($ciYml)->toContain('pnpm turbo typecheck lint test build')
        ->and($ciYml)->toContain('test:e2e')
        ->and($ciYml)->toContain('composer audit')
        ->and($ciYml)->toContain('pnpm audit --audit-level=high')
        ->and($ciYml)->toContain('gitleaks/gitleaks-action')
        ->and($deployYml)->toContain('environment: staging')
        ->and($deployYml)->toContain('environment: production')
        ->and($deployYml)->toContain('--database=pgsql_migrator')
        ->and($codeqlYml)->toContain('github/codeql-action')
        ->and($dependabot)->toContain('package-ecosystem: "composer"')
        ->and($dependabot)->toContain('package-ecosystem: "npm"')
        ->and($pintJson)->toContain('"preset": "laravel"')
        ->and($makefile)->toContain("frontend-lint:\n\tcd frontend && pnpm run lint");
});
