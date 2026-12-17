<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Actions\Finance\ManageExchangeRateAction;
use App\Services\Auth\TenantSessionService;
use App\Services\Finance\BiJisdorRateProvider;
use App\Services\SecurityAuditLogger;
use App\Support\Jobs\JobFailureSanitizer;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Symfony\Component\Uid\Uuid;
use Throwable;

/**
 * Scheduled daily business-day sync of the official Bank Indonesia JISDOR USD/IDR rate
 * into active multi-currency tenant ledgers under PostgreSQL FORCE RLS.
 */
final class SyncBiJisdorRatesCommand extends Command
{
    protected $signature = 'japra:finance:sync-jisdor
        {--date= : Optional effective date (YYYY-MM-DD)}
        {--tenant= : Sync for a single tenant UUID only}
        {--dry-run : Fetch upstream rate and report eligible tenants without writing}';

    protected $description = 'Fetch Bank Indonesia JISDOR USD/IDR rate and update active multi-currency tenants.';

    public function handle(
        BiJisdorRateProvider $provider,
        TenantSessionService $tenantSession,
        ManageExchangeRateAction $exchangeRateAction,
        SecurityAuditLogger $auditLogger,
    ): int {
        $targetDate = trim((string) $this->option('date')) ?: null;
        $tenantOption = trim((string) $this->option('tenant'));
        $dryRun = (bool) $this->option('dry-run');

        if ($tenantOption !== '' && ! Uuid::isValid($tenantOption)) {
            $this->error('Invalid --tenant UUID supplied.');

            return self::INVALID;
        }

        $fetched = $provider->fetchLatestRate($targetDate);
        if (! $fetched['ok']) {
            $this->warn(sprintf('BI JISDOR upstream unavailable: %s', $fetched['message']));
            Log::warning('SyncBiJisdorRatesCommand upstream unavailable', [
                'error' => $fetched['error'],
                'target_date' => $targetDate,
            ]);

            return self::FAILURE;
        }

        $tenantIds = DB::connection('pgsql_super_admin')
            ->table('tenants')
            ->whereIn('status', ['TRIAL', 'ACTIVE', 'GRACE_PERIOD'])
            ->when($tenantOption !== '', static fn ($q) => $q->where('id', $tenantOption))
            ->orderBy('created_at')
            ->pluck('id')
            ->map(static fn (mixed $id): string => (string) $id)
            ->all();

        $syncedCount = 0;
        $skippedCount = 0;
        $failedCount = 0;

        foreach ($tenantIds as $tenantId) {
            try {
                $tenantSession->runAsTenant($tenantId, function () use (
                    $tenantId,
                    $fetched,
                    $dryRun,
                    $exchangeRateAction,
                    $auditLogger,
                    &$syncedCount,
                    &$skippedCount,
                ): void {
                    $hasUsdActive = DB::table('tenant_currencies')
                        ->where('tenant_id', $tenantId)
                        ->where('currency_code', 'USD')
                        ->where('is_active', true)
                        ->exists();

                    if (! $hasUsdActive) {
                        $skippedCount++;

                        return;
                    }

                    if ($dryRun) {
                        $syncedCount++;

                        return;
                    }

                    $saved = $exchangeRateAction->upsertExchangeRate($tenantId, null, [
                        'from_currency' => 'USD',
                        'to_currency' => 'IDR',
                        'rate' => $fetched['rate'],
                        'effective_date' => $fetched['effective_date'],
                        'source' => 'BI_JISDOR',
                        'notes' => 'Scheduled sync from Bank Indonesia JISDOR reference rate.',
                    ]);

                    $auditLogger->logTenantEvent(
                        tenantId: $tenantId,
                        branchId: null,
                        actorId: null,
                        eventType: 'FINANCE_BI_JISDOR_SYNCED',
                        targetType: 'exchange_rates',
                        targetId: (string) $saved['id'],
                        auditMetadata: [
                            'pair' => 'USD/IDR',
                            'rate' => $fetched['rate'],
                            'effective_date' => $fetched['effective_date'],
                            'scheduled' => true,
                        ],
                    );

                    $syncedCount++;
                });
            } catch (Throwable $e) {
                $failedCount++;
                Log::error('SyncBiJisdorRatesCommand tenant sync failed', JobFailureSanitizer::safeContext($e, [
                    'tenant_id' => $tenantId,
                ]));
            }
        }

        $this->info(sprintf(
            'BI JISDOR sync (%s): USD/IDR=%s (%s) — %d synced, %d skipped, %d failed.',
            $dryRun ? 'dry-run' : 'applied',
            number_format($fetched['rate'], 2, '.', ''),
            $fetched['effective_date'],
            $syncedCount,
            $skippedCount,
            $failedCount,
        ));

        return $failedCount > 0 ? self::FAILURE : self::SUCCESS;
    }
}
