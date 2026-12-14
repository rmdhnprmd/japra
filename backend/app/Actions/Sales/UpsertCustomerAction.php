<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Data\StructuredBlockPayload;
use App\Models\Branch;
use App\Models\Customer;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Security\ProfileAvatarService;
use App\Services\SecurityAuditLogger;

/**
 * Creates/updates Customers and routes credit-limit changes through Approval Inbox (PRD 22 §3.2).
 */
final class UpsertCustomerAction
{
    private readonly CustomerWriteHandler $writeHandler;

    private readonly CustomerLifecycleHandler $lifecycleHandler;

    public function __construct(
        SecurityAuditLogger $auditLogger,
        ApprovalWorkflowService $approvalWorkflow,
        ProfileAvatarService $avatarService,
        ?CustomerWriteHandler $writeHandler = null,
        ?CustomerLifecycleHandler $lifecycleHandler = null,
    ) {
        $support = new CustomerWriteSupport($avatarService);
        $this->writeHandler = $writeHandler ?? new CustomerWriteHandler($auditLogger, $approvalWorkflow, $support);
        $this->lifecycleHandler = $lifecycleHandler ?? new CustomerLifecycleHandler($auditLogger, $support);
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, customer: Customer}|array{ok: false, status: int, error: string, message: string}
     */
    public function create(Tenant $tenant, User $actor, array $data, ?string $ipAddress = null): array
    {
        return $this->writeHandler->create($tenant, $actor, $data, $ipAddress);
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
        return $this->writeHandler->update($tenant, $branch, $actor, $customer, $data, $ipAddress);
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
        return $this->lifecycleHandler->delete($tenant, $branch, $actor, $customer, $ipAddress);
    }

    /**
     * Restores a soft-deleted customer if its code does not collide with an active customer.
     *
     * @return array{ok: true, customer: Customer}|array{ok: false, status: int, error: string, message: string}
     */
    public function restore(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        Customer $customer,
        ?string $ipAddress = null,
    ): array {
        return $this->lifecycleHandler->restore($tenant, $branch, $actor, $customer, $ipAddress);
    }
}
