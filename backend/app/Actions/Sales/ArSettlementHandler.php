<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Data\StructuredBlockPayload;
use App\Exceptions\DomainBlockException;
use App\Models\ArAllocation;
use App\Models\ArReceipt;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\SalesInvoice;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Crm\B2bLoyaltyVoucherService;
use App\Services\Sales\SalesDocumentSupportService;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Executes direct AR settlement verification and posts balanced cash/AR/overpayment ledger journals.
 */
final class ArSettlementHandler
{
    private readonly DocumentNumberGenerator $numberGenerator;

    private readonly B2bLoyaltyVoucherService $b2bLoyalty;

    public function __construct(
        private readonly ArVerificationSupport $arSupport,
        private readonly LedgerPostingService $ledger,
        private readonly SalesDocumentSupportService $support,
        private readonly SecurityAuditLogger $auditLogger,
        ?DocumentNumberGenerator $numberGenerator = null,
        ?B2bLoyaltyVoucherService $b2bLoyalty = null,
    ) {
        $this->numberGenerator = $numberGenerator ?? app(DocumentNumberGenerator::class);
        $this->b2bLoyalty = $b2bLoyalty ?? app(B2bLoyaltyVoucherService::class);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, invoice: SalesInvoice, owner_approved: bool}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function verify(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        SalesInvoice $invoice,
        array $data,
        ?string $ipAddress = null,
    ): array {
        $guard = $this->arSupport->ensureBranchAndVerifiableStatus($branch, $invoice, 'verify AR settlement');
        if ($guard !== null) {
            return $guard;
        }

        $requestedAmount = isset($data['amount']) ? (float) $data['amount'] : null;
        $allowOverpayment = (bool) ($data['allow_overpayment'] ?? false);
        $amountCheck = $this->arSupport->validatePayAmount($invoice, $requestedAmount, $allowOverpayment);
        if (! $amountCheck['ok']) {
            return $amountCheck;
        }

        $permissionCheck = $this->arSupport->evaluateVerifyPermissions(
            $tenant,
            $branch,
            $actor,
            $invoice,
            $amountCheck['pay_amount'],
        );
        if (! $permissionCheck['ok']) {
            return $permissionCheck;
        }

        $ownerApproved = $permissionCheck['owner_approved'];

        try {
            return DB::transaction(function () use (
                $tenant,
                $branch,
                $actor,
                $invoice,
                $data,
                $requestedAmount,
                $allowOverpayment,
                $ownerApproved,
                $ipAddress,
            ): array {
                $lockedInvoice = SalesInvoice::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('branch_id', $branch->id)
                    ->lockForUpdate()
                    ->find($invoice->id);

                if (! $lockedInvoice instanceof SalesInvoice || ! in_array($lockedInvoice->status, ['ISSUED', 'PARTIALLY_PAID'], true)) {
                    $statusLabel = $lockedInvoice instanceof SalesInvoice ? $lockedInvoice->status : 'UNKNOWN';

                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'INVOICE_NOT_VERIFIABLE',
                        'message' => "Invoice {$invoice->invoice_number} in status {$statusLabel} cannot verify AR settlement.",
                    ];
                }

                $lockedAmountCheck = $this->arSupport->validatePayAmount($lockedInvoice, $requestedAmount, $allowOverpayment);
                if (! $lockedAmountCheck['ok']) {
                    return $lockedAmountCheck;
                }

                $account = $this->arSupport->findActiveCashBankAccount(
                    $tenant,
                    $branch,
                    $data['cash_bank_account_id'],
                    lockForUpdate: true,
                );

                if (! $account instanceof CashBankAccount) {
                    throw new \InvalidArgumentException('Selected active Cash/Bank account was not found in this branch.');
                }

                $workspaceTimezone = $this->arSupport->resolveWorkspaceTimezone($tenant, $branch);
                $defaultPaymentDate = now($workspaceTimezone)->toDateString();

                $updated = $this->applyVerifiedSettlement(
                    tenant: $tenant,
                    actor: $actor,
                    invoice: $lockedInvoice,
                    account: $account,
                    payAmount: $lockedAmountCheck['pay_amount'],
                    paymentDate: isset($data['payment_date']) && $data['payment_date'] !== ''
                        ? (string) $data['payment_date']
                        : $defaultPaymentDate,
                    reference: trim((string) $data['transfer_reference']),
                    notes: $data['notes'] ?? null,
                    ownerApproved: $ownerApproved,
                    ipAddress: $ipAddress,
                    allowOverpayment: $allowOverpayment,
                    paymentProofAttachmentKey: is_string($data['payment_proof_attachment_key'] ?? null)
                        ? $data['payment_proof_attachment_key']
                        : null,
                );

                return ['ok' => true, 'invoice' => $updated, 'owner_approved' => $ownerApproved];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        } catch (\InvalidArgumentException $e) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVALID_CASH_BANK_ACCOUNT',
                'message' => $e->getMessage(),
            ];
        }
    }

    public function applyVerifiedSettlement(
        Tenant $tenant,
        User $actor,
        SalesInvoice $invoice,
        CashBankAccount $account,
        float $payAmount,
        string $paymentDate,
        string $reference,
        ?string $notes = null,
        bool $ownerApproved = false,
        ?string $ipAddress = null,
        bool $allowOverpayment = false,
        ?string $approvalItemId = null,
        ?string $paymentProofAttachmentKey = null,
    ): SalesInvoice {
        $openBalance = max(
            0.0,
            round((float) $invoice->total_amount - (float) $invoice->paid_amount - (float) $invoice->credited_amount, 4),
        );
        $allocatedAmount = min($payAmount, $openBalance);
        $overpaymentAmount = max(0.0, round($payAmount - $allocatedAmount, 4));

        if ($overpaymentAmount > 0.0001 && ! $allowOverpayment) {
            throw new \InvalidArgumentException(sprintf(
                'AR settlement amount (Rp %s) exceeds open AR balance (Rp %s). Explicit overpayment confirmation is required.',
                number_format($payAmount, 0, ',', '.'),
                number_format($openBalance, 0, ',', '.'),
            ));
        }

        $account->forceFill([
            'balance' => number_format(round((float) $account->balance + $payAmount, 4), 4, '.', ''),
        ])->save();

        $glLines = [
            ['coa_id' => $account->coa_id, 'debit' => $payAmount, 'memo' => "Cash/Bank receipt {$invoice->invoice_number}"],
        ];
        if ($allocatedAmount >= 0.0001) {
            $glLines[] = ['coa_code' => SystemCoaCatalog::AR, 'credit' => $allocatedAmount, 'memo' => "AR settlement {$invoice->invoice_number}"];
        }
        if ($overpaymentAmount >= 0.0001) {
            $glLines[] = ['coa_code' => SystemCoaCatalog::CUSTOMER_OVERPAYMENT_LIABILITY, 'credit' => $overpaymentAmount, 'memo' => "Customer overpayment credit {$invoice->invoice_number}"];
        }

        $journalEntry = $this->ledger->post(
            tenantId: $tenant->id,
            branchId: $invoice->branch_id,
            actorId: $actor->id,
            sourceType: 'AR_RECEIPT',
            sourceId: $invoice->id,
            description: "AR Verification {$invoice->invoice_number} ({$reference})",
            lines: $glLines,
            postingDate: Carbon::parse($paymentDate),
        );

        $receipt = ArReceipt::create([
            'id' => Uuid::v7()->toRfc4122(),
            'tenant_id' => $tenant->id,
            'branch_id' => $invoice->branch_id,
            'customer_id' => $invoice->customer_id,
            'receipt_number' => $this->numberGenerator->next($tenant->id, 'ar_receipts', 'receipt_number', 'RCV'),
            'cash_bank_account_id' => $account->id,
            'payment_date' => $paymentDate,
            'transfer_reference' => $reference,
            'payment_proof_attachment_key' => $paymentProofAttachmentKey,
            'received_amount' => number_format($payAmount, 4, '.', ''),
            'allocated_amount' => number_format($allocatedAmount, 4, '.', ''),
            'unallocated_amount' => number_format($overpaymentAmount, 4, '.', ''),
            'status' => 'POSTED',
            'journal_entry_id' => $journalEntry->id,
            'approval_item_id' => $approvalItemId,
            'verified_by' => $actor->id,
            'verified_at' => now(),
            'notes' => $notes,
            'is_sample_data' => (bool) $invoice->is_sample_data,
        ]);

        if ($allocatedAmount >= 0.0001) {
            ArAllocation::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $invoice->branch_id,
                'ar_receipt_id' => $receipt->id,
                'sales_invoice_id' => $invoice->id,
                'allocated_amount' => number_format($allocatedAmount, 4, '.', ''),
                'allocated_by' => $actor->id,
                'allocated_at' => now(),
                'is_sample_data' => (bool) $invoice->is_sample_data,
            ]);

            $newPaid = round((float) $invoice->paid_amount + $allocatedAmount, 4);
            $totalSettled = round($newPaid + (float) $invoice->credited_amount, 4);
            $fullyPaid = ($totalSettled + 0.0001) >= (float) $invoice->total_amount;

            $invoice->forceFill([
                'paid_amount' => number_format($newPaid, 4, '.', ''),
                'status' => $fullyPaid ? 'PAID' : 'PARTIALLY_PAID',
                'ar_verified_by' => $actor->id,
                'ar_verified_at' => now(),
                'ar_payment_reference' => $reference,
                'ar_cash_bank_account_id' => $account->id,
            ])->save();

            if ($invoice->sales_order_id !== null) {
                $this->support->syncSalesOrderPaymentStatus($tenant->id, $invoice->sales_order_id);
            }

            if ($fullyPaid) {
                $branch = $invoice->branch ?? Branch::query()->where('tenant_id', $tenant->id)->find($invoice->branch_id);
                if ($branch instanceof Branch) {
                    $this->b2bLoyalty->earnOnInvoicePaid($tenant, $branch, $actor, $invoice);
                }
            }
        }

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $invoice->branch_id,
            actorId: $actor->id,
            eventType: 'AR_VERIFIED',
            targetType: 'sales_invoice',
            targetId: $invoice->id,
            auditMetadata: [
                'invoice_number' => $invoice->invoice_number,
                'receipt_number' => $receipt->receipt_number,
                'amount' => $payAmount,
                'received_amount' => $payAmount,
                'allocated_amount' => $allocatedAmount,
                'overpayment_amount' => $overpaymentAmount,
                'cash_bank_account' => $account->name,
                'transfer_reference' => $reference,
                'owner_approved' => $ownerApproved,
                'notes' => $notes,
            ],
            ipAddress: $ipAddress,
        );

        return $invoice->fresh(['branch', 'customer', 'salesOrder', 'creator', 'verifier', 'lines', 'creditNotes']);
    }
}
