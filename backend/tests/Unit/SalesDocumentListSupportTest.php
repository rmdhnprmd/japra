<?php

declare(strict_types=1);

use App\Models\SalesQuotation;
use App\Models\User;
use App\Services\Sales\SalesDocumentListSupport;
use App\Services\Shared\Pagination\OffsetPaginator;
use Illuminate\Http\Request;

it('normalizes sales list filter and sort parameters from requests', function (): void {
    $support = new SalesDocumentListSupport(new OffsetPaginator);

    $emptyRequest = Request::create('/api/v1/sales/quotations', 'GET', [
        'status' => 'all',
        'q' => '   ',
        'sort' => ' Creator ',
        'dir' => 'invalid',
    ]);

    expect($support->extractListParams($emptyRequest))->toBe([
        'status' => null,
        'q' => '',
        'sort_key' => 'creator',
        'sort_dir' => 'desc',
    ]);

    $activeRequest = Request::create('/api/v1/sales/quotations', 'GET', [
        'status' => 'sent',
        'q' => ' Budi ',
        'sort' => 'number',
        'dir' => 'asc',
    ]);

    expect($support->extractListParams($activeRequest))->toBe([
        'status' => 'SENT',
        'q' => 'Budi',
        'sort_key' => 'number',
        'sort_dir' => 'asc',
    ]);
});

it('builds expected SQL clauses for creator, nullable dates, and user name scopes', function (): void {
    $support = new SalesDocumentListSupport(new OffsetPaginator);

    $creatorSortedQuery = SalesQuotation::query();
    $support->applySort(
        query: $creatorSortedQuery,
        table: 'sales_quotations',
        numberColumn: 'quotation_number',
        sortKey: 'creator',
        sortDir: 'asc',
    );
    expect($creatorSortedQuery->toSql())
        ->toContain('select "full_name" from "users"')
        ->toContain('"users"."id" = "sales_quotations"."created_by"')
        ->toContain('order by')
        ->toContain('"created_at" desc');

    $dateSortedQuery = SalesQuotation::query();
    $support->applySort(
        query: $dateSortedQuery,
        table: 'sales_quotations',
        numberColumn: 'quotation_number',
        sortKey: 'valid_until',
        sortDir: 'asc',
        nullableDateColumns: ['valid_until' => 'valid_until'],
    );
    expect($dateSortedQuery->toSql())
        ->toContain('valid_until ASC NULLS LAST')
        ->toContain('"created_at" desc');

    $userQuery = User::query()->matchingName('  Rina  ');
    expect($userQuery->toSql())->toContain('"full_name"::text ilike ?')
        ->and($userQuery->getBindings())->toContain('%Rina%');
});
