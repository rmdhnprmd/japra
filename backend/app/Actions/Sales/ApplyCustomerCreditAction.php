<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Data\StructuredBlockPayload;
use App\Exceptions\DomainBlockException;
use App\Models\ArCreditApplication;
use App\Models\Branch;
use App\Models\Customer;
use App\Models\SalesInvoice;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Sales\CustomerCreditPoolService;
use App\Services\Sales\SalesDocumentSupportService;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Applies available Customer Overpayment Liability (2115) in FIFO order to settle open Sales Invoice AR (1120).
 */
final class ApplyCustomerCreditAction
{
    public function __construct(
        private readonly CustomerCreditPoolService $creditPool,
        private readonly LedgerPostingService $ledger,
        private readonly SalesDocumentSupportService $support,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly SodRuleEngine $sodEngine,
        private readonly ArVerificationSupport $arSupport,
        private readonly DocumentNumberGenerator $numberGenerator,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, invoice: SalesInvoice, application_number: string, applied_amount: float, slices: list<array{source_type: string, source_id: string, source_number: string, amount: float}>}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function execute(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        SalesInvoice $invoice,
        array $data,
        ?string $ipAddress = null,
    ): array {
        if ($invoice->branch_id !== $branch->id) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->branchContextMismatch($branch->id, $invoice->branch_id),
            ];
        }

        $selfBlock = $this->sodEngine->selfApprovalGuard($invoice->created_by, $actor->id);
        if ($selfBlock !== null) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $selfBlock,
            ];
        }

        if (! in_array($invoice->status, ['ISSUED', 'PARTIALLY_PAID'], true)) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVOICE_NOT_PAYABLE',
                'message' => "Sales Invoice {$invoice->invoice_number} in status {$invoice->status} cannot receive customer credit applications.",
            ];
        }

        $requestedAmount = round((float) $data['amount'], 4);
        if ($requestedAmount <= 0.0) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVALID_CREDIT_APPLICATION_AMOUNT',
                'message' => 'Credit application amount must be greater than 0.',
            ];
        }

        $workspaceTimezone = $this->arSupport->resolveWorkspaceTimezone($tenant, $branch);
        $applicationDate = isset($data['application_date']) && $data['application_date'] !== ''
            ? Carbon::parse((string) $data['application_date'], $workspaceTimezone)->toDateString()
            : now($workspaceTimezone)->toDateString();
        $notes = isset($data['notes']) && trim((string) $data['notes']) !== '' ? trim((string) $data['notes']) : null;

        try {
            return DB::transaction(function () use (
                $tenant,
                $branch,
                $actor,
                $invoice,
                $requestedAmount,
                $applicationDate,
                $notes,
                $ipAddress,
            ): array {
                $lockedCustomer = Customer::withTrashed()
                    ->where('tenant_id', $tenant->id)
                    ->lockForUpdate()
                    ->find($invoice->customer_id);

                if (! $lockedCustomer instanceof Customer) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_NOT_FOUND,
                        'error' => 'CUSTOMER_NOT_FOUND',
                        'message' => 'Customer linked to this Sales Invoice could not be found.',
                    ];
                }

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
                        'error' => 'INVOICE_NOT_PAYABLE',
                        'message' => "Sales Invoice {$invoice->invoice_number} in status {$statusLabel} cannot receive customer credit applications.",
                    ];
                }

                $openBalance = max(
                    0.0,
                    round((float) $lockedInvoice->total_amount - (float) $lockedInvoice->paid_amount - (float) $lockedInvoice->credited_amount, 4),
                );

                if ($openBalance <= 0.0001) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'INVALID_CREDIT_APPLICATION_AMOUNT',
                        'message' => "Sales Invoice {$lockedInvoice->invoice_number} has no open AR balance remaining.",
                    ];
                }

                if ($requestedAmount > ($openBalance + 0.0001)) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'INVALID_CREDIT_APPLICATION_AMOUNT',
                        'message' => sprintf(
                            'Credit application amount (Rp %s) exceeds invoice open AR balance (Rp %s).',
                            number_format($requestedAmount, 0, ',', '.'),
                            number_format($openBalance, 0, ',', '.'),
                        ),
                    ];
                }

                $consumed = $this->creditPool->consumeBranchCreditFifo(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    customerId: $lockedCustomer->id,
                    amount: $requestedAmount,
                    mode: 'APPLY',
                );

                if (! $consumed['ok']) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => $consumed['error'],
                        'message' => $consumed['message'],
                    ];
                }

                $applicationNumber = $this->numberGenerator->next(
                    $tenant->id,
                    'ar_credit_applications',
                    'application_number',
                    'CRA',
                );

                $journalEntry = $this->ledger->post(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    sourceType: 'AR_CREDIT_APPLICATION',
                    sourceId: $lockedInvoice->id,
                    description: "Apply customer credit {$applicationNumber} to {$lockedInvoice->invoice_number}",
                    lines: [
                        [
                            'coa_code' => SystemCoaCatalog::CUSTOMER_OVERPAYMENT_LIABILITY,
                            'debit' => $requestedAmount,
                            'memo' => "Apply customer credit {$applicationNumber} -> {$lockedInvoice->invoice_number}",
                        ],
                        [
                            'coa_code' => SystemCoaCatalog::AR,
                            'credit' => $requestedAmount,
                            'memo' => "AR settlement from customer credit {$applicationNumber}",
                        ],
                    ],
                    postingDate: Carbon::parse($applicationDate),
                );

                $now = now();
                foreach ($consumed['slices'] as $slice) {
                    ArCreditApplication::create([
                        'id' => Uuid::v7()->toRfc4122(),
                        'tenant_id' => $tenant->id,
                        'branch_id' => $branch->id,
                        'customer_id' => $lockedCustomer->id,
                        'sales_invoice_id' => $lockedInvoice->id,
                        'application_number' => $applicationNumber,
                        'source_type' => $slice['source_type'],
                        'source_id' => $slice['source_id'],
                        'applied_amount' => number_format($slice['amount'], 4, '.', ''),
                        'application_date' => $applicationDate,
                        'journal_entry_id' => $journalEntry->id,
                        'applied_by' => $actor->id,
                        'applied_at' => $now,
                        'notes' => $notes,
                        'is_sample_data' => (bool) $lockedInvoice->is_sample_data,
                    ]);
                }

                $newPaid = round((float) $lockedInvoice->paid_amount + $requestedAmount, 4);
                $totalSettled = round($newPaid + (float) $lockedInvoice->credited_amount, 4);
                $fullyPaid = ($totalSettled + 0.0001) >= (float) $lockedInvoice->total_amount;

                $updateFields = [
                    'paid_amount' => number_format($newPaid, 4, '.', ''),
                    'status' => $fullyPaid ? 'PAID' : 'PARTIALLY_PAID',
                ];
                if ($fullyPaid && $lockedInvoice->ar_verified_at === null) {
                    $updateFields['ar_verified_by'] = $actor->id;
                    $updateFields['ar_verified_at'] = $now;
                    $updateFields['ar_payment_reference'] = $applicationNumber;
                }

                $lockedInvoice->forceFill($updateFields)->save();

                if ($lockedInvoice->sales_order_id !== null) {
                    $this->support->syncSalesOrderPaymentStatus($tenant->id, $lockedInvoice->sales_order_id);
                }

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    eventType: 'AR_CREDIT_APPLIED',
                    targetType: 'sales_invoice',
                    targetId: $lockedInvoice->id,
                    auditMetadata: [
                        'invoice_number' => $lockedInvoice->invoice_number,
                        'application_number' => $applicationNumber,
                        'customer_id' => $lockedCustomer->id,
                        'applied_amount' => $requestedAmount,
                        'slices' => $consumed['slices'],
                        'journal_entry_id' => $journalEntry->id,
                        'notes' => $notes,
                    ],
                    ipAddress: $ipAddress,
                );

                return [
                    'ok' => true,
                    'invoice' => $lockedInvoice->fresh(['branch', 'customer', 'salesOrder', 'creator', 'verifier', 'lines', 'creditNotes']),
                    'application_number' => $applicationNumber,
                    'applied_amount' => $requestedAmount,
                    'slices' => $consumed['slices'],
                ];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        }
    }
}
