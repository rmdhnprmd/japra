<?php

declare(strict_types=1);

namespace App\Services\Accounting;

use App\Exceptions\DomainBlockException;
use App\Models\ChartOfAccount;
use App\Models\JournalEntry;
use App\Models\JournalEntryLine;
use App\Services\Shared\DocumentNumberGenerator;
use Carbon\CarbonInterface;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Log;
use Symfony\Component\Uid\Uuid;

/**
 * Posts balanced append-only General Ledger entries backed by PostgreSQL DEFERRABLE balance trigger.
 */
final class LedgerPostingService
{
    public function __construct(
        private readonly SystemCoaCatalog $coaCatalog,
        private readonly AccountingPeriodGuard $periodGuard,
        private readonly DocumentNumberGenerator $numberGenerator,
    ) {}

    /**
     * @param  list<array{coa_id?: ?string, coa_code?: ?string, debit?: float|int|string, credit?: float|int|string, memo?: ?string, cost_center_id?: ?string, department_id?: ?string, project_id?: ?string}>  $lines
     */
    public function post(
        string $tenantId,
        string $branchId,
        string $actorId,
        string $sourceType,
        ?string $sourceId,
        string $description,
        array $lines,
        ?CarbonInterface $postingDate = null,
        ?string $idempotencyKey = null,
        ?string $reversalOfJournalId = null,
        string $currencyCode = 'IDR',
        float $exchangeRate = 1.0,
        ?string $defaultCostCenterId = null,
        ?string $defaultDepartmentId = null,
        ?string $defaultProjectId = null,
    ): JournalEntry {
        $effectiveDate = $postingDate ?? Carbon::now();

        $periodCheck = $this->periodGuard->assertPostingAllowed($tenantId, $branchId, $effectiveDate);
        if (! $periodCheck['ok']) {
            throw new DomainBlockException($periodCheck['block'], $periodCheck['status']);
        }

        $normalized = [];
        $debitSum = 0.0;
        $creditSum = 0.0;

        foreach ($lines as $line) {
            $debit = round((float) ($line['debit'] ?? 0), 4);
            $credit = round((float) ($line['credit'] ?? 0), 4);
            if ($debit <= 0.0 && $credit <= 0.0) {
                continue;
            }
            if ($debit > 0.0 && $credit > 0.0) {
                throw new \InvalidArgumentException('A journal entry line cannot have both debit and credit positive.');
            }
            $debitSum += $debit;
            $creditSum += $credit;
            $normalized[] = [
                'coa_id' => $line['coa_id'] ?? null,
                'coa_code' => $line['coa_code'] ?? null,
                'debit' => $debit,
                'credit' => $credit,
                'memo' => $line['memo'] ?? null,
                'cost_center_id' => isset($line['cost_center_id']) && $line['cost_center_id'] !== '' ? (string) $line['cost_center_id'] : $defaultCostCenterId,
                'department_id' => isset($line['department_id']) && $line['department_id'] !== '' ? (string) $line['department_id'] : $defaultDepartmentId,
                'project_id' => isset($line['project_id']) && $line['project_id'] !== '' ? (string) $line['project_id'] : $defaultProjectId,
            ];
        }

        if (count($normalized) < 2) {
            throw new \InvalidArgumentException('Journal entry requires at least two non-zero lines.');
        }

        $roundedDebit = round($debitSum, 4);
        $roundedCredit = round($creditSum, 4);
        if (number_format($roundedDebit, 4, '.', '') !== number_format($roundedCredit, 4, '.', '')) {
            throw new \InvalidArgumentException(sprintf('Unbalanced journal entry: debit %.4f != credit %.4f.', $roundedDebit, $roundedCredit));
        }

        $journal = JournalEntry::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'journal_number' => $this->numberGenerator->next($tenantId, 'journal_entries', 'journal_number', 'JE'),
            'source_type' => strtoupper($sourceType),
            'source_id' => $sourceId,
            'reversal_of_journal_id' => $reversalOfJournalId,
            'posting_date' => $effectiveDate->toDateString(),
            'transaction_date' => $effectiveDate,
            'status' => 'POSTED',
            'description' => $description,
            'idempotency_key' => $idempotencyKey !== null && Uuid::isValid($idempotencyKey) ? $idempotencyKey : null,
            'currency_code' => strtoupper(trim($currencyCode ?: 'IDR')),
            'exchange_rate' => number_format($exchangeRate > 0 ? $exchangeRate : 1.0, 6, '.', ''),
            'created_by' => $actorId,
            'is_sample_data' => false,
        ]);

        foreach ($normalized as $line) {
            $coa = $this->resolveAccount($tenantId, $branchId, $line['coa_id'], $line['coa_code']);

            JournalEntryLine::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'journal_entry_id' => $journal->id,
                'coa_id' => $coa->id,
                'cost_center_id' => $line['cost_center_id'],
                'department_id' => $line['department_id'],
                'project_id' => $line['project_id'],
                'debit' => number_format($line['debit'], 4, '.', ''),
                'credit' => number_format($line['credit'], 4, '.', ''),
                'memo' => $line['memo'],
                'is_sample_data' => false,
            ]);
        }

        Log::info('finance.journal.posted', [
            'tenant_id' => $tenantId,
            'branch_id' => $branchId,
            'actor_id' => $actorId,
            'journal_id' => $journal->id,
            'journal_number' => $journal->journal_number,
            'source_type' => $journal->source_type,
            'currency_code' => $journal->currency_code,
            'line_count' => count($normalized),
        ]);

        return $journal->load(['lines.account', 'lines.costCenter:id,code,name,center_type', 'lines.department:id,code,name', 'lines.project:id,project_code,name']);
    }

    private function resolveAccount(string $tenantId, string $branchId, ?string $coaId, ?string $coaCode): ChartOfAccount
    {
        if ($coaId !== null && $coaId !== '') {
            $byId = ChartOfAccount::query()
                ->where('tenant_id', $tenantId)
                ->where(static function ($q) use ($branchId): void {
                    $q->whereNull('branch_id')->orWhere('branch_id', $branchId);
                })
                ->find($coaId);

            if ($byId instanceof ChartOfAccount) {
                return $byId;
            }

            throw new \InvalidArgumentException("Chart of account [{$coaId}] was not found in the active branch scope.");
        }

        if ($coaCode !== null && $coaCode !== '') {
            $normalizedCode = strtoupper(trim($coaCode));
            $existing = ChartOfAccount::query()
                ->where('tenant_id', $tenantId)
                ->where('code', $normalizedCode)
                ->first();

            if ($existing instanceof ChartOfAccount) {
                if ($existing->branch_id !== null && $existing->branch_id !== $branchId) {
                    throw new \InvalidArgumentException("Chart of account [{$normalizedCode}] belongs to another branch.");
                }

                return $existing;
            }

            return $this->coaCatalog->ensureAccount($tenantId, $normalizedCode);
        }

        throw new \InvalidArgumentException('Each journal entry line requires a valid coa_id or coa_code.');
    }
}
