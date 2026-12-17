<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Mail\SubscriptionDunningMail;
use Illuminate\Console\Command;
use Illuminate\Database\Connection;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Symfony\Component\Uid\Uuid;

/**
 * Automated Subscription Lifecycle, Dunning & Retention Scheduler (PRD 09, PRD 15 §3, L2-PLAT-03):
 * - Trial: 14d TRIAL -> SUSPENDED_READ_ONLY (30d) -> HARD_SUSPENDED (+30d purge scheduled)
 * - Paid:  ACTIVE (past current_period_end) -> GRACE_PERIOD (7d + 3-stage dunning) -> SUSPENDED_READ_ONLY (60d) -> HARD_SUSPENDED (+90d purge + 10-yr Cold Storage archive ref)
 */
final class RunSubscriptionLifecycleCommand extends Command
{
    protected $signature = 'japra:subscriptions:process-lifecycle {--dry-run : Report transitions without mutating database}';

    protected $description = 'Process Trial and Paid tenant subscription lifecycle transitions, dunning reminders, and UU KUP retention archive scheduling.';

    public function handle(): int
    {
        $dryRun = (bool) $this->option('dry-run');
        $conn = DB::connection('pgsql_super_admin');
        $now = now();
        $transitions = [];
        $dunningSentCount = 0;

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

        // 2. Expired ACTIVE Paid Subscription -> GRACE_PERIOD + Dunning Level 1
        $expiredPaidActive = $conn->table('tenants')
            ->where('status', 'ACTIVE')
            ->whereNotNull('current_period_end')
            ->where('current_period_end', '<', $now)
            ->get(['id', 'slug', 'legal_name', 'display_name', 'subscription_tier', 'current_period_end']);

        foreach ($expiredPaidActive as $t) {
            $transitions[] = ['tenant_id' => $t->id, 'slug' => $t->slug, 'from' => 'ACTIVE', 'to' => 'GRACE_PERIOD', 'archive_ref' => null];
            if (! $dryRun) {
                $conn->table('tenants')->where('id', $t->id)->update([
                    'status' => 'GRACE_PERIOD',
                    'grace_period_started_at' => $now,
                    'dunning_level' => 1,
                    'last_dunning_at' => $now,
                    'updated_at' => $now,
                ]);

                $conn->table('platform_subscription_invoices')
                    ->where('tenant_id', $t->id)
                    ->where('status', 'ISSUED')
                    ->where('due_date', '<', $now->toDateString())
                    ->update([
                        'status' => 'OVERDUE',
                        'updated_at' => $now,
                    ]);

                $this->logTransition($conn, (string) $t->id, 'ACTIVE', 'GRACE_PERIOD', null);
                $dunningSentCount += $this->dispatchDunning($conn, $t, 1, $now->copy()->addDays(7));
            }
        }

        // 3. Progressive Dunning inside GRACE_PERIOD (Day 3 -> Level 2, Day 6 -> Level 3) & >7d -> SUSPENDED_READ_ONLY
        $graceTenants = $conn->table('tenants')
            ->where('status', 'GRACE_PERIOD')
            ->get(['id', 'slug', 'legal_name', 'display_name', 'subscription_tier', 'grace_period_started_at', 'dunning_level', 'updated_at']);

        foreach ($graceTenants as $t) {
            $graceStart = Carbon::parse((string) ($t->grace_period_started_at ?? $t->updated_at));
            $graceDeadline = $graceStart->copy()->addDays(7);

            if ($graceDeadline->lt($now)) {
                $transitions[] = ['tenant_id' => $t->id, 'slug' => $t->slug, 'from' => 'GRACE_PERIOD', 'to' => 'SUSPENDED_READ_ONLY', 'archive_ref' => null];
                if (! $dryRun) {
                    $conn->table('tenants')->where('id', $t->id)->update([
                        'status' => 'SUSPENDED_READ_ONLY',
                        'suspended_at' => $now,
                        'updated_at' => $now,
                    ]);
                    $this->logTransition($conn, (string) $t->id, 'GRACE_PERIOD', 'SUSPENDED_READ_ONLY', null);
                }

                continue;
            }

            $currentLevel = (int) ($t->dunning_level ?? 0);
            $elapsedDays = $graceStart->diffInDays($now);
            $nextLevel = null;

            if ($elapsedDays >= 6 && $currentLevel < 3) {
                $nextLevel = 3;
            } elseif ($elapsedDays >= 3 && $currentLevel < 2) {
                $nextLevel = 2;
            } elseif ($currentLevel < 1) {
                $nextLevel = 1;
            }

            if ($nextLevel !== null && ! $dryRun) {
                $conn->table('tenants')->where('id', $t->id)->update([
                    'dunning_level' => $nextLevel,
                    'last_dunning_at' => $now,
                    'updated_at' => $now,
                ]);
                $dunningSentCount += $this->dispatchDunning($conn, $t, $nextLevel, $graceDeadline);
            }
        }

        // 4. SUSPENDED_READ_ONLY (>30d for trial-origin or >60d for paid-origin) -> HARD_SUSPENDED
        $suspendedTenants = $conn->table('tenants')
            ->where('status', 'SUSPENDED_READ_ONLY')
            ->whereNotNull('suspended_at')
            ->get(['id', 'slug', 'subscription_tier', 'has_ever_paid', 'trial_ends_at', 'suspended_at']);

        foreach ($suspendedTenants as $t) {
            $hasPaidInvoice = $conn->table('platform_subscription_invoices')
                ->where('tenant_id', $t->id)
                ->where('status', 'PAID')
                ->exists();
            $isPaidOrigin = (bool) ($t->has_ever_paid ?? false)
                || strtoupper((string) $t->subscription_tier) !== 'TRIAL'
                || $hasPaidInvoice;
            $isTrialOrigin = ! $isPaidOrigin;

            $waitDays = $isTrialOrigin ? 30 : 60;
            $purgeDays = $isTrialOrigin ? 30 : 90;

            if (Carbon::parse((string) $t->suspended_at)->lte($now->copy()->subDays($waitDays))) {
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
            'Subscription lifecycle scan complete (%s): %d transition(s), %d dunning notice(s).',
            $dryRun ? 'dry-run' : 'applied',
            count($transitions),
            $dunningSentCount,
        ));

        return self::SUCCESS;
    }

    private function dispatchDunning(Connection $conn, object $tenant, int $level, Carbon $graceDeadline): int
    {
        $admins = $conn->table('users as u')
            ->join('role_user as ru', 'ru.user_id', '=', 'u.id')
            ->join('roles as r', 'r.id', '=', 'ru.role_id')
            ->where('u.tenant_id', $tenant->id)
            ->where('u.status', 'ACTIVE')
            ->whereNotNull('u.email')
            ->whereIn('r.code', ['TENANT_ADMIN', 'CO_ADMIN'])
            ->select(['u.id', 'u.full_name', 'u.email'])
            ->distinct()
            ->get();

        $billingUrl = rtrim((string) config('japra.erp_app_url', 'https://app.japra.com'), '/').'/workspace/billing';
        $tenantName = (string) ($tenant->display_name ?: $tenant->legal_name ?: $tenant->slug);
        $sent = 0;

        foreach ($admins as $admin) {
            $email = trim((string) $admin->email);
            if ($email === '') {
                continue;
            }

            Mail::to($email)->send(new SubscriptionDunningMail(
                tenantName: $tenantName,
                recipientName: (string) $admin->full_name,
                planCode: strtoupper((string) $tenant->subscription_tier),
                dunningLevel: $level,
                billingUrl: $billingUrl,
                graceEndsAtIso: $graceDeadline->toIso8601String(),
            ));
            $sent++;
        }

        $conn->table('platform_subscription_invoices')
            ->where('tenant_id', $tenant->id)
            ->whereIn('status', ['ISSUED', 'OVERDUE'])
            ->update([
                'dunning_count' => DB::raw('dunning_count + 1'),
                'last_dunning_at' => now(),
                'updated_at' => now(),
            ]);

        $conn->table('platform_audit_logs')->insert([
            'id' => Uuid::v7()->toRfc4122(),
            'platform_user_id' => null,
            'action' => 'TENANT_BILLING_DUNNING_SENT',
            'target_tenant_id' => (string) $tenant->id,
            'target_type' => 'tenant',
            'target_id' => (string) $tenant->id,
            'audit_metadata' => json_encode([
                'dunning_level' => $level,
                'recipients_notified' => $sent,
                'grace_ends_at' => $graceDeadline->toIso8601String(),
            ], JSON_THROW_ON_ERROR),
            'created_at' => now(),
        ]);

        return $sent;
    }

    private function logTransition(Connection $conn, string $tenantId, string $from, string $to, ?string $archiveRef): void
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
