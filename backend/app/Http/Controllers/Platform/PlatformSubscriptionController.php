<?php

declare(strict_types=1);

namespace App\Http\Controllers\Platform;

use App\Actions\Platform\ManagePlatformSubscriptionsAction;
use App\Http\Controllers\Controller;
use App\Models\PlatformUser;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class PlatformSubscriptionController extends Controller
{
    public function __construct(
        private readonly ManagePlatformSubscriptionsAction $subscriptionsAction,
    ) {}

    public function index(Request $request): JsonResponse
    {
        return response()->json($this->subscriptionsAction->listInvoicesAndPurgeMonitor(
            status: $request->query('status') !== null ? (string) $request->query('status') : null,
        ));
    }

    public function store(Request $request): JsonResponse
    {
        /** @var PlatformUser $actor */
        $actor = $request->attributes->get('platform_user');

        $validated = $request->validate([
            'tenant_id' => ['required', 'uuid'],
            'plan_code' => ['required', 'string', 'max:30'],
            'invoice_number' => ['sometimes', 'string', 'max:60'],
            'billing_period_start' => ['required', 'date'],
            'billing_period_end' => ['required', 'date', 'after_or_equal:billing_period_start'],
            'subtotal_amount' => ['required', 'numeric', 'min:0'],
            'tax_ppn_amount' => ['sometimes', 'numeric', 'min:0'],
            'efaktur_serial' => ['nullable', 'string', 'max:60'],
            'status' => ['sometimes', 'string', 'in:DRAFT,ISSUED,PAID,OVERDUE,VOID'],
            'due_date' => ['required', 'date'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        return response()->json(
            ['invoice' => $this->subscriptionsAction->createInvoice($actor, $validated, $request->ip())],
            Response::HTTP_CREATED,
        );
    }

    public function update(Request $request, string $invoiceId): JsonResponse
    {
        /** @var PlatformUser $actor */
        $actor = $request->attributes->get('platform_user');

        $validated = $request->validate([
            'status' => ['sometimes', 'string', 'in:DRAFT,ISSUED,PAID,OVERDUE,VOID'],
            'efaktur_serial' => ['sometimes', 'nullable', 'string', 'max:60'],
            'notes' => ['sometimes', 'nullable', 'string', 'max:1000'],
        ]);

        $updated = $this->subscriptionsAction->updateInvoice($actor, $invoiceId, $validated, $request->ip());
        if ($updated === null) {
            return response()->json(['error' => 'INVOICE_NOT_FOUND', 'message' => 'Subscription invoice not found.'], Response::HTTP_NOT_FOUND);
        }

        return response()->json(['invoice' => $updated]);
    }
}
