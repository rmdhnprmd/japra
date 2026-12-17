<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Services\Auth\TenantSessionService;
use App\Services\Crm\RunLoyaltyPointExpiryService;
use App\Support\Jobs\JobFailureSanitizer;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Scheduled job that expires overdue CRM loyalty points on the append-only ledger
 * and posts PSAK 72 deferred-liability reversal journals per active tenant under FORCE RLS.
 */
final class ExpireLoyaltyPointsCommand extends Command
{
    protected $signature = 'japra:crm:expire-loyalty-points {--dry-run : Report expirable points without mutating state}';

    protected $description = 'Expire overdue CRM loyalty points and post PSAK 72 breakage reversal journals.';

    public function handle(TenantSessionService $tenantSession, RunLoyaltyPointExpiryService $expiryService): int
    {
        $dryRun = (bool) $this->option('dry-run');

        $tenantIds = DB::connection('pgsql_super_admin')
            ->table('tenants')
            ->whereIn('status', ['TRIAL', 'ACTIVE', 'GRACE_PERIOD'])
            ->pluck('id')
            ->map(static fn (mixed $id): string => (string) $id)
            ->all();

        $totalAccounts = 0;
        $totalPoints = 0;
        $totalJournals = 0;
        $errors = 0;

        foreach ($tenantIds as $tenantId) {
            try {
                $res = $tenantSession->runAsTenant(
                    $tenantId,
                    static fn () => $expiryService->expireForTenant($tenantId, null, $dryRun),
                );
                $totalAccounts += $res['accounts_processed'];
                $totalPoints += $res['points_expired'];
                $totalJournals += $res['journals_posted'];
            } catch (Throwable $e) {
                $errors++;
                Log::error('ExpireLoyaltyPointsCommand tenant pass failed', JobFailureSanitizer::safeContext($e, [
                    'tenant_id' => $tenantId,
                ]));
            }
        }

        $this->info(sprintf(
            'CRM loyalty expiry (%s): accounts=%d, points=%d, journals=%d, errors=%d.',
            $dryRun ? 'dry-run' : 'applied',
            $totalAccounts,
            $totalPoints,
            $totalJournals,
            $errors,
        ));

        return $errors > 0 ? self::FAILURE : self::SUCCESS;
    }
}
