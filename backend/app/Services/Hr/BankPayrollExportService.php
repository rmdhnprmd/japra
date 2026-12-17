<?php

declare(strict_types=1);

namespace App\Services\Hr;

use App\Models\CashBankAccount;
use App\Models\PayoutBatch;
use App\Models\PayoutBatchItem;
use App\Models\PayrollBatch;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\CsvExportFormatter;
use Illuminate\Support\Collection;

/**
 * Generates formula-injection safe mass bank transfer files for major Indonesian corporate banking formats:
 * - BCA_KLIKBISNIS (KlikBCA Bisnis Payroll / Multi-Transfer CSV)
 * - MANDIRI_MCM (Mandiri Cash Management / Kopra MCM Mass Transfer CSV)
 * - BNI (BNI Direct Mass Transfer CSV)
 * - BRI (BRI Cash Management System / Qlola Mass Transfer CSV)
 */
final class BankPayrollExportService
{
    public const FORMAT_BCA_KLIKBISNIS = 'BCA_KLIKBISNIS';

    public const FORMAT_MANDIRI_MCM = 'MANDIRI_MCM';

    public const FORMAT_BNI = 'BNI';

    public const FORMAT_BRI = 'BRI';

    /** @var list<string> */
    public const SUPPORTED_FORMATS = [
        self::FORMAT_BCA_KLIKBISNIS,
        self::FORMAT_MANDIRI_MCM,
        self::FORMAT_BNI,
        self::FORMAT_BRI,
    ];

    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
        private readonly CsvExportFormatter $csvFormatter,
    ) {}

    /**
     * Validates all bank recipient records before creating a bank export payout or file.
     *
     * @param  iterable<int, array{employee_id?: ?string, employee_code?: ?string, bank_code: ?string, account_number: ?string, account_holder_name: ?string, amount: float}>  $recipients
     */
    public function validateRecipientAccounts(iterable $recipients): void
    {
        $invalid = [];

        foreach ($recipients as $recipient) {
            $bankCode = strtoupper(trim((string) ($recipient['bank_code'] ?? '')));
            $rawAcc = trim((string) ($recipient['account_number'] ?? ''));
            $cleanAcc = preg_replace('/[\s-]+/', '', $rawAcc) ?? '';
            $holder = trim((string) ($recipient['account_holder_name'] ?? ''));
            $empCode = (string) ($recipient['employee_code'] ?? $recipient['employee_id'] ?? 'UNKNOWN');

            $reasons = [];
            if ($bankCode === '' || strlen($bankCode) < 2) {
                $reasons[] = 'missing bank code';
            }
            if ($cleanAcc === '' || preg_match('/^[0-9]{6,22}$/', $cleanAcc) !== 1 || preg_match('/^0+$/', $cleanAcc) === 1) {
                $reasons[] = 'invalid numeric bank account number (6-22 digits required)';
            }
            if ($holder === '') {
                $reasons[] = 'missing bank account holder name';
            }

            if ($reasons !== []) {
                $invalid[] = [
                    'employee_code' => $empCode,
                    'reasons' => $reasons,
                ];
            }
        }

        if ($invalid !== []) {
            $codes = implode(', ', array_map(static fn (array $r): string => $r['employee_code'], $invalid));
            throw new \InvalidArgumentException(sprintf(
                'PAYROLL_BANK_ACCOUNT_INVALID: %d recipient record(s) have incomplete or invalid bank account details (%s).',
                count($invalid),
                $codes,
            ));
        }
    }

    /**
     * Generates bank transfer export CSV content, records export metadata on payout_batches,
     * and logs an immutable audit event.
     *
     * @return array{filename: string, content: string, format: string, item_count: int, total_amount: float}
     */
    public function exportBatch(
        Tenant $tenant,
        User $actor,
        PayrollBatch $batch,
        string $format,
        ?string $ipAddress = null,
    ): array {
        $normalizedFormat = strtoupper(trim($format));
        if (! in_array($normalizedFormat, self::SUPPORTED_FORMATS, true)) {
            throw new \InvalidArgumentException('UNSUPPORTED_BANK_EXPORT_FORMAT: Unsupported Indonesian bank mass export format requested.');
        }

        $batch->loadMissing(['payoutBatch.items', 'items.employee:id,employee_code,full_name,bank_code,bank_account_number,bank_account_holder']);
        $payoutBatch = $batch->payoutBatch;
        if (! $payoutBatch instanceof PayoutBatch) {
            throw new \InvalidArgumentException('PAYROLL_NOT_DISBURSED: Initiate bank payout disbursement on this approved batch before downloading the bank file.');
        }

        /** @var Collection<int, PayoutBatchItem> $exportItems */
        $exportItems = $payoutBatch->items
            ->filter(static fn (PayoutBatchItem $pi): bool => $pi->transfer_status !== 'DISBURSED')
            ->values();

        if ($exportItems->isEmpty()) {
            $exportItems = $payoutBatch->items->values();
        }

        $employeeCodesByItemId = $batch->items
            ->mapWithKeys(static fn ($item): array => [$item->id => $item->employee?->employee_code ?? $item->employee_id]);

        $this->validateRecipientAccounts(
            $exportItems->map(static fn (PayoutBatchItem $pi): array => [
                'employee_id' => $pi->recipient_reference_id,
                'employee_code' => (string) ($employeeCodesByItemId->get($pi->payroll_batch_item_id) ?? $pi->recipient_reference_id),
                'bank_code' => $pi->bank_code,
                'account_number' => $pi->account_number,
                'account_holder_name' => $pi->account_holder_name,
                'amount' => (float) $pi->amount,
            ]),
        );

        $sourceAccount = $payoutBatch->cash_bank_account_id !== null
            ? CashBankAccount::query()->where('tenant_id', $tenant->id)->find($payoutBatch->cash_bank_account_id)
            : null;
        $debitAccountRef = $sourceAccount?->account_number ?: ($sourceAccount?->name ?: 'CORP-PAYROLL-DEBIT');

        $remark = $this->sanitizeText("PAYROLL {$batch->batch_number} {$batch->period_year_month}");
        $totalAmount = round((float) $exportItems->sum('amount'), 2);
        $executionDate = now()->timezone('Asia/Jakarta')->format('Ymd');

        $rows = match ($normalizedFormat) {
            self::FORMAT_BCA_KLIKBISNIS => $this->buildBcaKlikBisnisRows($exportItems, $remark),
            self::FORMAT_MANDIRI_MCM => $this->buildMandiriMcmRows($exportItems, $debitAccountRef, $executionDate, $totalAmount, $remark),
            self::FORMAT_BNI => $this->buildBniRows($exportItems, $debitAccountRef, $remark),
            self::FORMAT_BRI => $this->buildBriRows($exportItems, $debitAccountRef, $remark),
        };

        $payoutBatch->forceFill([
            'bank_export_format' => $normalizedFormat,
            'exported_at' => now(),
            'exported_by' => $actor->id,
        ])->save();

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $batch->branch_id,
            actorId: $actor->id,
            eventType: 'PAYROLL_BANK_EXPORT_DOWNLOADED',
            targetType: 'payroll_batch',
            targetId: $batch->id,
            auditMetadata: [
                'payout_batch_id' => $payoutBatch->id,
                'bank_export_format' => $normalizedFormat,
                'item_count' => $exportItems->count(),
                'total_amount' => $totalAmount,
            ],
            ipAddress: $ipAddress,
        );

        $safeBatchNo = preg_replace('/[^A-Za-z0-9_-]/', '-', $batch->batch_number) ?: $batch->id;
        $filename = sprintf('payroll-%s-%s.csv', strtolower($normalizedFormat), strtolower($safeBatchNo));

        return [
            'filename' => $filename,
            'content' => $this->csvFormatter->encodeRows($rows),
            'format' => $normalizedFormat,
            'item_count' => $exportItems->count(),
            'total_amount' => $totalAmount,
        ];
    }

    /**
     * @param  Collection<int, PayoutBatchItem>  $items
     * @return list<list<string>>
     */
    private function buildBcaKlikBisnisRows(Collection $items, string $remark): array
    {
        $rows = [[
            'Transaction Type',
            'Beneficiary Bank Code',
            'Beneficiary Account No',
            'Beneficiary Name',
            'Currency',
            'Amount',
            'Remark',
            'Reference No',
        ]];

        foreach ($items as $item) {
            $bankCode = strtoupper(trim($item->bank_code));
            $txType = $bankCode === 'BCA' ? 'BCA' : 'LLG';
            $rows[] = [
                $this->csvFormatter->sanitizeCell($txType),
                $this->csvFormatter->sanitizeCell($bankCode),
                $this->csvFormatter->sanitizeCell($this->cleanDigits($item->account_number)),
                $this->csvFormatter->sanitizeCell($item->account_holder_name),
                'IDR',
                $this->csvFormatter->formatAmount((float) $item->amount),
                $this->csvFormatter->sanitizeCell($remark),
                $this->csvFormatter->sanitizeCell($item->id),
            ];
        }

        return $rows;
    }

    /**
     * @param  Collection<int, PayoutBatchItem>  $items
     * @return list<list<string>>
     */
    private function buildMandiriMcmRows(
        Collection $items,
        string $debitAccountRef,
        string $executionDate,
        float $totalAmount,
        string $remark,
    ): array {
        $rows = [
            [
                'P',
                $executionDate,
                $this->csvFormatter->sanitizeCell($debitAccountRef),
                (string) $items->count(),
                $this->csvFormatter->formatAmount($totalAmount),
            ],
            [
                'Credit Account',
                'Beneficiary Name',
                'Amount',
                'Currency',
                'Bank Code',
                'Transfer Service',
                'Remark',
                'Reference',
            ],
        ];

        foreach ($items as $item) {
            $bankCode = strtoupper(trim($item->bank_code));
            $service = in_array($bankCode, ['MANDIRI', 'BMRI'], true) ? 'INHOUSE' : 'BIFAST';
            $rows[] = [
                $this->csvFormatter->sanitizeCell($this->cleanDigits($item->account_number)),
                $this->csvFormatter->sanitizeCell($item->account_holder_name),
                $this->csvFormatter->formatAmount((float) $item->amount),
                'IDR',
                $this->csvFormatter->sanitizeCell($bankCode),
                $service,
                $this->csvFormatter->sanitizeCell($remark),
                $this->csvFormatter->sanitizeCell($item->id),
            ];
        }

        return $rows;
    }

    /**
     * @param  Collection<int, PayoutBatchItem>  $items
     * @return list<list<string>>
     */
    private function buildBniRows(Collection $items, string $debitAccountRef, string $remark): array
    {
        $rows = [[
            'Rekening Debet',
            'Rekening Kredit',
            'Nama Penerima',
            'Kode Bank',
            'Nama Bank',
            'Nominal',
            'Berita Transfer',
            'Referensi',
        ]];

        foreach ($items as $item) {
            $bankCode = strtoupper(trim($item->bank_code));
            $rows[] = [
                $this->csvFormatter->sanitizeCell($debitAccountRef),
                $this->csvFormatter->sanitizeCell($this->cleanDigits($item->account_number)),
                $this->csvFormatter->sanitizeCell($item->account_holder_name),
                $this->csvFormatter->sanitizeCell($bankCode),
                $this->csvFormatter->sanitizeCell($bankCode),
                $this->csvFormatter->formatAmount((float) $item->amount),
                $this->csvFormatter->sanitizeCell($remark),
                $this->csvFormatter->sanitizeCell($item->id),
            ];
        }

        return $rows;
    }

    /**
     * @param  Collection<int, PayoutBatchItem>  $items
     * @return list<list<string>>
     */
    private function buildBriRows(Collection $items, string $debitAccountRef, string $remark): array
    {
        $rows = [[
            'NO_REKENING_ASAL',
            'NO_REKENING_TUJUAN',
            'NAMA_PENERIMA',
            'KODE_BANK',
            'NOMINAL',
            'MATA_UANG',
            'KETERANGAN',
            'REFERENSI',
        ]];

        foreach ($items as $item) {
            $rows[] = [
                $this->csvFormatter->sanitizeCell($debitAccountRef),
                $this->csvFormatter->sanitizeCell($this->cleanDigits($item->account_number)),
                $this->csvFormatter->sanitizeCell($item->account_holder_name),
                $this->csvFormatter->sanitizeCell(strtoupper(trim($item->bank_code))),
                $this->csvFormatter->formatAmount((float) $item->amount),
                'IDR',
                $this->csvFormatter->sanitizeCell($remark),
                $this->csvFormatter->sanitizeCell($item->id),
            ];
        }

        return $rows;
    }

    private function cleanDigits(string $accountNumber): string
    {
        return preg_replace('/[\s-]+/', '', trim($accountNumber)) ?? trim($accountNumber);
    }

    private function sanitizeText(string $value): string
    {
        return trim(preg_replace('/\s+/', ' ', $value) ?? $value);
    }
}
