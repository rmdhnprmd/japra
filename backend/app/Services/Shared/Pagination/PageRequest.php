<?php

declare(strict_types=1);

namespace App\Services\Shared\Pagination;

use Illuminate\Http\Request;

/**
 * Immutable offset pagination request parameters parsed and clamped from HTTP query strings.
 */
final readonly class PageRequest
{
    public const DEFAULT_PER_PAGE = 20;

    public const MAX_PER_PAGE = 100;

    public function __construct(
        public int $page = 1,
        public int $perPage = self::DEFAULT_PER_PAGE,
    ) {}

    public static function fromRequest(
        Request $request,
        int $defaultPerPage = self::DEFAULT_PER_PAGE,
        int $maxPerPage = self::MAX_PER_PAGE,
    ): self {
        $rawPage = $request->query('page', 1);
        $rawPerPage = $request->query('per_page', $defaultPerPage);

        $page = is_numeric($rawPage) ? (int) $rawPage : 1;
        $perPage = is_numeric($rawPerPage) ? (int) $rawPerPage : $defaultPerPage;

        return new self(
            page: max(1, $page),
            perPage: max(1, min($perPage, max(1, $maxPerPage))),
        );
    }

    public function withPage(int $page): self
    {
        return new self(
            page: max(1, $page),
            perPage: $this->perPage,
        );
    }
}
