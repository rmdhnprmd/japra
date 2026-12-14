<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Data\StructuredBlockPayload;
use App\Exceptions\DomainBlockException;
use App\Models\ApCreditApplication;
use App\Models\Branch;
use App\Models\Supplier;
use App\Models\SupplierBill;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Purchasing\SupplierCreditPoolService;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Applies available Supplier Overpayment / Credit Receivable (1125) in FIFO order
 * to settle open Supplier Bill AP (2101).
 */
final class ApplySupplierCreditAction
{
    public function __construct(
        private readonly SupplierCreditPoolService $creditPool,
        private readonly LedgerPostingService $ledger,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly SodRuleEngine $sodEngine,
        private readonly DocumentNumberGenerator $numberGenerator,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, bill: SupplierBill, application_number: string, applied_amount: float, slices: list<array{source_type: string, source_id: string, source_number: string, amount: float}>}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function execute(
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
                'message' => "Supplier Bill {$bill->bill_number} in status {$bill->status} cannot receive supplier credit applications.",
            ];
        }

        if ($bill->created_by === $actor->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->selfApprovalGuard($bill->created_by, $actor->id)];
        }

        $requestedAmount = round((float) $data['amount'], 4);
        if ($requestedAmount <= 0.0) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'INVALID_CREDIT_APPLICATION_AMOUNT', 'message' => 'Credit application amount must be greater than 0.'];
        }

        $timezone = A4PdfHelper::resolveWorkspaceTimezone($branch->timezone, $tenant->default_timezone);
        $applicationDate = isset($data['application_date']) && $data['application_date'] !== ''
            ? Carbon::parse((string) $data['application_date'], $timezone)->toDateString()
            : now($timezone)->toDateString();
        $notes = isset($data['notes']) && trim((string) $data['notes']) !== '' ? trim((string) $data['notes']) : null;

        try {
            return DB::transaction(function () use (
                $tenant,
                $branch,
                $actor,
                $bill,
                $requestedAmount,
                $applicationDate,
                $notes,
                $ipAddress,
            ): array {
                $lockedSupplier = Supplier::withTrashed()->where('tenant_id', $tenant->id)->lockForUpdate()->find($bill->supplier_id);
                if (! $lockedSupplier instanceof Supplier) {
                    return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'SUPPLIER_NOT_FOUND', 'message' => 'Supplier linked to this bill could not be found.'];
                }

                $lockedBill = SupplierBill::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('branch_id', $branch->id)
                    ->lockForUpdate()
                    ->find($bill->id);

                if (! $lockedBill instanceof SupplierBill || ! in_array($lockedBill->status, ['APPROVED', 'PARTIALLY_PAID'], true)) {
                    $statusLabel = $lockedBill instanceof SupplierBill ? $lockedBill->status : 'UNKNOWN';

                    return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'BILL_NOT_PAYABLE', 'message' => "Supplier Bill {$bill->bill_number} in status {$statusLabel} cannot receive supplier credit applications."];
                }

                $openBalance = max(0.0, round((float) $lockedBill->total_amount - (float) $lockedBill->paid_amount - (float) $lockedBill->debited_amount, 4));
                if ($openBalance <= 0.0001) {
                    return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'INVALID_CREDIT_APPLICATION_AMOUNT', 'message' => "Supplier Bill {$lockedBill->bill_number} has no open AP balance remaining."];
                }
                if ($requestedAmount > ($openBalance + 0.0001)) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'INVALID_CREDIT_APPLICATION_AMOUNT',
                        'message' => sprintf('Credit application amount (Rp %s) exceeds bill open AP balance (Rp %s).', number_format($requestedAmount, 0, ',', '.'), number_format($openBalance, 0, ',', '.')),
                    ];
                }

                $consumed = $this->creditPool->consumeBranchCreditFifo($tenant->id, $branch->id, $lockedSupplier->id, $requestedAmount);
                if (! $consumed['ok']) {
                    return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => $consumed['error'], 'message' => $consumed['message']];
                }

                $applicationNumber = $this->numberGenerator->next($tenant->id, 'ap_credit_applications', 'application_number', 'ACA');

                $journalEntry = $this->ledger->post(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    sourceType: 'AP_CREDIT_APPLICATION',
                    sourceId: $lockedBill->id,
                    description: "Apply supplier credit {$applicationNumber} to {$lockedBill->bill_number}",
                    lines: [
                        ['coa_code' => SystemCoaCatalog::AP, 'debit' => $requestedAmount, 'memo' => "AP settlement from supplier credit {$applicationNumber}"],
                        ['coa_code' => SystemCoaCatalog::SUPPLIER_OVERPAYMENT_RECEIVABLE, 'credit' => $requestedAmount, 'memo' => "Apply supplier credit {$applicationNumber} -> {$lockedBill->bill_number}"],
                    ],
                    postingDate: Carbon::parse($applicationDate),
                );

                $now = now();
                foreach ($consumed['slices'] as $slice) {
                    ApCreditApplication::create([
                        'id' => Uuid::v7()->toRfc4122(),
                        'tenant_id' => $tenant->id,
                        'branch_id' => $branch->id,
                        'supplier_id' => $lockedSupplier->id,
                        'supplier_bill_id' => $lockedBill->id,
                        'application_number' => $applicationNumber,
                        'source_type' => $slice['source_type'],
                        'source_id' => $slice['source_id'],
                        'applied_amount' => number_format($slice['amount'], 4, '.', ''),
                        'application_date' => $applicationDate,
                        'journal_entry_id' => $journalEntry->id,
                        'applied_by' => $actor->id,
                        'applied_at' => $now,
                        'notes' => $notes,
                        'is_sample_data' => (bool) $lockedBill->is_sample_data,
                    ]);
                }

                $newPaid = round((float) $lockedBill->paid_amount + $requestedAmount, 4);
                $fullyPaid = (round($newPaid + (float) $lockedBill->debited_amount, 4) + 0.0001) >= (float) $lockedBill->total_amount;

                $updateFields = [
                    'paid_amount' => number_format($newPaid, 4, '.', ''),
                    'status' => $fullyPaid ? 'PAID' : 'PARTIALLY_PAID',
                ];
                if ($fullyPaid && $lockedBill->paid_at === null) {
                    $updateFields['paid_by'] = $actor->id;
                    $updateFields['paid_at'] = $now;
                    $updateFields['last_payment_reference'] = $applicationNumber;
                }

                $lockedBill->forceFill($updateFields)->save();

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    eventType: 'AP_CREDIT_APPLIED',
                    targetType: 'supplier_bill',
                    targetId: $lockedBill->id,
                    auditMetadata: [
                        'bill_number' => $lockedBill->bill_number,
                        'application_number' => $applicationNumber,
                        'supplier_id' => $lockedSupplier->id,
                        'applied_amount' => $requestedAmount,
                        'slices' => $consumed['slices'],
                        'journal_entry_id' => $journalEntry->id,
                        'notes' => $notes,
                    ],
                    ipAddress: $ipAddress,
                );

                return [
                    'ok' => true,
                    'bill' => $lockedBill->fresh(['branch', 'supplier', 'purchaseOrder', 'creator', 'verifier', 'approver', 'payer', 'lines']),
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
