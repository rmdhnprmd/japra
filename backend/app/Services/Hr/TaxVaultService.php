<?php

declare(strict_types=1);

namespace App\Services\Hr;

use App\Models\User;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;

/**
 * Encrypts employee NIK/NPWP into tax_compliance_vault with 10-year UU KUP retention,
 * returns masked display strings for UI rendering, and provides audit-logged decryption
 * for statutory DJP / BPJS exports (PRD 23 §3.2 & Tech 10).
 */
final class TaxVaultService
{
    public function storeEmployeeTaxIdentity(
        string $tenantId,
        string $employeeId,
        ?string $nik,
        ?string $npwp,
    ): ?string {
        $cleanNik = $nik !== null ? trim($nik) : null;
        $cleanNpwp = $npwp !== null ? trim($npwp) : null;

        if (($cleanNik === null || $cleanNik === '') && ($cleanNpwp === null || $cleanNpwp === '')) {
            return null;
        }

        $payload = json_encode(array_filter([
            'nik' => $cleanNik !== '' ? $cleanNik : null,
            'npwp' => $cleanNpwp !== '' ? $cleanNpwp : null,
            'recorded_at' => now()->toIso8601String(),
        ]), JSON_THROW_ON_ERROR);

        $vaultId = Uuid::v7()->toRfc4122();
        $pseudonymSource = ($cleanNik ?: '').'|'.($cleanNpwp ?: '');

        DB::table('tax_compliance_vault')->insert([
            'id' => $vaultId,
            'tenant_id' => $tenantId,
            'entity_type' => 'EMPLOYEE',
            'entity_id' => $employeeId,
            'pseudonym_id' => hash('sha256', "{$tenantId}:{$employeeId}:{$pseudonymSource}"),
            'encrypted_tax_payload' => Crypt::encryptString($payload),
            'kms_key_id' => 'local-app-key-v1',
            'retention_until' => now()->addYears(10)->toDateString(),
        ]);

        return $vaultId;
    }

    /**
     * Decrypts NIK & NPWP for statutory reporting exports (1721-A1, Coretax e-Bupot 21, SIPP, e-Dabu)
     * and records an immutable audit event for the vault access.
     *
     * @param  list<string>  $vaultRefs
     * @return array<string, array{nik: string|null, npwp: string|null}> keyed by vault id
     */
    public function revealBatchForStatutoryExport(
        string $tenantId,
        array $vaultRefs,
        User $actor,
        SecurityAuditLogger $auditLogger,
        string $exportPurpose,
        ?string $branchId = null,
        ?string $ipAddress = null,
    ): array {
        $cleanRefs = array_values(array_unique(array_filter($vaultRefs, static fn (?string $id): bool => is_string($id) && $id !== '')));
        if ($cleanRefs === []) {
            return [];
        }

        $rows = DB::table('tax_compliance_vault')
            ->where('tenant_id', $tenantId)
            ->where('entity_type', 'EMPLOYEE')
            ->whereIn('id', $cleanRefs)
            ->get(['id', 'entity_id', 'encrypted_tax_payload']);

        $resolved = [];
        foreach ($rows as $row) {
            try {
                $rawPayload = $row->encrypted_tax_payload;
                $cipherText = is_resource($rawPayload) ? (stream_get_contents($rawPayload) ?: '') : (string) $rawPayload;
                $json = Crypt::decryptString($cipherText);
                /** @var array<string, mixed> $decoded */
                $decoded = json_decode($json, true, 512, JSON_THROW_ON_ERROR);
                $resolved[(string) $row->id] = [
                    'nik' => isset($decoded['nik']) ? (string) $decoded['nik'] : null,
                    'npwp' => isset($decoded['npwp']) ? (string) $decoded['npwp'] : null,
                ];
            } catch (\Throwable) {
                $resolved[(string) $row->id] = ['nik' => null, 'npwp' => null];
            }
        }

        $auditLogger->logTenantEvent(
            tenantId: $tenantId,
            branchId: $branchId,
            actorId: $actor->id,
            eventType: 'TAX_VAULT_EXPORT_ACCESS',
            targetType: 'tax_compliance_vault',
            targetId: null,
            auditMetadata: [
                'purpose' => $exportPurpose,
                'vault_records_accessed' => count($resolved),
            ],
            ipAddress: $ipAddress,
        );

        return $resolved;
    }

    /**
     * Decrypts a single employee NIK in-memory for password-protecting PDF payslips
     * and records an immutable audit event without logging plaintext NIK or password.
     */
    public function revealNikForPayslip(
        string $tenantId,
        string $vaultRef,
        string $employeeId,
        ?User $actor,
        SecurityAuditLogger $auditLogger,
        string $purpose,
        ?string $branchId = null,
        ?string $ipAddress = null,
    ): ?string {
        if (trim($vaultRef) === '') {
            return null;
        }

        $row = DB::table('tax_compliance_vault')
            ->where('tenant_id', $tenantId)
            ->where('entity_type', 'EMPLOYEE')
            ->where('id', $vaultRef)
            ->first(['id', 'encrypted_tax_payload']);

        $nik = null;
        if ($row !== null) {
            try {
                $rawPayload = $row->encrypted_tax_payload;
                $cipherText = is_resource($rawPayload) ? (stream_get_contents($rawPayload) ?: '') : (string) $rawPayload;
                $json = Crypt::decryptString($cipherText);
                /** @var array<string, mixed> $decoded */
                $decoded = json_decode($json, true, 512, JSON_THROW_ON_ERROR);
                $candidate = isset($decoded['nik']) ? trim((string) $decoded['nik']) : '';
                $nik = $candidate !== '' ? $candidate : null;
            } catch (\Throwable) {
                $nik = null;
            }
        }

        $auditLogger->logTenantEvent(
            tenantId: $tenantId,
            branchId: $branchId,
            actorId: $actor?->id,
            eventType: 'TAX_VAULT_PAYSLIP_PASSWORD_ACCESS',
            targetType: 'tax_compliance_vault',
            targetId: $vaultRef,
            auditMetadata: [
                'purpose' => $purpose,
                'employee_id' => $employeeId,
                'nik_resolved' => $nik !== null,
            ],
            ipAddress: $ipAddress,
        );

        return $nik;
    }

    public function maskValue(?string $raw): ?string
    {
        $clean = $raw !== null ? trim($raw) : '';
        if ($clean === '') {
            return null;
        }

        $len = mb_strlen($clean);
        if ($len <= 6) {
            return str_repeat('*', $len);
        }

        return mb_substr($clean, 0, 4).str_repeat('*', max(2, $len - 8)).mb_substr($clean, -4);
    }
}
