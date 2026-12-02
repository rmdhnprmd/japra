<?php

declare(strict_types=1);

namespace App\Actions\Compliance;

use App\Models\Tenant;
use App\Models\User;
use App\Services\Compliance\EscalationFatigueService;
use App\Services\Compliance\PiiPseudonymizationService;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;

/**
 * UU PDP Compliance & Governance Action (Track C):
 * - Data Subject Right-to-Access (Export) & Right-to-Erasure (Pseudonymization + 10-yr Tax Vault)
 * - Record of Processing Activities (RoPA) management
 * - Gate 2 Escalation Volume Guard reporting
 */
final class ManagePdpComplianceAction
{
    public function __construct(
        private readonly PiiPseudonymizationService $pseudonymizer,
        private readonly EscalationFatigueService $escalationGuard,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return array<string, mixed>
     */
    public function getOverview(Tenant $tenant): array
    {
        $requests = DB::table('pdp_data_subject_requests')
            ->where('tenant_id', $tenant->id)
            ->orderByDesc('created_at')
            ->limit(50)
            ->get()
            ->map(static fn (object $r): array => [
                'id' => (string) $r->id,
                'request_type' => (string) $r->request_type,
                'subject_type' => (string) $r->subject_type,
                'subject_id' => (string) $r->subject_id,
                'status' => (string) $r->status,
                'pseudonym_id' => $r->pseudonym_id !== null ? trim((string) $r->pseudonym_id) : null,
                'redacted_label' => $r->redacted_label !== null ? (string) $r->redacted_label : null,
                'legal_override_applied' => (bool) $r->legal_override_applied,
                'legal_basis_note' => $r->legal_basis_note !== null ? (string) $r->legal_basis_note : null,
                'result_summary' => is_string($r->result_summary) ? json_decode($r->result_summary, true) : $r->result_summary,
                'processed_at' => $r->processed_at !== null ? (string) $r->processed_at : null,
                'created_at' => (string) $r->created_at,
            ])
            ->values()
            ->all();

        $ropaRecords = DB::table('tenant_ropa_records')
            ->where('tenant_id', $tenant->id)
            ->orderBy('activity_code')
            ->get()
            ->map(static fn (object $r): array => [
                'id' => (string) $r->id,
                'activity_code' => (string) $r->activity_code,
                'activity_name' => (string) $r->activity_name,
                'purpose' => (string) $r->purpose,
                'legal_basis' => (string) $r->legal_basis,
                'processing_classification' => (string) $r->processing_classification,
                'data_categories' => is_string($r->data_categories) ? json_decode($r->data_categories, true) : $r->data_categories,
                'retention_policy' => (string) $r->retention_policy,
                'is_active' => (bool) $r->is_active,
            ])
            ->values()
            ->all();

        // Metadata only — NEVER return encrypted_tax_payload to normal API responses
        $vaultEntries = DB::table('tax_compliance_vault')
            ->where('tenant_id', $tenant->id)
            ->select(['id', 'entity_type', 'entity_id', 'pseudonym_id', 'kms_key_id', 'retention_until', 'created_at'])
            ->orderByDesc('created_at')
            ->limit(50)
            ->get()
            ->map(static fn (object $v): array => [
                'id' => (string) $v->id,
                'entity_type' => (string) $v->entity_type,
                'entity_id' => (string) $v->entity_id,
                'pseudonym_id' => trim((string) $v->pseudonym_id),
                'kms_key_id' => (string) $v->kms_key_id,
                'retention_until' => (string) $v->retention_until,
                'created_at' => (string) $v->created_at,
            ])
            ->values()
            ->all();

        return [
            'data_subject_requests' => $requests,
            'ropa_records' => $ropaRecords,
            'tax_vault_summary' => [
                'total_records' => count($vaultEntries),
                'entries' => $vaultEntries,
            ],
            'escalation_fatigue_alert' => $this->escalationGuard->evaluate($tenant->id),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function exportSubjectData(
        Tenant $tenant,
        User $actor,
        string $subjectType,
        string $subjectId,
        ?string $ipAddress,
    ): array {
        $table = $this->resolveSubjectTable($subjectType);
        $subject = DB::table($table)
            ->where('tenant_id', $tenant->id)
            ->where('id', $subjectId)
            ->first();

        if ($subject === null) {
            return ['not_found' => true];
        }

        $exportData = (array) $subject;
        unset($exportData['password_hash'], $exportData['online_pin_hash'], $exportData['pos_pin_hash'], $exportData['remember_token']);

        $requestId = Uuid::v7()->toRfc4122();
        $summary = [
            'exported_table' => $table,
            'field_count' => count($exportData),
            'exported_at' => now()->toIso8601String(),
        ];

        DB::table('pdp_data_subject_requests')->insert([
            'id' => $requestId,
            'tenant_id' => $tenant->id,
            'request_type' => 'EXPORT',
            'subject_type' => $subjectType,
            'subject_id' => $subjectId,
            'status' => 'COMPLETED',
            'legal_override_applied' => false,
            'result_summary' => json_encode($summary, JSON_THROW_ON_ERROR),
            'requested_by_user_id' => $actor->id,
            'processed_at' => now(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $actor->branch_id,
            actorId: $actor->id,
            eventType: 'PDP_DATA_SUBJECT_EXPORT',
            targetType: strtolower($subjectType),
            targetId: $subjectId,
            auditMetadata: ['request_id' => $requestId, 'subject_type' => $subjectType],
            ipAddress: $ipAddress,
        );

        return [
            'request_id' => $requestId,
            'request_type' => 'EXPORT',
            'subject_type' => $subjectType,
            'subject_id' => $subjectId,
            'status' => 'COMPLETED',
            'exported_data' => $exportData,
        ];
    }

    /**
     * @param  array<string, mixed>  $taxData
     * @return array<string, mixed>
     */
    public function eraseSubjectData(
        Tenant $tenant,
        User $actor,
        string $subjectType,
        string $subjectId,
        ?string $legalBasisNote,
        array $taxData,
        ?string $ipAddress,
    ): array {
        $table = $this->resolveSubjectTable($subjectType);
        $exists = DB::table($table)
            ->where('tenant_id', $tenant->id)
            ->where('id', $subjectId)
            ->exists();

        if (! $exists) {
            return ['not_found' => true];
        }

        $pseudonym = $this->pseudonymizer->generatePseudonym($tenant->id, $subjectType, $subjectId);
        $redaction = $this->pseudonymizer->executeRedaction(
            tenantId: $tenant->id,
            subjectType: $subjectType,
            subjectId: $subjectId,
            pseudonymId: $pseudonym['pseudonym_id'],
            redactedLabel: $pseudonym['redacted_label'],
            taxData: $taxData,
        );

        $requestId = Uuid::v7()->toRfc4122();
        $legalOverride = $redaction['tax_vault_id'] !== null;

        DB::table('pdp_data_subject_requests')->insert([
            'id' => $requestId,
            'tenant_id' => $tenant->id,
            'request_type' => 'ERASURE',
            'subject_type' => $subjectType,
            'subject_id' => $subjectId,
            'status' => 'COMPLETED',
            'pseudonym_id' => $pseudonym['pseudonym_id'],
            'redacted_label' => $pseudonym['redacted_label'],
            'legal_override_applied' => $legalOverride,
            'legal_basis_note' => $legalBasisNote ?? 'UU KUP 10-year tax retention legal override applied via AES-256-GCM vault.',
            'result_summary' => json_encode($redaction, JSON_THROW_ON_ERROR),
            'requested_by_user_id' => $actor->id,
            'processed_at' => now(),
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $actor->branch_id,
            actorId: $actor->id,
            eventType: 'PDP_DATA_SUBJECT_ERASURE',
            targetType: strtolower($subjectType),
            targetId: $subjectId,
            auditMetadata: [
                'request_id' => $requestId,
                'pseudonym_id' => $pseudonym['pseudonym_id'],
                'legal_override_applied' => $legalOverride,
            ],
            ipAddress: $ipAddress,
        );

        return [
            'request_id' => $requestId,
            'request_type' => 'ERASURE',
            'subject_type' => $subjectType,
            'subject_id' => $subjectId,
            'status' => 'COMPLETED',
            'pseudonym_id' => $pseudonym['pseudonym_id'],
            'redacted_label' => $pseudonym['redacted_label'],
            'legal_override_applied' => $legalOverride,
            'result_summary' => $redaction,
        ];
    }

    /**
     * @param  array<string, mixed>  $payload
     * @return array<string, mixed>
     */
    public function upsertRopaRecord(Tenant $tenant, User $actor, array $payload, ?string $ipAddress): array
    {
        $code = strtoupper(trim((string) $payload['activity_code']));
        $existing = DB::table('tenant_ropa_records')
            ->where('tenant_id', $tenant->id)
            ->where('activity_code', $code)
            ->first();

        $id = $existing !== null ? (string) $existing->id : Uuid::v7()->toRfc4122();
        $row = [
            'activity_name' => (string) $payload['activity_name'],
            'purpose' => (string) $payload['purpose'],
            'legal_basis' => (string) $payload['legal_basis'],
            'processing_classification' => (string) ($payload['processing_classification'] ?? 'PSEUDONYMIZATION'),
            'data_categories' => json_encode($payload['data_categories'] ?? [], JSON_THROW_ON_ERROR),
            'retention_policy' => (string) $payload['retention_policy'],
            'is_active' => (bool) ($payload['is_active'] ?? true),
            'updated_at' => now(),
        ];

        if ($existing !== null) {
            DB::table('tenant_ropa_records')->where('id', $id)->update($row);
        } else {
            DB::table('tenant_ropa_records')->insert(array_merge($row, [
                'id' => $id,
                'tenant_id' => $tenant->id,
                'activity_code' => $code,
                'created_at' => now(),
            ]));
        }

        $this->auditLogger->logTenantEvent(
            tenantId: $tenant->id,
            branchId: $actor->branch_id,
            actorId: $actor->id,
            eventType: 'PDP_ROPA_UPSERTED',
            targetType: 'tenant_ropa_record',
            targetId: $id,
            auditMetadata: ['activity_code' => $code, 'processing_classification' => $row['processing_classification']],
            ipAddress: $ipAddress,
        );

        return ['id' => $id, 'activity_code' => $code, 'status' => $existing !== null ? 'updated' : 'created'];
    }

    private function resolveSubjectTable(string $subjectType): string
    {
        return match ($subjectType) {
            'USER' => 'users',
            'EMPLOYEE' => 'employees',
            'CUSTOMER' => 'customers',
            'SUPPLIER' => 'suppliers',
            default => throw new \InvalidArgumentException("Unsupported subject type: {$subjectType}"),
        };
    }
}
