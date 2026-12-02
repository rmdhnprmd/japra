<?php

declare(strict_types=1);

use App\Actions\Purchasing\RecordGrnAction;
use App\Models\Branch;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Routing\Route;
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
