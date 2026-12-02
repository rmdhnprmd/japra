<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Models\Branch;
use App\Models\Supplier;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Manages Supplier Master Data with SoD Bank Account Change Approval routing (PRD 21 §4).
 */
final class UpsertSupplierAction
{
    public function __construct(
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     */
    public function create(Tenant $tenant, Branch $branch, User $actor, array $data, ?string $ipAddress = null): Supplier
    {
        return DB::transaction(function () use ($tenant, $branch, $actor, $data, $ipAddress): Supplier {
            $supplier = Supplier::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'code' => strtoupper(trim((string) $data['code'])),
                'name' => trim((string) $data['name']),
                'contact_email' => isset($data['contact_email']) ? trim((string) $data['contact_email']) ?: null : null,
                'phone_number' => isset($data['phone_number']) ? trim((string) $data['phone_number']) ?: null : null,
                'tax_id_npwp' => isset($data['tax_id_npwp']) ? trim((string) $data['tax_id_npwp']) ?: null : null,
                'payment_terms_days' => (int) ($data['payment_terms_days'] ?? 30),
                'bank_code' => isset($data['bank_code']) ? strtoupper(trim((string) $data['bank_code'])) ?: null : null,
                'bank_account_number' => isset($data['bank_account_number']) ? trim((string) $data['bank_account_number']) ?: null : null,
                'bank_account_holder' => isset($data['bank_account_holder']) ? trim((string) $data['bank_account_holder']) ?: null : null,
                'bank_change_status' => 'NONE',
                'is_sample_data' => false,
            ]);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'SUPPLIER_CREATED',
                targetType: 'supplier',
                targetId: $supplier->id,
                auditMetadata: ['code' => $supplier->code, 'name' => $supplier->name],
                ipAddress: $ipAddress,
            );

            return $supplier;
        });
    }

    /**
     * Updates general supplier profile directly; routes bank account modifications to Approval Inbox.
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, supplier: Supplier, bank_change_submitted: bool}|array{ok: false, status: int, block?: \App\Data\StructuredBlockPayload, error?: string, message?: string}
     */
    public function update(Tenant $tenant, Branch $branch, User $actor, Supplier $supplier, array $data, ?string $ipAddress = null): array
    {
        return DB::transaction(function () use ($tenant, $branch, $actor, $supplier, $data, $ipAddress): array {
            $lockedSupplier = Supplier::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($supplier->id);

            if (! $lockedSupplier instanceof Supplier) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_NOT_FOUND,
                    'error' => 'SUPPLIER_NOT_FOUND',
                    'message' => 'Supplier not found.',
                ];
            }

            $bankChanged = (
                (array_key_exists('bank_code', $data) && strtoupper(trim((string) $data['bank_code'])) !== (string) $lockedSupplier->bank_code)
                || (array_key_exists('bank_account_number', $data) && trim((string) $data['bank_account_number']) !== (string) $lockedSupplier->bank_account_number)
                || (array_key_exists('bank_account_holder', $data) && trim((string) $data['bank_account_holder']) !== (string) $lockedSupplier->bank_account_holder)
            );

            $existingHasBank = $lockedSupplier->bank_account_number !== null && $lockedSupplier->bank_account_number !== '';

            $profileUpdates = [];
            foreach (['name', 'contact_email', 'phone_number', 'tax_id_npwp'] as $field) {
                if (array_key_exists($field, $data)) {
                    $profileUpdates[$field] = $data[$field] !== null ? trim((string) $data[$field]) : null;
                }
            }
            if (array_key_exists('payment_terms_days', $data)) {
                $profileUpdates['payment_terms_days'] = (int) $data['payment_terms_days'];
            }

            if ($bankChanged && ! $existingHasBank) {
                $profileUpdates['bank_code'] = isset($data['bank_code']) ? strtoupper(trim((string) $data['bank_code'])) ?: null : $lockedSupplier->bank_code;
                $profileUpdates['bank_account_number'] = isset($data['bank_account_number']) ? trim((string) $data['bank_account_number']) ?: null : $lockedSupplier->bank_account_number;
                $profileUpdates['bank_account_holder'] = isset($data['bank_account_holder']) ? trim((string) $data['bank_account_holder']) ?: null : $lockedSupplier->bank_account_holder;
            }

            $bankChangeSubmitted = false;
            if ($bankChanged && $existingHasBank) {
                if ($lockedSupplier->bank_change_status === 'PENDING_APPROVAL') {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_CONFLICT,
                        'error' => 'BANK_CHANGE_ALREADY_PENDING',
                        'message' => 'A bank account change request is already pending approval for this supplier.',
                    ];
                }

                $pendingPayload = [
                    'bank_code' => isset($data['bank_code']) ? strtoupper(trim((string) $data['bank_code'])) : $lockedSupplier->bank_code,
                    'bank_account_number' => isset($data['bank_account_number']) ? trim((string) $data['bank_account_number']) : $lockedSupplier->bank_account_number,
                    'bank_account_holder' => isset($data['bank_account_holder']) ? trim((string) $data['bank_account_holder']) : $lockedSupplier->bank_account_holder,
                ];

                $supplierName = (string) ($profileUpdates['name'] ?? $lockedSupplier->name);
                $approval = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
                    'subject_type' => 'SUPPLIER_BANK_CHANGE',
                    'subject_id' => $lockedSupplier->id,
                    'subject_reference' => $lockedSupplier->code,
                    'subject_summary' => sprintf('Bank account update for supplier %s (%s)', $supplierName, $pendingPayload['bank_code']),
                    'amount' => 0,
                    'action_payload' => [
                        'previous_bank' => [
                            'bank_code' => $lockedSupplier->bank_code,
                            'bank_account_number' => $lockedSupplier->bank_account_number,
                            'bank_account_holder' => $lockedSupplier->bank_account_holder,
                        ],
                        'proposed_bank' => $pendingPayload,
                    ],
                ], $ipAddress);

                if (! $approval['ok']) {
                    return $approval;
                }

                $profileUpdates['pending_bank_payload'] = $pendingPayload;
                $profileUpdates['bank_change_status'] = 'PENDING_APPROVAL';
                $bankChangeSubmitted = true;
            }

            if ($profileUpdates !== []) {
                $lockedSupplier->forceFill($profileUpdates)->save();
            }

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: $bankChangeSubmitted ? 'SUPPLIER_BANK_CHANGE_REQUESTED' : 'SUPPLIER_UPDATED',
                targetType: 'supplier',
                targetId: $lockedSupplier->id,
                auditMetadata: ['code' => $lockedSupplier->code, 'bank_change_submitted' => $bankChangeSubmitted],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'supplier' => $lockedSupplier->fresh(), 'bank_change_submitted' => $bankChangeSubmitted];
        });
    }

    /**
     * Soft-deletes a supplier while preserving historical PO/GRN/Bill references.
     */
    public function delete(Tenant $tenant, Branch $branch, User $actor, Supplier $supplier, ?string $ipAddress = null): void
    {
        DB::transaction(function () use ($tenant, $branch, $actor, $supplier, $ipAddress): void {
            $code = $supplier->code;
            $name = $supplier->name;
            $supplierId = $supplier->id;

            $supplier->delete();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'SUPPLIER_DELETED',
                targetType: 'supplier',
                targetId: $supplierId,
                auditMetadata: ['code' => $code, 'name' => $name],
                ipAddress: $ipAddress,
            );
        });
    }
}
