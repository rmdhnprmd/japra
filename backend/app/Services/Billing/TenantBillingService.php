<?php

declare(strict_types=1);

namespace App\Services\Billing;

use App\Contracts\Payment\PaymentGatewayInterface;
use App\DTO\Payment\CreateInvoiceDTO;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use App\Services\Workspace\WorkspaceQuotaService;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Self-Service Tenant SaaS Billing, Usage Metering & Xendit Checkout Service (L2-PLAT-03 / L2-WKS-02 / L2-PUB-02).
 * All queries run under TenantScope FORCE RLS using app_runtime.
 */
final class TenantBillingService
{
    public const ANNUAL_DISCOUNT_PCT = 15;

    public const PPN_RATE = 0.11;

    public function __construct(
        private readonly WorkspaceQuotaService $quotaService,
        private readonly PaymentGatewayInterface $paymentGateway,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return array<string, mixed>
     */
    public function overview(Tenant $tenant): array
    {
        $quotas = $this->quotaService->summaryForTenant($tenant);
        $activeUsers = DB::table('users')
            ->where('tenant_id', $tenant->id)
            ->where('status', 'ACTIVE')
            ->count();
        $activePosDevices = DB::table('pos_devices')
            ->where('tenant_id', $tenant->id)
            ->where('status', 'ACTIVE')
            ->where('is_sandbox', false)
            ->count();

        $storageUsedBytes = $this->computeStorageUsageBytes($tenant);
        $storageLimitMb = $this->storageLimitMbForTier($tenant->subscription_tier);

        $activeBranches = (int) ($quotas['active_branches'] ?? 0);
        $maxPosPerBranch = $quotas['max_pos_devices_per_branch'] ?? null;
        $posEffectiveLimit = $maxPosPerBranch !== null
            ? (int) $maxPosPerBranch * max(1, $activeBranches)
            : null;

        $trialDaysLeft = null;
        if ($tenant->status === 'TRIAL' && $tenant->trial_ends_at !== null) {
            $trialDaysLeft = max(0, (int) now()->diffInDays($tenant->trial_ends_at, false));
        }

        $plans = $this->listAvailablePlans();
        $invoices = $this->listInvoices($tenant);
        $moduleEntitlements = $this->listModuleEntitlements($tenant);

        return [
            'subscription' => [
                'tier' => strtoupper((string) $tenant->subscription_tier),
                'status' => strtoupper((string) $tenant->status),
                'billing_cycle' => strtoupper((string) ($tenant->billing_cycle ?: 'MONTHLY')),
                'selected_plan_intent' => $tenant->selected_plan_intent,
                'trial_ends_at' => $tenant->trial_ends_at?->toIso8601String(),
                'trial_days_left' => $trialDaysLeft,
                'subscription_started_at' => $tenant->subscription_started_at?->toIso8601String(),
                'current_period_start' => $tenant->current_period_start?->toIso8601String(),
                'current_period_end' => $tenant->current_period_end?->toIso8601String(),
                'grace_period_started_at' => $tenant->grace_period_started_at?->toIso8601String(),
                'dunning_level' => (int) ($tenant->dunning_level ?? 0),
                'last_dunning_at' => $tenant->last_dunning_at?->toIso8601String(),
                'has_ever_paid' => (bool) ($tenant->has_ever_paid ?? false),
                'suspended_at' => $tenant->suspended_at?->toIso8601String(),
                'hard_suspended_at' => $tenant->hard_suspended_at?->toIso8601String(),
                'purge_scheduled_at' => $tenant->purge_scheduled_at?->toIso8601String(),
            ],
            'usage' => [
                'business_units' => [
                    'used' => (int) ($quotas['active_business_units'] ?? 0),
                    'limit' => $quotas['max_business_units'] ?? null,
                ],
                'branches' => [
                    'used' => $activeBranches,
                    'limit' => $quotas['max_branches'] ?? null,
                ],
                'users' => [
                    'used' => $activeUsers,
                    'limit' => null,
                ],
                'pos_devices' => [
                    'used' => $activePosDevices,
                    'limit_per_branch' => $maxPosPerBranch,
                    'effective_limit' => $posEffectiveLimit,
                ],
                'storage' => [
                    'used_bytes' => $storageUsedBytes,
                    'used_mb' => round($storageUsedBytes / (1024 * 1024), 2),
                    'limit_mb' => $storageLimitMb,
                ],
            ],
            'quotas' => $quotas,
            'module_entitlements' => $moduleEntitlements,
            'plans' => $plans,
            'invoices' => $invoices,
            'pricing_rules' => [
                'annual_discount_pct' => self::ANNUAL_DISCOUNT_PCT,
                'ppn_rate' => self::PPN_RATE,
                'currency' => 'IDR',
            ],
        ];
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function listInvoices(Tenant $tenant): array
    {
        return DB::table('platform_subscription_invoices')
            ->where('tenant_id', $tenant->id)
            ->orderByDesc('created_at')
            ->limit(50)
            ->get()
            ->map(static function (object $row): array {
                $addons = is_string($row->addon_modules ?? null)
                    ? json_decode($row->addon_modules, true)
                    : ($row->addon_modules ?? []);

                return [
                    'id' => (string) $row->id,
                    'plan_code' => (string) $row->plan_code,
                    'billing_cycle' => (string) ($row->billing_cycle ?? 'MONTHLY'),
                    'branch_count' => (int) ($row->branch_count ?? 1),
                    'addon_modules' => is_array($addons) ? $addons : [],
                    'invoice_number' => (string) $row->invoice_number,
                    'billing_period_start' => (string) $row->billing_period_start,
                    'billing_period_end' => (string) $row->billing_period_end,
                    'subtotal_amount' => (float) $row->subtotal_amount,
                    'tax_ppn_amount' => (float) $row->tax_ppn_amount,
                    'total_amount' => (float) $row->total_amount,
                    'efaktur_serial' => $row->efaktur_serial !== null ? (string) $row->efaktur_serial : null,
                    'status' => (string) $row->status,
                    'due_date' => (string) $row->due_date,
                    'paid_at' => $row->paid_at !== null ? (string) $row->paid_at : null,
                    'xendit_invoice_id' => $row->xendit_invoice_id !== null ? (string) $row->xendit_invoice_id : null,
                    'xendit_external_id' => $row->xendit_external_id !== null ? (string) $row->xendit_external_id : null,
                    'xendit_invoice_url' => $row->xendit_invoice_url !== null ? (string) $row->xendit_invoice_url : null,
                    'xendit_expires_at' => $row->xendit_expires_at !== null ? (string) $row->xendit_expires_at : null,
                    'payment_channel' => $row->payment_channel !== null ? (string) $row->payment_channel : null,
                    'dunning_count' => (int) ($row->dunning_count ?? 0),
                    'notes' => $row->notes !== null ? (string) $row->notes : null,
                    'created_at' => (string) $row->created_at,
                ];
            })
            ->all();
    }

    /**
     * @param  array{plan_code: string, billing_cycle: string, branch_count?: int|null}  $input
     * @return array{ok: bool, http_status: int, body: array<string, mixed>}
     */
    public function initiateCheckout(Tenant $tenant, User $actor, array $input, ?string $ipAddress): array
    {
        $planCode = strtoupper(trim($input['plan_code']));
        $billingCycle = strtoupper(trim($input['billing_cycle']));

        if (in_array($planCode, ['ENTERPRISE', 'CUSTOM'], true)) {
            return [
                'ok' => false,
                'http_status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'body' => [
                    'error' => 'CONTACT_SALES_REQUIRED',
                    'message' => 'Enterprise and Custom plans require custom contracting. Submit a demo request to activate.',
                ],
            ];
        }

        if (! in_array($planCode, ['BASIC', 'BUSINESS'], true)) {
            return [
                'ok' => false,
                'http_status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'body' => [
                    'error' => 'INVALID_PLAN_CODE',
                    'message' => 'Selected plan is not available for self-service checkout.',
                ],
            ];
        }

        $plan = DB::table('plans')
            ->where('code', $planCode)
            ->where('is_active', true)
            ->first();

        if ($plan === null) {
            return [
                'ok' => false,
                'http_status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'body' => [
                    'error' => 'PLAN_NOT_FOUND',
                    'message' => 'The requested subscription plan is currently unavailable.',
                ],
            ];
        }

        $activeBranches = DB::table('branches')
            ->where('tenant_id', $tenant->id)
            ->where('status', 'ACTIVE')
            ->count();

        $minimumBranches = max(1, $activeBranches);
        $branchCount = isset($input['branch_count']) && $input['branch_count'] !== null
            ? (int) $input['branch_count']
            : $minimumBranches;

        if ($branchCount < $minimumBranches) {
            return [
                'ok' => false,
                'http_status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'body' => [
                    'error' => 'BRANCH_COUNT_BELOW_ACTIVE',
                    'message' => "Branch count ({$branchCount}) cannot be lower than your active branches ({$activeBranches}).",
                ],
            ];
        }

        if ($plan->max_branches !== null && $branchCount > (int) $plan->max_branches) {
            return [
                'ok' => false,
                'http_status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'body' => [
                    'error' => 'PLAN_BRANCH_LIMIT_EXCEEDED',
                    'message' => "{$plan->name} supports up to {$plan->max_branches} branches. Please choose a higher tier.",
                ],
            ];
        }

        $monthlyPrice = (float) $plan->monthly_price_per_branch;
        $now = now();
        $periodStart = Carbon::today();

        if ($billingCycle === 'ANNUAL') {
            $subtotal = round($monthlyPrice * $branchCount * 12 * ((100 - self::ANNUAL_DISCOUNT_PCT) / 100), 4);
            $periodEnd = $periodStart->copy()->addYear()->subDay();
        } else {
            $billingCycle = 'MONTHLY';
            $subtotal = round($monthlyPrice * $branchCount, 4);
            $periodEnd = $periodStart->copy()->addMonth()->subDay();
        }

        $taxPpn = round($subtotal * self::PPN_RATE, 4);
        $totalAmount = round($subtotal + $taxPpn, 4);

        $invoiceId = Uuid::v7()->toRfc4122();
        $externalId = "saas-sub-{$invoiceId}";
        $invoiceNumber = 'JPR-SUB-'.$now->format('Ym').'-'.strtoupper(substr(str_replace('-', '', $invoiceId), -6));
        $dueDate = $periodStart->copy()->addDays(3)->toDateString();

        $includedModules = is_string($plan->included_modules)
            ? (json_decode($plan->included_modules, true) ?: [])
            : (is_array($plan->included_modules) ? $plan->included_modules : []);

        DB::table('platform_subscription_invoices')->insert([
            'id' => $invoiceId,
            'tenant_id' => $tenant->id,
            'plan_code' => $planCode,
            'billing_cycle' => $billingCycle,
            'branch_count' => $branchCount,
            'addon_modules' => json_encode(array_values($includedModules), JSON_THROW_ON_ERROR),
            'invoice_number' => $invoiceNumber,
            'billing_period_start' => $periodStart->toDateString(),
            'billing_period_end' => $periodEnd->toDateString(),
            'subtotal_amount' => number_format($subtotal, 4, '.', ''),
            'tax_ppn_amount' => number_format($taxPpn, 4, '.', ''),
            'total_amount' => number_format($totalAmount, 4, '.', ''),
            'status' => 'ISSUED',
            'due_date' => $dueDate,
            'xendit_external_id' => $externalId,
            'initiated_by_user_id' => $actor->id,
            'notes' => "Self-serve {$billingCycle} checkout ({$branchCount} branch)",
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        $erpBaseUrl = rtrim((string) config('japra.erp_app_url', 'https://app.japra.com'), '/');
        $gatewayResult = $this->paymentGateway->createInvoice(
            new CreateInvoiceDTO(
                externalId: $externalId,
                amount: $totalAmount,
                payerEmail: $actor->email ?: "billing+{$tenant->slug}@japra.com",
                description: "JapraERP {$plan->name} ({$billingCycle} · {$branchCount} branch)",
                invoiceDurationSeconds: 86400,
                successRedirectUrl: "{$erpBaseUrl}/workspace/billing?checkout_status=success&invoice={$invoiceId}",
                failureRedirectUrl: "{$erpBaseUrl}/workspace/billing?checkout_status=failed&invoice={$invoiceId}",
            ),
        );

        DB::table('platform_subscription_invoices')
            ->where('id', $invoiceId)
            ->update([
                'xendit_invoice_id' => $gatewayResult->providerId,
                'xendit_invoice_url' => $gatewayResult->invoiceUrl,
                'xendit_expires_at' => $gatewayResult->expiresAt,
                'updated_at' => now(),
            ]);

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $actor->branch_id,
            actorId: $actor->id,
            eventType: 'SUBSCRIPTION_CHECKOUT_INITIATED',
            targetType: 'platform_subscription_invoice',
            targetId: $invoiceId,
            auditMetadata: [
                'plan_code' => $planCode,
                'billing_cycle' => $billingCycle,
                'branch_count' => $branchCount,
                'total_amount' => $totalAmount,
                'xendit_external_id' => $externalId,
            ],
            ipAddress: $ipAddress,
        );

        $this->auditLogger->logPlatformEvent(
            platformUserId: null,
            action: 'PLATFORM_SUBSCRIPTION_CHECKOUT_INITIATED',
            targetTenantId: $tenant->id,
            targetType: 'platform_subscription_invoice',
            targetId: $invoiceId,
            auditMetadata: [
                'plan_code' => $planCode,
                'billing_cycle' => $billingCycle,
                'branch_count' => $branchCount,
                'total_amount' => $totalAmount,
            ],
            ipAddress: $ipAddress,
        );

        return [
            'ok' => true,
            'http_status' => Response::HTTP_CREATED,
            'body' => [
                'status' => 'checkout_created',
                'checkout_url' => $gatewayResult->invoiceUrl,
                'invoice' => [
                    'id' => $invoiceId,
                    'invoice_number' => $invoiceNumber,
                    'plan_code' => $planCode,
                    'billing_cycle' => $billingCycle,
                    'branch_count' => $branchCount,
                    'billing_period_start' => $periodStart->toDateString(),
                    'billing_period_end' => $periodEnd->toDateString(),
                    'subtotal_amount' => $subtotal,
                    'tax_ppn_amount' => $taxPpn,
                    'total_amount' => $totalAmount,
                    'status' => 'ISSUED',
                    'due_date' => $dueDate,
                    'xendit_invoice_id' => $gatewayResult->providerId,
                    'xendit_external_id' => $externalId,
                    'xendit_invoice_url' => $gatewayResult->invoiceUrl,
                    'xendit_expires_at' => $gatewayResult->expiresAt,
                ],
            ],
        ];
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function listAvailablePlans(): array
    {
        return DB::table('plans')
            ->where('is_active', true)
            ->orderBy('monthly_price_per_branch')
            ->get()
            ->map(static function (object $row): array {
                $modules = is_string($row->included_modules)
                    ? json_decode($row->included_modules, true)
                    : $row->included_modules;
                $code = strtoupper((string) $row->code);
                $monthly = (float) $row->monthly_price_per_branch;

                return [
                    'id' => (string) $row->id,
                    'code' => $code,
                    'name' => (string) $row->name,
                    'monthly_price_per_branch' => $monthly,
                    'annual_effective_monthly_per_branch' => round($monthly * ((100 - self::ANNUAL_DISCOUNT_PCT) / 100), 2),
                    'max_branches' => $row->max_branches !== null ? (int) $row->max_branches : null,
                    'max_business_units' => $row->max_business_units !== null ? (int) $row->max_business_units : null,
                    'max_pos_devices_per_branch' => $row->max_pos_devices_per_branch !== null ? (int) $row->max_pos_devices_per_branch : null,
                    'included_modules' => is_array($modules) ? $modules : [],
                    'self_serve_checkout_enabled' => in_array($code, ['BASIC', 'BUSINESS'], true),
                ];
            })
            ->all();
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function listModuleEntitlements(Tenant $tenant): array
    {
        return DB::table('tenant_module_entitlements')
            ->where('tenant_id', $tenant->id)
            ->orderBy('module_code')
            ->get(['module_code', 'is_enabled', 'source', 'expires_at'])
            ->map(static fn (object $row): array => [
                'module_code' => (string) $row->module_code,
                'is_enabled' => (bool) $row->is_enabled,
                'source' => (string) $row->source,
                'expires_at' => $row->expires_at !== null ? (string) $row->expires_at : null,
            ])
            ->all();
    }

    private function computeStorageUsageBytes(Tenant $tenant): int
    {
        $tenantLogoBytes = strlen((string) ($tenant->logo_data_url ?? ''));
        $buLogoBytes = (int) (DB::table('business_units')
            ->where('tenant_id', $tenant->id)
            ->selectRaw('COALESCE(SUM(LENGTH(logo_data_url)), 0) AS bytes')
            ->value('bytes') ?? 0);
        $userAssetsBytes = (int) (DB::table('users')
            ->where('tenant_id', $tenant->id)
            ->selectRaw('COALESCE(SUM(LENGTH(COALESCE(avatar_data_url, \'\')) + LENGTH(COALESCE(signature_data_url, \'\'))), 0) AS bytes')
            ->value('bytes') ?? 0);

        $docCount = DB::table('sales_invoices')->where('tenant_id', $tenant->id)->count()
            + DB::table('purchase_orders')->where('tenant_id', $tenant->id)->count()
            + DB::table('journal_entries')->where('tenant_id', $tenant->id)->count()
            + DB::table('pos_orders')->where('tenant_id', $tenant->id)->count();

        return $tenantLogoBytes + $buLogoBytes + $userAssetsBytes + ($docCount * 4096);
    }

    private function storageLimitMbForTier(string $tier): int
    {
        return match (strtoupper($tier)) {
            'TRIAL' => 500,
            'BASIC' => 2048,
            'BUSINESS' => 10240,
            'ENTERPRISE', 'CUSTOM' => 51200,
            default => 1024,
        };
    }
}
