<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Data\StructuredBlockPayload;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\Customer;
use App\Models\CustomerGroup;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\SecurityAuditLogger;
use Illuminate\Database\QueryException;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Handles customer creation, profile updates, and Approval Inbox routing for credit-limit changes.
 */
final class CustomerWriteHandler
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly CustomerWriteSupport $support,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, customer: Customer}|array{ok: false, status: int, error: string, message: string}
     */
    public function create(Tenant $tenant, User $actor, array $data, ?string $ipAddress = null): array
    {
        $code = strtoupper(trim((string) $data['code']));
        $avatarResolution = $this->support->resolveAvatarInput($data);
        if (! $avatarResolution['ok']) {
            return $avatarResolution;
        }

        $groupError = $this->validateCustomerGroup($tenant->id, $data);
        if ($groupError !== null) {
            return $groupError;
        }

        try {
            return DB::transaction(function () use ($tenant, $actor, $data, $code, $avatarResolution, $ipAddress): array {
                if (Customer::query()->where('tenant_id', $tenant->id)->where('code', $code)->exists()) {
                    return $this->duplicateCodeResponse($code);
                }

                $customer = Customer::create($this->support->buildCreateAttributes(
                    $tenant,
                    $code,
                    $data,
                    $avatarResolution['value'],
                    Uuid::v7()->toRfc4122(),
                ));

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $actor->branch_id,
                    actorId: $actor->id,
                    eventType: 'CUSTOMER_CREATED',
                    targetType: 'customer',
                    targetId: $customer->id,
                    auditMetadata: ['code' => $customer->code, 'credit_limit' => (float) $customer->credit_limit],
                    ipAddress: $ipAddress,
                );

                return ['ok' => true, 'customer' => $customer];
            });
        } catch (UniqueConstraintViolationException|QueryException $e) {
            if (! $this->support->isUniqueViolation($e)) {
                throw $e;
            }

            return $this->duplicateCodeResponse($code);
        }
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, customer: Customer, credit_limit_approval_submitted: bool, approval_item_id?: string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function update(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        Customer $customer,
        array $data,
        ?string $ipAddress = null,
    ): array {
        $avatarResolution = $this->support->resolveAvatarInput($data);
        if (! $avatarResolution['ok']) {
            return $avatarResolution;
        }

        $groupError = $this->validateCustomerGroup($tenant->id, $data);
        if ($groupError !== null) {
            return $groupError;
        }

        return DB::transaction(function () use ($tenant, $branch, $actor, $customer, $data, $avatarResolution, $ipAddress): array {
            $lockedCustomer = Customer::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($customer->id) ?? $customer;

            $creditLimitChanged = array_key_exists('credit_limit', $data)
                && abs((float) $data['credit_limit'] - (float) $lockedCustomer->credit_limit) > 0.0001;

            if ($creditLimitChanged && $lockedCustomer->credit_limit_change_status === 'PENDING_APPROVAL') {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_CONFLICT,
                    'error' => 'CUSTOMER_CREDIT_LIMIT_CHANGE_PENDING',
                    'message' => sprintf(
                        'Customer [%s] already has a pending credit limit change awaiting approval.',
                        $lockedCustomer->code,
                    ),
                ];
            }

            $creditApprovalItem = null;
            if ($creditLimitChanged) {
                $approvalSubmission = $this->submitCreditLimitApproval(
                    $tenant,
                    $branch,
                    $actor,
                    $lockedCustomer,
                    round((float) $data['credit_limit'], 4),
                    $ipAddress,
                );

                if (! $approvalSubmission['ok']) {
                    return $approvalSubmission;
                }

                $creditApprovalItem = $approvalSubmission['item'];
            }

            $updates = $this->support->buildUpdateAttributes(
                $data,
                $avatarResolution['provided'],
                $avatarResolution['value'],
                $creditLimitChanged,
            );

            if ($updates !== []) {
                $lockedCustomer->forceFill($updates)->save();
            }

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: $creditLimitChanged ? 'CUSTOMER_CREDIT_LIMIT_PROPOSED' : 'CUSTOMER_UPDATED',
                targetType: 'customer',
                targetId: $lockedCustomer->id,
                auditMetadata: ['code' => $lockedCustomer->code, 'credit_limit_pending' => $creditLimitChanged],
                ipAddress: $ipAddress,
            );

            return [
                'ok' => true,
                'customer' => $lockedCustomer->fresh(),
                'credit_limit_approval_submitted' => $creditLimitChanged,
                'approval_item_id' => $creditApprovalItem?->id,
            ];
        });
    }

    /**
     * @return array{ok: true, item: ApprovalItem}|array{ok: false, status: int, block: StructuredBlockPayload}
     */
    private function submitCreditLimitApproval(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        Customer $customer,
        float $proposedLimit,
        ?string $ipAddress,
    ): array {
        $approvalRes = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
            'subject_type' => 'CUSTOMER_CREDIT_LIMIT',
            'subject_id' => $customer->id,
            'subject_reference' => $customer->code,
            'subject_summary' => sprintf(
                'Credit limit change for %s (Rp %s -> Rp %s)',
                $customer->name,
                number_format((float) $customer->credit_limit, 0, ',', '.'),
                number_format($proposedLimit, 0, ',', '.'),
            ),
            'amount' => $proposedLimit,
            'action_payload' => ['proposed_credit_limit' => $proposedLimit],
        ], $ipAddress);

        if (! $approvalRes['ok']) {
            return ['ok' => false, 'status' => $approvalRes['status'], 'block' => $approvalRes['block']];
        }

        /** @var ApprovalItem $creditApprovalItem */
        $creditApprovalItem = $approvalRes['item'];
        $creditApprovalItem->forceFill(['action_payload' => ['proposed_credit_limit' => $proposedLimit]])->save();

        return ['ok' => true, 'item' => $creditApprovalItem];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return ?array{ok: false, status: int, error: string, message: string}
     */
    private function validateCustomerGroup(string $tenantId, array $data): ?array
    {
        $groupId = $this->support->cleanText($data['customer_group_id'] ?? null);
        if ($groupId === null) {
            return null;
        }

        $exists = CustomerGroup::query()
            ->where('tenant_id', $tenantId)
            ->where('id', $groupId)
            ->exists();

        if (! $exists) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'CUSTOMER_GROUP_NOT_FOUND',
                'message' => 'Customer Group does not belong to this tenant.',
            ];
        }

        return null;
    }

    /**
     * @return array{ok: false, status: int, error: string, message: string}
     */
    private function duplicateCodeResponse(string $code): array
    {
        return [
            'ok' => false,
            'status' => Response::HTTP_CONFLICT,
            'error' => 'CUSTOMER_CODE_ALREADY_EXISTS',
            'message' => "Customer code [{$code}] already exists in this workspace.",
        ];
    }
}
