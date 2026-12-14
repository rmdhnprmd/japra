<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Data\StructuredBlockPayload;
use App\Models\Branch;
use App\Models\Supplier;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use Illuminate\Database\QueryException;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Manages Supplier Master Data with SoD Bank Account Change Approval routing (PRD 21 §4).
 */
final class UpsertSupplierAction
{
    public function __construct(
        private readonly UpdateSupplierAction $updateSupplier,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, supplier: Supplier}|array{ok: false, status: int, error: string, message: string}
     */
    public function create(Tenant $tenant, Branch $branch, User $actor, array $data, ?string $ipAddress = null): array
    {
        $avatarResolution = $this->updateSupplier->resolveAvatarInput($data);
        if (! $avatarResolution['ok']) {
            return $avatarResolution;
        }

        $code = strtoupper(trim((string) $data['code']));

        try {
            return DB::transaction(function () use ($tenant, $branch, $actor, $data, $avatarResolution, $ipAddress, $code): array {
                if (Supplier::query()->where('tenant_id', $tenant->id)->where('code', $code)->exists()) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'DUPLICATE_SUPPLIER_CODE',
                        'message' => "Supplier code {$code} already exists.",
                    ];
                }

                $supplier = Supplier::create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenant->id,
                    'code' => $code,
                    'name' => trim((string) $data['name']),
                    'avatar_data_url' => $avatarResolution['value'],
                    'pic_name' => trim((string) $data['pic_name']),
                    'contact_email' => isset($data['contact_email']) ? trim((string) $data['contact_email']) ?: null : null,
                    'phone_number' => isset($data['phone_number']) ? trim((string) $data['phone_number']) ?: null : null,
                    'tax_id_npwp' => isset($data['tax_id_npwp']) ? trim((string) $data['tax_id_npwp']) ?: null : null,
                    'address' => trim((string) $data['address']),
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

                return ['ok' => true, 'supplier' => $supplier];
            });
        } catch (QueryException $e) {
            if ($this->isUniqueViolation($e)) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'DUPLICATE_SUPPLIER_CODE',
                    'message' => "Supplier code {$code} already exists.",
                ];
            }

            throw $e;
        }
    }

    /**
     * Updates general supplier profile directly; routes bank account modifications to Approval Inbox.
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, supplier: Supplier, bank_change_submitted: bool}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function update(Tenant $tenant, Branch $branch, User $actor, Supplier $supplier, array $data, ?string $ipAddress = null): array
    {
        return $this->updateSupplier->execute($tenant, $branch, $actor, $supplier, $data, $ipAddress);
    }

    /**
     * Soft-deletes a supplier while preserving historical PO/GRN/Bill references.
     *
     * @return array{ok: true, supplier_id: string}|array{ok: false, status: int, error: string, message: string}
     */
    public function delete(Tenant $tenant, Branch $branch, User $actor, Supplier $supplier, ?string $ipAddress = null): array
    {
        return DB::transaction(function () use ($tenant, $branch, $actor, $supplier, $ipAddress): array {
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

            if ($lockedSupplier->bank_change_status === 'PENDING_APPROVAL') {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_CONFLICT,
                    'error' => 'BANK_CHANGE_PENDING',
                    'message' => 'Cannot delete supplier while a bank account change approval request is pending.',
                ];
            }

            $code = $lockedSupplier->code;
            $name = $lockedSupplier->name;
            $supplierId = $lockedSupplier->id;

            $lockedSupplier->delete();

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

            return ['ok' => true, 'supplier_id' => $supplierId];
        });
    }

    /**
     * Restores a soft-deleted supplier if its code does not collide with an active supplier.
     *
     * @return array{ok: true, supplier: Supplier}|array{ok: false, status: int, error: string, message: string}
     */
    public function restore(
        Tenant $tenant,
        Branch $branch,
        User $actor,
        Supplier $supplier,
        ?string $ipAddress = null,
    ): array {
        try {
            return DB::transaction(function () use ($tenant, $branch, $actor, $supplier, $ipAddress): array {
                $lockedSupplier = Supplier::onlyTrashed()
                    ->where('tenant_id', $tenant->id)
                    ->lockForUpdate()
                    ->find($supplier->id);

                if (! $lockedSupplier instanceof Supplier) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_NOT_FOUND,
                        'error' => 'SUPPLIER_NOT_FOUND',
                        'message' => 'Deleted supplier not found.',
                    ];
                }

                if (Supplier::query()->where('tenant_id', $tenant->id)->where('code', $lockedSupplier->code)->exists()) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_CONFLICT,
                        'error' => 'SUPPLIER_CODE_CONFLICT',
                        'message' => "Cannot restore supplier [{$lockedSupplier->code}] because an active supplier with this code already exists.",
                    ];
                }

                $lockedSupplier->restore();

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    eventType: 'SUPPLIER_RESTORED',
                    targetType: 'supplier',
                    targetId: $lockedSupplier->id,
                    auditMetadata: ['code' => $lockedSupplier->code, 'name' => $lockedSupplier->name],
                    ipAddress: $ipAddress,
                );

                return ['ok' => true, 'supplier' => $lockedSupplier->fresh()];
            });
        } catch (QueryException $e) {
            if ($this->isUniqueViolation($e)) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_CONFLICT,
                    'error' => 'SUPPLIER_CODE_CONFLICT',
                    'message' => "Cannot restore supplier [{$supplier->code}] because an active supplier with this code already exists.",
                ];
            }

            throw $e;
        }
    }

    private function isUniqueViolation(QueryException $e): bool
    {
        return $e instanceof UniqueConstraintViolationException
            || ($e->errorInfo[0] ?? null) === '23505'
            || (string) $e->getCode() === '23505';
    }
}
