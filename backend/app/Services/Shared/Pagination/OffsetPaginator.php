<?php

declare(strict_types=1);

namespace App\Services\Shared\Pagination;

use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;

/**
 * Reusable offset paginator for Eloquent queries with canonical API metadata formatting.
 * Automatically clamps out-of-range page numbers to the last available page.
 */
final class OffsetPaginator
{
    /**
     * @template TModel of Model
     *
     * @param  Builder<TModel>  $query
     * @param  list<string>  $columns
     * @return LengthAwarePaginator<int, TModel>
     */
    public function paginate(Builder $query, PageRequest $pageRequest, array $columns = ['*']): LengthAwarePaginator
    {
        $paginator = (clone $query)->paginate(
            perPage: $pageRequest->perPage,
            columns: $columns,
            pageName: 'page',
            page: $pageRequest->page,
        );

        $lastPage = max(1, $paginator->lastPage());
        if ($pageRequest->page > $lastPage && $paginator->total() > 0) {
            return (clone $query)->paginate(
                perPage: $pageRequest->perPage,
                columns: $columns,
                pageName: 'page',
                page: $lastPage,
            );
        }

        return $paginator;
    }

    /**
     * Counts records grouped by status on an unfiltered base query alongside an `ALL` total.
     *
     * @template TModel of Model
     *
     * @param  Builder<TModel>  $baseQuery
     * @return array<string, int>
     */
    public function countByStatus(Builder $baseQuery, string $column = 'status'): array
    {
        $counts = (clone $baseQuery)
            ->select($column)
            ->selectRaw('count(*) as aggregate')
            ->groupBy($column)
            ->pluck('aggregate', $column)
            ->map(static fn ($count): int => (int) $count)
            ->all();

        return array_merge(['ALL' => array_sum($counts)], $counts);
    }

    /**
     * @param  LengthAwarePaginator<int, mixed>  $paginator
     * @return array{
     *   current_page: int,
     *   per_page: int,
     *   total: int,
     *   last_page: int,
     *   from: int|null,
     *   to: int|null,
     *   has_more: bool
     * }
     */
    public function formatMeta(LengthAwarePaginator $paginator): array
    {
        return [
            'current_page' => $paginator->currentPage(),
            'per_page' => $paginator->perPage(),
            'total' => $paginator->total(),
            'last_page' => max(1, $paginator->lastPage()),
            'from' => $paginator->firstItem(),
            'to' => $paginator->lastItem(),
            'has_more' => $paginator->hasMorePages(),
        ];
    }
}
