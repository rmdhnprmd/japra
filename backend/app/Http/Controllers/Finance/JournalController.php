<?php

declare(strict_types=1);

namespace App\Http\Controllers\Finance;

use App\Actions\Finance\ManageJournalEntryAction;
use App\Attributes\StreamedRoute;
use App\Http\Controllers\Controller;
use App\Http\Requests\Finance\ReverseJournalRequest;
use App\Http\Requests\Finance\StoreManualJournalRequest;
use App\Http\Resources\Finance\JournalEntryResource;
use App\Models\Branch;
use App\Models\JournalEntry;
use App\Services\Finance\FinanceDocumentPdfGenerator;
use App\Services\Finance\FinanceDocumentTraceService;
use App\Services\Rbac\OperationalAccessGuard;
use App\Services\Shared\Documents\DocumentAuditTimelineLoader;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

final class JournalController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly ManageJournalEntryAction $manageJournal,
        private readonly FinanceDocumentTraceService $traceService,
        private readonly DocumentAuditTimelineLoader $auditTimelineLoader,
        private readonly FinanceDocumentPdfGenerator $pdfGenerator,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            $tenant,
            $actor,
            ['finance.view', 'finance.journal_create'],
            $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            false,
            false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'journal_entry');
        }

        $validated = $request->validate([
            'date_from' => ['nullable', 'date_format:Y-m-d'],
            'date_to' => $request->filled('date_from')
                ? ['nullable', 'date_format:Y-m-d', 'after_or_equal:date_from']
                : ['nullable', 'date_format:Y-m-d'],
        ]);

        return response()->json(JournalEntryResource::indexPayload(
            $tenant->id,
            $auth['branch'],
            $request->query('source_type') ? strtoupper((string) $request->query('source_type')) : null,
            isset($validated['date_from']) ? (string) $validated['date_from'] : null,
            isset($validated['date_to']) ? (string) $validated['date_to'] : null,
        ));
    }

    #[StreamedRoute]
    public function exportCsv(Request $request): StreamedResponse|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.view', 'finance.export', 'finance.journal_create'],
            requestedBranchId: $request->query('branch_id') ? (string) $request->query('branch_id') : null,
            isMutation: false,
            requireBranch: false,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'journal_entry');
        }

        $validated = $request->validate([
            'date_from' => ['nullable', 'date_format:Y-m-d'],
            'date_to' => $request->filled('date_from')
                ? ['nullable', 'date_format:Y-m-d', 'after_or_equal:date_from']
                : ['nullable', 'date_format:Y-m-d'],
        ]);

        return JournalEntryResource::streamCsv(
            tenantId: $tenant->id,
            branch: $auth['branch'],
            sourceType: $request->query('source_type') ? strtoupper((string) $request->query('source_type')) : null,
            dateFrom: isset($validated['date_from']) ? (string) $validated['date_from'] : null,
            dateTo: isset($validated['date_to']) ? (string) $validated['date_to'] : null,
        );
    }

    public function show(Request $request, string $journalId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $entry = JournalEntry::query()
            ->with([
                'branch:id,code,name',
                'creator:id,full_name',
                'lines.account:id,code,name,account_type',
                'lines.costCenter:id,code,name,center_type',
                'lines.department:id,code,name',
                'lines.project:id,project_code,name',
                'reversalEntry:id,journal_number,posting_date,created_at',
                'parentEntry:id,journal_number,posting_date,created_at',
            ])
            ->where('tenant_id', $tenant->id)
            ->find($journalId);

        if (! $entry instanceof JournalEntry) {
            return response()->json(['error' => 'JOURNAL_NOT_FOUND', 'message' => 'Journal entry not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.view', 'finance.journal_create'],
            requestedBranchId: $entry->branch_id,
            isMutation: false,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'journal_entry', $entry->id);
        }

        $reversedIds = $entry->reversalEntry instanceof JournalEntry ? [$entry->id => true] : [];
        $trace = $this->traceService->forJournalEntry($entry, $actor);
        $auditTimeline = ($entry->source_type === 'MANUAL' && $entry->source_id !== null)
            ? $this->auditTimelineLoader->loadByApprovalIds($tenant->id, [(string) $entry->source_id])
            : [];

        return response()->json([
            'data' => JournalEntryResource::formatDetail($entry, $reversedIds, $trace, $auditTimeline),
        ]);
    }

    public function pdf(Request $request, string $journalId): HttpResponse|JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $entry = JournalEntry::query()
            ->with([
                'branch.businessUnit',
                'creator:id,full_name',
                'lines.account:id,code,name,account_type',
                'lines.costCenter:id,code,name,center_type',
                'lines.department:id,code,name',
                'lines.project:id,project_code,name',
                'reversalEntry:id,journal_number,posting_date,created_at',
                'parentEntry:id,journal_number,posting_date,created_at',
            ])
            ->where('tenant_id', $tenant->id)
            ->find($journalId);

        if (! $entry instanceof JournalEntry) {
            return response()->json(['error' => 'JOURNAL_NOT_FOUND', 'message' => 'Journal entry not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.view', 'finance.export', 'finance.journal_create'],
            requestedBranchId: $entry->branch_id,
            isMutation: false,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'journal_entry', $entry->id);
        }

        $bytes = $this->pdfGenerator->generateJournalVoucher($tenant, $entry);
        $filename = $this->pdfGenerator->buildFilename('journal-voucher', (string) ($entry->journal_number ?: $entry->id));

        return response($bytes, Response::HTTP_OK, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$filename.'"',
        ]);
    }

    public function store(StoreManualJournalRequest $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $data = $request->validated();

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.journal_create', 'approvals.approve_level1'],
            requestedBranchId: isset($data['branch_id']) ? (string) $data['branch_id'] : null,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'journal_entry');
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->manageJournal->submitManualJournal($tenant, $branch, $actor, $data, $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'journal_entry');
        }

        return response()->json([
            'approval_item_id' => $result['approval_item']->id,
            'status' => $result['approval_item']->status,
            'tier_level' => (int) $result['approval_item']->tier_level,
        ], Response::HTTP_CREATED);
    }

    public function reverse(ReverseJournalRequest $request, string $journalId): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $original = JournalEntry::query()->where('tenant_id', $tenant->id)->find($journalId);
        if (! $original instanceof JournalEntry) {
            return response()->json(['error' => 'JOURNAL_NOT_FOUND', 'message' => 'Journal entry not found.'], Response::HTTP_NOT_FOUND);
        }

        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.journal_create', 'approvals.approve_level1'],
            requestedBranchId: $original->branch_id,
            isMutation: true,
            requireBranch: true,
        );
        if (! $auth['ok']) {
            return $this->respondFailure($auth, $request, $actor, 'journal_entry', $original->id);
        }

        /** @var Branch $branch */
        $branch = $auth['branch'];
        $result = $this->manageJournal->reverse($tenant, $branch, $actor, $original, $request->validated(), $request->ip());
        if (! $result['ok']) {
            return $this->respondFailure($result, $request, $actor, 'journal_entry', $original->id);
        }

        return response()->json(['data' => $result['reversal']], Response::HTTP_CREATED);
    }
}
