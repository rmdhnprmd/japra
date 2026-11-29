<?php

declare(strict_types=1);

namespace App\Actions\Pos;

use App\Data\StructuredBlockPayload;
use App\Enums\SecurityErrorCode;
use App\Models\Branch;
use App\Models\PosDevice;
use App\Models\PosOrder;
use App\Models\PosShift;
use App\Models\PosSyncFailedItem;
use App\Models\PosSyncInbox;
use App\Models\Product;
use App\Models\ProductCategory;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Auth\HandoffTicketService;
use App\Services\Auth\TenantSessionService;
use App\Services\Pos\PosBackupEnvelopeService;
use App\Services\Pos\PosDeviceAuthService;
use App\Services\Workspace\BrandIdentityResolver;
use App\Services\Workspace\WorkspaceQuotaService;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Handles POS cross-subdomain handoff exchange (`POST /api/pos/auth/exchange-handoff`),
 * bootstrap payload (`GET /api/pos/bootstrap`), and heartbeat + queue reconciliation (`POST /api/pos/heartbeat`).
 */
final class PosTerminalSessionAction
{
    public function __construct(
        private readonly HandoffTicketService $handoffTickets,
        private readonly TenantSessionService $tenantSession,
        private readonly PosDeviceAuthService $deviceAuth,
        private readonly PosBackupEnvelopeService $backupEnvelope,
        private readonly WorkspaceQuotaService $quotaService,
        private readonly BrandIdentityResolver $brandResolver,
    ) {}

    /**
     * @return array{ok: true, body: array<string, mixed>}|array{ok: false, status: int, body: array<string, mixed>}
     */
    public function exchangeHandoff(Request $request, string $handoffCode): array
    {
        $payload = $this->handoffTickets->consume($handoffCode, 'pos_handoff');
        if ($payload === null || ! isset($payload['tenant_id'], $payload['user_id'])) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNAUTHORIZED,
                'body' => [
                    'status' => 'error',
                    'code' => 'INVALID_OR_EXPIRED_HANDOFF',
                    'message' => 'POS handoff ticket is invalid, expired, or has already been used.',
                ],
            ];
        }

        [$user, $tenant] = $this->tenantSession->loadTenantUser(
            (string) $payload['tenant_id'],
            (string) $payload['user_id'],
        );

        if (! $user instanceof User || ! $tenant instanceof Tenant) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNAUTHORIZED,
                'body' => [
                    'status' => 'error',
                    'code' => 'INVALID_OR_EXPIRED_HANDOFF',
                    'message' => 'POS account could not be resolved.',
                ],
            ];
        }

        $user->loadMissing('roles');
        $explicitDeviceId = $request->input('device_id') ? (string) $request->input('device_id') : null;
        $requestedSandbox = (bool) $request->boolean('sandbox_preview', false);

        return $this->tenantSession->runAsTenant($tenant->id, function () use ($request, $user, $tenant, $explicitDeviceId, $requestedSandbox): array {
            $device = null;

            if ($explicitDeviceId !== null || $request->hasHeader('X-POS-Device-Id')) {
                $devAuth = $this->deviceAuth->authorizeDevice($tenant, $user, $request, $explicitDeviceId);
                if (! $devAuth['ok']) {
                    return [
                        'ok' => false,
                        'status' => $devAuth['status'],
                        'body' => isset($devAuth['block']) ? $devAuth['block']->toArray() : [
                            'error' => $devAuth['error'] ?? 'POS_DEVICE_ERROR',
                            'message' => $devAuth['message'] ?? 'Device authorization failed.',
                        ],
                    ];
                }
                $device = $devAuth['device'];
            } elseif ($requestedSandbox && $tenant->status === 'TRIAL') {
                $branchId = $user->branch_id ?? Branch::query()->where('tenant_id', $tenant->id)->value('id');
                $device = PosDevice::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('branch_id', $branchId)
                    ->where('is_sandbox', true)
                    ->where('status', 'ACTIVE')
                    ->first();
            }

            if (! $device instanceof PosDevice) {
                $block = new StructuredBlockPayload(
                    ruleCode: SecurityErrorCode::POS_DEVICE_NOT_REGISTERED,
                    responseCategory: 'BLOCK',
                    i18nKey: 'security.error.pos_device_not_registered',
                    userMessage: 'This browser is not paired as a registered POS terminal yet.',
                    nextStepActor: 'BRANCH_MANAGER',
                );

                return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'body' => $block->toArray()];
            }

            $this->tenantSession->establishSession($request, $user, $tenant);

            $device->forceFill([
                'active_cashier_user_id' => $user->id,
                'token_expires_at' => now()->addDays(PosDeviceAuthService::DEVICE_TOKEN_TTL_DAYS),
            ])->save();

            $sanctumToken = $user->createToken(
                "pos-device:{$device->id}",
                ['pos:operate', "pos:device:{$device->id}"],
                now()->addDays(PosDeviceAuthService::DEVICE_TOKEN_TTL_DAYS),
            )->plainTextToken;

            return [
                'ok' => true,
                'body' => [
                    'status' => 'pos_authenticated',
                    'device_id' => $device->id,
                    'device_name' => $device->device_name,
                    'is_sandbox' => $device->is_sandbox,
                    'token_expires_at' => $device->token_expires_at?->toIso8601String(),
                    'device_bearer_token' => $sanctumToken,
                    'device_token' => $sanctumToken,
                    'user' => [
                        'id' => $user->id,
                        'full_name' => $user->full_name,
                        'staff_id' => $user->staff_id,
                        'roles' => $user->roleCodes(),
                        'is_tenant_admin' => $user->isTenantAdmin(),
                        'is_pure_cashier' => $user->isPureCashier(),
                        'branch_id' => $device->branch_id,
                    ],
                ],
            ];
        });
    }

    /**
     * @return array<string, mixed>
     */
    public function bootstrap(Tenant $tenant, User $actor, PosDevice $device): array
    {
        $actor->loadMissing('roles');
        $branch = Branch::query()->where('tenant_id', $tenant->id)->with('businessUnit')->findOrFail($device->branch_id);
        $brand = $this->brandResolver->resolve($tenant, $branch->businessUnit, $branch);

        $products = Product::query()
            ->where('tenant_id', $tenant->id)
            ->where('business_unit_id', $branch->business_unit_id)
            ->with([
                'category:id,name,slug,icon_key',
                'uoms',
                'branchStocks' => static fn ($q) => $q->where('branch_id', $branch->id),
            ])
            ->orderBy('name')
            ->limit(500)
            ->get();

        $usedCategoryIds = Product::query()
            ->where('tenant_id', $tenant->id)
            ->where('business_unit_id', $branch->business_unit_id)
            ->whereNotNull('category_id')
            ->distinct()
            ->pluck('category_id')
            ->all();

        $categories = $usedCategoryIds === []
            ? []
            : ProductCategory::query()
                ->where('tenant_id', $tenant->id)
                ->whereIn('id', $usedCategoryIds)
                ->orderBy('sort_order')
                ->orderBy('name')
                ->get()
                ->map(static fn (ProductCategory $c): array => [
                    'id' => $c->id,
                    'name' => $c->name,
                    'slug' => $c->slug,
                    'icon_key' => $c->icon_key,
                    'sort_order' => (int) $c->sort_order,
                ])
                ->values()
                ->all();

        $catalog = $products->map(static function (Product $p): array {
            $stock = $p->branchStocks->first();
            $sellPrice = $stock?->branch_sell_price_override !== null
                ? (float) $stock->branch_sell_price_override
                : (float) $p->default_sell_price;

            $rawTaxRate = (float) $p->tax_rate;
            $normalizedTaxRate = $rawTaxRate > 1.0 ? round($rawTaxRate / 100, 4) : $rawTaxRate;

            return [
                'id' => $p->id,
                'category_id' => $p->category_id,
                'category_name' => $p->category?->name,
                'category_icon_key' => $p->category?->icon_key,
                'sku' => $p->sku,
                'barcode' => $p->barcode,
                'name' => $p->name,
                'short_description' => $p->short_description,
                'image_data_url' => $p->image_data_url,
                'base_uom' => $p->base_uom,
                'sell_price' => $sellPrice,
                'tax_rate' => $normalizedTaxRate,
                'is_stock_tracked' => $p->is_stock_tracked,
                'on_hand_qty' => $stock ? (float) $stock->on_hand_qty : 0.0,
                'available_qty' => $stock ? round((float) $stock->on_hand_qty - (float) $stock->committed_qty, 4) : 0.0,
                'uoms' => $p->uoms->map(static fn ($u): array => [
                    'id' => $u->id,
                    'uom_name' => $u->uom_name,
                    'conversion_to_base' => (float) $u->conversion_to_base,
                    'barcode' => $u->barcode,
                    'sell_price' => $u->sell_price_override !== null
                        ? (float) $u->sell_price_override
                        : round($sellPrice * (float) $u->conversion_to_base, 2),
                ])->values()->all(),
            ];
        })->values()->all();

        $pinPack = $this->buildBranchPinVerifiers($tenant, $branch->id);
        $lease = $this->deviceAuth->issueQuotaLease($device, $branch);

        $activeShift = PosShift::query()
            ->where('tenant_id', $tenant->id)
            ->where('device_id', $device->id)
            ->where('status', 'OPEN')
            ->with('cashier:id,full_name,staff_id')
            ->latest('opened_at')
            ->first();

        $shiftOrders = $activeShift instanceof PosShift
            ? PosOrder::query()
                ->where('tenant_id', $tenant->id)
                ->where('pos_shift_id', $activeShift->id)
                ->with(['lines.product:id,sku,name', 'voidRecord'])
                ->orderByDesc('transaction_timestamp')
                ->limit(100)
                ->get()
                ->map(static function (PosOrder $o): array {
                    $snap = is_array($o->snapshot) ? $o->snapshot : [];
                    $rawType = strtoupper(trim((string) ($snap['order_type'] ?? 'DIRECT')));
                    $orderType = in_array($rawType, ['DIRECT', 'DINE_IN', 'TAKEAWAY', 'DELIVERY'], true) ? $rawType : 'DIRECT';
                    $orderLabel = isset($snap['order_label']) && is_string($snap['order_label']) && trim($snap['order_label']) !== ''
                        ? trim($snap['order_label'])
                        : null;

                    return [
                        'id' => $o->id,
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
                        'is_voided' => $o->voidRecord !== null,
                        'lines' => $o->lines->map(static fn ($l): array => [
                            'id' => $l->id,
                            'product_id' => $l->product_id,
                            'sku' => $l->product?->sku,
                            'product_name' => $l->product?->name,
                            'uom_name' => $l->uom_name,
                            'qty' => (float) $l->qty,
                            'unit_price_snapshot' => (float) $l->unit_price_snapshot,
                            'line_total' => (float) $l->line_total,
                            'note' => $l->note,
                        ])->values()->all(),
                    ];
                })->values()->all()
            : [];

        $crmEnabled = $this->quotaService->isAddonAllowed($tenant, 'CRM')
            && in_array('CRM', (array) ($branch->active_modules ?? []), true);

        return [
            'server_time_utc' => now()->toIso8601String(),
            'tenant' => [
                'id' => $tenant->id,
                'slug' => $tenant->slug,
                'legal_name' => $tenant->legal_name,
                'display_name' => $tenant->display_name,
                'logo_data_url' => $tenant->logo_data_url,
                'status' => $tenant->status,
                'subscription_tier' => $tenant->subscription_tier,
            ],
            'branch' => [
                'id' => $branch->id,
                'code' => $branch->code,
                'name' => $branch->name,
                'address' => $branch->address,
                'phone_number' => $branch->phone_number,
                'brand_name' => $brand['brand_name'],
                'logo_data_url' => $brand['logo_data_url'],
                'timezone' => $branch->timezone,
                'tax_scheme' => $branch->tax_scheme,
                'tax_rate' => $branch->tax_scheme === 'PB1' ? 0.10 : ($branch->tax_scheme === 'PPN' ? 0.11 : 0.0),
                'service_charge_rate' => (float) $branch->service_charge_rate,
                'is_tax_inclusive' => (bool) $branch->is_tax_inclusive,
                'offline_sales_limit_hours' => (int) ($branch->offline_sales_limit_hours ?? 72),
                'crm_enabled' => $crmEnabled,
            ],
            'device' => [
                'id' => $device->id,
                'device_name' => $device->device_name,
                'is_sandbox' => $device->is_sandbox,
                'status' => $device->status,
                'eoek_version' => $device->eoek_version,
                'eoek_last4' => $device->eoek_last4,
                'token_expires_at' => $device->token_expires_at?->toIso8601String(),
                'server_rsa_public_key' => $this->backupEnvelope->getServerPublicKeyPem(),
            ],
            'actor' => [
                'id' => $actor->id,
                'full_name' => $actor->full_name,
                'staff_id' => $actor->staff_id,
                'roles' => $actor->roleCodes(),
                'is_tenant_admin' => $actor->isTenantAdmin(),
                'is_pure_cashier' => $actor->isPureCashier(),
            ],
            'offline_quota_lease' => $lease,
            'verifiers_version' => $pinPack['verifiers_version'],
            'revoked_manager_ids' => $pinPack['revoked_manager_ids'],
            'manager_pin_verifiers' => $pinPack['manager_pin_verifiers'],
            'cashier_pin_verifiers' => $pinPack['cashier_pin_verifiers'],
            'categories' => $categories,
            'catalog' => $catalog,
            'active_shift' => $activeShift ? [
                'id' => $activeShift->id,
                'shift_number' => $activeShift->shift_number,
                'client_generated_uuid' => $activeShift->client_generated_uuid,
                'cashier_user_id' => $activeShift->cashier_user_id,
                'cashier_name' => $activeShift->cashier?->full_name,
                'is_cover_shift' => $activeShift->is_cover_shift,
                'cover_shift_reason' => $activeShift->cover_shift_reason,
                'cover_shift_expires_at' => $activeShift->cover_shift_expires_at?->toIso8601String(),
                'opening_cash_float' => (float) $activeShift->opening_cash_float,
                'status' => $activeShift->status,
                'opened_at' => $activeShift->opened_at?->toIso8601String(),
            ] : null,
            'shift_orders' => $shiftOrders,
        ];
    }

    /**
     * Updates device queue telemetry, extends token lifetime, detects clock drift, and returns
     * canonical local IndexedDB reconciliation arrays (`committed_client_uuids`, `resolved_client_uuids`, `quarantined_acknowledged_uuids`).
     *
     * @param  array<string, mixed>  $data
     * @return array{ok: true, body: array<string, mixed>}|array{ok: false, status: int, block: StructuredBlockPayload}
     */
    public function heartbeat(Tenant $tenant, User $actor, PosDevice $device, array $data): array
    {
        if (! empty($data['client_time_utc'])) {
            $clientTime = Carbon::parse((string) $data['client_time_utc']);
            $driftSeconds = abs(now()->diffInSeconds($clientTime, false));
            $manualCalibrated = (bool) ($data['manual_clock_calibrated'] ?? false);

            if ($driftSeconds > 900 && ! $manualCalibrated) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_BAD_REQUEST,
                    'block' => new StructuredBlockPayload(
                        ruleCode: SecurityErrorCode::DEVICE_CLOCK_TAMPERED,
                        responseCategory: 'BLOCK',
                        i18nKey: 'security.error.device_clock_tampered',
                        userMessage: 'POS terminal clock differs from server NTP time by more than 15 minutes. Synchronize device time or calibrate offline with Manager PIN + EOEK.',
                        nextStepActor: 'BRANCH_MANAGER',
                        auditMetadata: ['drift_seconds' => $driftSeconds, 'server_time_utc' => now()->toIso8601String()],
                    ),
                ];
            }
        }

        $pendingCount = (int) ($data['pending_queue_count'] ?? $device->pending_queue_count);
        $oldestTx = ! empty($data['oldest_unsynced_tx_at'])
            ? Carbon::parse((string) $data['oldest_unsynced_tx_at'])
            : ($pendingCount > 0 ? $device->oldest_unsynced_tx_at : null);

        $device->forceFill([
            'pending_queue_count' => $pendingCount,
            'oldest_unsynced_tx_at' => $oldestTx,
            'last_synced_at' => now(),
            'token_expires_at' => now()->addDays(PosDeviceAuthService::DEVICE_TOKEN_TTL_DAYS),
            'active_cashier_user_id' => $actor->id,
        ])->save();

        $candidateUuids = array_values(array_filter(
            (array) ($data['pending_client_uuids'] ?? []),
            static fn ($u): bool => is_string($u) && \Symfony\Component\Uid\Uuid::isValid($u),
        ));

        $reconcile = $this->reconcileClientUuids($tenant->id, $device->id, $candidateUuids);
        $pinPack = $this->buildBranchPinVerifiers($tenant, $device->branch_id);

        return [
            'ok' => true,
            'body' => [
                'status' => 'ok',
                'server_time_utc' => now()->toIso8601String(),
                'token_expires_at' => $device->token_expires_at?->toIso8601String(),
                'tenant_status' => $tenant->status,
                'verifiers_version' => $pinPack['verifiers_version'],
                'revoked_manager_ids' => $pinPack['revoked_manager_ids'],
                'committed_client_uuids' => $reconcile['committed_client_uuids'],
                'resolved_client_uuids' => $reconcile['resolved_client_uuids'],
                'quarantined_acknowledged_uuids' => $reconcile['quarantined_acknowledged_uuids'],
            ],
        ];
    }

    /**
     * @param  list<string>  $candidateUuids
     * @return array{committed_client_uuids: list<string>, resolved_client_uuids: list<string>, quarantined_acknowledged_uuids: list<string>}
     */
    public function reconcileClientUuids(string $tenantId, string $deviceId, array $candidateUuids = []): array
    {
        $committed = PosOrder::query()
            ->where('tenant_id', $tenantId)
            ->where('device_id', $deviceId)
            ->when($candidateUuids !== [], static fn ($q) => $q->whereIn('client_generated_uuid', $candidateUuids))
            ->orderByDesc('created_at')
            ->limit(250)
            ->pluck('client_generated_uuid')
            ->all();

        $resolved = PosSyncFailedItem::query()
            ->where('tenant_id', $tenantId)
            ->whereIn('item_status', ['RESOLVED_COMMITTED', 'DISCARDED_SUSPENSE'])
            ->when($candidateUuids !== [], static fn ($q) => $q->whereIn('client_generated_uuid', $candidateUuids))
            ->limit(250)
            ->pluck('client_generated_uuid')
            ->all();

        // Also include batches fully marked RESOLVED or COMMITTED
        $inboxResolved = PosSyncInbox::query()
            ->where('tenant_id', $tenantId)
            ->where('device_id', $deviceId)
            ->whereIn('status', ['COMMITTED', 'RESOLVED'])
            ->orderByDesc('created_at')
            ->limit(50)
            ->get(['audit_metadata']);

        foreach ($inboxResolved as $ib) {
            $meta = is_array($ib->audit_metadata) ? $ib->audit_metadata : [];
            $resolved = array_merge($resolved, (array) ($meta['resolved_client_uuids'] ?? []));
        }

        $quarantined = DB::table('pos_quarantined_items')
            ->where('tenant_id', $tenantId)
            ->where('device_id', $deviceId)
            ->when($candidateUuids !== [], static fn ($q) => $q->whereIn('client_generated_uuid', $candidateUuids))
            ->limit(250)
            ->pluck('client_generated_uuid')
            ->all();

        return [
            'committed_client_uuids' => array_values(array_unique($committed)),
            'resolved_client_uuids' => array_values(array_unique($resolved)),
            'quarantined_acknowledged_uuids' => array_values(array_unique($quarantined)),
        ];
    }

    /**
     * @return array{
     *   verifiers_version: int,
     *   revoked_manager_ids: list<string>,
     *   manager_pin_verifiers: list<array<string, mixed>>,
     *   cashier_pin_verifiers: list<array<string, mixed>>
     * }
     */
    private function buildBranchPinVerifiers(Tenant $tenant, string $branchId): array
    {
        $users = User::query()
            ->where('tenant_id', $tenant->id)
            ->where('status', 'ACTIVE')
            ->where(static function ($q) use ($branchId): void {
                $q->where('branch_id', $branchId)
                    ->orWhere('acting_as_bm_branch_id', $branchId);
            })
            ->with('roles')
            ->get();

        $managers = [];
        $cashiers = [];
        $revokedIds = [];
        $maxVersion = 1;

        foreach ($users as $u) {
            $version = (int) $u->pin_verifiers_version;
            if ($version > $maxVersion) {
                $maxVersion = $version;
            }
            if ($u->pos_pin_rotated_at !== null && $version > 1) {
                $revokedIds[] = $u->id;
            }
            if (empty($u->pos_pin_pbkdf2_hash) || empty($u->pos_pin_pbkdf2_salt)) {
                continue;
            }

            $entry = [
                'user_id' => $u->id,
                'full_name' => $u->full_name,
                'staff_id' => $u->staff_id,
                'pin_verifiers_version' => $version,
                'salt' => $u->pos_pin_pbkdf2_salt,
                'iterations' => (int) ($u->pos_pin_pbkdf2_iterations ?: 600000),
                'verifier_hash' => $u->pos_pin_pbkdf2_hash,
                'rotated_at' => $u->pos_pin_rotated_at?->toIso8601String(),
            ];

            if ($u->hasRole('BRANCH_MANAGER') || $u->acting_as_bm_branch_id === $branchId) {
                $managers[] = $entry;
            }
            if ($u->hasRole('CASHIER') || $u->hasRole('BRANCH_MANAGER')) {
                $cashiers[] = $entry;
            }
        }

        return [
            'verifiers_version' => $maxVersion,
            'revoked_manager_ids' => array_values(array_unique($revokedIds)),
            'manager_pin_verifiers' => $managers,
            'cashier_pin_verifiers' => $cashiers,
        ];
    }
}
