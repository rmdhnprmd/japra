<?php

declare(strict_types=1);

namespace App\Services\Pos;

use App\Actions\Crm\ManageVoucherAction;
use App\Actions\Pos\ManagePosPaymentChannelAction;
use App\Models\Branch;
use App\Models\PosDevice;
use App\Models\PosShift;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Workspace\BrandIdentityResolver;
use App\Services\Workspace\WorkspaceQuotaService;

/**
 * Assembles the POS terminal bootstrap payload (`GET /api/pos/bootstrap`).
 */
final class PosTerminalBootstrapService
{
    public function __construct(
        private readonly PosDeviceAuthService $deviceAuth,
        private readonly PosBackupEnvelopeService $backupEnvelope,
        private readonly WorkspaceQuotaService $quotaService,
        private readonly BrandIdentityResolver $brandResolver,
        private readonly PosPinVerifierPackBuilder $pinPackBuilder,
        private readonly PosBootstrapCatalogBuilder $catalogBuilder,
        private readonly ManagePosPaymentChannelAction $channelAction,
        private readonly ManageVoucherAction $voucherAction,
    ) {}

    /**
     * @return array<string, mixed>
     */
    public function bootstrap(Tenant $tenant, User $actor, PosDevice $device): array
    {
        $actor->loadMissing('roles');
        $branch = Branch::query()->where('tenant_id', $tenant->id)->with('businessUnit')->findOrFail($device->branch_id);
        $brand = $this->brandResolver->resolve($tenant, $branch->businessUnit, $branch);

        $catalogPack = $this->catalogBuilder->buildCategoriesAndCatalog($tenant, $branch);
        $pinPack = $this->pinPackBuilder->buildBranchPinVerifiers($tenant, $branch->id);
        $lease = $this->deviceAuth->issueQuotaLease($device, $branch);

        $activeShift = PosShift::query()
            ->where('tenant_id', $tenant->id)
            ->where('device_id', $device->id)
            ->where('status', 'OPEN')
            ->with('cashier:id,full_name,staff_id')
            ->latest('opened_at')
            ->first();

        $shiftOrders = $this->catalogBuilder->buildActiveShiftOrders($tenant, $activeShift);

        $crmEnabled = $this->quotaService->isAddonAllowed($tenant, 'CRM')
            && in_array('CRM', (array) ($branch->active_modules ?? []), true);
        $paymentChannels = $this->channelAction->listForBootstrap($tenant, $branch);
        $crmVouchers = $crmEnabled ? $this->voucherAction->list($tenant, activeOnly: true) : [];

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
            'categories' => $catalogPack['categories'],
            'catalog' => $catalogPack['catalog'],
            'payment_channels' => $paymentChannels,
            'crm_vouchers' => $crmVouchers,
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
}
