<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Exceptions\DomainBlockException;
use App\Models\ArAllocation;
use App\Models\ArReceipt;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\Customer;
use App\Models\SalesInvoice;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Crm\B2bLoyaltyVoucherService;
use App\Services\Sales\SalesDocumentSupportService;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Validates, locks, and applies Customer Receipt AR invoice allocations in deterministic ID order.
 */
final class CustomerReceiptAllocationHelper
{
    private readonly B2bLoyaltyVoucherService $b2bLoyalty;

    public function __construct(
        private readonly ArVerificationSupport $arSupport,
        private readonly SalesDocumentSupportService $support,
        private readonly SodRuleEngine $sodEngine,
        ?B2bLoyaltyVoucherService $b2bLoyalty = null,
    ) {
        $this->b2bLoyalty = $b2bLoyalty ?? app(B2bLoyaltyVoucherService::class);
    }

    /**
     * @return array{ok: true, items: list<array{sales_invoice_id: string, amount: float}>, allocated_total: float}|array{ok: false, failure: array{ok: false, status: int, error: string, message: string}}
     */
    public function normalizeAllocations(mixed $rawAllocations): array
    {
        if (! is_array($rawAllocations) || $rawAllocations === []) {
            return ['ok' => true, 'items' => [], 'allocated_total' => 0.0];
        }

        $seen = [];
        $items = [];
        $allocatedTotal = 0.0;

        foreach ($rawAllocations as $row) {
            if (! is_array($row)) {
                continue;
            }
            $invoiceId = isset($row['sales_invoice_id']) ? trim((string) $row['sales_invoice_id']) : '';
            $amount = round((float) ($row['amount'] ?? 0), 4);

            if ($invoiceId === '') {
                return ['ok' => false, 'failure' => $this->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_INVOICE_ALLOCATION', 'Each allocation row must include a valid sales_invoice_id.')];
            }
            if (isset($seen[$invoiceId])) {
                return ['ok' => false, 'failure' => $this->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'DUPLICATE_INVOICE_ALLOCATION', 'Duplicate Sales Invoice entries are not allowed in receipt allocations.')];
            }
            if ($amount <= 0.0) {
                return ['ok' => false, 'failure' => $this->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_AR_AMOUNT', 'Each invoice allocation amount must be greater than 0.')];
            }

            $seen[$invoiceId] = true;
            $items[] = ['sales_invoice_id' => $invoiceId, 'amount' => $amount];
            $allocatedTotal = round($allocatedTotal + $amount, 4);
        }

        return ['ok' => true, 'items' => $items, 'allocated_total' => $allocatedTotal];
    }

    /**
     * Locks allocated invoices in sorted ID order and enforces customer, branch, SoD, and open balance guards.
     *
     * @param  list<array{sales_invoice_id: string, amount: float}>  $allocations
     * @return array{invoices: Collection<string, SalesInvoice>, owner_approved: bool}
     */
    public function lockAndValidateInvoices(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        Customer $customer,
        array $allocations,
        bool $initialOwnerApproved,
    ): array {
        if ($allocations === []) {
            return ['invoices' => collect(), 'owner_approved' => $initialOwnerApproved];
        }

        $sortedIds = array_values(array_map(static fn (array $item): string => $item['sales_invoice_id'], $allocations));
        sort($sortedIds);

        $lockedInvoices = SalesInvoice::query()
            ->where('tenant_id', $tenant->id)
            ->whereIn('id', $sortedIds)
            ->orderBy('id')
            ->lockForUpdate()
            ->get()
            ->keyBy('id');

        $ownerApproved = $initialOwnerApproved;

        foreach ($allocations as $item) {
            /** @var ?SalesInvoice $inv */
            $inv = $lockedInvoices->get($item['sales_invoice_id']);
            if (! $inv instanceof SalesInvoice) {
                throw new CustomerReceiptAbortException($this->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_INVOICE_ALLOCATION', 'One or more selected Sales Invoices could not be found.'));
            }
            if ($inv->branch_id !== $branch->id) {
                throw new DomainBlockException($this->sodEngine->branchContextMismatch($branch->id, $inv->branch_id), Response::HTTP_FORBIDDEN);
            }
            if ($inv->customer_id !== $customer->id) {
                throw new CustomerReceiptAbortException($this->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_INVOICE_ALLOCATION', "Sales Invoice {$inv->invoice_number} does not belong to customer {$customer->name}."));
            }
            if (! in_array($inv->status, ['ISSUED', 'PARTIALLY_PAID'], true)) {
                throw new CustomerReceiptAbortException($this->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'INVALID_INVOICE_ALLOCATION', "Sales Invoice {$inv->invoice_number} in status {$inv->status} cannot receive AR allocations."));
            }

            $permCheck = $this->arSupport->evaluateVerifyPermissions($tenant, $branch, $actor, $inv, $item['amount']);
            if (! $permCheck['ok']) {
                throw new CustomerReceiptAbortException($permCheck);
            }
            if ($permCheck['owner_approved']) {
                $ownerApproved = true;
            }

            $openBalance = max(0.0, round((float) $inv->total_amount - (float) $inv->paid_amount - (float) $inv->credited_amount, 4));
            if ($item['amount'] > ($openBalance + 0.0001)) {
                throw new CustomerReceiptAbortException($this->fail(
                    Response::HTTP_UNPROCESSABLE_ENTITY,
                    'INVALID_AR_AMOUNT',
                    sprintf('Allocation amount (Rp %s) for %s exceeds open AR balance (Rp %s).', number_format($item['amount'], 0, ',', '.'), $inv->invoice_number, number_format($openBalance, 0, ',', '.')),
                ));
            }
        }

        return ['invoices' => $lockedInvoices, 'owner_approved' => $ownerApproved];
    }

    /**
     * @param  list<array{sales_invoice_id: string, amount: float}>  $allocations
     * @param  Collection<string, SalesInvoice>  $lockedInvoices
     * @return list<array{sales_invoice_id: string, invoice_number: string, allocated_amount: float}>
     */
    public function applyAllocationsAndSyncOrders(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        ArReceipt $receipt,
        CashBankAccount $account,
        string $reference,
        Carbon $now,
        array $allocations,
        Collection $lockedInvoices,
    ): array {
        $affectedSalesOrderIds = [];
        $summary = [];

        foreach ($allocations as $item) {
            /** @var SalesInvoice $inv */
            $inv = $lockedInvoices->get($item['sales_invoice_id']);
            $allocAmount = $item['amount'];

            ArAllocation::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'ar_receipt_id' => $receipt->id,
                'sales_invoice_id' => $inv->id,
                'allocated_amount' => number_format($allocAmount, 4, '.', ''),
                'allocated_by' => $actor->id,
                'allocated_at' => $now,
                'is_sample_data' => (bool) $inv->is_sample_data,
            ]);

            $newPaid = round((float) $inv->paid_amount + $allocAmount, 4);
            $fullyPaid = (round($newPaid + (float) $inv->credited_amount, 4) + 0.0001) >= (float) $inv->total_amount;

            $inv->forceFill([
                'paid_amount' => number_format($newPaid, 4, '.', ''),
                'status' => $fullyPaid ? 'PAID' : 'PARTIALLY_PAID',
                'ar_verified_by' => $actor->id,
                'ar_verified_at' => $now,
                'ar_payment_reference' => $reference,
                'ar_cash_bank_account_id' => $account->id,
            ])->save();

            if ($inv->sales_order_id !== null) {
                $affectedSalesOrderIds[$inv->sales_order_id] = $inv->sales_order_id;
            }

            if ($fullyPaid) {
                $this->b2bLoyalty->earnOnInvoicePaid($tenant, $branch, $actor, $inv);
            }

            $summary[] = ['sales_invoice_id' => $inv->id, 'invoice_number' => $inv->invoice_number, 'allocated_amount' => $allocAmount];
        }

        foreach ($affectedSalesOrderIds as $soId) {
            $this->support->syncSalesOrderPaymentStatus($tenant->id, $soId);
        }

        return $summary;
    }

    /** @return array{ok: false, status: int, error: string, message: string} */
    private function fail(int $status, string $error, string $message): array
    {
        return ['ok' => false, 'status' => $status, 'error' => $error, 'message' => $message];
    }
}
