<?php

declare(strict_types=1);

namespace App\Http\Controllers\Workspace;

use App\Attributes\RequiresPrimaryRead;
use App\Http\Controllers\Controller;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Billing\TenantBillingService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Tenant Self-Service Billing Portal, Usage Metering & Xendit Checkout (L2-PLAT-03 / L2-WKS-02).
 */
final class WorkspaceBillingController extends Controller
{
    public function __construct(
        private readonly TenantBillingService $billingService,
    ) {}

    #[RequiresPrimaryRead]
    public function overview(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $tenant = Tenant::find($actor->tenant_id);

        if (! $tenant instanceof Tenant) {
            return response()->json([
                'error' => 'TENANT_NOT_FOUND',
                'message' => 'Workspace tenant could not be resolved.',
            ], Response::HTTP_NOT_FOUND);
        }

        return response()->json($this->billingService->overview($tenant));
    }

    #[RequiresPrimaryRead]
    public function invoices(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $tenant = Tenant::find($actor->tenant_id);

        if (! $tenant instanceof Tenant) {
            return response()->json([
                'error' => 'TENANT_NOT_FOUND',
                'message' => 'Workspace tenant could not be resolved.',
            ], Response::HTTP_NOT_FOUND);
        }

        return response()->json([
            'invoices' => $this->billingService->listInvoices($tenant),
        ]);
    }

    public function checkout(Request $request): JsonResponse
    {
        /** @var User $actor */
        $actor = $request->user();
        $tenant = Tenant::find($actor->tenant_id);

        if (! $tenant instanceof Tenant) {
            return response()->json([
                'error' => 'TENANT_NOT_FOUND',
                'message' => 'Workspace tenant could not be resolved.',
            ], Response::HTTP_NOT_FOUND);
        }

        $validated = $request->validate([
            'plan_code' => ['required', 'string', 'max:30'],
            'billing_cycle' => ['required', 'string', 'in:MONTHLY,ANNUAL,monthly,annual'],
            'branch_count' => ['nullable', 'integer', 'min:1', 'max:500'],
        ]);

        $result = $this->billingService->initiateCheckout(
            tenant: $tenant,
            actor: $actor,
            input: [
                'plan_code' => (string) $validated['plan_code'],
                'billing_cycle' => (string) $validated['billing_cycle'],
                'branch_count' => isset($validated['branch_count']) ? (int) $validated['branch_count'] : null,
            ],
            ipAddress: $request->ip(),
        );

        return response()->json($result['body'], $result['http_status']);
    }
}
