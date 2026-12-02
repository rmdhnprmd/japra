<?php

declare(strict_types=1);

namespace App\Http\Controllers\Finance;

use App\Actions\Finance\ManageJournalEntryAction;
use App\Http\Controllers\Controller;
use App\Http\Requests\Finance\ReverseJournalRequest;
use App\Http\Requests\Finance\StoreManualJournalRequest;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\JournalEntry;
use App\Services\Rbac\OperationalAccessGuard;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

final class JournalController extends Controller
{
    public function __construct(
        private readonly OperationalAccessGuard $accessGuard,
        private readonly ManageJournalEntryAction $manageJournal,
    ) {}

    public function index(Request $request): JsonResponse
    {
        [$actor, $tenant] = $this->resolveTenant($request);
        $auth = $this->accessGuard->authorize(
            tenant: $tenant,
            actor: $actor,
            requiredPermissions: ['finance.view', 'finance.journal_create'],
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

        $branch = $auth['branch'];
        $sourceType = $request->query('source_type') ? strtoupper((string) $request->query('source_type')) : null;
        $dateFrom = isset($validated['date_from']) ? (string) $validated['date_from'] : null;
        $dateTo = isset($validated['date_to']) ? (string) $validated['date_to'] : null;

        $entries = JournalEntry::query()
            ->with(['branch:id,code,name', 'creator:id,full_name', 'lines.account:id,code,name,account_type'])
            ->where('tenant_id', $tenant->id)
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->when($sourceType !== null, static fn ($q) => $q->where('source_type', $sourceType))
            ->when($dateFrom !== null, static fn ($q) => $q->where('posting_date', '>=', $dateFrom))
            ->when($dateTo !== null, static fn ($q) => $q->where('posting_date', '<=', $dateTo))
            ->orderByDesc('posting_date')
            ->orderByDesc('created_at')
            ->limit(150)
            ->get();

        $reversedIds = DB::table('journal_entries')
            ->where('tenant_id', $tenant->id)
            ->whereNotNull('reversal_of_journal_id')
            ->pluck('reversal_of_journal_id')
            ->flip()
            ->all();

        $pendingManual = ApprovalItem::query()
            ->with(['branch:id,code,name', 'maker:id,full_name'])
            ->where('tenant_id', $tenant->id)
            ->where('subject_type', 'MANUAL_JOURNAL')
            ->whereIn('status', ['PENDING', 'ESCALATED', 'REQUEST_CHANGES'])
            ->when($branch instanceof Branch, static fn ($q) => $q->where('branch_id', $branch->id))
            ->orderByDesc('created_at')
            ->get();

        return response()->json([
            'data' => $entries->map(static fn (JournalEntry $je): array => [
                'id' => $je->id,
                'branch_id' => $je->branch_id,
                'branch_name' => $je->branch?->name,
                'journal_number' => $je->journal_number,
                'source_type' => $je->source_type,
                'source_id' => $je->source_id,
                'reversal_of_journal_id' => $je->reversal_of_journal_id,
                'is_reversed' => isset($reversedIds[$je->id]),
                'posting_date' => $je->posting_date?->toDateString(),
                'transaction_date' => $je->transaction_date?->toIso8601String(),
                'status' => $je->status,
                'description' => $je->description,
                'created_by_name' => $je->creator?->full_name,
                'lines' => $je->lines->map(static fn ($l): array => [
                    'id' => $l->id,
                    'coa_id' => $l->coa_id,
                    'coa_code' => $l->account?->code,
                    'coa_name' => $l->account?->name,
                    'debit' => (float) $l->debit,
                    'credit' => (float) $l->credit,
                    'memo' => $l->memo,
                ])->values()->all(),
            ])->values()->all(),
            'pending_manual_approvals' => $pendingManual->map(static fn (ApprovalItem $item): array => [
                'id' => $item->id,
                'branch_name' => $item->branch?->name,
                'subject_reference' => $item->subject_reference,
                'subject_summary' => $item->subject_summary,
                'amount' => (float) $item->amount,
                'status' => $item->status,
                'tier_level' => (int) $item->tier_level,
                'maker_name' => $item->maker?->full_name,
            ])->values()->all(),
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
