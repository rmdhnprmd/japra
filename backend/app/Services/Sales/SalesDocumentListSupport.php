<?php

declare(strict_types=1);

namespace App\Services\Sales;

use App\Models\Customer;
use App\Models\User;
use App\Services\Shared\Pagination\OffsetPaginator;
use App\Services\Shared\Pagination\PageRequest;
use Closure;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Shared list filtering, creator/customer relation search, sorting, and pagination
 * response formatting for Sales document index endpoints.
 */
final class SalesDocumentListSupport
{
    public function __construct(
        private readonly OffsetPaginator $paginator,
    ) {}

    /**
     * Extracts normalized status filter, trimmed search keyword, and sort parameters.
     *
     * @return array{status: ?string, q: string, sort_key: string, sort_dir: 'asc'|'desc'}
     */
    public function extractListParams(Request $request): array
    {
        $statusFilter = $request->query('status') ? strtoupper(trim((string) $request->query('status'))) : null;
        if ($statusFilter === '' || $statusFilter === 'ALL') {
            $statusFilter = null;
        }

        $sortKey = strtolower(trim((string) $request->query('sort', '')));
        $sortDir = strtolower(trim((string) $request->query('dir', 'desc'))) === 'asc' ? 'asc' : 'desc';

        return [
            'status' => $statusFilter,
            'q' => trim((string) $request->query('q', '')),
            'sort_key' => $sortKey,
            'sort_dir' => $sortDir,
        ];
    }

    /**
     * Escapes SQL LIKE/ILIKE wildcards (`\`, `%`, `_`) and wraps the trimmed keyword in `%...%`.
     */
    public static function likePattern(string $keyword): string
    {
        return '%'.addcslashes(trim($keyword), '%_\\').'%';
    }

    /**
     * Appends common relation search predicates (creator, optional customer, optional branch,
     * and line products) inside an outer `where(...)` group.
     *
     * @param  Builder<Model>  $sub
     */
    public function orCommonRelationSearch(
        Builder $sub,
        string $q,
        bool $searchCustomer = true,
        bool $searchBranch = true,
        bool $searchLineProducts = true,
    ): void {
        $like = self::likePattern($q);

        if ($searchCustomer) {
            $sub->orWhereHas('customer', static fn ($cq) => $cq->matchingSearch($q));
        }

        $sub->orWhereHas('creator', static fn ($uq) => $uq->matchingName($q));

        if ($searchBranch) {
            $sub->orWhereHas('branch', static fn ($bq) => $bq->where('name', 'ilike', $like)->orWhere('code', 'ilike', $like));
        }

        if ($searchLineProducts) {
            $sub->orWhereHas('lines.product', static fn ($pq) => $pq->where('sku', 'ilike', $like)->orWhere('name', 'ilike', $like));
        }
    }

    /**
     * Applies standardized Sales document sort ordering (`number`, `customer`, `creator`,
     * `total`, `status`, nullable date columns, and `created_at` tiebreaker).
     *
     * @template TModel of Model
     *
     * @param  Builder<TModel>  $query
     * @param  'asc'|'desc'  $sortDir
     * @param  array<string, string>  $nullableDateColumns
     * @param  (Closure(Builder<TModel>, 'asc'|'desc'): void)|null  $customerSort
     */
    public function applySort(
        Builder $query,
        string $table,
        string $numberColumn,
        string $sortKey,
        string $sortDir,
        array $nullableDateColumns = [],
        ?Closure $customerSort = null,
    ): void {
        if (isset($nullableDateColumns[$sortKey])) {
            $column = $nullableDateColumns[$sortKey];
            $direction = $sortDir === 'asc' ? 'ASC' : 'DESC';
            $query->orderByRaw("{$column} {$direction} NULLS LAST");
            $query->orderByDesc('created_at');

            return;
        }

        match ($sortKey) {
            'number' => $query->orderBy($numberColumn, $sortDir),
            'customer' => $customerSort !== null
                ? $customerSort($query, $sortDir)
                : $query->orderBy(
                    Customer::select('name')->whereColumn('customers.id', "{$table}.customer_id")->limit(1),
                    $sortDir,
                ),
            'creator' => $query->orderBy(
                User::select('full_name')->whereColumn('users.id', "{$table}.created_by")->limit(1),
                $sortDir,
            ),
            'total' => $query->orderBy('total_amount', $sortDir),
            'status' => $query->orderBy('status', $sortDir),
            default => $query->orderByDesc('created_at'),
        };

        if ($sortKey !== '') {
            $query->orderByDesc('created_at');
        }
    }

    /**
     * Returns paginated list payload with status counts when `page`/`per_page` is supplied,
     * or a capped collection response otherwise.
     *
     * @template TModel of Model
     *
     * @param  Builder<TModel>  $baseQuery
     * @param  Builder<TModel>  $query
     * @param  callable(TModel): array<string, mixed>  $serializer
     * @param  array<string, int>|null  $statusCountsOverride
     * @param  array<string, int|float>|null  $summary
     */
    public function respondList(
        Request $request,
        Builder $baseQuery,
        Builder $query,
        callable $serializer,
        int $fallbackLimit = 150,
        ?array $statusCountsOverride = null,
        ?array $summary = null,
    ): JsonResponse {
        if ($request->query->has('page') || $request->query->has('per_page')) {
            $statusCounts = $statusCountsOverride ?? $this->paginator->countByStatus($baseQuery);
            $page = $this->paginator->paginate($query, PageRequest::fromRequest($request));

            $payload = [
                'data' => collect($page->items())->map($serializer)->values()->all(),
                'pagination' => $this->paginator->formatMeta($page),
                'status_counts' => $statusCounts,
            ];

            if ($summary !== null) {
                $payload['summary'] = $summary;
            }

            return response()->json($payload);
        }

        $items = $query->limit($fallbackLimit)->get();

        return response()->json([
            'data' => $items->map($serializer)->values()->all(),
        ]);
    }
}
