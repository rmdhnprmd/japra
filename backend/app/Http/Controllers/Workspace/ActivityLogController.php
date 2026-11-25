<?php

declare(strict_types=1);

namespace App\Http\Controllers\Workspace;

use App\Attributes\StreamedRoute;
use App\Http\Controllers\Controller;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Database\ConnectionInterface;
use Illuminate\Database\Query\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Sprint 2B Immutable Activity Log Viewer & Streaming Export (PRD 06 §6.9, PRD 16 §1.1 & §7.2):
 * - Keyset-paginated read via pgsql_read (no OFFSET degradation)
 * - Streaming CSV export annotated with #[StreamedRoute], reading 1,000-row chunks inside short
 *   pgsql_read FORCE-RLS transactions; gated by plan tier (blocked on BASIC with MODULE_NOT_IN_PLAN).
 */
class ActivityLogController extends Controller
{
    public function __construct(
        private readonly SodRuleEngine $sodEngine,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [, $tenant] = $this->resolveTenant($request);

        $limit = max(10, min(100, (int) $request->query('limit', 25)));
        $filters = $this->extractFilters($request);
        $cursorRaw = trim((string) $request->query('cursor', ''));
        $cursor = $cursorRaw !== '' ? $this->decodeCursor($cursorRaw) : null;

        $query = $this->buildFilteredQuery(
            conn: DB::connection(),
            tenantId: $tenant->id,
            filters: $filters,
            columns: [
                'al.id',
                'al.branch_id',
                'b.name as branch_name',
                'b.code as branch_code',
                'al.actor_id',
                'u.full_name as actor_name',
                'u.email as actor_email',
                'al.event_type',
                'al.rule_code',
                'al.target_type',
                'al.target_id',
                'al.audit_metadata',
                'al.ip_address',
                'al.created_at',
            ],
            cursor: $cursor,
        );

        $rows = $query
            ->orderByDesc('al.created_at')
            ->orderByDesc('al.id')
            ->limit($limit + 1)
            ->get();

        $hasMore = $rows->count() > $limit;
        if ($hasMore) {
            $rows = $rows->slice(0, $limit)->values();
        }

        $nextCursor = null;
        if ($hasMore && $rows->isNotEmpty()) {
            $last = $rows->last();
            $nextCursor = $this->encodeCursor((string) $last->created_at, (string) $last->id);
        }

        // Distinct filter facets for UI dropdowns
        $eventTypes = DB::table('activity_logs')
            ->where('tenant_id', $tenant->id)
            ->distinct()
            ->orderBy('event_type')
            ->limit(60)
            ->pluck('event_type')
            ->values()
            ->all();

        $ruleCodes = DB::table('activity_logs')
            ->where('tenant_id', $tenant->id)
            ->whereNotNull('rule_code')
            ->distinct()
            ->orderBy('rule_code')
            ->limit(40)
            ->pluck('rule_code')
            ->values()
            ->all();

        $items = $rows->map(static function (object $row): array {
            $meta = is_string($row->audit_metadata)
                ? json_decode($row->audit_metadata, true)
                : $row->audit_metadata;

            return [
                'id' => (string) $row->id,
                'branch_id' => $row->branch_id !== null ? (string) $row->branch_id : null,
                'branch_name' => $row->branch_name !== null ? (string) $row->branch_name : null,
                'branch_code' => $row->branch_code !== null ? (string) $row->branch_code : null,
                'actor_id' => $row->actor_id !== null ? (string) $row->actor_id : null,
                'actor_name' => $row->actor_name !== null ? (string) $row->actor_name : 'System',
                'actor_email' => $row->actor_email !== null ? (string) $row->actor_email : null,
                'event_type' => (string) $row->event_type,
                'rule_code' => $row->rule_code !== null ? (string) $row->rule_code : null,
                'target_type' => $row->target_type !== null ? (string) $row->target_type : null,
                'target_id' => $row->target_id !== null ? (string) $row->target_id : null,
                'audit_metadata' => is_array($meta) ? $meta : [],
                'ip_address' => $row->ip_address !== null ? (string) $row->ip_address : null,
                'created_at' => (string) $row->created_at,
            ];
        })->all();

        return response()->json([
            'items' => $items,
            'next_cursor' => $nextCursor,
            'has_more' => $hasMore,
            'can_export_audit' => strtoupper($tenant->subscription_tier) !== 'BASIC',
            'facets' => [
                'event_types' => $eventTypes,
                'rule_codes' => $ruleCodes,
            ],
        ]);
    }

    #[StreamedRoute]
    public function export(Request $request): Response
    {
        [$actor, $tenant] = $this->resolveTenant($request);

        if (strtoupper($tenant->subscription_tier) === 'BASIC') {
            return $this->sodEngine->blockResponse(
                payload: $this->sodEngine->moduleNotInPlan('Audit Log CSV Export', $tenant->subscription_tier, 'BUSINESS'),
                httpStatus: Response::HTTP_FORBIDDEN,
                actor: $actor,
                targetType: 'activity_logs',
                targetId: null,
                ipAddress: $request->ip(),
            );
        }

        $tenantId = $tenant->id;
        $filters = $this->extractFilters($request, includeSearch: false);
        $filename = sprintf('japra-activity-log-%s-%s.csv', $tenant->slug, now()->format('Ymd-His'));

        return new StreamedResponse(function () use ($tenantId, $filters): void {
            $out = fopen('php://output', 'wb');
            if ($out === false) {
                return;
            }

            fputcsv($out, [
                'id',
                'created_at',
                'event_type',
                'rule_code',
                'actor_name',
                'branch_code',
                'target_type',
                'target_id',
                'ip_address',
                'audit_metadata',
            ]);

            $cursor = null;
            $chunkSize = 1000;
            $conn = DB::connection('pgsql_read');

            while (true) {
                // Short read-only transaction per 1,000-row keyset chunk enforcing PostgreSQL FORCE RLS
                $chunk = $conn->transaction(function () use ($conn, $tenantId, $filters, $cursor, $chunkSize) {
                    $conn->statement("SELECT set_config('app.current_tenant_id', ?, true)", [$tenantId]);
                    $conn->statement('SET LOCAL TRANSACTION READ ONLY');

                    return $this->buildFilteredQuery(
                        conn: $conn,
                        tenantId: $tenantId,
                        filters: $filters,
                        columns: [
                            'al.id',
                            'al.created_at',
                            'al.event_type',
                            'al.rule_code',
                            'u.full_name as actor_name',
                            'b.code as branch_code',
                            'al.target_type',
                            'al.target_id',
                            'al.ip_address',
                            'al.audit_metadata',
                        ],
                        cursor: $cursor,
                    )
                        ->orderByDesc('al.created_at')
                        ->orderByDesc('al.id')
                        ->limit($chunkSize)
                        ->get();
                });

                if ($chunk->isEmpty()) {
                    break;
                }

                foreach ($chunk as $row) {
                    fputcsv($out, [
                        (string) $row->id,
                        (string) $row->created_at,
                        (string) $row->event_type,
                        (string) ($row->rule_code ?? ''),
                        (string) ($row->actor_name ?? 'System'),
                        (string) ($row->branch_code ?? ''),
                        (string) ($row->target_type ?? ''),
                        (string) ($row->target_id ?? ''),
                        (string) ($row->ip_address ?? ''),
                        is_string($row->audit_metadata)
                            ? $row->audit_metadata
                            : json_encode($row->audit_metadata, JSON_THROW_ON_ERROR),
                    ]);
                }

                $last = $chunk->last();
                $cursor = [
                    'created_at' => (string) $last->created_at,
                    'id' => (string) $last->id,
                ];

                if ($chunk->count() < $chunkSize) {
                    break;
                }
            }

            fclose($out);
        }, Response::HTTP_OK, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => "attachment; filename=\"{$filename}\"",
            'Cache-Control' => 'no-store, no-cache',
            'X-Accel-Buffering' => 'no',
        ]);
    }

    /**
     * @return array{event_type: string, rule_code: string, branch_id: string, search: string}
     */
    private function extractFilters(Request $request, bool $includeSearch = true): array
    {
        return [
            'event_type' => trim((string) $request->query('event_type', '')),
            'rule_code' => trim((string) $request->query('rule_code', '')),
            'branch_id' => trim((string) $request->query('branch_id', '')),
            'search' => $includeSearch ? trim((string) $request->query('search', '')) : '',
        ];
    }

    /**
     * @param  array{event_type: string, rule_code: string, branch_id: string, search: string}  $filters
     * @param  list<string>  $columns
     * @param  array{created_at: string, id: string}|null  $cursor
     */
    private function buildFilteredQuery(
        ConnectionInterface $conn,
        string $tenantId,
        array $filters,
        array $columns,
        ?array $cursor = null,
    ): Builder {
        $query = $conn->table('activity_logs as al')
            ->leftJoin('users as u', 'u.id', '=', 'al.actor_id')
            ->leftJoin('branches as b', 'b.id', '=', 'al.branch_id')
            ->where('al.tenant_id', $tenantId)
            ->select($columns);

        if ($filters['event_type'] !== '') {
            $query->where('al.event_type', $filters['event_type']);
        }
        if ($filters['rule_code'] !== '') {
            $query->where('al.rule_code', $filters['rule_code']);
        }
        if ($filters['branch_id'] !== '') {
            $query->where('al.branch_id', $filters['branch_id']);
        }
        if ($filters['search'] !== '') {
            $like = '%'.str_replace(['%', '_'], ['\\%', '\\_'], $filters['search']).'%';
            $query->where(static function ($sub) use ($like): void {
                $sub->where('al.event_type', 'ILIKE', $like)
                    ->orWhere('al.rule_code', 'ILIKE', $like)
                    ->orWhere('u.full_name', 'ILIKE', $like)
                    ->orWhereRaw('al.audit_metadata::text ILIKE ?', [$like]);
            });
        }
        if ($cursor !== null) {
            $query->whereRaw('(al.created_at, al.id) < (?, ?)', [$cursor['created_at'], $cursor['id']]);
        }

        return $query;
    }

    private function encodeCursor(string $createdAt, string $id): string
    {
        return rtrim(strtr(base64_encode(json_encode([
            'created_at' => $createdAt,
            'id' => $id,
        ], JSON_THROW_ON_ERROR)), '+/', '-_'), '=');
    }

    /**
     * @return array{created_at: string, id: string}|null
     */
    private function decodeCursor(string $cursor): ?array
    {
        $padded = str_pad(strtr($cursor, '-_', '+/'), (int) (ceil(strlen($cursor) / 4) * 4), '=');
        $raw = base64_decode($padded, true);
        if ($raw === false) {
            return null;
        }

        $decoded = json_decode($raw, true);
        if (! is_array($decoded) || empty($decoded['created_at']) || empty($decoded['id'])) {
            return null;
        }

        return [
            'created_at' => (string) $decoded['created_at'],
            'id' => (string) $decoded['id'],
        ];
    }
}

