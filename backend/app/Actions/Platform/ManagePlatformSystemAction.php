<?php

declare(strict_types=1);

namespace App\Actions\Platform;

use App\Models\PlatformUser;
use App\Services\Security\PasswordPolicy;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;
use Symfony\Component\Uid\Uuid;

/**
 * Platform System operations: Server Health, Audit Trail, System Holidays, and Platform Admins (PRD 15 §4.5).
 */
final class ManagePlatformSystemAction
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
        private readonly PasswordPolicy $passwordPolicy,
    ) {}

    /**
     * @return array<string, mixed>
     */
    public function getServerHealth(): array
    {
        $dbStatus = 'HEALTHY';
        $dbLatencyMs = 0.0;
        try {
            $start = microtime(true);
            DB::connection('pgsql_super_admin')->select('SELECT 1');
            $dbLatencyMs = round((microtime(true) - $start) * 1000, 2);
        } catch (\Throwable) {
            $dbStatus = 'DEGRADED';
        }

        $cacheStatus = 'HEALTHY';
        try {
            $probeKey = 'platform:health:probe';
            Cache::put($probeKey, 'ok', 10);
            if (Cache::get($probeKey) !== 'ok') {
                $cacheStatus = 'DEGRADED';
            }
        } catch (\Throwable) {
            $cacheStatus = 'DEGRADED';
        }

        $pendingJobs = 0;
        try {
            $pendingJobs = (int) DB::connection('pgsql_super_admin')->table('jobs')->count();
        } catch (\Throwable) {
            $pendingJobs = -1;
        }

        return [
            'overall_status' => ($dbStatus === 'HEALTHY' && $cacheStatus === 'HEALTHY') ? 'HEALTHY' : 'DEGRADED',
            'checked_at' => now()->toIso8601String(),
            'components' => [
                ['name' => 'Core API', 'status' => 'HEALTHY', 'detail' => 'Laravel '.app()->version()],
                ['name' => 'PostgreSQL Primary', 'status' => $dbStatus, 'detail' => "Latency {$dbLatencyMs} ms"],
                ['name' => 'Cache / Redis', 'status' => $cacheStatus, 'detail' => 'Driver: '.config('cache.default')],
                ['name' => 'Background Queue', 'status' => $pendingJobs >= 0 ? 'HEALTHY' : 'DEGRADED', 'detail' => "Pending jobs: {$pendingJobs}"],
            ],
            'external_status_page_url' => 'https://status.japra.com',
        ];
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function listAuditLogs(?string $action = null, ?string $tenantId = null): array
    {
        $query = DB::connection('pgsql_super_admin')
            ->table('platform_audit_logs as l')
            ->leftJoin('platform_users as u', 'u.id', '=', 'l.platform_user_id')
            ->select(['l.*', 'u.full_name as actor_name', 'u.email as actor_email'])
            ->orderByDesc('l.created_at');

        if ($action !== null && $action !== '') {
            $query->where('l.action', strtoupper($action));
        }
        if ($tenantId !== null && $tenantId !== '') {
            $query->where('l.target_tenant_id', $tenantId);
        }

        return $query->limit(150)->get()->map(static function (object $row): array {
            $meta = is_string($row->audit_metadata) ? json_decode($row->audit_metadata, true) : $row->audit_metadata;

            return [
                'id' => (string) $row->id,
                'action' => (string) $row->action,
                'actor_name' => $row->actor_name !== null ? (string) $row->actor_name : 'System',
                'actor_email' => $row->actor_email !== null ? (string) $row->actor_email : null,
                'target_tenant_id' => $row->target_tenant_id !== null ? (string) $row->target_tenant_id : null,
                'target_type' => $row->target_type !== null ? (string) $row->target_type : null,
                'target_id' => $row->target_id !== null ? (string) $row->target_id : null,
                'audit_metadata' => is_array($meta) ? $meta : [],
                'ip_address' => $row->ip_address !== null ? (string) $row->ip_address : null,
                'created_at' => (string) $row->created_at,
            ];
        })->all();
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function listHolidays(): array
    {
        return DB::connection('pgsql_super_admin')
            ->table('system_holidays')
            ->orderBy('holiday_date')
            ->get()
            ->map(static fn (object $row): array => [
                'id' => (string) $row->id,
                'holiday_date' => (string) $row->holiday_date,
                'name' => (string) $row->name,
                'created_at' => (string) $row->created_at,
            ])
            ->all();
    }

    /**
     * @return array<string, mixed>
     */
    public function createHoliday(PlatformUser $actor, string $holidayDate, string $name, ?string $ipAddress): array
    {
        $id = Uuid::v7()->toRfc4122();
        DB::connection('pgsql_super_admin')->table('system_holidays')->insert([
            'id' => $id,
            'holiday_date' => $holidayDate,
            'name' => trim($name),
            'created_at' => now(),
        ]);

        $this->auditLogger->logPlatformEvent(
            platformUserId: $actor->id,
            action: 'PLATFORM_HOLIDAY_CREATED',
            targetType: 'system_holiday',
            targetId: $id,
            auditMetadata: ['holiday_date' => $holidayDate, 'name' => trim($name)],
            ipAddress: $ipAddress,
        );

        return ['id' => $id, 'holiday_date' => $holidayDate, 'name' => trim($name)];
    }

    public function deleteHoliday(PlatformUser $actor, string $holidayId, ?string $ipAddress): bool
    {
        $deleted = DB::connection('pgsql_super_admin')
            ->table('system_holidays')
            ->where('id', $holidayId)
            ->delete();

        if ($deleted > 0) {
            $this->auditLogger->logPlatformEvent(
                platformUserId: $actor->id,
                action: 'PLATFORM_HOLIDAY_DELETED',
                targetType: 'system_holiday',
                targetId: $holidayId,
                ipAddress: $ipAddress,
            );

            return true;
        }

        return false;
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function listPlatformAdmins(): array
    {
        return DB::connection('pgsql_super_admin')
            ->table('platform_users')
            ->orderBy('full_name')
            ->get(['id', 'full_name', 'email', 'platform_role', 'is_mfa_enabled', 'allowed_ips', 'status', 'created_at'])
            ->map(static function (object $row): array {
                $ips = is_string($row->allowed_ips) ? json_decode($row->allowed_ips, true) : $row->allowed_ips;

                return [
                    'id' => (string) $row->id,
                    'full_name' => (string) $row->full_name,
                    'email' => (string) $row->email,
                    'platform_role' => (string) $row->platform_role,
                    'is_mfa_enabled' => (bool) $row->is_mfa_enabled,
                    'allowed_ips' => is_array($ips) ? $ips : [],
                    'status' => (string) $row->status,
                    'created_at' => (string) $row->created_at,
                ];
            })
            ->all();
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    public function createPlatformAdmin(PlatformUser $actor, array $data, ?string $ipAddress): array
    {
        if ($passwordError = $this->passwordPolicy->validatePlatformPassword((string) $data['password'])) {
            throw ValidationException::withMessages([
                'password' => [$passwordError['message']],
            ]);
        }

        $id = Uuid::v7()->toRfc4122();
        $now = now();
        $email = strtolower(trim((string) $data['email']));

        DB::connection('pgsql_super_admin')->table('platform_users')->insert([
            'id' => $id,
            'full_name' => trim((string) $data['full_name']),
            'email' => $email,
            'password_hash' => Hash::make((string) $data['password']),
            'platform_role' => strtoupper((string) $data['platform_role']),
            'is_mfa_enabled' => false,
            'mfa_secret' => null,
            'mfa_recovery_codes' => null,
            'allowed_ips' => json_encode($data['allowed_ips'] ?? [], JSON_THROW_ON_ERROR),
            'status' => 'ACTIVE',
            'created_at' => $now,
            'updated_at' => $now,
        ]);

        $this->auditLogger->logPlatformEvent(
            platformUserId: $actor->id,
            action: 'PLATFORM_ADMIN_CREATED',
            targetType: 'platform_user',
            targetId: $id,
            auditMetadata: ['email' => $email, 'platform_role' => strtoupper((string) $data['platform_role'])],
            ipAddress: $ipAddress,
        );

        return [
            'id' => $id,
            'full_name' => trim((string) $data['full_name']),
            'email' => $email,
            'platform_role' => strtoupper((string) $data['platform_role']),
            'is_mfa_enabled' => false,
            'status' => 'ACTIVE',
        ];
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>|null
     */
    public function updatePlatformAdmin(PlatformUser $actor, string $adminId, array $data, ?string $ipAddress): ?array
    {
        $conn = DB::connection('pgsql_super_admin');
        $existing = $conn->table('platform_users')->where('id', $adminId)->first();
        if ($existing === null) {
            return null;
        }

        $updates = ['updated_at' => now()];
        if (array_key_exists('platform_role', $data)) {
            $updates['platform_role'] = strtoupper((string) $data['platform_role']);
        }
        if (array_key_exists('status', $data)) {
            $updates['status'] = strtoupper((string) $data['status']);
        }
        if (array_key_exists('allowed_ips', $data)) {
            $updates['allowed_ips'] = json_encode($data['allowed_ips'] ?? [], JSON_THROW_ON_ERROR);
        }

        $conn->table('platform_users')->where('id', $adminId)->update($updates);

        $this->auditLogger->logPlatformEvent(
            platformUserId: $actor->id,
            action: 'PLATFORM_ADMIN_UPDATED',
            targetType: 'platform_user',
            targetId: $adminId,
            auditMetadata: ['fields' => array_keys($data)],
            ipAddress: $ipAddress,
        );

        $row = $conn->table('platform_users')->where('id', $adminId)->first();

        return $row !== null ? [
            'id' => (string) $row->id,
            'full_name' => (string) $row->full_name,
            'email' => (string) $row->email,
            'platform_role' => (string) $row->platform_role,
            'status' => (string) $row->status,
            'allowed_ips' => is_string($row->allowed_ips) ? (json_decode($row->allowed_ips, true) ?: []) : [],
        ] : null;
    }
}
