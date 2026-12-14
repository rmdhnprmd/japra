<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Models\SupplierBill;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\PaymentProofStorageService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Stores and replaces private vendor invoice / tax-invoice attachments on editable Supplier Bills.
 */
final class SupplierBillAttachmentAction
{
    public function __construct(
        private readonly PaymentProofStorageService $storage,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return array{ok: true, bill: SupplierBill}|array{ok: false, status: int, error: string, message: string}
     */
    public function upload(
        Tenant $tenant,
        User $actor,
        SupplierBill $bill,
        UploadedFile $file,
        ?string $ipAddress = null,
    ): array {
        $storedKey = $this->storage->store($tenant->id, 'purchasing/supplier-bills', $bill->id, $file);
        if ($storedKey === null) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'ATTACHMENT_UPLOAD_FAILED',
                'message' => 'Failed to store supplier bill attachment.',
            ];
        }

        $previousKeyToDelete = null;

        try {
            $result = DB::transaction(function () use ($tenant, $actor, $bill, $storedKey, $ipAddress, &$previousKeyToDelete): array {
                $lockedBill = SupplierBill::query()
                    ->where('tenant_id', $tenant->id)
                    ->lockForUpdate()
                    ->find($bill->id);

                if (! $lockedBill instanceof SupplierBill) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_NOT_FOUND,
                        'error' => 'BILL_NOT_FOUND',
                        'message' => 'Supplier bill not found.',
                    ];
                }

                if (! in_array($lockedBill->status, ['DRAFT', 'PENDING_VERIFICATION'], true)) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'BILL_ATTACHMENT_LOCKED',
                        'message' => 'Attachments can only be uploaded while the bill is Draft or Pending Verification.',
                    ];
                }

                if (is_string($lockedBill->attachment_key) && $lockedBill->attachment_key !== '' && $lockedBill->attachment_key !== $storedKey) {
                    $previousKeyToDelete = $lockedBill->attachment_key;
                }

                $lockedBill->forceFill(['attachment_key' => $storedKey])->save();

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $lockedBill->branch_id,
                    actorId: $actor->id,
                    eventType: 'SUPPLIER_BILL_ATTACHMENT_UPLOADED',
                    targetType: 'supplier_bill',
                    targetId: $lockedBill->id,
                    auditMetadata: ['bill_number' => $lockedBill->bill_number],
                    ipAddress: $ipAddress,
                );

                return ['ok' => true, 'bill' => $lockedBill->fresh(['branch', 'supplier', 'purchaseOrder', 'creator', 'lines'])];
            });
        } catch (\Throwable $e) {
            $this->storage->delete($storedKey);
            throw $e;
        }

        if (! $result['ok']) {
            $this->storage->delete($storedKey);

            return $result;
        }

        if ($previousKeyToDelete !== null) {
            $this->storage->delete($previousKeyToDelete);
        }

        return $result;
    }
}
