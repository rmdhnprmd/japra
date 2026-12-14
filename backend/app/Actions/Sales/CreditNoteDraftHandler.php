<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Data\StructuredBlockPayload;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\CreditNote;
use App\Models\SalesInvoice;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Handles B2B Credit Note draft lifecycle: create, update, submit for approval, and cancel.
 */
final class CreditNoteDraftHandler
{
    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly CreditNoteSupport $cnSupport,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, credit_note: CreditNote}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function create(Tenant $tenant, Branch $branch, User $actor, array $data, ?string $ipAddress = null): array
    {
        $invoice = SalesInvoice::query()->where('tenant_id', $tenant->id)->find($data['sales_invoice_id']);
        if (! $invoice instanceof SalesInvoice) {
            return $this->cnSupport->fail(Response::HTTP_NOT_FOUND, 'INVOICE_NOT_FOUND', 'Sales Invoice not found.');
        }

        if ($invoice->branch_id !== $branch->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $invoice->branch_id)];
        }

        if (! $this->cnSupport->isCreditableInvoice($invoice)) {
            return $this->cnSupport->notCreditableError('Cannot create Credit Note on DRAFT or VOIDED invoice.');
        }

        if ($productError = $this->cnSupport->validateProductIds($tenant->id, $data['lines'])) {
            return $productError;
        }

        ['lines' => $preparedLines, 'total' => $total] = $this->cnSupport->prepareLines($data['lines']);

        return DB::transaction(function () use ($tenant, $branch, $actor, $invoice, $data, $preparedLines, $total, $ipAddress): array {
            $lockedInvoice = $this->cnSupport->lockInvoice($tenant->id, $invoice->id);
            if (! $this->cnSupport->isCreditableInvoice($lockedInvoice)) {
                return $this->cnSupport->notCreditableError('Cannot create Credit Note on DRAFT or VOIDED invoice.');
            }

            $remaining = $this->cnSupport->remainingCreditableBalance($tenant->id, $lockedInvoice);
            if ($total > $remaining + 0.0001) {
                return $this->cnSupport->exceedsBalanceError($total, $remaining);
            }

            $cn = CreditNote::create([
                'id' => Uuid::v7()->toRfc4122(),
                'tenant_id' => $tenant->id,
                'branch_id' => $branch->id,
                'sales_invoice_id' => $lockedInvoice->id,
                'cn_number' => $this->numberGenerator->next($tenant->id, 'credit_notes', 'cn_number', 'CN'),
                'status' => 'DRAFT',
                'total_amount' => number_format($total, 4, '.', ''),
                'reason' => trim((string) $data['reason']),
                'notes' => $data['notes'] ?? null,
                'created_by' => $actor->id,
                'is_sample_data' => false,
            ]);

            $this->cnSupport->syncLines($tenant->id, $cn, $preparedLines, replaceExisting: false);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $branch->id,
                actorId: $actor->id,
                eventType: 'CREDIT_NOTE_DRAFT_CREATED',
                targetType: 'credit_note',
                targetId: $cn->id,
                auditMetadata: ['cn_number' => $cn->cn_number, 'total_amount' => $total],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'credit_note' => $cn->load(ManageCreditNoteAction::API_RELATIONS)];
        });
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, credit_note: CreditNote}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function update(Tenant $tenant, User $actor, CreditNote $cn, array $data, ?string $ipAddress = null): array
    {
        if ($productError = $this->cnSupport->validateProductIds($tenant->id, $data['lines'])) {
            return $productError;
        }

        ['lines' => $preparedLines, 'total' => $total] = $this->cnSupport->prepareLines($data['lines']);

        return DB::transaction(function () use ($tenant, $actor, $cn, $data, $preparedLines, $total, $ipAddress): array {
            [$lockedInvoice, $lockedCn] = $this->lockInvoiceBeforeCreditNote($tenant->id, $cn);

            if (! $lockedCn instanceof CreditNote) {
                return $this->cnSupport->fail(Response::HTTP_NOT_FOUND, 'CN_NOT_FOUND', 'Credit Note not found.');
            }

            if ($lockedCn->status !== 'DRAFT') {
                return $this->cnSupport->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'CN_NOT_EDITABLE', 'Only DRAFT Credit Notes can be edited.');
            }

            if (! $this->cnSupport->isCreditableInvoice($lockedInvoice)) {
                return $this->cnSupport->notCreditableError('Cannot update Credit Note on DRAFT or VOIDED invoice.');
            }

            $remaining = $this->cnSupport->remainingCreditableBalance($tenant->id, $lockedInvoice, $lockedCn->id);
            if ($total > $remaining + 0.0001) {
                return $this->cnSupport->exceedsBalanceError($total, $remaining);
            }

            $notes = isset($data['notes']) ? trim((string) $data['notes']) : '';
            $lockedCn->forceFill([
                'reason' => trim((string) $data['reason']),
                'notes' => $notes !== '' ? $notes : null,
                'total_amount' => number_format($total, 4, '.', ''),
            ])->save();

            $this->cnSupport->syncLines($tenant->id, $lockedCn, $preparedLines, replaceExisting: true);

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $lockedCn->branch_id,
                actorId: $actor->id,
                eventType: 'CREDIT_NOTE_DRAFT_UPDATED',
                targetType: 'credit_note',
                targetId: $lockedCn->id,
                auditMetadata: [
                    'cn_number' => $lockedCn->cn_number,
                    'total_amount' => $total,
                    'line_count' => count($preparedLines),
                ],
                ipAddress: $ipAddress,
            );

            return [
                'ok' => true,
                'credit_note' => $this->cnSupport->freshCreditNote($lockedCn),
            ];
        });
    }

    /**
     * @return array{ok: true, credit_note: CreditNote, approval_item_id: string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function submit(Tenant $tenant, Branch $branch, User $actor, CreditNote $cn, ?string $ipAddress = null): array
    {
        if ($cn->status !== 'DRAFT') {
            return $this->cnSupport->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'CN_NOT_SUBMITTABLE', 'Only DRAFT Credit Notes can be submitted for approval.');
        }

        return DB::transaction(function () use ($tenant, $branch, $actor, $cn, $ipAddress): array {
            [$lockedInvoice, $lockedCn] = $this->lockInvoiceBeforeCreditNote($tenant->id, $cn);

            if (! $lockedCn instanceof CreditNote || $lockedCn->status !== 'DRAFT') {
                return $this->cnSupport->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'CN_NOT_SUBMITTABLE', 'Only DRAFT Credit Notes can be submitted for approval.');
            }

            if (! $this->cnSupport->isCreditableInvoice($lockedInvoice)) {
                return $this->cnSupport->notCreditableError('Cannot submit Credit Note on DRAFT or VOIDED invoice.');
            }

            $remaining = $this->cnSupport->remainingCreditableBalance($tenant->id, $lockedInvoice, $lockedCn->id);
            $cnTotal = round((float) $lockedCn->total_amount, 4);
            if ($cnTotal > $remaining + 0.0001) {
                return $this->cnSupport->exceedsBalanceError($cnTotal, $remaining);
            }

            $res = $this->approvalWorkflow->submit($tenant, $actor, $branch, [
                'subject_type' => 'CREDIT_NOTE',
                'subject_id' => $lockedCn->id,
                'subject_reference' => $lockedCn->cn_number,
                'subject_summary' => "Credit Note {$lockedCn->cn_number}: {$lockedCn->reason}",
                'amount' => (float) $lockedCn->total_amount,
            ], $ipAddress);

            if (! $res['ok']) {
                return ['ok' => false, 'status' => $res['status'], 'block' => $res['block']];
            }

            /** @var ApprovalItem $item */
            $item = $res['item'];
            $lockedCn->forceFill(['status' => 'PENDING_APPROVAL'])->save();

            return [
                'ok' => true,
                'credit_note' => $this->cnSupport->freshCreditNote($lockedCn),
                'approval_item_id' => $item->id,
            ];
        });
    }

    /**
     * @return array{ok: true, credit_note: CreditNote}|array{ok: false, status: int, error: string, message: string}
     */
    public function cancel(Tenant $tenant, User $actor, CreditNote $cn, ?string $ipAddress = null): array
    {
        return DB::transaction(function () use ($tenant, $actor, $cn, $ipAddress): array {
            $lockedCn = CreditNote::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($cn->id);

            if (! $lockedCn instanceof CreditNote) {
                return $this->cnSupport->fail(Response::HTTP_NOT_FOUND, 'CN_NOT_FOUND', 'Credit Note not found.');
            }

            if ($lockedCn->status !== 'DRAFT') {
                return $this->cnSupport->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'CN_NOT_CANCELLABLE', 'Only DRAFT Credit Notes can be cancelled.');
            }

            $lockedCn->forceFill(['status' => 'CANCELLED'])->save();

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $lockedCn->branch_id,
                actorId: $actor->id,
                eventType: 'CREDIT_NOTE_CANCELLED',
                targetType: 'credit_note',
                targetId: $lockedCn->id,
                auditMetadata: ['cn_number' => $lockedCn->cn_number],
                ipAddress: $ipAddress,
            );

            return ['ok' => true, 'credit_note' => $this->cnSupport->freshCreditNote($lockedCn)];
        });
    }

    /**
     * Preserves canonical lock ordering: parent SalesInvoice locked before CreditNote.
     *
     * @return array{0: ?SalesInvoice, 1: ?CreditNote}
     */
    private function lockInvoiceBeforeCreditNote(string $tenantId, CreditNote $cn): array
    {
        $lockedInvoice = $this->cnSupport->lockInvoice($tenantId, $cn->sales_invoice_id);
        $lockedCn = CreditNote::query()
            ->where('tenant_id', $tenantId)
            ->lockForUpdate()
            ->find($cn->id);

        if ($lockedCn instanceof CreditNote && $lockedCn->sales_invoice_id !== null && ! $lockedInvoice instanceof SalesInvoice) {
            $lockedInvoice = $this->cnSupport->lockInvoice($tenantId, $lockedCn->sales_invoice_id);
        }

        return [$lockedInvoice, $lockedCn];
    }
}
