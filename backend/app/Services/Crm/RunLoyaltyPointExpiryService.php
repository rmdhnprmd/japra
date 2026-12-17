<?php

declare(strict_types=1);

namespace App\Services\Crm;

use App\Services\SecurityAuditLogger;
use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;

/**
 * FIFO-evaluates expired point batches on the append-only `crm_loyalty_ledger`,
 * appends `EXPIRE` rows, reduces `crm_loyalty_accounts.points_balance`,
 * and posts PSAK 72 breakage reversal journals (`Dr 2118 / Cr 4201`).
 */
final class RunLoyaltyPointExpiryService
{
    public function __construct(
        private readonly LoyaltyAccountingService $accounting,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return array{accounts_processed: int, points_expired: int, journals_posted: int}
     */
    public function expireForTenant(string $tenantId, ?CarbonInterface $asOf = null, bool $dryRun = false): array
    {
        $cutoff = $asOf !== null ? Carbon::instance($asOf) : now();

        $accounts = DB::table('crm_loyalty_accounts')
            ->where('tenant_id', $tenantId)
            ->where('points_balance', '>', 0)
            ->get(['id', 'customer_id', 'tier_id', 'points_balance']);

        if ($accounts->isEmpty()) {
            return ['accounts_processed' => 0, 'points_expired' => 0, 'journals_posted' => 0];
        }

        $defaultBranchId = DB::table('branches')
            ->where('tenant_id', $tenantId)
            ->orderBy('created_at')
            ->value('id');
        $systemActorId = DB::table('users')
            ->where('tenant_id', $tenantId)
            ->orderBy('created_at')
            ->value('id');

        $accountsProcessed = 0;
        $pointsExpired = 0;
        $journalsPosted = 0;

        foreach ($accounts as $acctRow) {
            $res = DB::transaction(function () use (
                $tenantId,
                $acctRow,
                $cutoff,
                $dryRun,
                $defaultBranchId,
                $systemActorId,
            ): array {
                $account = DB::table('crm_loyalty_accounts')
                    ->where('tenant_id', $tenantId)
                    ->where('id', $acctRow->id)
                    ->lockForUpdate()
                    ->first();

                if ($account === null || (int) $account->points_balance <= 0) {
                    return ['expired' => 0, 'journal' => false];
                }

                $entries = DB::table('crm_loyalty_ledger')
                    ->where('tenant_id', $tenantId)
                    ->where('loyalty_account_id', $account->id)
                    ->orderBy('created_at')
                    ->orderBy('id')
                    ->get(['id', 'branch_id', 'points_delta', 'expires_at', 'created_by']);

                $totalDebits = 0;
                $credits = [];
                foreach ($entries as $entry) {
                    $delta = (int) $entry->points_delta;
                    if ($delta < 0) {
                        $totalDebits += abs($delta);
                    } elseif ($delta > 0) {
                        $credits[] = $entry;
                    }
                }

                $remainingDebits = $totalDebits;
                $expiredPoints = 0;
                $expiryBranchId = null;
                $fallbackActorId = null;

                foreach ($credits as $credit) {
                    $qty = (int) $credit->points_delta;
                    if ($remainingDebits >= $qty) {
                        $remainingDebits -= $qty;
                        continue;
                    }

                    $unconsumed = $qty - $remainingDebits;
                    $remainingDebits = 0;

                    if ($credit->expires_at !== null && Carbon::parse((string) $credit->expires_at)->lte($cutoff)) {
                        $expiredPoints += $unconsumed;
                        $expiryBranchId ??= $credit->branch_id !== null ? (string) $credit->branch_id : null;
                        $fallbackActorId ??= $credit->created_by !== null ? (string) $credit->created_by : null;
                    }
                }

                $expiredPoints = min($expiredPoints, (int) $account->points_balance);
                if ($expiredPoints <= 0) {
                    return ['expired' => 0, 'journal' => false];
                }

                if ($dryRun) {
                    return ['expired' => $expiredPoints, 'journal' => false];
                }

                $tier = $account->tier_id !== null
                    ? DB::table('crm_loyalty_tiers')->where('tenant_id', $tenantId)->where('id', $account->tier_id)->first()
                    : null;
                $pointValueIdr = (float) ($tier->point_value_idr ?? 100.0);
                $monetaryValue = round($expiredPoints * $pointValueIdr, 4);

                $branchId = $expiryBranchId ?? ($defaultBranchId !== null ? (string) $defaultBranchId : null);
                $actorId = $fallbackActorId ?? ($systemActorId !== null ? (string) $systemActorId : null);

                $customer = DB::table('customers')->where('tenant_id', $tenantId)->where('id', $account->customer_id)->first(['name']);
                $customerLabel = $customer !== null ? (string) $customer->name : 'Customer';

                $ledgerId = Uuid::v7()->toRfc4122();
                $journalId = null;
                if ($branchId !== null && $actorId !== null && $monetaryValue > 0.0) {
                    $journal = $this->accounting->postPointExpiry(
                        tenantId: $tenantId,
                        branchId: $branchId,
                        actorId: $actorId,
                        ledgerId: $ledgerId,
                        points: $expiredPoints,
                        monetaryValue: $monetaryValue,
                        customerLabel: $customerLabel,
                        postingDate: $cutoff,
                    );
                    $journalId = $journal?->id;
                }

                $newBalance = max(0, (int) $account->points_balance - $expiredPoints);
                DB::table('crm_loyalty_accounts')
                    ->where('tenant_id', $tenantId)
                    ->where('id', $account->id)
                    ->update([
                        'points_balance' => $newBalance,
                        'updated_at' => now(),
                    ]);

                DB::table('crm_loyalty_ledger')->insert([
                    'id' => $ledgerId,
                    'tenant_id' => $tenantId,
                    'loyalty_account_id' => $account->id,
                    'customer_id' => $account->customer_id,
                    'branch_id' => $branchId,
                    'entry_type' => 'EXPIRE',
                    'points_delta' => -$expiredPoints,
                    'balance_after' => $newBalance,
                    'monetary_value' => $monetaryValue,
                    'source_type' => 'EXPIRY_JOB',
                    'source_id' => null,
                    'journal_entry_id' => $journalId,
                    'notes' => sprintf('Scheduled expiry of %d loyalty points past expiry date', $expiredPoints),
                    'created_by' => $actorId,
                    'created_at' => now(),
                ]);

                if ($actorId !== null && $branchId !== null) {
                    $this->auditLogger->logTenantEvent(
                        tenantId: $tenantId,
                        branchId: $branchId,
                        actorId: $actorId,
                        eventType: 'CRM_LOYALTY_POINTS_EXPIRED',
                        targetType: 'CRM_LOYALTY_ACCOUNT',
                        targetId: (string) $account->id,
                        auditMetadata: [
                            'expired_points' => $expiredPoints,
                            'balance_after' => $newBalance,
                            'monetary_value' => $monetaryValue,
                            'journal_entry_id' => $journalId,
                        ],
                    );
                }

                return ['expired' => $expiredPoints, 'journal' => $journalId !== null];
            });

            if ($res['expired'] > 0) {
                $accountsProcessed++;
                $pointsExpired += $res['expired'];
                if ($res['journal']) {
                    $journalsPosted++;
                }
            }
        }

        return [
            'accounts_processed' => $accountsProcessed,
            'points_expired' => $pointsExpired,
            'journals_posted' => $journalsPosted,
        ];
    }
}
