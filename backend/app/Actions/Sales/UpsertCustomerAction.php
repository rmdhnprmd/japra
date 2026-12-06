<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Data\StructuredBlockPayload;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\Customer;
use App\Models\SalesInvoice;
use App\Models\SalesOrder;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Security\ProfileAvatarService;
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
        private readonly ProfileAvatarService $avatarService,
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

        $avatarResolution = $this->resolveAvatarInput($data);
        if (! $avatarResolution['ok']) {
            return $avatarResolution;
        }

        $customer = DB::transaction(function () use ($tenant, $actor, $data, $code, $avatarResolution, $ipAddress): Customer {
            $customer = Customer::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'code' => $code,
                'name' => trim((string) $data['name']),
                'avatar_data_url' => $avatarResolution['value'],
                'pic_name' => self::cleanText($data['pic_name'] ?? null),
                'location_name' => self::cleanText($data['location_name'] ?? null),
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
        $avatarResolution = $this->resolveAvatarInput($data);
        if (! $avatarResolution['ok']) {
            return $avatarResolution;
        }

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

        DB::transaction(function () use ($tenant, $actor, $customer, $data, $avatarResolution, $creditLimitChanged, $ipAddress): void {
            $updates = [];
            if (array_key_exists('name', $data)) {
                $updates['name'] = trim((string) $data['name']);
            }
            foreach (['contact_email', 'phone_number', 'tax_id_npwp', 'payment_terms_days', 'address'] as $field) {
                if (array_key_exists($field, $data)) {
                    $updates[$field] = $data[$field];
                }
            }

            foreach (['pic_name', 'location_name'] as $field) {
                if (array_key_exists($field, $data)) {
                    $updates[$field] = self::cleanText($data[$field]);
                }
            }

            if ($avatarResolution['provided']) {
                $updates['avatar_data_url'] = $avatarResolution['value'];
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

    /**
     * Soft-deletes a customer while preserving historical Sales Quotations, Orders, and Invoices.
     * Blocks deletion when the customer still has open/unpaid invoices or active sales orders.
     *
     * @return array{ok: true}|array{ok: false, status: int, error: string, message: string}
     */
    public function delete(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        Customer $customer,
        ?string $ipAddress = null,
    ): array {
        return DB::transaction(function () use ($tenant, $branch, $actor, $customer, $ipAddress): array {
            $lockedCustomer = Customer::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($customer->id);

            if (! $lockedCustomer instanceof Customer) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_NOT_FOUND,
                    'error' => 'CUSTOMER_NOT_FOUND',
                    'message' => 'Customer not found.',
                ];
            }

            $openInvoicesCount = SalesInvoice::query()
                ->where('tenant_id', $tenant->id)
                ->where('customer_id', $lockedCustomer->id)
                ->whereIn('status', ['DRAFT', 'ISSUED', 'PARTIALLY_PAID'])
                ->count();

            $activeOrdersCount = SalesOrder::query()
                ->where('tenant_id', $tenant->id)
                ->where('customer_id', $lockedCustomer->id)
                ->whereNotIn('status', ['PAID', 'CANCELLED'])
                ->count();

            if ($openInvoicesCount > 0 || $activeOrdersCount > 0) {
                $blockers = [];
                if ($openInvoicesCount > 0) {
                    $blockers[] = $openInvoicesCount === 1
                        ? '1 open/unpaid invoice'
                        : "{$openInvoicesCount} open/unpaid invoices";
                }
                if ($activeOrdersCount > 0) {
                    $blockers[] = $activeOrdersCount === 1
                        ? '1 active sales order'
                        : "{$activeOrdersCount} active sales orders";
                }

                return [
                    'ok' => false,
                    'status' => Response::HTTP_CONFLICT,
                    'error' => 'CUSTOMER_HAS_ACTIVE_TRANSACTIONS',
                    'message' => sprintf(
                        'Cannot delete customer [%s] while it has %s. Settle or cancel active transactions first.',
                        $lockedCustomer->code,
                        implode(' and ', $blockers),
                    ),
                ];
            }

            $code = $lockedCustomer->code;
            $name = $lockedCustomer->name;
            $customerId = $lockedCustomer->id;

            $lockedCustomer->delete();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'CUSTOMER_DELETED',
                targetType: 'customer',
                targetId: $customerId,
                auditMetadata: ['code' => $code, 'name' => $name],
                ipAddress: $ipAddress,
            );

            return ['ok' => true];
        });
    }

    private static function cleanText(mixed $value): ?string
    {
        if ($value === null) {
            return null;
        }

        $trimmed = trim((string) $value);

        return $trimmed === '' ? null : $trimmed;
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, provided: bool, value: ?string}|array{ok: false, status: int, error: string, message: string}
     */
    private function resolveAvatarInput(array $data): array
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
                'error' => 'INVALID_CUSTOMER_AVATAR',
                'message' => 'Avatar must be a valid PNG, JPG, or WEBP image up to 2 MB.',
            ];
        }

        return ['ok' => true, 'provided' => true, 'value' => $normalized];
    }
}

