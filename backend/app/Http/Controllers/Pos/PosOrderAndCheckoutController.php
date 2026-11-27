<?php

declare(strict_types=1);

namespace App\Http\Controllers\Pos;

use App\Actions\Pos\PosQrisCheckoutAction;
use App\Actions\Pos\PosVoidAndRefundAction;
use App\Attributes\RequiresPrimaryRead;
use App\Http\Controllers\Controller;
use App\Http\Requests\Pos\CreateQrisIntentRequest;
use App\Http\Requests\Pos\SubmitPosRefundRequest;
use App\Http\Requests\Pos\VoidPosOrderRequest;
use App\Models\Branch;
use App\Models\PosOrder;
use App\Models\PosRefund;
use App\Services\Pos\PosDeviceAuthService;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Handles Dynamic QRIS Checkout Intents, POS Order Receipts history,
 * Same-Shift Void (with 6-digit Manager PIN + SoD), and Online Cross-Shift Refunds (`RFD-`).
 */
final class PosOrderAndCheckoutController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly PosDeviceAuthService $deviceAuth,
        private readonly PosQrisCheckoutAction $qrisCheckout,
        private readonly PosVoidAndRefundAction $voidAndRefund,
        private readonly SodRuleEngine $sodEngine,
    ) {}

    #[RequiresPrimaryRead]
    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['pos.view_reports', 'pos.manage_shifts', 'pos.operate_register'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'pos_order');
        }

        $branch = $auth['branch'];
        $search = trim((string) $request->query('search', ''));
        $shiftId = $request->query('pos_shift_id') ? (string) $request->query('pos_shift_id') : null;

        $orders = PosOrder::query()
            ->with(['branch:id,code,name', 'shift:id,shift_number,status,is_cover_shift', 'cashier:id,full_name,staff_id', 'lines.product:id,sku,name', 'voidRecord', 'refunds'])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->when($shiftId !== null && Uuid::isValid($shiftId), static fn ($q) => $q->where('pos_shift_id', $shiftId))
            ->when($search !== '', static fn ($q) => $q->where('receipt_number', 'ilike', "%{$search}%"))
            ->orderByDesc('transaction_timestamp')
            ->limit(100)
            ->get();

        return response()->json([
            'data' => $orders->map(static function (PosOrder $o): array {
                $snap = is_array($o->snapshot) ? $o->snapshot : [];
                $rawType = strtoupper(trim((string) ($snap['order_type'] ?? 'DIRECT')));
                $orderType = in_array($rawType, ['DIRECT', 'DINE_IN', 'TAKEAWAY', 'DELIVERY'], true) ? $rawType : 'DIRECT';
                $orderLabel = isset($snap['order_label']) && is_string($snap['order_label']) && trim($snap['order_label']) !== ''
                    ? trim($snap['order_label'])
                    : null;

                return [
                    'id' => $o->id,
                    'branch_id' => $o->branch_id,
                    'branch_name' => $o->branch?->name,
                    'pos_shift_id' => $o->pos_shift_id,
                    'shift_number' => $o->shift?->shift_number,
                    'shift_status' => $o->shift?->status,
                    'device_id' => $o->device_id,
                    'cashier_user_id' => $o->cashier_user_id,
                    'cashier_name' => $o->cashier?->full_name,
                    'client_generated_uuid' => $o->client_generated_uuid,
                    'receipt_number' => $o->receipt_number,
                    'payment_method' => $o->payment_method,
                    'order_type' => $orderType,
                    'order_label' => $orderLabel,
                    'subtotal_amount' => (float) $o->subtotal_amount,
                    'discount_amount' => (float) $o->discount_amount,
                    'tax_amount' => (float) $o->tax_amount,
                    'service_charge_amount' => (float) $o->service_charge_amount,
                    'total_amount' => (float) $o->total_amount,
                    'transaction_timestamp' => $o->transaction_timestamp?->toIso8601String(),
                    'is_offline_origin' => (bool) $o->is_offline_origin,
                    'is_voided' => $o->voidRecord !== null,
                    'void_reason' => $o->voidRecord?->reason,
                    'refund_count' => $o->refunds->count(),
                    'lines' => $o->lines->map(static fn ($l): array => [
                        'id' => $l->id,
                        'product_id' => $l->product_id,
                        'sku' => $l->product?->sku,
                        'product_name' => $l->product?->name,
                        'uom_name' => $l->uom_name,
                        'qty' => (float) $l->qty,
                        'unit_price_snapshot' => (float) $l->unit_price_snapshot,
                        'tax_rate_snapshot' => (float) $l->tax_rate_snapshot,
                        'line_total' => (float) $l->line_total,
                        'note' => $l->note,
                    ])->values()->all(),
                ];
            })->values()->all(),
        ]);
    }

    public function createQrisIntent(CreateQrisIntentRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['pos.operate_register', 'pos.manage_shifts'],
            requestedBranchId: null,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok'] || ! $auth['branch'] instanceof Branch) {
            return $this->respondFailure($auth, $request, $actor, 'payment_transaction');
        }

        $devAuth = $this->deviceAuth->authorizeDevice($tenant, $actor, $request);
        if (! $devAuth['ok']) {
            return $this->respondFailure($devAuth, $request, $actor, 'pos_device');
        }

        if ($devAuth['device']->branch_id !== $auth['branch']->id) {
            return $this->respondFailure([
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => $this->sodEngine->branchContextMismatch($auth['branch']->id, $devAuth['device']->branch_id),
            ], $request, $actor, 'pos_device');
        }

        $result = $this->qrisCheckout->createQrisIntent($tenant, $auth['branch'], $devAuth['device'], $actor, $request->validated());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'payment_transaction');
        }

        return response()->json(['data' => $result['intent']], Response::HTTP_CREATED);
    }

    #[RequiresPrimaryRead]
    public function checkIntentStatus(Request $request, string $intentId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['pos.operate_register', 'pos.manage_shifts', 'pos.view_reports'],
            requestedBranchId: null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'payment_transaction');
        }

        $intent = $this->qrisCheckout->checkIntentStatus($tenant, $intentId);
        if ($intent === null) {
            return response()->json(['error' => 'PAYMENT_INTENT_NOT_FOUND', 'message' => 'QRIS checkout intent was not found.'], Response::HTTP_NOT_FOUND);
        }

        return response()->json(['data' => $intent]);
    }

    public function voidOrder(VoidPosOrderRequest $request, string $orderId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        if (! Uuid::isValid($orderId)) {
            return response()->json(['error' => 'POS_ORDER_NOT_FOUND', 'message' => 'Invalid POS order ID.'], Response::HTTP_NOT_FOUND);
        }

        $order = PosOrder::query()->where('tenant_id', $tenant->id)->find($orderId);
        if (! $order instanceof PosOrder) {
            return response()->json(['error' => 'POS_ORDER_NOT_FOUND', 'message' => 'POS receipt was not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['pos.operate_register', 'pos.manage_shifts'],
            requestedBranchId: $order->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok'] || ! $auth['branch'] instanceof Branch) {
            return $this->respondFailure($auth, $request, $actor, 'pos_order', $order->id);
        }

        $result = $this->voidAndRefund->voidSameShiftOrder($tenant, $auth['branch'], $actor, $order, $request->validated(), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'pos_order', $order->id);
        }

        return response()->json(['data' => $result['void']]);
    }

    #[RequiresPrimaryRead]
    public function listRefunds(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['pos.view_reports', 'pos.manage_shifts', 'pos.operate_register'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'pos_refund');
        }

        $branch = $auth['branch'];
        $refunds = PosRefund::query()
            ->with(['order:id,receipt_number,payment_method', 'requester:id,full_name', 'lines.product:id,sku,name'])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderByDesc('created_at')
            ->limit(100)
            ->get();

        return response()->json(['data' => $refunds]);
    }

    public function submitRefund(SubmitPosRefundRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $validated = $request->validated();
        $order = PosOrder::query()->where('tenant_id', $tenant->id)->find((string) $validated['pos_order_id']);
        if (! $order instanceof PosOrder) {
            return response()->json(['error' => 'POS_ORDER_NOT_FOUND', 'message' => 'Original POS receipt was not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['pos.operate_register', 'pos.manage_shifts', 'sales.create_order'],
            requestedBranchId: $order->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok'] || ! $auth['branch'] instanceof Branch) {
            return $this->respondFailure($auth, $request, $actor, 'pos_refund');
        }

        $result = $this->voidAndRefund->submitCrossShiftRefund($tenant, $auth['branch'], $actor, $order, $validated, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'pos_refund');
        }

        return response()->json([
            'data' => $result['refund'],
            'approval_item_id' => $result['approval_item_id'],
        ], Response::HTTP_CREATED);
    }
}
