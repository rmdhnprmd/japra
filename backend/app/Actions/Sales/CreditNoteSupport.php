<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Models\CreditNote;
use App\Models\CreditNoteLine;
use App\Models\Product;
use App\Models\SalesInvoice;
use App\Services\Sales\SalesDocumentSupportService;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Shared validation, balance, line preparation, and error-envelope helpers for Credit Notes.
 */
final class CreditNoteSupport
{
    public function __construct(
        private readonly SalesDocumentSupportService $support,
    ) {}

    /**
     * @return array{ok: false, status: int, error: string, message: string}
     */
    public function fail(int $status, string $error, string $message): array
    {
        return [
            'ok' => false,
            'status' => $status,
            'error' => $error,
            'message' => $message,
        ];
    }

    /**
     * @param  array<int, array<string, mixed>>  $rawLines
     * @return ?array{ok: false, status: int, error: string, message: string}
     */
    public function validateProductIds(string $tenantId, array $rawLines): ?array
    {
        $productIds = array_values(array_unique(array_filter(
            array_map(static fn (array $row): ?string => isset($row['product_id']) && $row['product_id'] !== '' ? (string) $row['product_id'] : null, $rawLines),
            static fn (?string $id): bool => $id !== null,
        )));

        if ($productIds === []) {
            return null;
        }

        $validCount = Product::query()
            ->where('tenant_id', $tenantId)
            ->whereIn('id', $productIds)
            ->count();

        if ($validCount !== count($productIds)) {
            return $this->fail(
                Response::HTTP_UNPROCESSABLE_ENTITY,
                'INVALID_PRODUCT',
                'One or more referenced products do not exist in this workspace.',
            );
        }

        return null;
    }

    /**
     * @param  array<int, array<string, mixed>>  $rawLines
     * @return array{lines: list<array<string, mixed>>, total: float}
     */
    public function prepareLines(array $rawLines): array
    {
        $preparedLines = [];
        $total = 0.0;
        foreach ($rawLines as $row) {
            $qty = round((float) $row['qty'], 4);
            $price = round((float) $row['unit_price'], 4);
            $taxRate = (float) ($row['tax_rate'] ?? 0.11);
            $calc = $this->support->calculateLineTotals($qty, $price, 0.0, $taxRate);
            $total += $calc['total'];
            $preparedLines[] = [
                'product_id' => $row['product_id'] ?? null,
                'return_condition' => strtoupper((string) $row['return_condition']),
                'qty' => number_format($qty, 4, '.', ''),
                'unit_price' => number_format($price, 4, '.', ''),
                'tax_rate' => number_format($taxRate, 4, '.', ''),
                'line_total' => number_format($calc['total'], 4, '.', ''),
            ];
        }

        return [
            'lines' => $preparedLines,
            'total' => round($total, 4),
        ];
    }

    /**
     * @param  list<array<string, mixed>>  $preparedLines
     */
    public function syncLines(string $tenantId, CreditNote $cn, array $preparedLines, bool $replaceExisting): void
    {
        if ($replaceExisting) {
            CreditNoteLine::query()
                ->where('tenant_id', $tenantId)
                ->where('credit_note_id', $cn->id)
                ->delete();
        }

        foreach ($preparedLines as $line) {
            CreditNoteLine::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenantId,
                'credit_note_id' => $cn->id,
                ...$line,
            ]);
        }
    }

    public function isCreditableInvoice(?SalesInvoice $invoice): bool
    {
        return $invoice instanceof SalesInvoice && ! in_array($invoice->status, ['DRAFT', 'VOIDED'], true);
    }

    /**
     * @return array{ok: false, status: int, error: string, message: string}
     */
    public function notCreditableError(string $message): array
    {
        return $this->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVOICE_NOT_CREDITABLE', $message);
    }

    public function remainingCreditableBalance(string $tenantId, SalesInvoice $invoice, ?string $excludeCreditNoteId = null): float
    {
        $activeRows = CreditNote::query()
            ->where('tenant_id', $tenantId)
            ->where('sales_invoice_id', $invoice->id)
            ->whereNotIn('status', ['VOIDED', 'REJECTED', 'CANCELLED'])
            ->when($excludeCreditNoteId !== null, fn ($query) => $query->where('id', '!=', $excludeCreditNoteId))
            ->get(['status', 'total_amount']);

        $allActiveTotal = round((float) $activeRows->sum(static fn (CreditNote $row): float => (float) $row->total_amount), 4);
        $unpostedTotal = round((float) $activeRows
            ->filter(static fn (CreditNote $row): bool => in_array($row->status, ['DRAFT', 'PENDING_APPROVAL', 'APPROVED'], true))
            ->sum(static fn (CreditNote $row): float => (float) $row->total_amount), 4);
        $creditedWithPending = round((float) $invoice->credited_amount + $unpostedTotal, 4);

        $alreadyCommitted = max($allActiveTotal, $creditedWithPending);

        return max(0.0, round((float) $invoice->total_amount - $alreadyCommitted, 4));
    }

    /**
     * @return array{ok: false, status: int, error: string, message: string}
     */
    public function exceedsBalanceError(float $cnTotal, float $availableBalance): array
    {
        return $this->fail(
            Response::HTTP_UNPROCESSABLE_ENTITY,
            'CREDIT_NOTE_EXCEEDS_INVOICE_BALANCE',
            sprintf(
                'Credit Note total (Rp %s) exceeds remaining creditable invoice balance (Rp %s).',
                number_format($cnTotal, 0, ',', '.'),
                number_format($availableBalance, 0, ',', '.'),
            ),
        );
    }

    public function needsPhysicalReceipt(CreditNote $cn): bool
    {
        return $cn->lines->contains(
            static fn (CreditNoteLine $line): bool => in_array($line->return_condition, ['AVAILABLE', 'DAMAGED_QUARANTINE'], true),
        );
    }

    public function freshCreditNote(CreditNote $cn): CreditNote
    {
        return $cn->fresh(ManageCreditNoteAction::API_RELATIONS);
    }

    public function lockInvoice(string $tenantId, ?string $invoiceId): ?SalesInvoice
    {
        if ($invoiceId === null) {
            return null;
        }

        return SalesInvoice::query()
            ->where('tenant_id', $tenantId)
            ->lockForUpdate()
            ->find($invoiceId);
    }
}
