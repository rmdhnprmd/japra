<?php

declare(strict_types=1);

namespace App\Console\Commands;

use App\Services\Auth\TenantSessionService;
use App\Support\Jobs\JobFailureSanitizer;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Throwable;

/**
 * Hourly operational expiry & state housekeeping across platform support sessions
 * and tenant-scoped deputy assignments, inventory batches, and CRM vouchers under FORCE RLS.
 */
final class RunOperationalExpiryCommand extends Command
{
    protected $signature = 'japra:maintenance:run-expiry {--dry-run : Report counts without mutating state}';

    protected $description = 'Expire overdue support sessions, deputy assignments, inventory batches, and CRM vouchers.';

    public function handle(TenantSessionService $tenantSession): int
    {
        $dryRun = (bool) $this->option('dry-run');
        $now = now();
        $today = $now->copy()->timezone('Asia/Jakarta')->toDateString();

        $adminConn = DB::connection('pgsql_super_admin');

        $expiredSupportQuery = $adminConn->table('platform_support_sessions')
            ->where(static function ($q) use ($now): void {
                $q->where(static function ($sub) use ($now): void {
                    $sub->where('status', 'PENDING_APPROVAL')
                        ->whereNotNull('approval_expires_at')
                        ->where('approval_expires_at', '<', $now);
                })->orWhere(static function ($sub) use ($now): void {
                    $sub->whereIn('status', ['APPROVED', 'ACTIVE'])
                        ->whereNotNull('session_expires_at')
                        ->where('session_expires_at', '<', $now);
                });
            });

        $supportExpiredCount = $dryRun
            ? (int) $expiredSupportQuery->count()
            : (int) $expiredSupportQuery->update([
                'status' => 'EXPIRED',
                'ended_at' => $now,
                'updated_at' => $now,
            ]);

        $tenantIds = $adminConn->table('tenants')
            ->whereIn('status', ['TRIAL', 'ACTIVE', 'GRACE_PERIOD', 'SUSPENDED_READ_ONLY'])
            ->pluck('id')
            ->map(static fn (mixed $id): string => (string) $id)
            ->all();

        $deputyActivated = 0;
        $deputyExpired = 0;
        $batchesExpired = 0;
        $vouchersDeactivated = 0;
        $errors = 0;

        foreach ($tenantIds as $tenantId) {
            try {
                $tenantSession->runAsTenant($tenantId, function () use (
                    $tenantId,
                    $dryRun,
                    $now,
                    $today,
                    &$deputyActivated,
                    &$deputyExpired,
                    &$batchesExpired,
                    &$vouchersDeactivated,
                ): void {
                    $activateQ = DB::table('deputy_assignments')
                        ->where('tenant_id', $tenantId)
                        ->where('status', 'SCHEDULED')
                        ->where('starts_at', '<=', $now)
                        ->where('ends_at', '>=', $now);
                    $deputyActivated += $dryRun
                        ? (int) $activateQ->count()
                        : (int) $activateQ->update(['status' => 'ACTIVE']);

                    $expireDeputyQ = DB::table('deputy_assignments')
                        ->where('tenant_id', $tenantId)
                        ->whereIn('status', ['SCHEDULED', 'ACTIVE'])
                        ->where('ends_at', '<', $now);
                    $deputyExpired += $dryRun
                        ? (int) $expireDeputyQ->count()
                        : (int) $expireDeputyQ->update(['status' => 'EXPIRED']);

                    $batchQ = DB::table('inventory_batches')
                        ->where('tenant_id', $tenantId)
                        ->where('status', 'ACTIVE')
                        ->whereNotNull('expiry_date')
                        ->where('expiry_date', '<', $today);
                    $batchesExpired += $dryRun
                        ? (int) $batchQ->count()
                        : (int) $batchQ->update(['status' => 'EXPIRED', 'updated_at' => $now]);

                    $voucherQ = DB::table('crm_vouchers')
                        ->where('tenant_id', $tenantId)
                        ->where('is_active', true)
                        ->whereNotNull('ends_at')
                        ->where('ends_at', '<', $now);
                    $vouchersDeactivated += $dryRun
                        ? (int) $voucherQ->count()
                        : (int) $voucherQ->update(['is_active' => false, 'updated_at' => $now]);
                });
            } catch (Throwable $e) {
                $errors++;
                Log::error('RunOperationalExpiryCommand tenant pass failed', JobFailureSanitizer::safeContext($e, [
                    'tenant_id' => $tenantId,
                ]));
            }
        }

        $this->info(sprintf(
            'Operational expiry (%s): support=%d, deputy_activated=%d, deputy_expired=%d, batches=%d, vouchers=%d, errors=%d.',
            $dryRun ? 'dry-run' : 'applied',
            $supportExpiredCount,
            $deputyActivated,
            $deputyExpired,
            $batchesExpired,
            $vouchersDeactivated,
            $errors,
        ));

        return $errors > 0 ? self::FAILURE : self::SUCCESS;
    }
}
