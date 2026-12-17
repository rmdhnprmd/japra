<?php

declare(strict_types=1);

namespace App\Services\Payment;

use App\Services\Notifications\NotificationDispatcher;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;

/**
 * Reconciles Xendit Invoice callbacks for SaaS subscription checkouts (`platform_subscription_invoices`).
 * Automatically activates subscription tier, billing period, status=ACTIVE, and module entitlements.
 */
final class XenditSubscriptionWebhookReconciler
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
        private readonly NotificationDispatcher $notifications,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     */
    public function tryReconcile(
        string $tenantId,
        ?string $externalId,
        ?string $providerTxId,
        array $data,
    ): bool {
        if ($externalId === null && $providerTxId === null) {
            return false;
        }

        $result = DB::connection('pgsql_super_admin')->transaction(static function () use (
            $tenantId,
            $externalId,
            $providerTxId,
            $data,
        ): array {
            $invoice = DB::connection('pgsql_super_admin')
                ->table('platform_subscription_invoices')
                ->where('tenant_id', $tenantId)
                ->where(static function ($q) use ($externalId, $providerTxId): void {
                    if ($externalId !== null) {
                        $q->orWhere('xendit_external_id', $externalId);
                    }
                    if ($providerTxId !== null) {
                        $q->orWhere('xendit_invoice_id', $providerTxId);
                    }
                })
                ->lockForUpdate()
                ->first();

            if ($invoice === null) {
                return ['matched' => false];
            }

            $incomingStatus = strtoupper((string) ($data['status'] ?? ''));

            if (in_array($incomingStatus, ['EXPIRED', 'FAILED'], true)) {
                if ($invoice->status === 'ISSUED') {
                    DB::connection('pgsql_super_admin')
                        ->table('platform_subscription_invoices')
                        ->where('id', $invoice->id)
                        ->update([
                            'status' => 'OVERDUE',
                            'updated_at' => now(),
                        ]);
                }

                return [
                    'matched' => true,
                    'activated' => false,
                    'invoice_id' => (string) $invoice->id,
                    'invoice_number' => (string) $invoice->invoice_number,
                    'status' => 'OVERDUE',
                ];
            }

            if (! in_array($incomingStatus, ['PAID', 'SETTLED', 'COMPLETED', 'SUCCEEDED'], true)) {
                return ['matched' => true, 'activated' => false, 'invoice_id' => (string) $invoice->id];
            }

            if ($invoice->status === 'PAID') {
                return ['matched' => true, 'activated' => false, 'already_paid' => true, 'invoice_id' => (string) $invoice->id];
            }

            $now = now();
            $channel = (string) ($data['payment_channel'] ?? $data['payment_method'] ?? 'XENDIT_INVOICE');
            $planCode = strtoupper((string) $invoice->plan_code);
            $billingCycle = strtoupper((string) ($invoice->billing_cycle ?? 'MONTHLY'));

            DB::connection('pgsql_super_admin')
                ->table('platform_subscription_invoices')
                ->where('id', $invoice->id)
                ->update([
                    'status' => 'PAID',
                    'paid_at' => $now,
                    'payment_channel' => $channel,
                    'xendit_invoice_id' => $providerTxId ?? $invoice->xendit_invoice_id,
                    'updated_at' => $now,
                ]);

            $tenantRow = DB::connection('pgsql_super_admin')
                ->table('tenants')
                ->where('id', $tenantId)
                ->lockForUpdate()
                ->first(['id', 'subscription_started_at']);

            DB::connection('pgsql_super_admin')
                ->table('tenants')
                ->where('id', $tenantId)
                ->update([
                    'subscription_tier' => $planCode,
                    'status' => 'ACTIVE',
                    'billing_cycle' => $billingCycle,
                    'has_ever_paid' => true,
                    'subscription_started_at' => $tenantRow?->subscription_started_at ?? $now,
                    'current_period_start' => $invoice->billing_period_start,
                    'current_period_end' => $invoice->billing_period_end,
                    'suspended_at' => null,
                    'hard_suspended_at' => null,
                    'grace_period_started_at' => null,
                    'purge_scheduled_at' => null,
                    'dunning_level' => 0,
                    'updated_at' => $now,
                ]);

            // Sync tenant_module_entitlements from plan included_modules (restricted to registered platform_modules FK)
            $plan = DB::connection('pgsql_super_admin')
                ->table('plans')
                ->where('code', $planCode)
                ->first(['included_modules']);

            $rawIncluded = [];
            if ($plan !== null) {
                $decoded = is_string($plan->included_modules)
                    ? json_decode($plan->included_modules, true)
                    : $plan->included_modules;
                if (is_array($decoded)) {
                    $rawIncluded = array_values(array_unique(array_map('strtoupper', array_map('strval', $decoded))));
                }
            }

            $catalogCodes = $rawIncluded === []
                ? []
                : DB::connection('pgsql_super_admin')
                    ->table('platform_modules')
                    ->whereIn('code', $rawIncluded)
                    ->pluck('code')
                    ->map(static fn (mixed $c): string => strtoupper((string) $c))
                    ->all();

            DB::connection('pgsql_super_admin')
                ->table('tenant_module_entitlements')
                ->where('tenant_id', $tenantId)
                ->where('source', 'PLAN_INCLUDED')
                ->when($catalogCodes !== [], static fn ($q) => $q->whereNotIn('module_code', $catalogCodes))
                ->update([
                    'is_enabled' => false,
                    'updated_at' => $now,
                ]);

            foreach ($catalogCodes as $moduleCode) {
                $existingEnt = DB::connection('pgsql_super_admin')
                    ->table('tenant_module_entitlements')
                    ->where('tenant_id', $tenantId)
                    ->where('module_code', $moduleCode)
                    ->first(['id', 'source']);

                if ($existingEnt !== null) {
                    if ($existingEnt->source === 'PLAN_INCLUDED') {
                        DB::connection('pgsql_super_admin')
                            ->table('tenant_module_entitlements')
                            ->where('id', $existingEnt->id)
                            ->update([
                                'is_enabled' => true,
                                'expires_at' => $invoice->billing_period_end,
                                'updated_at' => $now,
                            ]);
                    }
                } else {
                    DB::connection('pgsql_super_admin')
                        ->table('tenant_module_entitlements')
                        ->insert([
                            'id' => Uuid::v7()->toRfc4122(),
                            'tenant_id' => $tenantId,
                            'module_code' => $moduleCode,
                            'is_enabled' => true,
                            'source' => 'PLAN_INCLUDED',
                            'expires_at' => $invoice->billing_period_end,
                            'is_sample_data' => false,
                            'created_at' => $now,
                            'updated_at' => $now,
                        ]);
                }
            }

            return [
                'matched' => true,
                'activated' => true,
                'invoice_id' => (string) $invoice->id,
                'invoice_number' => (string) $invoice->invoice_number,
                'plan_code' => $planCode,
                'billing_cycle' => $billingCycle,
                'period_end' => (string) $invoice->billing_period_end,
                'synced_modules' => $catalogCodes,
            ];
        });

        if (! ($result['matched'] ?? false)) {
            return false;
        }

        if ($result['activated'] ?? false) {
            $this->auditLogger->logTenantEvent(
                tenantId: $tenantId,
                branchId: null,
                actorId: null,
                eventType: 'SUBSCRIPTION_ACTIVATED_VIA_XENDIT',
                targetType: 'platform_subscription_invoice',
                targetId: (string) $result['invoice_id'],
                auditMetadata: [
                    'invoice_number' => $result['invoice_number'],
                    'plan_code' => $result['plan_code'],
                    'billing_cycle' => $result['billing_cycle'],
                    'period_end' => $result['period_end'],
                    'synced_modules' => $result['synced_modules'],
                ],
            );

            $this->auditLogger->logPlatformEvent(
                platformUserId: null,
                action: 'PLATFORM_SUBSCRIPTION_PAID_WEBHOOK',
                targetTenantId: $tenantId,
                targetType: 'platform_subscription_invoice',
                targetId: (string) $result['invoice_id'],
                auditMetadata: [
                    'invoice_number' => $result['invoice_number'],
                    'plan_code' => $result['plan_code'],
                    'billing_cycle' => $result['billing_cycle'],
                ],
            );

            $this->notifications->notifyRoles(
                tenantId: $tenantId,
                roleCodes: ['TENANT_ADMIN', 'CO_ADMIN'],
                payload: [
                    'category' => 'SYSTEM',
                    'severity' => 'SUCCESS',
                    'title' => "Paket {$result['plan_code']} Aktif",
                    'body' => "Pembayaran invoice {$result['invoice_number']} via Xendit berhasil. Workspace aktif hingga {$result['period_end']}.",
                    'action_url' => '/workspace/billing',
                    'target_type' => 'platform_subscription_invoice',
                    'target_id' => (string) $result['invoice_id'],
                ],
            );
        }

        return true;
    }
}
