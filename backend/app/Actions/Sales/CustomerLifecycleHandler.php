<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Models\Branch;
use App\Models\CreditNote;
use App\Models\Customer;
use App\Models\SalesInvoice;
use App\Models\SalesOrder;
use App\Models\SalesQuotation;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use Illuminate\Database\QueryException;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Handles customer soft-deletion (with active transaction blocker guards) and restoration.
 */
final class CustomerLifecycleHandler
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
        private readonly CustomerWriteSupport $support,
    ) {}

    /**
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

            if ($lockedCustomer->credit_limit_change_status === 'PENDING_APPROVAL') {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_CONFLICT,
                    'error' => 'CUSTOMER_CREDIT_LIMIT_CHANGE_PENDING',
                    'message' => sprintf(
                        'Cannot delete customer [%s] while a credit limit change request is pending approval.',
                        $lockedCustomer->code,
                    ),
                ];
            }

            $blockers = $this->collectActiveTransactionBlockers($tenant->id, $lockedCustomer->id);
            if ($blockers !== []) {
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

    /**
     * @return array{ok: true, customer: Customer}|array{ok: false, status: int, error: string, message: string}
     */
    public function restore(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        Customer $customer,
        ?string $ipAddress = null,
    ): array {
        try {
            return DB::transaction(function () use ($tenant, $branch, $actor, $customer, $ipAddress): array {
                $lockedCustomer = Customer::onlyTrashed()
                    ->where('tenant_id', $tenant->id)
                    ->lockForUpdate()
                    ->find($customer->id);

                if (! $lockedCustomer instanceof Customer) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_NOT_FOUND,
                        'error' => 'CUSTOMER_NOT_FOUND',
                        'message' => 'Deleted customer not found.',
                    ];
                }

                if (Customer::query()->where('tenant_id', $tenant->id)->where('code', $lockedCustomer->code)->exists()) {
                    return $this->restoreCodeConflictResponse($lockedCustomer->code);
                }

                $lockedCustomer->restore();

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    eventType: 'CUSTOMER_RESTORED',
                    targetType: 'customer',
                    targetId: $lockedCustomer->id,
                    auditMetadata: ['code' => $lockedCustomer->code, 'name' => $lockedCustomer->name],
                    ipAddress: $ipAddress,
                );

                return ['ok' => true, 'customer' => $lockedCustomer->fresh()];
            });
        } catch (UniqueConstraintViolationException|QueryException $e) {
            if (! $this->support->isUniqueViolation($e)) {
                throw $e;
            }

            return $this->restoreCodeConflictResponse($customer->code);
        }
    }

    /**
     * @return list<string>
     */
    private function collectActiveTransactionBlockers(string $tenantId, string $customerId): array
    {
        $counts = [
            ['count' => SalesInvoice::query()
                ->where('tenant_id', $tenantId)
                ->where('customer_id', $customerId)
                ->whereIn('status', ['DRAFT', 'ISSUED', 'PARTIALLY_PAID'])
                ->count(), 'singular' => '1 open/unpaid invoice', 'plural' => 'open/unpaid invoices'],
            ['count' => SalesOrder::query()
                ->where('tenant_id', $tenantId)
                ->where('customer_id', $customerId)
                ->whereNotIn('status', ['PAID', 'CANCELLED'])
                ->count(), 'singular' => '1 active sales order', 'plural' => 'active sales orders'],
            ['count' => SalesQuotation::query()
                ->where('tenant_id', $tenantId)
                ->where('customer_id', $customerId)
                ->whereNotIn('status', ['CONVERTED', 'REJECTED', 'EXPIRED', 'CANCELLED'])
                ->count(), 'singular' => '1 active quotation', 'plural' => 'active quotations'],
            ['count' => CreditNote::query()
                ->where('tenant_id', $tenantId)
                ->whereNotIn('status', ['POSTED', 'REJECTED', 'CANCELLED', 'VOIDED'])
                ->whereHas('salesInvoice', static fn ($q) => $q
                    ->where('tenant_id', $tenantId)
                    ->where('customer_id', $customerId))
                ->count(), 'singular' => '1 unposted credit note', 'plural' => 'unposted credit notes'],
        ];

        $blockers = [];
        foreach ($counts as $entry) {
            if ($entry['count'] > 0) {
                $blockers[] = $entry['count'] === 1
                    ? $entry['singular']
                    : "{$entry['count']} {$entry['plural']}";
            }
        }

        return $blockers;
    }

    /**
     * @return array{ok: false, status: int, error: string, message: string}
     */
    private function restoreCodeConflictResponse(string $code): array
    {
        return [
            'ok' => false,
            'status' => Response::HTTP_CONFLICT,
            'error' => 'CUSTOMER_CODE_CONFLICT',
            'message' => "Cannot restore customer [{$code}] because an active customer with this code already exists.",
        ];
    }
}
