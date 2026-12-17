<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Actions\Approvals\ProcessApprovalSlaAction;
use App\Support\Jobs\JobFailureSanitizer;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Symfony\Component\Uid\Uuid;
use Throwable;

/**
 * Scheduled every 15 minutes to scan active approval items for SLA warnings and
 * automatic Tier 2 / Owner escalation upon SLA breach while enforcing PostgreSQL RLS.
 */
final class ProcessApprovalSlaCommand extends Command
{
    protected $signature = 'japra:approvals:process-sla
        {--tenant= : Process a specific tenant UUID only}
        {--dry-run : Report eligible warnings/escalations without mutating state}';

    protected $description = 'Scan pending approvals for SLA warning notifications and automatic Tier 2 breach escalation.';

    public function handle(ProcessApprovalSlaAction $action): int
    {
        $tenantOption = trim((string) $this->option('tenant'));
        $dryRun = (bool) $this->option('dry-run');

        $query = DB::connection('pgsql_super_admin')
            ->table('tenants')
            ->whereIn('status', ['TRIAL', 'ACTIVE', 'GRACE_PERIOD'])
            ->orderBy('created_at');

        if ($tenantOption !== '') {
            if (! Uuid::isValid($tenantOption)) {
                $this->error('Invalid --tenant UUID supplied.');

                return self::INVALID;
            }
            $query->where('id', $tenantOption);
        }

        $tenantIds = $query->pluck('id')->map(static fn (mixed $id): string => (string) $id)->all();

        $totalWarned = 0;
        $totalEscalated = 0;
        $totalTier2Alerted = 0;
        $failedTenants = 0;

        foreach ($tenantIds as $tenantId) {
            try {
                $result = $action->executeForTenant($tenantId, $dryRun);
                $totalWarned += $result['warned'];
                $totalEscalated += $result['escalated'];
                $totalTier2Alerted += $result['tier2_alerted'];
            } catch (Throwable $e) {
                $failedTenants++;
                Log::error('ProcessApprovalSlaCommand tenant scan failed', JobFailureSanitizer::safeContext($e, [
                    'tenant_id' => $tenantId,
                ]));
            }
        }

        $this->info(sprintf(
            'Approval SLA scan complete (%s): %d tenant(s), %d warning(s), %d escalated, %d Tier-2 alerts, %d error(s).',
            $dryRun ? 'dry-run' : 'applied',
            count($tenantIds),
            $totalWarned,
            $totalEscalated,
            $totalTier2Alerted,
            $failedTenants,
        ));

        return $failedTenants > 0 ? self::FAILURE : self::SUCCESS;
    }
}
