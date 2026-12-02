<?php

declare(strict_types=1);

namespace App\Actions\Platform;

use App\Models\PlatformUser;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\Uid\Uuid;

/**
 * Platform Plans & Pricing catalog management (PRD 15 §3 Menu 2).
 */
final class ManagePlatformPlansAction
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @return list<array<string, mixed>>
     */
    public function listPlans(): array
    {
        return DB::connection('pgsql_super_admin')
            ->table('plans')
            ->orderBy('monthly_price_per_branch')
            ->get()
            ->map(static function (object $row): array {
                $modules = is_string($row->included_modules)
                    ? json_decode($row->included_modules, true)
                    : $row->included_modules;

                return [
                    'id' => (string) $row->id,
                    'code' => (string) $row->code,
                    'name' => (string) $row->name,
                    'monthly_price_per_branch' => (float) $row->monthly_price_per_branch,
                    'max_branches' => $row->max_branches !== null ? (int) $row->max_branches : null,
                    'max_business_units' => $row->max_business_units !== null ? (int) $row->max_business_units : null,
                    'max_pos_devices_per_branch' => $row->max_pos_devices_per_branch !== null ? (int) $row->max_pos_devices_per_branch : null,
                    'included_modules' => is_array($modules) ? $modules : [],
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
    public function createPlan(PlatformUser $actor, array $data, ?string $ipAddress): array
    {
        $id = Uuid::v7()->toRfc4122();
        $code = strtoupper(trim((string) $data['code']));
        $now = now();

        DB::connection('pgsql_super_admin')->table('plans')->insert([
            'id' => $id,
            'code' => $code,
            'name' => trim((string) $data['name']),
            'monthly_price_per_branch' => (float) ($data['monthly_price_per_branch'] ?? 0),
            'max_branches' => $data['max_branches'] ?? null,
            'max_business_units' => $data['max_business_units'] ?? null,
            'max_pos_devices_per_branch' => $data['max_pos_devices_per_branch'] ?? null,
            'included_modules' => json_encode($data['included_modules'] ?? [], JSON_THROW_ON_ERROR),
            'is_active' => (bool) ($data['is_active'] ?? true),
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        $this->auditLogger->logPlatformEvent(
            platformUserId: $actor->id,
            action: 'PLATFORM_PLAN_CREATED',
            targetType: 'plan',
            targetId: $id,
            auditMetadata: ['code' => $code],
            ipAddress: $ipAddress,
        );

        return [
            'id' => $id,
            'code' => $code,
            'name' => trim((string) $data['name']),
            'monthly_price_per_branch' => (float) ($data['monthly_price_per_branch'] ?? 0),
            'is_active' => (bool) ($data['is_active'] ?? true),
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>|null
     */
    public function updatePlan(PlatformUser $actor, string $planId, array $data, ?string $ipAddress): ?array
    {
        $conn = DB::connection('pgsql_super_admin');
        $existing = $conn->table('plans')->where('id', $planId)->first();
        if ($existing === null) {
            return null;
        }

        $updates = ['updated_at' => now()];
        foreach (['name', 'monthly_price_per_branch', 'max_branches', 'max_business_units', 'max_pos_devices_per_branch', 'is_active'] as $field) {
            if (array_key_exists($field, $data)) {
                $updates[$field] = $data[$field];
            }
        }
        if (array_key_exists('included_modules', $data)) {
            $updates['included_modules'] = json_encode($data['included_modules'] ?? [], JSON_THROW_ON_ERROR);
        }

        $conn->table('plans')->where('id', $planId)->update($updates);

        $this->auditLogger->logPlatformEvent(
            platformUserId: $actor->id,
            action: 'PLATFORM_PLAN_UPDATED',
            targetType: 'plan',
            targetId: $planId,
            auditMetadata: ['code' => $existing->code, 'fields' => array_keys($data)],
            ipAddress: $ipAddress,
        );

        $row = $conn->table('plans')->where('id', $planId)->first();

        return $row !== null ? [
            'id' => (string) $row->id,
            'code' => (string) $row->code,
            'name' => (string) $row->name,
            'monthly_price_per_branch' => (float) $row->monthly_price_per_branch,
            'max_branches' => $row->max_branches !== null ? (int) $row->max_branches : null,
            'max_business_units' => $row->max_business_units !== null ? (int) $row->max_business_units : null,
            'max_pos_devices_per_branch' => $row->max_pos_devices_per_branch !== null ? (int) $row->max_pos_devices_per_branch : null,
            'included_modules' => is_string($row->included_modules) ? (json_decode($row->included_modules, true) ?: []) : [],
            'is_active' => (bool) $row->is_active,
        ] : null;
    }
}
