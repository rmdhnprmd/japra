<?php

declare(strict_types=1);

namespace App\Actions\Finance;

use App\Data\StructuredBlockPayload;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\ChartOfAccount;
use App\Models\JournalEntry;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Manages Chart of Accounts (parent + unique branch sub-accounts via uq_coa_tenant_code)
 * and Opening Balances balanced against 3999 Opening Balance Equity (PRD 05 §6.7.5 & PRD 18 §5.5).
 */
final class ManageCoaAndOpeningBalanceAction
{
    public function __construct(
        private readonly LedgerPostingService $ledger,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly SubmitOpeningBalanceAction $submitOpeningBalanceAction,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, account: ChartOfAccount}|array{ok: false, status: int, error: string, message: string}
     */
    public function createAccount(Tenant $tenant, ?Branch $branch, User $actor, array $data, ?string $ipAddress = null): array
    {
        $code = strtoupper(trim((string) $data['code']));
        if (ChartOfAccount::query()->where('tenant_id', $tenant->id)->where('code', $code)->exists()) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'COA_CODE_ALREADY_EXISTS',
                'message' => "Account code [{$code}] already exists in this workspace.",
            ];
        }

        $account = DB::transaction(function () use ($tenant, $branch, $actor, $code, $data, $ipAddress): ChartOfAccount {
            $coa = ChartOfAccount::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch?->id,
                'code' => $code,
                'name' => trim((string) $data['name']),
                'account_type' => strtoupper((string) $data['account_type']),
                'is_interbranch_clearing' => (bool) ($data['is_interbranch_clearing'] ?? false),
                'is_system_account' => false,
                'is_active' => true,
            ]);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch?->id,
                actorId: $actor->id,
                eventType: 'COA_ACCOUNT_CREATED',
                targetType: 'chart_of_account',
                targetId: $coa->id,
                auditMetadata: ['code' => $coa->code, 'name' => $coa->name, 'branch_id' => $branch?->id],
                ipAddress: $ipAddress,
            );

            return $coa;
        });

        return ['ok' => true, 'account' => $account];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, approval_item: ApprovalItem, lines: list<array<string, mixed>>, total_amount: float}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function submitOpeningBalance(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        array $data,
        ?string $ipAddress = null,
    ): array {
        return $this->submitOpeningBalanceAction->execute($tenant, $branch, $actor, $data, $ipAddress);
    }

    /**
     * Called inside DecideApprovalAction transaction when OPENING_BALANCE is approved by TA.
     */
    public function postApprovedOpeningBalance(ApprovalItem $item, User $approver): ?JournalEntry
    {
        $payload = $item->action_payload;
        if (! is_array($payload) || empty($payload['lines'])) {
            return null;
        }

        $journal = $this->ledger->post(
            tenantId: $item->tenant_id,
            branchId: $item->branch_id,
            actorId: $approver->id,
            sourceType: 'OPENING_BALANCE',
            sourceId: $item->id,
            description: (string) ($payload['description'] ?? 'Opening Balance'),
            lines: $payload['lines'],
            postingDate: Carbon::parse((string) ($payload['posting_date'] ?? now()->toDateString())),
        );

        $targetAccountId = isset($payload['cash_bank_account_id']) && is_string($payload['cash_bank_account_id'])
            ? $payload['cash_bank_account_id']
            : null;

        foreach ($payload['lines'] as $line) {
            $coaId = $line['coa_id'] ?? null;
            if (! is_string($coaId)) {
                continue;
            }
            $net = round((float) ($line['debit'] ?? 0) - (float) ($line['credit'] ?? 0), 4);
            if (abs($net) < 0.0001) {
                continue;
            }

            if ($targetAccountId !== null) {
                $targetAccount = CashBankAccount::query()
                    ->where('tenant_id', $item->tenant_id)
                    ->where('branch_id', $item->branch_id)
                    ->where('id', $targetAccountId)
                    ->where('coa_id', $coaId)
                    ->lockForUpdate()
                    ->first();

                if ($targetAccount instanceof CashBankAccount) {
                    $targetAccount->forceFill([
                        'balance' => number_format(round((float) $targetAccount->balance + $net, 4), 4, '.', ''),
                    ])->save();
                }

                continue;
            }

            $accounts = CashBankAccount::query()
                ->where('tenant_id', $item->tenant_id)
                ->where('branch_id', $item->branch_id)
                ->where('coa_id', $coaId)
                ->lockForUpdate()
                ->get();

            if ($accounts->count() === 1) {
                $acc = $accounts->first();
                $acc->forceFill([
                    'balance' => number_format(round((float) $acc->balance + $net, 4), 4, '.', ''),
                ])->save();
            }
        }

        return $journal;
    }
}
