<?php

declare(strict_types=1);

namespace App\Actions\Platform;

use App\Models\PlatformUser;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;

/**
 * SaaS Subscriptions, Invoices (with PPN 11% & e-Faktur serial), and Purge Monitor (PRD 15 §3 Menu 3).
 */
final class ManagePlatformSubscriptionsAction
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return array{invoices: list<array<string, mixed>>, purge_monitor: list<array<string, mixed>>}
     */
    public function listInvoicesAndPurgeMonitor(?string $status = null): array
    {
        $conn = DB::connection('pgsql_super_admin');

        $invoiceQuery = $conn->table('platform_subscription_invoices as i')
            ->join('tenants as t', 't.id', '=', 'i.tenant_id')
            ->select(['i.*', 't.legal_name as tenant_legal_name', 't.slug as tenant_slug'])
            ->orderByDesc('i.created_at');

        if ($status !== null && $status !== '') {
            $invoiceQuery->where('i.status', strtoupper($status));
        }

        $invoices = $invoiceQuery->limit(100)->get()->map(static fn (object $row): array => [
            'id' => (string) $row->id,
            'tenant_id' => (string) $row->tenant_id,
            'tenant_legal_name' => (string) $row->tenant_legal_name,
            'tenant_slug' => (string) $row->tenant_slug,
            'plan_code' => (string) $row->plan_code,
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
            'notes' => $row->notes !== null ? (string) $row->notes : null,
        ])->all();

        $purgeMonitor = $conn->table('tenants')
            ->whereIn('status', ['GRACE_PERIOD', 'SUSPENDED_READ_ONLY', 'HARD_SUSPENDED', 'ARCHIVED'])
            ->orderBy('purge_scheduled_at')
            ->limit(50)
            ->get([
                'id',
                'legal_name',
                'slug',
                'subscription_tier',
                'status',
                'suspended_at',
                'hard_suspended_at',
                'purge_scheduled_at',
                'cold_storage_archive_ref',
            ])
            ->map(static fn (object $t): array => [
                'tenant_id' => (string) $t->id,
                'legal_name' => (string) $t->legal_name,
                'slug' => (string) $t->slug,
                'subscription_tier' => (string) $t->subscription_tier,
                'status' => (string) $t->status,
                'suspended_at' => $t->suspended_at !== null ? (string) $t->suspended_at : null,
                'hard_suspended_at' => $t->hard_suspended_at !== null ? (string) $t->hard_suspended_at : null,
                'purge_scheduled_at' => $t->purge_scheduled_at !== null ? (string) $t->purge_scheduled_at : null,
                'cold_storage_archive_ref' => $t->cold_storage_archive_ref !== null ? (string) $t->cold_storage_archive_ref : null,
            ])
            ->all();

        return [
            'invoices' => $invoices,
            'purge_monitor' => $purgeMonitor,
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function createInvoice(PlatformUser $actor, array $data, ?string $ipAddress): array
    {
        $id = Uuid::v7()->toRfc4122();
        $subtotal = round((float) $data['subtotal_amount'], 4);
        $taxPpn = array_key_exists('tax_ppn_amount', $data)
            ? round((float) $data['tax_ppn_amount'], 4)
            : round($subtotal * 0.11, 4);
        $total = round($subtotal + $taxPpn, 4);
        $invoiceNumber = strtoupper(trim((string) ($data['invoice_number'] ?? ('JPR-SUB-'.now()->format('Ym').'-'.strtoupper(substr($id, -6))))));
        $now = now();

        DB::connection('pgsql_super_admin')->table('platform_subscription_invoices')->insert([
            'id' => $id,
            'tenant_id' => (string) $data['tenant_id'],
            'plan_code' => strtoupper((string) $data['plan_code']),
            'invoice_number' => $invoiceNumber,
            'billing_period_start' => (string) $data['billing_period_start'],
            'billing_period_end' => (string) $data['billing_period_end'],
            'subtotal_amount' => $subtotal,
            'tax_ppn_amount' => $taxPpn,
            'total_amount' => $total,
            'efaktur_serial' => $data['efaktur_serial'] ?? null,
            'status' => strtoupper((string) ($data['status'] ?? 'ISSUED')),
            'due_date' => (string) $data['due_date'],
            'notes' => $data['notes'] ?? null,
            'created_by' => $actor->id,
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        $this->auditLogger->logPlatformEvent(
            platformUserId: $actor->id,
            action: 'PLATFORM_SUBSCRIPTION_INVOICE_CREATED',
            targetTenantId: (string) $data['tenant_id'],
            targetType: 'platform_subscription_invoice',
            targetId: $id,
            auditMetadata: ['invoice_number' => $invoiceNumber, 'total_amount' => $total],
            ipAddress: $ipAddress,
        );

        return [
            'id' => $id,
            'invoice_number' => $invoiceNumber,
            'subtotal_amount' => $subtotal,
            'tax_ppn_amount' => $taxPpn,
            'total_amount' => $total,
            'status' => strtoupper((string) ($data['status'] ?? 'ISSUED')),
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>|null
     */
    public function updateInvoice(PlatformUser $actor, string $invoiceId, array $data, ?string $ipAddress): ?array
    {
        $conn = DB::connection('pgsql_super_admin');
        $existing = $conn->table('platform_subscription_invoices')->where('id', $invoiceId)->first();
        if ($existing === null) {
            return null;
        }

        $updates = ['updated_at' => now()];
        if (array_key_exists('status', $data)) {
            $newStatus = strtoupper((string) $data['status']);
            $updates['status'] = $newStatus;
            if ($newStatus === 'PAID' && $existing->paid_at === null) {
                $updates['paid_at'] = now();
            }
        }
        if (array_key_exists('efaktur_serial', $data)) {
            $updates['efaktur_serial'] = $data['efaktur_serial'];
        }
        if (array_key_exists('notes', $data)) {
            $updates['notes'] = $data['notes'];
        }

        $conn->table('platform_subscription_invoices')->where('id', $invoiceId)->update($updates);

        $this->auditLogger->logPlatformEvent(
            platformUserId: $actor->id,
            action: 'PLATFORM_SUBSCRIPTION_INVOICE_UPDATED',
            targetTenantId: (string) $existing->tenant_id,
            targetType: 'platform_subscription_invoice',
            targetId: $invoiceId,
            auditMetadata: ['status' => $updates['status'] ?? $existing->status],
            ipAddress: $ipAddress,
        );

        $row = $conn->table('platform_subscription_invoices')->where('id', $invoiceId)->first();

        return $row !== null ? [
            'id' => (string) $row->id,
            'invoice_number' => (string) $row->invoice_number,
            'status' => (string) $row->status,
            'efaktur_serial' => $row->efaktur_serial !== null ? (string) $row->efaktur_serial : null,
            'paid_at' => $row->paid_at !== null ? (string) $row->paid_at : null,
        ] : null;
    }
}
