<?php

declare(strict_types=1);

namespace App\Services\Approvals;

use App\Models\CashBankAccount;

final class SettlementAccountResolver
{
    /**
     * @param  array<string, mixed>  $settlement
     */
    public function resolveActiveForBranch(string $tenantId, string $branchId, array $settlement): CashBankAccount
    {
        if (! empty($settlement['cash_bank_account_id'])) {
            $byId = CashBankAccount::query()
                ->where('tenant_id', $tenantId)
                ->where('branch_id', $branchId)
                ->where('is_active', true)
                ->lockForUpdate()
                ->find((string) $settlement['cash_bank_account_id']);

            if ($byId instanceof CashBankAccount) {
                return $byId;
            }
        }

        $name = trim((string) ($settlement['cash_bank_account_name'] ?? ''));
        if ($name !== '') {
            $byName = CashBankAccount::query()
                ->where('tenant_id', $tenantId)
                ->where('branch_id', $branchId)
                ->where('is_active', true)
                ->whereRaw('LOWER(name) = ?', [strtolower($name)])
                ->lockForUpdate()
                ->first();

            if ($byName instanceof CashBankAccount) {
                return $byName;
            }
        }

        throw new \InvalidArgumentException("Active Cash/Bank account [{$name}] was not found in branch context for settlement.");
    }
}
