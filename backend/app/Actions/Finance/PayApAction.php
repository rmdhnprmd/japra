<?php

declare(strict_types=1);

namespace App\Actions\Finance;

use App\Data\StructuredBlockPayload;
use App\Exceptions\DomainBlockException;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\CashBankAccount;
use App\Models\Supplier;
use App\Models\SupplierBill;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\ApSodRoutingService;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Finance\TransactionCurrencyResolver;
use App\Services\Purchasing\WithholdingTaxResolverService;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Executes Accounts Payable (AP) Cash/Bank disbursements across 4 SoD paths and
 * TA Executive Emergency Settlement via Approval Inbox (PRD 05 §6.7.2 & PRD 10 rows 36-43).
 */
final class PayApAction
{
    public function __construct(
        private readonly ApSodRoutingService $apRouting,
        private readonly LedgerPostingService $ledger,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly ApPaymentSodGuard $paymentSodGuard,
        private readonly ApSettlementEscalationAction $settlementEscalation,
        private readonly TransactionCurrencyResolver $currencyResolver,
        private readonly WithholdingTaxResolverService $withholdingResolver,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, bill: SupplierBill, sod_path: string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function pay(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        SupplierBill $bill,
        array $data,
        ?string $ipAddress = null,
    ): array {
        if ($bill->branch_id !== $branch->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $bill->branch_id)];
        }

        if (! in_array($bill->status, ['APPROVED', 'PARTIALLY_PAID'], true)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'BILL_NOT_PAYABLE',
                'message' => "Supplier Bill {$bill->bill_number} must be APPROVED or PARTIALLY_PAID before payment (current: {$bill->status}).",
            ];
        }

        if ($bill->created_by === $actor->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->selfApprovalGuard($bill->created_by, $actor->id)];
        }

        $openAmount = $bill->openBalance();
        $payAmount = isset($data['amount']) ? round((float) $data['amount'], 4) : $openAmount;
        if ($payAmount <= 0.0 || $payAmount > ($openAmount + 0.0001)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVALID_AP_PAYMENT_AMOUNT',
                'message' => sprintf('Payment amount (Rp %s) must be > 0 and <= open AP (Rp %s).', number_format($payAmount, 0, ',', '.'), number_format($openAmount, 0, ',', '.')),
            ];
        }

        $path = $this->apRouting->resolvePath($tenant->id, $bill);
        if ($sodError = $this->paymentSodGuard->enforce($tenant, $actor, $bill, $path, $payAmount)) {
            return $sodError;
        }

        try {
            return DB::transaction(function () use ($tenant, $branch, $actor, $bill, $data, $path, $ipAddress): array {
                $lockedBill = SupplierBill::query()
                    ->where('tenant_id', $tenant->id)
                    ->lockForUpdate()
                    ->find($bill->id);

                if (! $lockedBill instanceof SupplierBill || $lockedBill->branch_id !== $branch->id) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_NOT_FOUND,
                        'error' => 'BILL_NOT_FOUND',
                        'message' => 'Supplier Bill not found in branch context.',
                    ];
                }

                if (! in_array($lockedBill->status, ['APPROVED', 'PARTIALLY_PAID'], true)) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'BILL_NOT_PAYABLE',
                        'message' => "Supplier Bill {$lockedBill->bill_number} must be APPROVED or PARTIALLY_PAID before payment (current: {$lockedBill->status}).",
                    ];
                }

                $lockedOpenAmount = $lockedBill->openBalance();
                $lockedPayAmount = isset($data['amount']) ? round((float) $data['amount'], 4) : $lockedOpenAmount;
                if ($lockedPayAmount <= 0.0 || $lockedPayAmount > ($lockedOpenAmount + 0.0001)) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'INVALID_AP_PAYMENT_AMOUNT',
                        'message' => sprintf('Payment amount (Rp %s) must be > 0 and <= open AP (Rp %s).', number_format($lockedPayAmount, 0, ',', '.'), number_format($lockedOpenAmount, 0, ',', '.')),
                    ];
                }

                $account = CashBankAccount::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('branch_id', $branch->id)
                    ->lockForUpdate()
                    ->find($data['cash_bank_account_id']);

                if (! $account instanceof CashBankAccount) {
                    throw new \InvalidArgumentException('Cash/Bank account not found in this branch.');
                }

                if (! $account->is_active) {
                    throw new \InvalidArgumentException('Cash/Bank account is inactive and cannot be used for payments.');
                }

                $paymentProofKey = isset($data['payment_proof_attachment_key'])
                    ? (trim((string) $data['payment_proof_attachment_key']) ?: null)
                    : null;

                $updated = $this->applyPayment(
                    tenant: $tenant,
                    actor: $actor,
                    bill: $lockedBill,
                    account: $account,
                    payAmount: $lockedPayAmount,
                    paymentDate: (string) ($data['payment_date'] ?? now()->toDateString()),
                    reference: (string) $data['transfer_reference'],
                    notes: $data['notes'] ?? null,
                    isEmergencyTaSettlement: false,
                    ipAddress: $ipAddress,
                    paymentProofAttachmentKey: $paymentProofKey,
                    currencyCode: isset($data['currency_code']) ? (string) $data['currency_code'] : null,
                    overrideRate: isset($data['exchange_rate']) ? (float) $data['exchange_rate'] : null,
                    pphData: $data,
                );

                return ['ok' => true, 'bill' => $updated, 'sod_path' => $path['path_code']];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        } catch (\InvalidArgumentException $e) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'AP_PAYMENT_BLOCKED', 'message' => $e->getMessage()];
        }
    }

    /**
     * Submits AP settlement to Tenant Admin Approval Inbox (Executive Emergency Settlement for Paths 2/3/4).
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, approval_item: ApprovalItem}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function requestSettlement(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        SupplierBill $bill,
        array $data,
        ?string $ipAddress = null,
    ): array {
        return $this->settlementEscalation->execute($tenant, $branch, $actor, $bill, $data, $ipAddress);
    }

    /**
     * @param  array<string, mixed>  $pphData
     */
    public function applyPayment(
        Tenant $tenant,
        User $actor,
        SupplierBill $bill,
        CashBankAccount $account,
        float $payAmount,
        string $paymentDate,
        string $reference,
        ?string $notes = null,
        bool $isEmergencyTaSettlement = false,
        ?string $ipAddress = null,
        ?string $paymentProofAttachmentKey = null,
        ?string $currencyCode = null,
        ?float $overrideRate = null,
        array $pphData = [],
    ): SupplierBill {
        if (! $account->is_active) {
            throw new \InvalidArgumentException('Cash/Bank account is inactive and cannot be used for payments.');
        }

        $supplier = $bill->supplier ?? Supplier::query()->where('tenant_id', $tenant->id)->find($bill->supplier_id);
        $billTotal = max(0.0001, (float) $bill->total_amount);
        $defaultDpp = round($payAmount * ((float) $bill->subtotal_amount / $billTotal), 4);
        $pphWithheld = 0.0;
        $pphResolved = null;

        if ($supplier instanceof Supplier) {
            $pph = $this->withholdingResolver->resolve($tenant->id, $supplier, $pphData, $defaultDpp);
            if (! $pph['ok']) {
                throw new \InvalidArgumentException($pph['message']);
            }
            if ($pph['active'] && (float) $pph['withheld_amount'] > 0.0001) {
                if ((float) ($bill->pph_withheld_amount ?? 0.0) > 0.0001) {
                    throw new \InvalidArgumentException(sprintf('Supplier Bill %s already has PPh withholding recorded at bill recognition.', $bill->bill_number));
                }
                $pphWithheld = (float) $pph['withheld_amount'];
                if ($pphWithheld >= $payAmount) {
                    throw new \InvalidArgumentException('PPh withheld amount cannot equal or exceed the gross payment amount.');
                }
                $pphResolved = $pph;
            }
        }

        $cashDisbursed = max(0.0, round($payAmount - $pphWithheld, 4));

        $effectiveCurrency = $currencyCode !== null && trim($currencyCode) !== ''
            ? strtoupper(trim($currencyCode))
            : strtoupper((string) ($bill->currency_code ?: 'IDR'));

        $resolvedCurrency = $this->currencyResolver->resolve(
            tenantId: $tenant->id,
            currencyCode: $effectiveCurrency,
            transactionDate: $paymentDate,
            overrideRate: $overrideRate,
        );
        if (! $resolvedCurrency['ok']) {
            throw new \InvalidArgumentException($resolvedCurrency['message']);
        }

        $payCurrency = $resolvedCurrency['currency_code'];
        $payRate = $resolvedCurrency['exchange_rate'];
        $billCurrency = strtoupper((string) ($bill->currency_code ?: 'IDR'));
        $billRate = $billCurrency === 'IDR' ? 1.0 : max(0.000001, (float) ($bill->exchange_rate ?: 1.0));

        $bookingBase = round($payAmount * $billRate, 4);
        $cashSettlementBase = round($cashDisbursed * $payRate, 4);
        $pphBase = $pphWithheld > 0.0001 ? round($pphWithheld * $payRate, 4) : 0.0;
        $realizedFx = round($bookingBase - ($cashSettlementBase + $pphBase), 4);

        $accountCurrency = strtoupper((string) ($account->currency_code ?: 'IDR'));
        $accountRequired = $accountCurrency === $payCurrency ? $cashDisbursed : $cashSettlementBase;

        $currentBalance = round((float) $account->balance, 4);
        if ($currentBalance + 0.0001 < $accountRequired) {
            throw new \InvalidArgumentException(sprintf(
                'Insufficient balance in %s (available: %s, required: %s).',
                $account->name,
                number_format($currentBalance, 0, ',', '.'),
                number_format($accountRequired, 0, ',', '.'),
            ));
        }

        $account->forceFill([
            'balance' => number_format(round($currentBalance - $accountRequired, 4), 4, '.', ''),
        ])->save();

        $newPaid = round((float) $bill->paid_amount + $payAmount, 4);
        $fullyPaid = ($newPaid + (float) $bill->debited_amount + 0.0001) >= $bill->netPayableAmount();

        $billUpdates = [
            'paid_amount' => number_format($newPaid, 4, '.', ''),
            'status' => $fullyPaid ? 'PAID' : 'PARTIALLY_PAID',
            'paid_by' => $actor->id,
            'paid_at' => now(),
            'last_payment_reference' => $reference,
            'last_paid_cash_bank_account_id' => $account->id,
        ];
        if ($paymentProofAttachmentKey !== null) {
            $billUpdates['attachment_key'] = $paymentProofAttachmentKey;
        }

        $bill->forceFill($billUpdates)->save();

        $glLines = [
            ['coa_code' => SystemCoaCatalog::AP, 'debit' => $bookingBase, 'memo' => "AP settlement {$bill->bill_number} ({$payCurrency})"],
            ['coa_id' => $account->coa_id, 'credit' => $cashSettlementBase, 'memo' => "Paid from {$account->name}"],
        ];
        if ($pphBase > 0.0001 && $pphResolved !== null) {
            $pphCoaId = $this->withholdingResolver->payableCoaIdForMapping($pphResolved['tax_mapping_id'], $tenant->id);
            $pphLine = [
                'credit' => $pphBase,
                'memo' => sprintf('PPh %s withheld on %s (%s)', $pphResolved['tax_category'] ?? 'PPH_23', $bill->bill_number, $reference),
            ];
            if ($pphCoaId !== null) {
                $pphLine['coa_id'] = $pphCoaId;
            } else {
                $pphLine['coa_code'] = $this->withholdingResolver->payableCoaCodeForCategory($pphResolved['tax_category'] ?? 'PPH_23');
            }
            $glLines[] = $pphLine;

            if ($supplier instanceof Supplier) {
                $this->withholdingResolver->issuePayableCertificate(
                    tenantId: $tenant->id,
                    branchId: $bill->branch_id,
                    actorId: $actor->id,
                    supplier: $supplier,
                    taxCategory: $pphResolved['tax_category'] ?? 'PPH_23',
                    taxMappingId: $pphResolved['tax_mapping_id'],
                    taxObjectCode: $pphResolved['tax_object_code'] ?? '24-104-01',
                    sourceType: 'SUPPLIER_BILL_PAYMENT',
                    sourceId: $bill->id,
                    dppBaseIdr: round((float) $pphResolved['dpp_amount'] * $payRate, 4),
                    taxRate: (float) ($pphResolved['tax_rate'] ?? 0.0),
                    taxAmountBaseIdr: $pphBase,
                    certificateNumber: isset($pphData['pph_certificate_number']) ? (string) $pphData['pph_certificate_number'] : null,
                    certificateDate: isset($pphData['pph_certificate_date']) && trim((string) $pphData['pph_certificate_date']) !== ''
                        ? (string) $pphData['pph_certificate_date']
                        : $paymentDate,
                    notes: "AP settlement {$bill->bill_number}",
                );
            }
        }
        if ($realizedFx > 0.0001) {
            $glLines[] = ['coa_code' => SystemCoaCatalog::FX_GAIN, 'credit' => $realizedFx, 'memo' => "Realized FX gain on AP {$bill->bill_number}"];
        } elseif ($realizedFx < -0.0001) {
            $glLines[] = ['coa_code' => SystemCoaCatalog::FX_LOSS, 'debit' => abs($realizedFx), 'memo' => "Realized FX loss on AP {$bill->bill_number}"];
        }

        $this->ledger->post(
            tenantId: $tenant->id,
            branchId: $bill->branch_id,
            actorId: $actor->id,
            sourceType: 'AP_PAYMENT',
            sourceId: $bill->id,
            description: "AP Payment {$bill->bill_number} ({$reference})",
            lines: $glLines,
            postingDate: Carbon::parse($paymentDate),
            currencyCode: $payCurrency,
            exchangeRate: $payRate,
        );

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $bill->branch_id,
            actorId: $actor->id,
            eventType: $isEmergencyTaSettlement ? 'AP_EXECUTIVE_EMERGENCY_SETTLEMENT' : 'AP_PAYMENT_RECORDED',
            targetType: 'supplier_bill',
            targetId: $bill->id,
            auditMetadata: [
                'bill_number' => $bill->bill_number,
                'amount' => $payAmount,
                'cash_bank_account' => $account->name,
                'transfer_reference' => $reference,
                'notes' => $notes,
                'payment_proof_attachment_key' => $paymentProofAttachmentKey,
                'auditor_email_notified' => $isEmergencyTaSettlement ? $tenant->auditor_email : null,
            ],
            ipAddress: $ipAddress,
        );

        return $bill->fresh(['branch', 'supplier', 'purchaseOrder', 'creator', 'verifier', 'approver', 'payer', 'lines']);
    }
}
