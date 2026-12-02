<?php

declare(strict_types=1);

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;

/**
 * Automated Subscription Lifecycle & Retention Scheduler (PRD 09, PRD 15 §3):
 * - Trial: 14d TRIAL -> SUSPENDED (30d read-only) -> HARD_SUSPENDED (+30d purge scheduled)
 * - Paid:  GRACE (>7d) -> SUSPENDED (60d read-only) -> HARD_SUSPENDED (+90d purge + 10-yr Cold Storage archive ref)
 */
final class RunSubscriptionLifecycleCommand extends Command
{
    protected $signature = 'japra:subscriptions:process-lifecycle {--dry-run : Report transitions without mutating database}';

    protected $description = 'Process Trial and Paid tenant subscription lifecycle transitions and UU KUP retention archive scheduling.';

    public function handle(): int
    {
        $dryRun = (bool) $this->option('dry-run');
        $conn = DB::connection('pgsql_super_admin');
        $now = now();
        $transitions = [];

        // 1. Expired TRIAL -> SUSPENDED_READ_ONLY
        $expiredTrials = $conn->table('tenants')
            ->where('status', 'TRIAL')
            ->whereNotNull('trial_ends_at')
            ->where('trial_ends_at', '<', $now)
            ->get(['id', 'slug', 'status']);

        foreach ($expiredTrials as $t) {
            $transitions[] = ['tenant_id' => $t->id, 'slug' => $t->slug, 'from' => 'TRIAL', 'to' => 'SUSPENDED_READ_ONLY', 'archive_ref' => null];
            if (! $dryRun) {
                $conn->table('tenants')->where('id', $t->id)->update([
                    'status' => 'SUSPENDED_READ_ONLY',
                    'suspended_at' => $now,
                    'updated_at' => $now,
                ]);
                $this->logTransition($conn, (string) $t->id, 'TRIAL', 'SUSPENDED_READ_ONLY', null);
            }
        }

        // 2. GRACE_PERIOD (>7d) -> SUSPENDED_READ_ONLY
        $expiredGrace = $conn->table('tenants')
            ->where('status', 'GRACE_PERIOD')
            ->where('updated_at', '<', $now->copy()->subDays(7))
            ->get(['id', 'slug', 'status']);

        foreach ($expiredGrace as $t) {
            $transitions[] = ['tenant_id' => $t->id, 'slug' => $t->slug, 'from' => 'GRACE_PERIOD', 'to' => 'SUSPENDED_READ_ONLY', 'archive_ref' => null];
            if (! $dryRun) {
                $conn->table('tenants')->where('id', $t->id)->update([
                    'status' => 'SUSPENDED_READ_ONLY',
                    'suspended_at' => $now,
                    'updated_at' => $now,
                ]);
                $this->logTransition($conn, (string) $t->id, 'GRACE_PERIOD', 'SUSPENDED_READ_ONLY', null);
            }
        }

        // 3. SUSPENDED_READ_ONLY (>30d for trial-origin or >60d for paid-origin) -> HARD_SUSPENDED
        $suspendedTenants = $conn->table('tenants')
            ->where('status', 'SUSPENDED_READ_ONLY')
            ->whereNotNull('suspended_at')
            ->get(['id', 'slug', 'trial_ends_at', 'suspended_at']);

        foreach ($suspendedTenants as $t) {
            $isTrialOrigin = $t->trial_ends_at !== null;
            $waitDays = $isTrialOrigin ? 30 : 60;
            $purgeDays = $isTrialOrigin ? 30 : 90;

            if (\Carbon\Carbon::parse((string) $t->suspended_at)->lte($now->copy()->subDays($waitDays))) {
                $archiveRef = $isTrialOrigin
                    ? null
                    : sprintf('s3://japra-kup-cold-archive/%s/%s.enc.tar.zst', $now->format('Y'), $t->id);

                $transitions[] = ['tenant_id' => $t->id, 'slug' => $t->slug, 'from' => 'SUSPENDED_READ_ONLY', 'to' => 'HARD_SUSPENDED', 'archive_ref' => $archiveRef];

                if (! $dryRun) {
                    $conn->table('tenants')->where('id', $t->id)->update([
                        'status' => 'HARD_SUSPENDED',
                        'hard_suspended_at' => $now,
                        'purge_scheduled_at' => $now->copy()->addDays($purgeDays),
                        'cold_storage_archive_ref' => $archiveRef,
                        'updated_at' => $now,
                    ]);
                    $this->logTransition($conn, (string) $t->id, 'SUSPENDED_READ_ONLY', 'HARD_SUSPENDED', $archiveRef);
                }
            }
        }

        $this->info(sprintf(
            'Subscription lifecycle scan complete (%s): %d transition(s).',
            $dryRun ? 'dry-run' : 'applied',
            count($transitions),
        ));

        return self::SUCCESS;
    }

    private function logTransition(\Illuminate\Database\Connection $conn, string $tenantId, string $from, string $to, ?string $archiveRef): void
    {
        $conn->table('platform_audit_logs')->insert([
            'id' => Uuid::v7()->toRfc4122(),
            'platform_user_id' => null,
            'action' => 'TENANT_LIFECYCLE_AUTO_TRANSITION',
            'target_tenant_id' => $tenantId,
            'target_type' => 'tenant',
            'target_id' => $tenantId,
            'audit_metadata' => json_encode([
                'from_status' => $from,
                'to_status' => $to,
                'cold_storage_archive_ref' => $archiveRef,
            ], JSON_THROW_ON_ERROR),
            'created_at' => now(),
        ]);
    }
}
