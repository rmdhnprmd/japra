<?php

declare(strict_types=1);

namespace App\Http\Resources\Finance;

use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\ChartOfAccount;
use App\Services\Accounting\CoaUsageChecker;

final class CoaResource
{
    /**
     * @return array<string, mixed>
     */
    public static function indexPayload(
        string $tenantId,
        ?Branch $branch,
        bool $activeOnly = false,
        ?string $status = null,
    ): array {
        $normalizedStatus = $status !== null ? strtolower(trim($status)) : null;

        $accounts = ChartOfAccount::query()
            ->where('tenant_id', $tenantId)
            ->when($branch instanceof Branch, static function ($q) use ($branch): void {
                $q->where(static function ($sub) use ($branch): void {
                    $sub->whereNull('branch_id')->orWhere('branch_id', $branch->id);
                });
            })
            ->when($activeOnly || $normalizedStatus === 'active', static fn ($q) => $q->where('is_active', true))
            ->when(! $activeOnly && $normalizedStatus === 'archived', static fn ($q) => $q->where('is_active', false))
            ->orderBy('code')
            ->get();

        $usedIds = app(CoaUsageChecker::class)->usedAccountIds($tenantId);

        return [
            'data' => $accounts->map(
                static fn (ChartOfAccount $a): array => self::formatAccount($a, isset($usedIds[$a->id])),
            )->values()->all(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public static function openingBalancesPayload(string $tenantId, ?Branch $branch): array
    {
        $submissions = ApprovalItem::query()
            ->with(['branch:id,code,name', 'maker:id,full_name'])
            ->where('tenant_id', $tenantId)
            ->where('subject_type', 'OPENING_BALANCE')
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderByDesc('created_at')
            ->limit(50)
            ->get();

        return [
            'data' => $submissions->map(static fn (ApprovalItem $item): array => self::formatOpeningBalanceSubmission($item))->values()->all(),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public static function formatAccount(ChartOfAccount $a, bool $isUsed = false): array
    {
        return [
            'id' => $a->id,
            'branch_id' => $a->branch_id,
            'code' => $a->code,
            'name' => $a->name,
            'account_type' => $a->account_type,
            'is_interbranch_clearing' => (bool) $a->is_interbranch_clearing,
            'is_system_account' => (bool) $a->is_system_account,
            'is_active' => (bool) $a->is_active,
            'is_used' => $isUsed,
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public static function formatOpeningBalanceSubmission(ApprovalItem $item): array
    {
        return [
            'id' => $item->id,
            'branch_id' => $item->branch_id,
            'branch_name' => $item->branch?->name,
            'subject_reference' => $item->subject_reference,
            'subject_summary' => $item->subject_summary,
            'amount' => (float) $item->amount,
            'status' => $item->status,
            'maker_name' => $item->maker?->full_name,
            'action_payload' => $item->action_payload,
            'created_at' => $item->created_at?->toIso8601String(),
        ];
    }
}
