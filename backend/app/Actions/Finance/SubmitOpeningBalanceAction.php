<?php

declare(strict_types=1);

namespace App\Actions\Finance;

use App\Data\StructuredBlockPayload;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\ChartOfAccount;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\AccountingPeriodGuard;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Approvals\ApprovalWorkflowService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Parses CSV or JSON Opening Balance entries, auto-balances against 3999 Opening Balance Equity,
 * and routes to Tier 2 Tenant Admin Approval Inbox (PRD 05 §6.7.5).
 */
final class SubmitOpeningBalanceAction
{
    public function __construct(
        private readonly SystemCoaCatalog $coaCatalog,
        private readonly AccountingPeriodGuard $periodGuard,
        private readonly ApprovalWorkflowService $approvalWorkflow,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, approval_item: ApprovalItem, lines: list<array<string, mixed>>, total_amount: float}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function execute(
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

            if (! $coa->is_active) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'COA_ACCOUNT_INACTIVE',
                    'message' => sprintf('Chart of Account [%s - %s] is archived and cannot be used for opening balances.', $coa->code, $coa->name),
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

        $txResult = DB::transaction(function () use ($tenant, $actor, $branch, $postingDate, $description, $totalMagnitude, $resolvedLines, $ipAddress): array {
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

            return ['ok' => true, 'item' => $item];
        });

        if (! $txResult['ok']) {
            return $txResult;
        }

        return [
            'ok' => true,
            'approval_item' => $txResult['item']->fresh(['branch', 'maker', 'decider']),
            'lines' => $resolvedLines,
            'total_amount' => $totalMagnitude,
        ];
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
