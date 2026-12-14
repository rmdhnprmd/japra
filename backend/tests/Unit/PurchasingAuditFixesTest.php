<?php

declare(strict_types=1);

use App\Actions\Purchasing\RecordGrnAction;
use App\Actions\Purchasing\UpsertSupplierAction;
use App\Models\Branch;
use App\Models\Supplier;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Routing\Route;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Facade;
use Illuminate\Support\Facades\Route as RouteFacade;

it('enforces UUID route constraints on all purchasing resource ID parameters (BE-01)', function (): void {
    $expectedParams = [
        'api/purchasing/suppliers/{supplierId}' => 'supplierId',
        'api/purchasing/orders/{poId}' => 'poId',
        'api/purchasing/orders/{poId}/pdf' => 'poId',
        'api/purchasing/orders/{poId}/submit' => 'poId',
        'api/purchasing/orders/{poId}/cancel' => 'poId',
        'api/purchasing/orders/{poId}/send-email' => 'poId',
        'api/purchasing/orders/{poId}/whatsapp-link' => 'poId',
        'api/purchasing/grn/{grnId}/reverse' => 'grnId',
        'api/purchasing/bills/{billId}' => 'billId',
        'api/purchasing/bills/{billId}/submit' => 'billId',
        'api/purchasing/bills/{billId}/cancel' => 'billId',
    ];

    /** @var array<string, list<Route>> $routesByUri */
    $routesByUri = [];
    foreach (RouteFacade::getRoutes()->getRoutes() as $route) {
        $routesByUri[$route->uri()][] = $route;
    }

    foreach ($expectedParams as $uri => $param) {
        expect($routesByUri)->toHaveKey($uri);
        foreach ($routesByUri[$uri] as $route) {
            expect($route->wheres)->toHaveKey($param);
            $pattern = '/^'.str_replace('/', '\\/', (string) $route->wheres[$param]).'$/';
            expect(preg_match($pattern, 'not-a-uuid'))->toBe(0);
            expect(preg_match($pattern, '01900000-0000-7000-8000-000000000001'))->toBe(1);
        }
    }
});

it('rejects all-zero GRN submissions before opening a transaction (BE-02)', function (): void {
    /** @var RecordGrnAction $action */
    $action = app(RecordGrnAction::class);

    $tenant = new Tenant(['id' => '01900000-0000-7000-8000-000000000001']);
    $branch = new Branch(['id' => '01900000-0000-7000-8000-000000000002']);
    $actor = new User(['id' => '01900000-0000-7000-8000-000000000003']);

    $result = $action->execute($tenant, $branch, $actor, [
        'purchase_order_id' => '01900000-0000-7000-8000-000000000004',
        'lines' => [
            [
                'purchase_order_line_id' => '01900000-0000-7000-8000-000000000005',
                'received_qty' => 0,
                'damaged_qty' => 0,
            ],
        ],
    ]);

    expect($result['ok'])->toBeFalse();
    expect($result['status'])->toBe(422);
    expect($result['error'])->toBe('GRN_EMPTY_QUANTITIES');
});

it('attaches idempotent middleware to all mutating POST purchasing routes (S-01)', function (): void {
    $expectedPostUris = [
        'api/purchasing/suppliers',
        'api/purchasing/suppliers/{supplierId}/restore',
        'api/purchasing/orders',
        'api/purchasing/orders/{poId}/submit',
        'api/purchasing/orders/{poId}/cancel',
        'api/purchasing/orders/{poId}/close',
        'api/purchasing/orders/{poId}/send-email',
        'api/purchasing/orders/{poId}/whatsapp-link',
        'api/purchasing/grn',
        'api/purchasing/grn/{grnId}/reverse',
        'api/purchasing/bills',
        'api/purchasing/bills/{billId}/attachment',
        'api/purchasing/bills/{billId}/submit',
        'api/purchasing/bills/{billId}/cancel',
        'api/purchasing/bills/{billId}/apply-credit',
        'api/purchasing/payments',
        'api/purchasing/debit-notes',
        'api/purchasing/debit-notes/{dnId}/submit',
        'api/purchasing/debit-notes/{dnId}/cancel',
        'api/purchasing/debit-notes/{dnId}/dispatch-return',
        'api/purchasing/debit-notes/{dnId}/post',
    ];

    /** @var array<string, Route> $postRoutesByUri */
    $postRoutesByUri = [];
    foreach (RouteFacade::getRoutes()->getRoutes() as $route) {
        if (str_starts_with($route->uri(), 'api/purchasing/') && in_array('POST', $route->methods(), true)) {
            $postRoutesByUri[$route->uri()] = $route;
        }
    }

    expect(array_keys($postRoutesByUri))->toEqualCanonicalizing($expectedPostUris);

    foreach ($postRoutesByUri as $uri => $route) {
        expect($route->gatherMiddleware())->toContain('idempotent');
    }
});

it('handles database unique constraint races cleanly in UpsertSupplierAction create and restore (B-14)', function (): void {
    /** @var UpsertSupplierAction $action */
    $action = app(UpsertSupplierAction::class);

    $tenant = new Tenant(['id' => '01900000-0000-7000-8000-000000000001']);
    $branch = new Branch(['id' => '01900000-0000-7000-8000-000000000002']);
    $actor = new User(['id' => '01900000-0000-7000-8000-000000000003']);
    $supplier = new Supplier([
        'id' => '01900000-0000-7000-8000-000000000004',
        'code' => 'SUP-RACE-01',
        'name' => 'PT Race Condition',
    ]);

    $pdoEx = new PDOException('SQLSTATE[23505]: Unique violation');
    $uniqueEx = new UniqueConstraintViolationException('pgsql', 'insert into suppliers ...', [], $pdoEx);

    DB::shouldReceive('transaction')->twice()->andThrow($uniqueEx);

    try {
        $createResult = $action->create($tenant, $branch, $actor, [
            'code' => 'SUP-RACE-01',
            'name' => 'PT Race Condition',
            'pic_name' => 'Budi',
            'address' => 'Jl. Sudirman 1',
        ]);
        expect($createResult['ok'])->toBeFalse();
        expect($createResult['status'])->toBe(422);
        expect($createResult['error'])->toBe('DUPLICATE_SUPPLIER_CODE');

        $restoreResult = $action->restore($tenant, $branch, $actor, $supplier);
        expect($restoreResult['ok'])->toBeFalse();
        expect($restoreResult['status'])->toBe(409);
        expect($restoreResult['error'])->toBe('SUPPLIER_CODE_CONFLICT');
    } finally {
        Mockery::close();
        Facade::clearResolvedInstance('db');
    }
});
