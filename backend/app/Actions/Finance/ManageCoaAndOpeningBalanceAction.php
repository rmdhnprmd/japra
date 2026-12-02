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
use App\Services\Accounting\AccountingPeriodGuard;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Approvals\ApprovalWorkflowService;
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
        private readonly SystemCoaCatalog $coaCatalog,
        private readonly AccountingPeriodGuard $periodGuard,
        private readonly LedgerPostingService $ledger,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SecurityAuditLogger $auditLogger,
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
                'message' => "Account code [{$code}] already exists in this workspace (uq_coa_tenant_code).",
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
     * Parses CSV or JSON entries, auto-balances against 3999 Opening Balance Equity, and routes
     * to Tier 2 Tenant Admin Approval Inbox (`OPENING_BALANCE`).
     *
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
        $postingDateObj = Carbon::parse((string) $data['posting_date']);
        $periodCheck = $this->periodGuard->assertPostingAllowed($tenant->id, $branch->id, $postingDateObj);
        if (! $periodCheck['ok']) {
            return ['ok' => false, 'status' => $periodCheck['status'], 'block' => $periodCheck['block']];
        }

        $this->coaCatalog->ensureAllSystemAccounts($tenant->id);
        $entries = $this->extractEntries($data);

        if ($entries === []) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'EMPTY_OPENING_BALANCE',
                'message' => 'Provide at least one non-zero opening balance row (via entries or CSV).',
            ];
        }

        $resolvedLines = [];
        $debitSum = 0.0;
        $creditSum = 0.0;

        foreach ($entries as $entry) {
            $coa = $this->resolveCoa($tenant->id, $branch->id, $entry['coa_id'] ?? null, $entry['coa_code'] ?? null);
            if (! $coa instanceof ChartOfAccount) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'COA_NOT_FOUND',
                    'message' => sprintf('Chart of Account [%s] was not found in the active branch scope.', (string) ($entry['coa_code'] ?? $entry['coa_id'] ?? '')),
                ];
            }

            $debit = round((float) ($entry['debit'] ?? 0), 4);
            $credit = round((float) ($entry['credit'] ?? 0), 4);
            if ($debit <= 0.0 && $credit <= 0.0) {
                continue;
            }
            if ($debit > 0.0 && $credit > 0.0) {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'INVALID_OPENING_LINE', 'message' => 'A line cannot have both debit and credit > 0.'];
            }

            $debitSum += $debit;
            $creditSum += $credit;
            $resolvedLines[] = [
                'coa_id' => $coa->id,
                'coa_code' => $coa->code,
                'debit' => $debit,
                'credit' => $credit,
                'memo' => $entry['memo'] ?? "Opening balance {$coa->code}",
            ];
        }

        if ($resolvedLines === []) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'EMPTY_OPENING_BALANCE', 'message' => 'All opening balance lines had zero values.'];
        }

        // Balance automatically against 3999 Opening Balance Equity (PRD 05 §6.7.5)
        $diff = round($debitSum - $creditSum, 4);
        if (abs($diff) >= 0.0001) {
            $equityCoa = $this->coaCatalog->ensureAccount($tenant->id, SystemCoaCatalog::OPENING_BALANCE_EQUITY);
            $resolvedLines[] = [
                'coa_id' => $equityCoa->id,
                'coa_code' => $equityCoa->code,
                'debit' => $diff < 0.0 ? abs($diff) : 0.0,
                'credit' => $diff > 0.0 ? $diff : 0.0,
                'memo' => 'Opening Balance Equity offset (3999)',
            ];
        }

        $totalMagnitude = round(max($debitSum, $creditSum), 4);
        $postingDate = $postingDateObj->toDateString();
        $description = trim((string) ($data['description'] ?? "Opening Balances ({$branch->code})"));

        $approvalRes = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
            'subject_type' => 'OPENING_BALANCE',
            'subject_reference' => 'OB-'.$branch->code.'-'.$postingDate,
            'subject_summary' => $description,
            'amount' => $totalMagnitude,
        ], $ipAddress);

        if (! $approvalRes['ok']) {
            return ['ok' => false, 'status' => $approvalRes['status'], 'block' => $approvalRes['block']];
        }

        /** @var ApprovalItem $item */
        $item = $approvalRes['item'];
        $item->forceFill([
            'tier_level' => 2,
            'status' => 'ESCALATED',
            'action_payload' => [
                'posting_date' => $postingDate,
                'description' => $description,
                'lines' => $resolvedLines,
            ],
        ])->save();

        return [
            'ok' => true,
            'approval_item' => $item->fresh(['branch', 'maker', 'decider']),
            'lines' => $resolvedLines,
            'total_amount' => $totalMagnitude,
        ];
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

        // Sync linked branch Cash/Bank account balances if included in opening balance lines
        foreach ($payload['lines'] as $line) {
            $coaId = $line['coa_id'] ?? null;
            if (! is_string($coaId)) {
                continue;
            }
            $net = round((float) ($line['debit'] ?? 0) - (float) ($line['credit'] ?? 0), 4);
            if (abs($net) < 0.0001) {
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

    /**
     * @param  array<string, mixed>  $data
     * @return list<array{coa_id?: ?string, coa_code?: ?string, debit: float, credit: float, memo?: ?string}>
     */
    private function extractEntries(array $data): array
    {
        if (! empty($data['entries']) && is_array($data['entries'])) {
            return array_values($data['entries']);
        }

        $csv = trim((string) ($data['csv_content'] ?? ''));
        if ($csv === '') {
            return [];
        }

        $lines = preg_split('/\r\n|\r|\n/', $csv) ?: [];
        $parsed = [];
        foreach ($lines as $idx => $rawLine) {
            $row = str_getcsv(trim($rawLine));
            if ($row === [] || (count($row) === 1 && ($row[0] === null || trim((string) $row[0]) === ''))) {
                continue;
            }
            $firstCol = strtoupper(trim((string) $row[0]));
            if ($idx === 0 && in_array($firstCol, ['COA_CODE', 'CODE', 'ACCOUNT_CODE'], true)) {
                continue;
            }
            $parsed[] = [
                'coa_code' => $firstCol,
                'debit' => (float) ($row[1] ?? 0),
                'credit' => (float) ($row[2] ?? 0),
                'memo' => isset($row[3]) ? trim((string) $row[3]) : null,
            ];
        }

        return $parsed;
    }

    private function resolveCoa(string $tenantId, string $branchId, ?string $coaId, ?string $coaCode): ?ChartOfAccount
    {
        $scopedQuery = ChartOfAccount::query()
            ->where('tenant_id', $tenantId)
            ->where(static function ($q) use ($branchId): void {
                $q->whereNull('branch_id')->orWhere('branch_id', $branchId);
            });

        if ($coaId !== null && $coaId !== '') {
            return (clone $scopedQuery)->find($coaId);
        }
        if ($coaCode !== null && $coaCode !== '') {
            return (clone $scopedQuery)->where('code', strtoupper(trim($coaCode)))->first();
        }

        return null;
    }
}

