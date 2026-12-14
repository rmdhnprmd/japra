<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Data\StructuredBlockPayload;
use App\Models\Branch;
use App\Models\Supplier;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Security\ProfileAvatarService;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Updates supplier profile fields and routes bank account modifications to Approval Inbox.
 */
final class UpdateSupplierAction
{
    public function __construct(
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly ProfileAvatarService $avatarService,
    ) {}

    /**
     * Updates general supplier profile directly; routes bank account modifications to Approval Inbox.
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, supplier: Supplier, bank_change_submitted: bool}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function execute(Tenant $tenant, Branch $branch, User $actor, Supplier $supplier, array $data, ?string $ipAddress = null): array
    {
        $avatarResolution = $this->resolveAvatarInput($data);
        if (! $avatarResolution['ok']) {
            return $avatarResolution;
        }

        return DB::transaction(function () use ($tenant, $branch, $actor, $supplier, $data, $avatarResolution, $ipAddress): array {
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
            foreach (['name', 'pic_name', 'contact_email', 'phone_number', 'tax_id_npwp', 'address'] as $field) {
                if (array_key_exists($field, $data)) {
                    $profileUpdates[$field] = $data[$field] !== null ? trim((string) $data[$field]) : null;
                }
            }
            if (array_key_exists('payment_terms_days', $data)) {
                $profileUpdates['payment_terms_days'] = (int) $data['payment_terms_days'];
            }
            if ($avatarResolution['provided']) {
                $profileUpdates['avatar_data_url'] = $avatarResolution['value'];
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
     * @param  array<string, mixed>  $data
     * @return array{ok: true, provided: bool, value: ?string}|array{ok: false, status: int, error: string, message: string}
     */
    public function resolveAvatarInput(array $data): array
    {
        if (! array_key_exists('avatar_data_url', $data)) {
            return ['ok' => true, 'provided' => false, 'value' => null];
        }

        $raw = $data['avatar_data_url'];
        if ($raw === null || trim((string) $raw) === '') {
            return ['ok' => true, 'provided' => true, 'value' => null];
        }

        $normalized = $this->avatarService->normalizeAvatarDataUrl((string) $raw);
        if ($normalized === null) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'INVALID_SUPPLIER_AVATAR',
                'message' => 'Avatar must be a valid PNG, JPG, or WEBP image up to 2 MB.',
            ];
        }

        return ['ok' => true, 'provided' => true, 'value' => $normalized];
    }
}
