<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Data\StructuredBlockPayload;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\Customer;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Creates/updates Customers and routes credit-limit changes through Approval Inbox (PRD 22 §3.2).
 */
final class UpsertCustomerAction
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
        private readonly ApprovalWorkflowService $approvalWorkflow,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, customer: Customer}|array{ok: false, status: int, error: string, message: string}
     */
    public function create(Tenant $tenant, User $actor, array $data, ?string $ipAddress = null): array
    {
        $code = strtoupper(trim((string) $data['code']));
        if (Customer::query()->where('tenant_id', $tenant->id)->where('code', $code)->exists()) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'CUSTOMER_CODE_ALREADY_EXISTS',
                'message' => "Customer code [{$code}] already exists in this workspace.",
            ];
        }

        $customer = DB::transaction(function () use ($tenant, $actor, $data, $code, $ipAddress): Customer {
            $customer = Customer::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'code' => $code,
                'name' => trim((string) $data['name']),
                'contact_email' => $data['contact_email'] ?? null,
                'phone_number' => $data['phone_number'] ?? null,
                'tax_id_npwp' => $data['tax_id_npwp'] ?? null,
                'payment_terms_days' => (int) ($data['payment_terms_days'] ?? 30),
                'credit_limit' => number_format((float) ($data['credit_limit'] ?? 0), 4, '.', ''),
                'address' => $data['address'] ?? null,
                'credit_limit_change_status' => 'NONE',
                'is_sample_data' => false,
            ]);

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

            return $customer;
        });

        return ['ok' => true, 'customer' => $customer];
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
        $creditLimitChanged = array_key_exists('credit_limit', $data)
            && abs((float) $data['credit_limit'] - (float) $customer->credit_limit) > 0.0001;

        $creditApprovalItem = null;
        if ($creditLimitChanged) {
            $proposedLimit = round((float) $data['credit_limit'], 4);
            $approvalRes = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
                'subject_type' => 'CUSTOMER_CREDIT_LIMIT',
                'subject_id' => $customer->id,
                'subject_reference' => $customer->code,
                'subject_summary' => sprintf(
                    'Credit limit change for %s (%s -> Rp %s)',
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
        }

        DB::transaction(function () use ($tenant, $actor, $customer, $data, $creditLimitChanged, $ipAddress): void {
            $updates = [];
            foreach (['name', 'contact_email', 'phone_number', 'tax_id_npwp', 'payment_terms_days', 'address'] as $field) {
                if (array_key_exists($field, $data)) {
                    $updates[$field] = $data[$field];
                }
            }

            if ($creditLimitChanged) {
                $updates['pending_credit_limit'] = number_format((float) $data['credit_limit'], 4, '.', '');
                $updates['credit_limit_change_status'] = 'PENDING_APPROVAL';
            }

            if ($updates !== []) {
                $customer->forceFill($updates)->save();
            }

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $actor->branch_id,
                actorId: $actor->id,
                eventType: $creditLimitChanged ? 'CUSTOMER_CREDIT_LIMIT_PROPOSED' : 'CUSTOMER_UPDATED',
                targetType: 'customer',
                targetId: $customer->id,
                auditMetadata: ['code' => $customer->code, 'credit_limit_pending' => $creditLimitChanged],
                ipAddress: $ipAddress,
            );
        });

        return [
            'ok' => true,
            'customer' => $customer->fresh(),
            'credit_limit_approval_submitted' => $creditLimitChanged,
            'approval_item_id' => $creditApprovalItem?->id,
        ];
    }
}

