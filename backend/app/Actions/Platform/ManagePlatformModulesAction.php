<?php

declare(strict_types=1);

namespace App\Actions\Platform;

use App\Models\PlatformUser;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;

/**
 * Platform Module Catalog & per-tenant module entitlements (PRD 15 §3 Menu 4).
 */
final class ManagePlatformModulesAction
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return list<array<string, mixed>>
     */
    public function listModules(): array
    {
        return DB::connection('pgsql_super_admin')
            ->table('platform_modules')
            ->orderBy('category')
            ->orderBy('code')
            ->get()
            ->map(static function (object $row): array {
                $tiers = is_string($row->eligible_tiers)
                    ? json_decode($row->eligible_tiers, true)
                    : $row->eligible_tiers;

                return [
                    'id' => (string) $row->id,
                    'code' => (string) $row->code,
                    'name' => (string) $row->name,
                    'category' => (string) $row->category,
                    'description' => $row->description !== null ? (string) $row->description : null,
                    'monthly_price' => (float) $row->monthly_price,
                    'eligible_tiers' => is_array($tiers) ? $tiers : [],
                    'is_active' => (bool) $row->is_active,
                    'updated_at' => (string) $row->updated_at,
                ];
            })
            ->all();
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function createModule(PlatformUser $actor, array $data, ?string $ipAddress): array
    {
        $id = Uuid::v7()->toRfc4122();
        $code = strtoupper(trim((string) $data['code']));
        $now = now();

        DB::connection('pgsql_super_admin')->table('platform_modules')->insert([
            'id' => $id,
            'code' => $code,
            'name' => trim((string) $data['name']),
            'category' => strtoupper((string) ($data['category'] ?? 'CORE_ADDON')),
            'description' => $data['description'] ?? null,
            'monthly_price' => (float) ($data['monthly_price'] ?? 0),
            'eligible_tiers' => json_encode($data['eligible_tiers'] ?? ['BUSINESS', 'ENTERPRISE', 'CUSTOM'], JSON_THROW_ON_ERROR),
            'is_active' => (bool) ($data['is_active'] ?? true),
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        $this->auditLogger->logPlatformEvent(
            platformUserId: $actor->id,
            action: 'PLATFORM_MODULE_CREATED',
            targetType: 'platform_module',
            targetId: $id,
            auditMetadata: ['code' => $code],
            ipAddress: $ipAddress,
        );

        return [
            'id' => $id,
            'code' => $code,
            'name' => trim((string) $data['name']),
            'category' => strtoupper((string) ($data['category'] ?? 'CORE_ADDON')),
            'is_active' => (bool) ($data['is_active'] ?? true),
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>|null
     */
    public function updateModule(PlatformUser $actor, string $moduleId, array $data, ?string $ipAddress): ?array
    {
        $conn = DB::connection('pgsql_super_admin');
        $existing = $conn->table('platform_modules')->where('id', $moduleId)->first();
        if ($existing === null) {
            return null;
        }

        $updates = ['updated_at' => now()];
        foreach (['name', 'category', 'description', 'monthly_price', 'is_active'] as $field) {
            if (array_key_exists($field, $data)) {
                $updates[$field] = $field === 'category' ? strtoupper((string) $data[$field]) : $data[$field];
            }
        }
        if (array_key_exists('eligible_tiers', $data)) {
            $updates['eligible_tiers'] = json_encode($data['eligible_tiers'] ?? [], JSON_THROW_ON_ERROR);
        }

        $conn->table('platform_modules')->where('id', $moduleId)->update($updates);

        $this->auditLogger->logPlatformEvent(
            platformUserId: $actor->id,
            action: 'PLATFORM_MODULE_UPDATED',
            targetType: 'platform_module',
            targetId: $moduleId,
            auditMetadata: ['code' => $existing->code, 'fields' => array_keys($data)],
            ipAddress: $ipAddress,
        );

        $row = $conn->table('platform_modules')->where('id', $moduleId)->first();

        return $row !== null ? [
            'id' => (string) $row->id,
            'code' => (string) $row->code,
            'name' => (string) $row->name,
            'category' => (string) $row->category,
            'monthly_price' => (float) $row->monthly_price,
            'is_active' => (bool) $row->is_active,
        ] : null;
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function upsertTenantEntitlement(PlatformUser $actor, string $tenantId, array $data, ?string $ipAddress): array
    {
        $conn = DB::connection('pgsql_super_admin');
        $moduleCode = strtoupper(trim((string) $data['module_code']));
        $isEnabled = (bool) $data['is_enabled'];
        $source = strtoupper((string) ($data['source'] ?? 'PLATFORM_OVERRIDE'));
        $expiresAt = $data['expires_at'] ?? null;
        $now = now();

        $existing = $conn->table('tenant_module_entitlements')
            ->where('tenant_id', $tenantId)
            ->where('module_code', $moduleCode)
            ->first();

        if ($existing !== null) {
            $id = (string) $existing->id;
            $conn->table('tenant_module_entitlements')->where('id', $id)->update([
                'is_enabled' => $isEnabled,
                'source' => $source,
                'enabled_by' => $actor->id,
                'expires_at' => $expiresAt,
                'updated_at' => $now,
            ]);
        } else {
            $id = Uuid::v7()->toRfc4122();
            $conn->table('tenant_module_entitlements')->insert([
                'id' => $id,
                'tenant_id' => $tenantId,
                'module_code' => $moduleCode,
                'is_enabled' => $isEnabled,
                'source' => $source,
                'enabled_by' => $actor->id,
                'expires_at' => $expiresAt,
                'is_sample_data' => false,
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }

        $this->auditLogger->logPlatformEvent(
            platformUserId: $actor->id,
            action: 'PLATFORM_TENANT_MODULE_ENTITLEMENT_UPDATED',
            targetTenantId: $tenantId,
            targetType: 'tenant_module_entitlement',
            targetId: $id,
            auditMetadata: ['module_code' => $moduleCode, 'is_enabled' => $isEnabled, 'source' => $source],
            ipAddress: $ipAddress,
        );

        return [
            'id' => $id,
            'tenant_id' => $tenantId,
            'module_code' => $moduleCode,
            'is_enabled' => $isEnabled,
            'source' => $source,
            'expires_at' => $expiresAt,
        ];
    }
}
