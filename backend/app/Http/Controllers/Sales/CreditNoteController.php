<?php

declare(strict_types=1);

namespace App\Http\Controllers\Sales;

use App\Actions\Sales\ManageCreditNoteAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Sales\StoreCreditNoteRequest;
use App\Http\Requests\Sales\UpdateCreditNoteRequest;
use App\Http\Resources\Sales\CreditNoteResource;
use App\Models\Branch;
use App\Models\CreditNote;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Rbac\BranchRoleDirectoryService;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Sales\CreditNotePdfGenerator;
use App\Services\Sales\SalesExportCsvGenerator;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Symfony\Component\HttpFoundation\Response;

final class CreditNoteController extends Controller
{
    private const VIEW_PERMISSIONS = ['sales.view', 'sales.create_order', 'sales.create_invoice', 'sales.verify_ar', 'inventory.receive_stock', 'finance.view'];

    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly BranchRoleDirectoryService $roleDirectory,
        private readonly ManageCreditNoteAction $manageCn,
        private readonly CreditNotePdfGenerator $pdfGenerator,
        private readonly CreditNoteResource $resource,
        private readonly SalesExportCsvGenerator $csvGenerator,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::VIEW_PERMISSIONS, $request->query('branch_id') ? (string) $request->query('branch_id') : null, false, false);

        return $auth['ok'] ? $this->resource->indexResponse($request, $tenant, $auth['branch']) : $this->respondFailure($auth, $request, $actor, 'credit_note');
    }

    public function exportCsv(Request $request): HttpResponse|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::VIEW_PERMISSIONS, $request->query('branch_id') ? (string) $request->query('branch_id') : null, false, false);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'credit_note');
        }
        $branch = $auth['branch'] instanceof Branch ? $auth['branch'] : null;

        return $this->csvGenerator->creditNotesResponse($this->resource->exportRows($request, $tenant, $branch), $branch);
    }

    public function show(Request $request, string $cnId): JsonResponse
    {
        $resolved = $this->findAndAuthorizeCreditNote($request, $cnId, self::VIEW_PERMISSIONS, false, CreditNoteResource::relations());

        return $resolved instanceof JsonResponse ? $resolved : response()->json($this->resource->detailPayload($resolved[2], $resolved[1], $resolved[0]));
    }

    public function downloadPdf(Request $request, string $cnId): HttpResponse|JsonResponse
    {
        $resolved = $this->findAndAuthorizeCreditNote($request, $cnId, self::VIEW_PERMISSIONS, false);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }
        [, $tenant, $cn] = $resolved;

        return response($this->pdfGenerator->generate($tenant, $cn), Response::HTTP_OK, ['Content-Type' => 'application/pdf', 'Content-Disposition' => 'attachment; filename="'.A4PdfHelper::sanitizePdfFilename((string) $cn->cn_number, 'credit-note').'"']);
    }

    public function store(StoreCreditNoteRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();
        $auth = $this->accessGuard->authorize($tenant, $actor, ['sales.create_order'], isset($data['branch_id']) ? (string) $data['branch_id'] : null, true, true);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'credit_note');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->manageCn->create($tenant, $branch, $actor, $data, $request->ip());

        return $result['ok']
            ? response()->json(['data' => $this->resource->serializeCreditNote($result['credit_note'])], Response::HTTP_CREATED)
            : $this->respondFailure($result, $request, $actor, 'credit_note');
    }

    public function update(UpdateCreditNoteRequest $request, string $cnId): JsonResponse
    {
        return $this->runCnMutation($request, $cnId, fn (Tenant $t, User $u, CreditNote $cn): array => $this->manageCn->update($t, $u, $cn, $request->validated(), $request->ip()));
    }

    public function submit(Request $request, string $cnId): JsonResponse
    {
        return $this->runCnMutation($request, $cnId, fn (Tenant $t, User $u, CreditNote $cn, ?Branch $b): array => $this->manageCn->submit($t, $b, $u, $cn, $request->ip()), fn (array $r): array => ['data' => $this->resource->serializeCreditNote($r['credit_note']), 'approval_item_id' => $r['approval_item_id']], requireResolvedBranch: true);
    }

    public function cancel(Request $request, string $cnId): JsonResponse
    {
        return $this->runCnMutation($request, $cnId, fn (Tenant $t, User $u, CreditNote $cn): array => $this->manageCn->cancel($t, $u, $cn, $request->ip()));
    }

    public function postReversal(Request $request, string $cnId): JsonResponse
    {
        [$actor] = $this->resolveTenant($request);
        $actor->loadMissing('roles');
        $isBm = ! $actor->isTenantAdmin() && $actor->hasRole('BRANCH_MANAGER');
        $perms = $isBm ? ['sales.verify_ar', 'finance.journal_create', 'approvals.approve_level1'] : ['sales.verify_ar', 'finance.journal_create'];

        return $this->runCnMutation($request, $cnId, fn (Tenant $t, User $u, CreditNote $cn, ?Branch $b): array => $this->manageCn->postReversal($t, $b, $u, $cn, $request->ip()), null, $perms, true, $isBm);
    }

    /** @param list<string> $requiredPermissions */
    private function runCnMutation(Request $request, string $cnId, callable $action, ?callable $formatter = null, array $requiredPermissions = ['sales.create_order'], bool $requireResolvedBranch = false, bool $bmConflictCheck = false): JsonResponse
    {
        $resolved = $this->findAndAuthorizeCreditNote($request, $cnId, $requiredPermissions, true, bmConflictCheck: $bmConflictCheck);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }
        [$actor, $tenant, $cn, $branch] = $resolved;
        $branch = $requireResolvedBranch ? ($branch ?? Branch::query()->where('tenant_id', $tenant->id)->findOrFail($cn->branch_id)) : $branch;
        $result = $action($tenant, $actor, $cn, $branch);
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'credit_note', $cn->id);
        }

        return response()->json($formatter !== null ? $formatter($result) : ['data' => $this->resource->serializeCreditNote($result['credit_note'])]);
    }

    /** @param list<string> $requiredPermissions @param list<string> $with @return array{0: User, 1: Tenant, 2: CreditNote, 3: ?Branch}|JsonResponse */
    private function findAndAuthorizeCreditNote(Request $request, string $cnId, array $requiredPermissions, bool $isMutation, array $with = [], bool $bmConflictCheck = false): array|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $requestedBranchId = $request->query('branch_id') ?? $request->input('branch_id');
        $auth = $this->accessGuard->authorize($tenant, $actor, $requiredPermissions, $requestedBranchId ? (string) $requestedBranchId : null, $isMutation, $isMutation && $actor->acting_as_bm_branch_id !== null);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'credit_note', $cnId);
        }

        $branch = $auth['branch'];
        if ($bmConflictCheck && $branch instanceof Branch && $this->roleDirectory->hasActiveAccountant($tenant->id, $branch->id)) {
            $strictAuth = $this->accessGuard->authorize($tenant, $actor, ['sales.verify_ar', 'finance.journal_create'], $branch->id, true, true);
            if (! $strictAuth['ok']) {
                return $this->respondFailure($strictAuth, $request, $actor, 'credit_note', $cnId);
            }
        }

        $cn = CreditNote::query()->when($with !== [], static fn ($q) => $q->with($with))->where('tenant_id', $tenant->id)->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))->find($cnId);

        return $cn instanceof CreditNote ? [$actor, $tenant, $cn, $branch] : response()->json(['error' => 'CN_NOT_FOUND', 'message' => 'Credit Note not found.'], Response::HTTP_NOT_FOUND);
    }
}
