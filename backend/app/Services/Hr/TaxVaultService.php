<?php

declare(strict_types=1);

namespace App\Services\Hr;

use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;

/**
 * Encrypts employee NIK/NPWP into tax_compliance_vault with 10-year UU KUP retention
 * and returns masked display strings for UI rendering (PRD 23 §3.2 & Tech 10).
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
