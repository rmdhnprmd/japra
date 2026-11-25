<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Models\Branch;
use App\Models\SupplierBill;
use App\Models\SupplierBillLine;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Manages Supplier Bill Drafts and handoff to Finance 3-Way Match Verification (PRD 21 §6).
 */
final class ManageSupplierBillAction
{
    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     */
    public function create(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        array $data,
        ?string $idempotencyKey = null,
        ?string $ipAddress = null,
    ): SupplierBill {
        return DB::transaction(function () use ($tenant, $branch, $actor, $data, $idempotencyKey, $ipAddress): SupplierBill {
            $bill = SupplierBill::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'purchase_order_id' => $data['purchase_order_id'] ?? null,
                'supplier_id' => $data['supplier_id'],
                'bill_number' => $this->numberGenerator->next($tenant->id, 'supplier_bills', 'bill_number', 'BILL'),
                'vendor_invoice_no' => isset($data['vendor_invoice_no']) ? trim((string) $data['vendor_invoice_no']) ?: null : null,
                'tax_invoice_no' => isset($data['tax_invoice_no']) ? trim((string) $data['tax_invoice_no']) ?: null : null,
                'attachment_key' => isset($data['attachment_key']) ? trim((string) $data['attachment_key']) ?: null : null,
                'notes' => $data['notes'] ?? null,
                'status' => 'DRAFT',
                'total_amount' => '0.0000',
                'paid_amount' => '0.0000',
                'due_date' => $data['due_date'],
                'idempotency_key' => $idempotencyKey && Uuid::isValid($idempotencyKey) ? $idempotencyKey : null,
                'created_by' => $actor->id,
                'is_sample_data' => false,
            ]);

            $total = 0.0;
            foreach ($data['lines'] as $line) {
                $qty = round((float) $line['qty'], 4);
                $price = round((float) $line['unit_price'], 4);
                $taxRate = (float) ($line['tax_rate'] ?? 0.11);
                $lineTotal = round($qty * $price * (1 + $taxRate), 4);
                $total += $lineTotal;

                SupplierBillLine::create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenant->id,
                    'supplier_bill_id' => $bill->id,
                    'purchase_order_line_id' => $line['purchase_order_line_id'] ?? null,
                    'product_id' => $line['product_id'] ?? null,
                    'description' => trim((string) $line['description']),
                    'qty' => number_format($qty, 4, '.', ''),
                    'unit_price' => number_format($price, 4, '.', ''),
                    'tax_rate' => number_format($taxRate, 4, '.', ''),
                    'line_total' => number_format($lineTotal, 4, '.', ''),
                    'is_sample_data' => false,
                ]);
            }

            $bill->forceFill(['total_amount' => number_format(round($total, 4), 4, '.', '')])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'SUPPLIER_BILL_DRAFT_CREATED',
                targetType: 'supplier_bill',
                targetId: $bill->id,
                auditMetadata: ['bill_number' => $bill->bill_number, 'total_amount' => round($total, 4)],
                ipAddress: $ipAddress,
            );

            return $bill->load(['branch', 'supplier', 'purchaseOrder', 'creator', 'lines']);
        });
    }

    /**
     * Submits a DRAFT bill to Accountant 3-Way Match Verification (PENDING_VERIFICATION).
     *
     * @return array{ok: true, bill: SupplierBill}|array{ok: false, status: int, error: string, message: string}
     */
    public function submitForVerification(Tenant $tenant, User $actor, SupplierBill $bill, ?string $ipAddress = null): array
    {
        if ($bill->status !== 'DRAFT') {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'BILL_NOT_SUBMITTABLE',
                'message' => 'Only DRAFT supplier bills can be submitted for Finance 3-Way Match verification.',
            ];
        }

        DB::transaction(function () use ($tenant, $actor, $bill, $ipAddress): void {
            $bill->forceFill([
                'status' => 'PENDING_VERIFICATION',
                'submitted_at' => now(),
            ])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $bill->branch_id,
                actorId: $actor->id,
                eventType: 'SUPPLIER_BILL_SUBMITTED_FOR_VERIFICATION',
                targetType: 'supplier_bill',
                targetId: $bill->id,
                auditMetadata: ['bill_number' => $bill->bill_number],
                ipAddress: $ipAddress,
            );
        });

        return ['ok' => true, 'bill' => $bill->fresh(['branch', 'supplier', 'purchaseOrder', 'creator', 'lines'])];
    }
}
