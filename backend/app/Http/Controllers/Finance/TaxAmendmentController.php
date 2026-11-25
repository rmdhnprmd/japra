<?php

declare(strict_types=1);

namespace App\Http\Controllers\Finance;

use App\Actions\Finance\ManageTaxAmendmentAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Finance\FileTaxAmendmentRequest;
use App\Models\Branch;
use App\Models\TaxAmendmentRecord;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class TaxAmendmentController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly ManageTaxAmendmentAction $taxAction,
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
            'data' => $records->map(static fn (TaxAmendmentRecord $r): array => [
                'id' => $r->id,
                'branch_id' => $r->branch_id,
                'branch_name' => $r->branch?->name,
                'pos_order_id' => $r->pos_order_id,
                'original_period_ym' => $r->original_period_ym,
                'amended_period_ym' => $r->amended_period_ym,
                'tax_type' => $r->tax_type,
                'dpp_amount' => (float) $r->dpp_amount,
                'tax_amount' => (float) $r->tax_amount,
                'status' => $r->status,
                'bpe_number' => $r->bpe_number,
                'filed_by_name' => $r->filer?->full_name,
                'filed_at' => $r->filed_at?->toIso8601String(),
                'notes' => $r->notes,
                'created_at' => $r->created_at?->toIso8601String(),
            ])->values()->all(),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $validated = $request->validate([
            'branch_id' => ['nullable', 'uuid'],
            'pos_order_id' => ['nullable', 'uuid'],
            'original_period_ym' => ['required', 'regex:/^\d{4}-\d{2}$/'],
            'amended_period_ym' => ['nullable', 'regex:/^\d{4}-\d{2}$/'],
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

        if ($record->status === 'TAX_RETROACTIVE_AMENDMENT_REQUIRED') {
            $record->forceFill(['status' => 'EXPORTED_DRAFT'])->save();
        }

        return response()->streamDownload(static function () use ($record): void {
            $out = fopen('php://output', 'w');
            if ($out === false) {
                return;
            }
            fputcsv($out, ['id', 'branch_code', 'original_period_ym', 'amended_period_ym', 'tax_type', 'dpp_amount', 'tax_amount', 'status', 'bpe_number']);
            fputcsv($out, [
                $record->id,
                $record->branch?->code ?? '',
                $record->original_period_ym,
                $record->amended_period_ym,
                $record->tax_type,
                $record->dpp_amount,
                $record->tax_amount,
                $record->status,
                $record->bpe_number ?? '',
            ]);
            fclose($out);
        }, "spt-pembetulan-{$record->original_period_ym}.csv", ['Content-Type' => 'text/csv']);
    }
}
