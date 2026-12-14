<?php

declare(strict_types=1);

namespace App\Actions\Inventory;

use App\Models\DeliveryOrder;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Updates post-dispatch courier, waybill/tracking number, and handover notes
 * without altering immutable stock movements or COGS ledger entries.
 */
final class UpdateDeliveryOrderLogisticsAction
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, delivery_order: DeliveryOrder}|array{ok: false, status: int, error: string, message: string}
     */
    public function execute(
        Tenant $tenant,
        User $actor,
        DeliveryOrder $deliveryOrder,
        array $data,
        ?string $ipAddress = null,
    ): array {
        return DB::transaction(function () use ($tenant, $actor, $deliveryOrder, $data, $ipAddress): array {
            $locked = DeliveryOrder::query()
                ->with('salesOrder:id,so_number')
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($deliveryOrder->id);

            if (! $locked instanceof DeliveryOrder) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_NOT_FOUND,
                    'error' => 'DO_NOT_FOUND',
                    'message' => 'Delivery Order not found.',
                ];
            }

            if ($locked->status === 'CANCELLED') {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'DO_NOT_UPDATABLE',
                    'message' => 'Cannot update logistics details on a cancelled Delivery Order.',
                ];
            }

            $normalize = static fn (mixed $value): ?string => is_string($value) && trim($value) !== '' ? trim($value) : null;

            $fields = ['courier_name', 'tracking_number', 'notes'];
            $before = [];
            $after = [];

            foreach ($fields as $field) {
                $current = $normalize($locked->{$field});
                $before[$field] = $current;
                $after[$field] = array_key_exists($field, $data) ? $normalize($data[$field]) : $current;
            }

            if ($before !== $after) {
                $locked->forceFill($after)->save();

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $locked->branch_id,
                    actorId: $actor->id,
                    eventType: 'DELIVERY_ORDER_LOGISTICS_UPDATED',
                    targetType: 'delivery_order',
                    targetId: $locked->id,
                    auditMetadata: [
                        'do_number' => $locked->do_number,
                        'so_number' => $locked->salesOrder?->so_number,
                        'before' => $before,
                        'after' => $after,
                    ],
                    ipAddress: $ipAddress,
                );
            }

            return [
                'ok' => true,
                'delivery_order' => $locked->load([
                    'branch:id,code,name',
                    'salesOrder.customer:id,code,name,pic_name,avatar_data_url',
                    'dispatcher:id,full_name,avatar_data_url',
                    'lines.product:id,sku,name,base_uom',
                ]),
            ];
        });
    }
}
