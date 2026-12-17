<?php

declare(strict_types=1);

namespace App\Http\Controllers\Purchasing;

use App\Actions\Purchasing\ManageDebitNoteAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Purchasing\StoreDebitNoteRequest;
use App\Http\Requests\Purchasing\UpdateDebitNoteRequest;
use App\Http\Resources\Purchasing\DebitNoteResource;
use App\Models\Branch;
use App\Models\DebitNote;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Purchasing\DebitNotePdfGenerator;
use App\Services\Purchasing\PurchasingExportCsvGenerator;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Symfony\Component\HttpFoundation\Response;

final class DebitNoteController extends Controller
{
    private const VIEW_PERMISSIONS = ['purchasing.view', 'purchasing.create_po', 'purchasing.receive_grn', 'purchasing.verify_3way', 'finance.view'];

    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly ManageDebitNoteAction $manageDn,
        private readonly DebitNoteResource $resource,
        private readonly DebitNotePdfGenerator $pdfGenerator,
        private readonly PurchasingExportCsvGenerator $csvGenerator,
    ) {}

    public function index(Request $request): JsonResponse
    {
        $ctx = $this->authorizeList($request);

        return $ctx instanceof JsonResponse ? $ctx : response()->json($this->resource->indexPayload($request, $ctx[0], $ctx[1]));
    }

    public function exportCsv(Request $request): HttpResponse|JsonResponse
    {
        $ctx = $this->authorizeList($request);

        return $ctx instanceof JsonResponse ? $ctx : $this->csvGenerator->debitNotesResponse($this->resource->exportRows($request, $ctx[0], $ctx[1]), $ctx[1]);
    }

    public function show(Request $request, string $dnId): JsonResponse
    {
        $resolved = $this->authorizeAndFind($request, $dnId, self::VIEW_PERMISSIONS, false, DebitNoteResource::relations());

        return $resolved instanceof JsonResponse ? $resolved : response()->json($this->resource->detailPayload($resolved[2], $resolved[1], $resolved[0]));
    }

    public function downloadPdf(Request $request, string $dnId): HttpResponse|JsonResponse
    {
        $resolved = $this->authorizeAndFind($request, $dnId, self::VIEW_PERMISSIONS, false);

        return $resolved instanceof JsonResponse ? $resolved : response($this->pdfGenerator->generate($resolved[1], $resolved[2]), Response::HTTP_OK, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.A4PdfHelper::sanitizePdfFilename((string) $resolved[2]->dn_number, 'debit-note').'"',
        ]);
    }

    public function store(StoreDebitNoteRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();
        $auth = $this->accessGuard->authorize($tenant, $actor, ['purchasing.create_po'], isset($data['branch_id']) ? (string) $data['branch_id'] : null, true, true);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'debit_note');
        }
        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->manageDn->create($tenant, $branch, $actor, $data, $request->ip());

        return $result['ok'] ? response()->json(['data' => $this->resource->formatDebitNote($result['debit_note'])], Response::HTTP_CREATED) : $this->respondFailure($result, $request, $actor, 'debit_note');
    }

    public function update(UpdateDebitNoteRequest $request, string $dnId): JsonResponse
    {
        return $this->runMutation($request, $dnId, ['purchasing.create_po'], fn (Tenant $t, User $u, DebitNote $dn): array => $this->manageDn->update($t, $u, $dn, $request->validated(), $request->ip()));
    }

    public function submit(Request $request, string $dnId): JsonResponse
    {
        return $this->runMutation($request, $dnId, ['purchasing.create_po'], fn (Tenant $t, User $u, DebitNote $dn, Branch $b): array => $this->manageDn->submit($t, $b, $u, $dn, $request->ip()), fn (array $r): array => ['data' => $this->resource->formatDebitNote($r['debit_note']), 'approval_item_id' => $r['approval_item_id']], requireBranch: true);
    }

    public function cancel(Request $request, string $dnId): JsonResponse
    {
        $reason = $request->input('reason') ? (string) $request->input('reason') : null;

        return $this->runMutation($request, $dnId, ['purchasing.create_po'], fn (Tenant $t, User $u, DebitNote $dn): array => $this->manageDn->cancel($t, $u, $dn, $reason, $request->ip()));
    }

    public function dispatchReturn(Request $request, string $dnId): JsonResponse
    {
        return $this->runMutation($request, $dnId, ['purchasing.receive_grn', 'inventory.receive_stock'], fn (Tenant $t, User $u, DebitNote $dn, Branch $b): array => $this->manageDn->dispatchReturn($t, $b, $u, $dn, $request->ip()), requireBranch: true);
    }

    public function postAdjustment(Request $request, string $dnId): JsonResponse
    {
        return $this->runMutation($request, $dnId, ['purchasing.verify_3way', 'finance.journal_create'], fn (Tenant $t, User $u, DebitNote $dn, Branch $b): array => $this->manageDn->postAdjustment($t, $b, $u, $dn, $request->ip()), requireBranch: true);
    }

    /** @return array{0: Tenant, 1: ?Branch}|JsonResponse */
    private function authorizeList(Request $request): array|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize($tenant, $actor, self::VIEW_PERMISSIONS, $request->query('branch_id') ? (string) $request->query('branch_id') : null, false, false);

        return ! $auth['ok'] ? $this->respondFailure($auth, $request, $actor, 'debit_note') : [$tenant, $auth['branch'] instanceof Branch ? $auth['branch'] : null];
    }

    /** @param list<string> $permissions */
    private function runMutation(Request $request, string $dnId, array $permissions, callable $action, ?callable $formatter = null, bool $requireBranch = false): JsonResponse
    {
        $resolved = $this->authorizeAndFind($request, $dnId, $permissions, true);
        if ($resolved instanceof JsonResponse) {
            return $resolved;
        }
        [$actor, $tenant, $dn, $branch] = $resolved;
        $branch = $requireBranch ? ($branch ?? Branch::query()->where('tenant_id', $tenant->id)->findOrFail($dn->branch_id)) : $branch;
        $result = $action($tenant, $actor, $dn, $branch);

        return ! $result['ok'] ? $this->respondFailure($result, $request, $actor, 'debit_note', $dn->id) : response()->json($formatter !== null ? $formatter($result) : ['data' => $this->resource->formatDebitNote($result['debit_note'])]);
    }

    /** @param list<string> $permissions @param list<string> $with @return array{0: User, 1: Tenant, 2: DebitNote, 3: ?Branch}|JsonResponse */
    private function authorizeAndFind(Request $request, string $dnId, array $permissions, bool $isMutation, array $with = []): array|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $requestedBranchId = $request->query('branch_id') ?? $request->input('branch_id');
        $auth = $this->accessGuard->authorize($tenant, $actor, $permissions, $requestedBranchId ? (string) $requestedBranchId : null, $isMutation, $isMutation && $actor->acting_as_bm_branch_id !== null);
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'debit_note', $dnId);
        }
        $branch = $auth['branch'];
        $dn = DebitNote::query()->when($with !== [], static fn ($q) => $q->with($with))->where('tenant_id', $tenant->id)->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))->find($dnId);

        return $dn instanceof DebitNote ? [$actor, $tenant, $dn, $branch] : response()->json(['error' => 'DN_NOT_FOUND', 'message' => 'Debit Note not found.'], Response::HTTP_NOT_FOUND);
    }
}
