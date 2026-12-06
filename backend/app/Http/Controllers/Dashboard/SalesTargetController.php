<?php

declare(strict_types=1);

namespace App\Http\Controllers\Dashboard;

use App\Attributes\RequiresPrimaryRead;
use App\Http\Controllers\Controller;
use App\Services\Dashboard\SalesTargetService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Tenant Admin CRUD for monthly sales targets per active branch.
 * Strictly guarded by the `tenant.admin` middleware; Branch Managers are read-only via Dashboard summary.
 */
class SalesTargetController extends Controller
{
    public function __construct(
        private readonly SalesTargetService $salesTargetService,
    ) {}

    #[RequiresPrimaryRead]
    public function index(Request $request): JsonResponse
    {
        [, $tenant] = $this->resolveTenant($request);
        $tz = $tenant->default_timezone ?: 'Asia/Jakarta';
        $yearMonth = trim((string) $request->query('year_month', now()->setTimezone($tz)->format('Y-m')));

        if (! preg_match('/^[0-9]{4}-(0[1-9]|1[0-2])$/', $yearMonth)) {
            return response()->json([
                'message' => 'Invalid year_month format. Expected YYYY-MM.',
            ], Response::HTTP_UNPROCESSABLE_ENTITY);
        }

        return response()->json(
            $this->salesTargetService->listForMonth($tenant, $yearMonth)
        );
    }

    public function upsert(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $tz = $tenant->default_timezone ?: 'Asia/Jakarta';

        $validated = $request->validate([
            'year_month' => ['nullable', 'string', 'regex:/^[0-9]{4}-(0[1-9]|1[0-2])$/'],
            'targets' => ['required', 'array', 'min:1', 'max:100'],
            'targets.*.branch_id' => ['required', 'uuid', 'distinct'],
            'targets.*.target_amount' => ['required', 'numeric', 'min:0', 'max:99999999999999'],
            'targets.*.notes' => ['nullable', 'string', 'max:255'],
        ]);

        $yearMonth = $validated['year_month'] ?? now()->setTimezone($tz)->format('Y-m');

        return response()->json(
            $this->salesTargetService->upsertForMonth(
                $tenant,
                $actor,
                $yearMonth,
                $validated['targets'],
                $request->ip(),
            )
        );
    }
}
