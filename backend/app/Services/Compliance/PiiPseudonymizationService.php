<?php

declare(strict_types=1);

namespace App\Services\Compliance;

use Illuminate\Support\Facades\DB;
use RuntimeException;
use Symfony\Component\Uid\Uuid;

/**
 * UU PDP Pseudonymization & Encrypted Tax Vault Service (Tech 04 §6, GATE-1 B4).
 *
 * - Generates keyed HMAC-SHA256 pseudonym_id (CHAR 64) + human-safe Redacted-[UUIDv7] token.
 * - Encrypts NIK/NPWP/tax payloads using AES-256-GCM into tax_compliance_vault with 10-year UU KUP retention.
 * - Executes PII redaction strictly via pgsql_compliance (app_compliance_worker) with
 *   SET LOCAL app.allow_pii_redaction = 'true' so immutable audit/financial columns remain protected.
 */
final class PiiPseudonymizationService
{
    private const CIPHER = 'aes-256-gcm';

    /**
     * @return array{pseudonym_id: string, redacted_label: string}
     */
    public function generatePseudonym(string $tenantId, string $subjectType, string $subjectId): array
    {
        $key = $this->resolveHmacKey();
        $pseudonymId = hash_hmac('sha256', "{$tenantId}:{$subjectType}:{$subjectId}", $key);
        $shortUuid = substr(Uuid::v7()->toRfc4122(), 0, 13);

        return [
            'pseudonym_id' => $pseudonymId,
            'redacted_label' => "Redacted-{$shortUuid}",
        ];
    }

    /**
     * @param  array<string, mixed>  $payload
     * @return array{ciphertext_hex: string, kms_key_id: string}
     */
    public function encryptTaxPayload(array $payload): array
    {
        $rawKey = hash('sha256', $this->resolveVaultKey(), true);
        $iv = random_bytes(12);
        $tag = '';
        $plaintext = json_encode($payload, JSON_THROW_ON_ERROR);

        $ciphertext = openssl_encrypt($plaintext, self::CIPHER, $rawKey, OPENSSL_RAW_DATA, $iv, $tag, '', 16);
        if ($ciphertext === false) {
            throw new RuntimeException('Failed to encrypt tax compliance payload with AES-256-GCM.');
        }

        // Pack: 12-byte IV || 16-byte Auth Tag || Ciphertext
        return [
            'ciphertext_hex' => '\\x'.bin2hex($iv.$tag.$ciphertext),
            'kms_key_id' => (string) config('app.kms_key_id', 'local-aes256gcm-v1'),
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public function decryptTaxPayload(mixed $bytea): array
    {
        $binary = is_resource($bytea) ? stream_get_contents($bytea) : (string) $bytea;
        if (str_starts_with($binary, '\\x')) {
            $binary = (string) hex2bin(substr($binary, 2));
        }

        if (strlen($binary) < 28) {
            throw new RuntimeException('Invalid encrypted tax payload length.');
        }

        $iv = substr($binary, 0, 12);
        $tag = substr($binary, 12, 16);
        $ciphertext = substr($binary, 28);
        $rawKey = hash('sha256', $this->resolveVaultKey(), true);

        $plaintext = openssl_decrypt($ciphertext, self::CIPHER, $rawKey, OPENSSL_RAW_DATA, $iv, $tag);
        if ($plaintext === false) {
            throw new RuntimeException('Failed to authenticate/decrypt tax compliance payload.');
        }

        /** @var array<string, mixed> $decoded */
        $decoded = json_decode($plaintext, true, 512, JSON_THROW_ON_ERROR);

        return $decoded;
    }

    /**
     * Execute PII pseudonymization + 10-year UU KUP tax vaulting inside pgsql_compliance.
     *
     * @param  array<string, mixed>  $taxData
     * @return array{redacted_tables: list<string>, tax_vault_id: string|null, redacted_activity_logs: int}
     */
    public function executeRedaction(
        string $tenantId,
        string $subjectType,
        string $subjectId,
        string $pseudonymId,
        string $redactedLabel,
        array $taxData = [],
    ): array {
        $conn = DB::connection('pgsql_compliance');

        /** @var array{redacted_tables: list<string>, tax_vault_id: string|null, redacted_activity_logs: int} $result */
        $result = $conn->transaction(function () use (
            $conn,
            $tenantId,
            $subjectType,
            $subjectId,
            $pseudonymId,
            $redactedLabel,
            $taxData,
        ): array {
            $conn->statement("SELECT set_config('app.current_tenant_id', ?, true)", [$tenantId]);
            $conn->statement("SELECT set_config('app.allow_pii_redaction', 'true', true)");

            $redactedTables = [];
            $vaultPayload = $taxData;

            if ($subjectType === 'USER') {
                $row = $conn->table('users')->where('tenant_id', $tenantId)->where('id', $subjectId)->first();
                if ($row === null) {
                    throw new RuntimeException('USER subject not found for tenant.');
                }
                $vaultPayload = array_merge(['original_email' => $row->email, 'full_name' => $row->full_name], $vaultPayload);
                $conn->table('users')->where('tenant_id', $tenantId)->where('id', $subjectId)->update([
                    'full_name' => $redactedLabel,
                    'email' => null,
                    'username' => null,
                    'pseudonym_id' => $pseudonymId,
                    'status' => 'DEACTIVATED',
                    'updated_at' => now(),
                ]);
                $redactedTables[] = 'users';
            } elseif ($subjectType === 'EMPLOYEE') {
                $row = $conn->table('employees')->where('tenant_id', $tenantId)->where('id', $subjectId)->first();
                if ($row === null) {
                    throw new RuntimeException('EMPLOYEE subject not found for tenant.');
                }
                $vaultPayload = array_merge([
                    'employee_code' => $row->employee_code,
                    'full_name' => $row->full_name,
                    'bank_account_number' => $row->bank_account_number,
                ], $vaultPayload);
                $conn->table('employees')->where('tenant_id', $tenantId)->where('id', $subjectId)->update([
                    'full_name' => $redactedLabel,
                    'contact_email' => null,
                    'bank_account_number' => null,
                    'pseudonym_id' => $pseudonymId,
                    'updated_at' => now(),
                ]);
                $redactedTables[] = 'employees';
            } elseif ($subjectType === 'CUSTOMER') {
                $row = $conn->table('customers')->where('tenant_id', $tenantId)->where('id', $subjectId)->first();
                if ($row === null) {
                    throw new RuntimeException('CUSTOMER subject not found for tenant.');
                }
                $vaultPayload = array_merge(['customer_code' => $row->code, 'name' => $row->name], $vaultPayload);
                $conn->table('customers')->where('tenant_id', $tenantId)->where('id', $subjectId)->update([
                    'name' => $redactedLabel,
                    'contact_email' => null,
                    'phone_number' => null,
                    'pseudonym_id' => $pseudonymId,
                    'updated_at' => now(),
                ]);
                $redactedTables[] = 'customers';
            } elseif ($subjectType === 'SUPPLIER') {
                $row = $conn->table('suppliers')->where('tenant_id', $tenantId)->where('id', $subjectId)->first();
                if ($row === null) {
                    throw new RuntimeException('SUPPLIER subject not found for tenant.');
                }
                $vaultPayload = array_merge(['supplier_code' => $row->code, 'name' => $row->name], $vaultPayload);
                $conn->table('suppliers')->where('tenant_id', $tenantId)->where('id', $subjectId)->update([
                    'name' => $redactedLabel,
                    'contact_email' => null,
                    'phone_number' => null,
                    'pseudonym_id' => $pseudonymId,
                    'updated_at' => now(),
                ]);
                $redactedTables[] = 'suppliers';
            } else {
                throw new RuntimeException("Unsupported subject_type: {$subjectType}");
            }

            // Redact JSONB PII metadata on immutable activity_logs while preserving actor_id/event_type/target_id
            $redactedLogs = $conn->table('activity_logs')
                ->where('tenant_id', $tenantId)
                ->where('target_id', $subjectId)
                ->update([
                    'audit_metadata' => DB::raw(
                        "jsonb_set(COALESCE(audit_metadata, '{}'::jsonb), '{pii_redacted}', 'true'::jsonb, true) || ".
                        "jsonb_build_object('pseudonym_id', ".DB::connection('pgsql_compliance')->getPdo()->quote($pseudonymId).')'
                    ),
                ]);

            if ($redactedLogs > 0) {
                $redactedTables[] = 'activity_logs';
            }

            // UU KUP 10-year encrypted legal override vault
            $taxVaultId = null;
            if ($vaultPayload !== []) {
                $encrypted = $this->encryptTaxPayload($vaultPayload);
                $taxVaultId = Uuid::v7()->toRfc4122();
                $entityType = $subjectType === 'USER' ? 'EMPLOYEE' : $subjectType;
                $retentionUntil = now()->addYears(10)->toDateString();

                $conn->statement(
                    'INSERT INTO tax_compliance_vault (id, tenant_id, entity_type, entity_id, pseudonym_id, encrypted_tax_payload, kms_key_id, retention_until, created_at)
                     VALUES (?, ?, ?, ?, ?, decode(?, \'hex\'), ?, ?, CURRENT_TIMESTAMP)',
                    [
                        $taxVaultId,
                        $tenantId,
                        $entityType,
                        $subjectId,
                        $pseudonymId,
                        ltrim($encrypted['ciphertext_hex'], '\\x'),
                        $encrypted['kms_key_id'],
                        $retentionUntil,
                    ],
                );
            }

            return [
                'redacted_tables' => $redactedTables,
                'tax_vault_id' => $taxVaultId,
                'redacted_activity_logs' => $redactedLogs,
            ];
        });

        return $result;
    }

    private function resolveHmacKey(): string
    {
        return (string) config('app.pdp_hmac_key', config('app.key', 'japra-pdp-hmac-fallback-key'));
    }

    private function resolveVaultKey(): string
    {
        return (string) config('app.tax_vault_key', config('app.key', 'japra-tax-vault-fallback-key'));
    }
}
