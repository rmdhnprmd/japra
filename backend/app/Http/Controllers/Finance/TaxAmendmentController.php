<?php

declare(strict_types=1);

namespace App\Http\Controllers\Finance;

use App\Actions\Finance\ManageTaxAmendmentAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Finance\FileTaxAmendmentRequest;
use App\Http\Resources\Finance\TaxAmendmentResource;
use App\Models\Branch;
use App\Models\TaxAmendmentRecord;
use App\Services\Finance\FinanceDocumentPdfGenerator;
use App\Services\Finance\FinanceDocumentTraceService;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Validation\Rule;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class TaxAmendmentController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly ManageTaxAmendmentAction $taxAction,
        private readonly FinanceDocumentTraceService $traceService,
        private readonly FinanceDocumentPdfGenerator $pdfGenerator,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.view', 'finance.reconcile_bank'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'tax_amendment_record');
        }

        $branch = $auth['branch'];
        $records = TaxAmendmentRecord::query()
            ->with(['branch:id,code,name', 'filer:id,full_name'])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderByDesc('created_at')
            ->limit(100)
            ->get();

        return response()->json([
            'data' => $records->map(static fn (TaxAmendmentRecord $r): array => TaxAmendmentResource::format($r))->values()->all(),
        ]);
    }

    public function show(Request $request, string $recordId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $record = TaxAmendmentRecord::query()
            ->with(['branch:id,code,name', 'filer:id,full_name'])
            ->where('tenant_id', $tenant->id)
            ->find($recordId);

        if (! $record instanceof TaxAmendmentRecord) {
            return response()->json(['error' => 'TAX_AMENDMENT_NOT_FOUND', 'message' => 'Tax amendment record not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.view', 'finance.reconcile_bank', 'finance.export', 'finance.journal_create'],
            requestedBranchId: $record->branch_id,
            isMutation: false,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'tax_amendment_record', $record->id);
        }

        $trace = $this->traceService->forTaxAmendment($record, $actor);

        return response()->json([
            'data' => TaxAmendmentResource::formatDetail($record, $trace, []),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $validated = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'pos_order_id' => ['nullable', 'uuid', Rule::exists('pos_orders', 'id')->where('tenant_id', $tenant->id)],
            'original_period_ym' => ['required', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'],
            'amended_period_ym' => ['nullable', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'],
            'tax_type' => ['nullable', 'string', 'in:PPN,PB1,PPH21,PPH23'],
            'dpp_amount' => ['required', 'numeric', 'min:0'],
            'tax_amount' => ['required', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.reconcile_bank', 'finance.journal_create'],
            requestedBranchId: $validated['branch_id'] ?? null,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'tax_amendment_record');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $record = $this->taxAction->create($tenant, $branch, $actor, $validated, $request->ip());

        return response()->json(['data' => $record], Response::HTTP_CREATED);
    }

    public function file(FileTaxAmendmentRequest $request, string $recordId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $record = TaxAmendmentRecord::query()->where('tenant_id', $tenant->id)->find($recordId);
        if (! $record instanceof TaxAmendmentRecord) {
            return response()->json(['error' => 'TAX_AMENDMENT_NOT_FOUND', 'message' => 'Tax amendment record not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.reconcile_bank', 'finance.journal_create'],
            requestedBranchId: $record->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'tax_amendment_record', $record->id);
        }

        $result = $this->taxAction->fileAmendment($tenant, $actor, $record, $request->validated(), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'tax_amendment_record', $record->id);
        }

        return response()->json(['data' => $result['record']]);
    }

    public function update(Request $request, string $recordId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $record = TaxAmendmentRecord::query()->where('tenant_id', $tenant->id)->find($recordId);
        if (! $record instanceof TaxAmendmentRecord) {
            return response()->json(['error' => 'TAX_AMENDMENT_NOT_FOUND', 'message' => 'Tax amendment record not found.'], Response::HTTP_NOT_FOUND);
        }

        $validated = $request->validate([
            'original_period_ym' => ['required', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'],
            'amended_period_ym' => ['required', 'regex:/^\d{4}-(0[1-9]|1[0-2])$/'],
            'tax_type' => ['required', 'string', 'in:PPN,PB1,PPH21,PPH23'],
            'dpp_amount' => ['required', 'numeric', 'min:0'],
            'tax_amount' => ['required', 'numeric', 'min:0'],
            'notes' => ['nullable', 'string', 'max:500'],
        ]);

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.reconcile_bank', 'finance.journal_create'],
            requestedBranchId: $record->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'tax_amendment_record', $record->id);
        }

        $result = $this->taxAction->updateDraft($tenant, $actor, $record, $validated, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'tax_amendment_record', $record->id);
        }

        return response()->json(['data' => TaxAmendmentResource::format($result['record'])]);
    }

    public function destroy(Request $request, string $recordId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $record = TaxAmendmentRecord::query()->where('tenant_id', $tenant->id)->find($recordId);
        if (! $record instanceof TaxAmendmentRecord) {
            return response()->json(['error' => 'TAX_AMENDMENT_NOT_FOUND', 'message' => 'Tax amendment record not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.reconcile_bank', 'finance.journal_create'],
            requestedBranchId: $record->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'tax_amendment_record', $record->id);
        }

        $result = $this->taxAction->deleteDraft($tenant, $actor, $record, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'tax_amendment_record', $record->id);
        }

        return response()->json(['deleted_id' => $result['deleted_id']]);
    }

    public function exportCsv(Request $request, string $recordId): StreamedResponse|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $record = TaxAmendmentRecord::query()->where('tenant_id', $tenant->id)->with('branch:id,code,name')->find($recordId);
        if (! $record instanceof TaxAmendmentRecord) {
            return response()->json(['error' => 'TAX_AMENDMENT_NOT_FOUND', 'message' => 'Tax amendment record not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.view', 'finance.export', 'finance.reconcile_bank'],
            requestedBranchId: $record->branch_id,
            isMutation: false,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'tax_amendment_record', $record->id);
        }

        return TaxAmendmentResource::streamCsv($record);
    }

    public function pdf(Request $request, string $recordId): HttpResponse|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $record = TaxAmendmentRecord::query()
            ->with(['branch.businessUnit', 'filer:id,full_name'])
            ->where('tenant_id', $tenant->id)
            ->find($recordId);
        if (! $record instanceof TaxAmendmentRecord) {
            return response()->json(['error' => 'TAX_AMENDMENT_NOT_FOUND', 'message' => 'Tax amendment record not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.view', 'finance.export', 'finance.reconcile_bank', 'finance.journal_create'],
            requestedBranchId: $record->branch_id,
            isMutation: false,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'tax_amendment_record', $record->id);
        }

        $bytes = $this->pdfGenerator->generateTaxAmendmentDraft($tenant, $record);
        $filename = $this->pdfGenerator->buildFilename(
            'spt-pembetulan',
            strtolower((string) ($record->tax_type ?: 'tax')).'-'.$record->original_period_ym,
        );

        return response($bytes, Response::HTTP_OK, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
        ]);
    }
}
