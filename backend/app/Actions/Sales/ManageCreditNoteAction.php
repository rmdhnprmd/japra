<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Data\StructuredBlockPayload;
use App\Exceptions\DomainBlockException;
use App\Models\ApprovalItem;
use App\Models\Branch;
use App\Models\CreditNote;
use App\Models\CreditNoteLine;
use App\Models\SalesInvoice;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Approvals\ApprovalWorkflowService;
use App\Services\Inventory\MovingAverageValuationService;
use App\Services\Sales\SalesDocumentSupportService;
use App\Services\SecurityAuditLogger;
use App\Services\Shared\DocumentNumberGenerator;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Manages B2B Credit Notes: Draft -> Approval Inbox (`CREDIT_NOTE`) -> Warehouse physical return -> Accountant AR reversal GL.
 */
final class ManageCreditNoteAction
{
    public function __construct(
        private readonly DocumentNumberGenerator $numberGenerator,
        private readonly SalesDocumentSupportService $support,
        private readonly ApprovalWorkflowService $approvalWorkflow,
        private readonly MovingAverageValuationService $valuation,
        private readonly LedgerPostingService $ledger,
        private readonly SodRuleEngine $sodEngine,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, credit_note: CreditNote}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function create(Tenant $tenant, Branch $branch, User $actor, array $data, ?string $ipAddress = null): array
    {
        $invoice = SalesInvoice::query()->where('tenant_id', $tenant->id)->find($data['sales_invoice_id']);
        if (! $invoice instanceof SalesInvoice) {
            return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'INVOICE_NOT_FOUND', 'message' => 'Sales Invoice not found.'];
        }

        if ($invoice->branch_id !== $branch->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $invoice->branch_id)];
        }

        if (in_array($invoice->status, ['DRAFT', 'VOIDED'], true)) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'INVOICE_NOT_CREDITABLE', 'message' => 'Cannot create Credit Note on DRAFT or VOIDED invoice.'];
        }

        ['lines' => $preparedLines, 'total' => $total] = $this->prepareLines($data['lines']);

        return DB::transaction(function () use ($tenant, $branch, $actor, $invoice, $data, $preparedLines, $total, $ipAddress): array {
            $lockedInvoice = SalesInvoice::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($invoice->id);

            if (! $lockedInvoice instanceof SalesInvoice || in_array($lockedInvoice->status, ['DRAFT', 'VOIDED'], true)) {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'INVOICE_NOT_CREDITABLE', 'message' => 'Cannot create Credit Note on DRAFT or VOIDED invoice.'];
            }

            $remaining = $this->remainingCreditableBalance($tenant->id, $lockedInvoice);
            if ($total > $remaining + 0.0001) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'CREDIT_NOTE_EXCEEDS_INVOICE_BALANCE',
                    'message' => sprintf('Credit Note total (%.2f) exceeds remaining creditable invoice balance (%.2f).', $total, $remaining),
                ];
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

            foreach ($preparedLines as $line) {
                CreditNoteLine::create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenant->id,
                    'credit_note_id' => $cn->id,
                    ...$line,
                ]);
            }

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

            return ['ok' => true, 'credit_note' => $cn->load(['branch', 'salesInvoice.customer', 'creator', 'approver', 'lines.product'])];
        });
    }

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, credit_note: CreditNote}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function update(Tenant $tenant, User $actor, CreditNote $cn, array $data, ?string $ipAddress = null): array
    {
        ['lines' => $preparedLines, 'total' => $total] = $this->prepareLines($data['lines']);

        return DB::transaction(function () use ($tenant, $actor, $cn, $data, $preparedLines, $total, $ipAddress): array {
            $lockedCn = CreditNote::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($cn->id);

            if (! $lockedCn instanceof CreditNote) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_NOT_FOUND,
                    'error' => 'CN_NOT_FOUND',
                    'message' => 'Credit Note not found.',
                ];
            }

            if ($lockedCn->status !== 'DRAFT') {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'CN_NOT_EDITABLE',
                    'message' => 'Only DRAFT Credit Notes can be edited.',
                ];
            }

            $lockedInvoice = SalesInvoice::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($lockedCn->sales_invoice_id);

            if (! $lockedInvoice instanceof SalesInvoice || in_array($lockedInvoice->status, ['DRAFT', 'VOIDED'], true)) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'INVOICE_NOT_CREDITABLE',
                    'message' => 'Cannot update Credit Note on DRAFT or VOIDED invoice.',
                ];
            }

            $remaining = $this->remainingCreditableBalance($tenant->id, $lockedInvoice, $lockedCn->id);
            if ($total > $remaining + 0.0001) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'CREDIT_NOTE_EXCEEDS_INVOICE_BALANCE',
                    'message' => sprintf('Credit Note total (%.2f) exceeds remaining creditable invoice balance (%.2f).', $total, $remaining),
                ];
            }

            $notes = isset($data['notes']) ? trim((string) $data['notes']) : '';
            $lockedCn->forceFill([
                'reason' => trim((string) $data['reason']),
                'notes' => $notes !== '' ? $notes : null,
                'total_amount' => number_format($total, 4, '.', ''),
            ])->save();

            CreditNoteLine::query()
                ->where('tenant_id', $tenant->id)
                ->where('credit_note_id', $lockedCn->id)
                ->delete();

            foreach ($preparedLines as $line) {
                CreditNoteLine::create([
                    'id' => Uuid::v7()->toRfc4122(),
                    'tenant_id' => $tenant->id,
                    'credit_note_id' => $lockedCn->id,
                    ...$line,
                ]);
            }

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
                'credit_note' => $lockedCn->fresh([
                    'branch:id,code,name',
                    'salesInvoice.customer',
                    'creator:id,full_name,avatar_data_url',
                    'approver:id,full_name',
                    'returnReceiver:id,full_name',
                    'poster:id,full_name',
                    'lines.product:id,sku,name',
                ]),
            ];
        });
    }

    /**
     * @param  array<int, array<string, mixed>>  $rawLines
     * @return array{lines: list<array<string, mixed>>, total: float}
     */
    private function prepareLines(array $rawLines): array
    {
        $preparedLines = [];
        $total = 0.0;
        foreach ($rawLines as $row) {
            $qty = round((float) $row['qty'], 4);
            $price = round((float) $row['unit_price'], 4);
            $taxRate = (float) ($row['tax_rate'] ?? 0.11);
            $calc = $this->support->calculateLineTotals($qty, $price, 0.0, $taxRate);
            $total += $calc['total'];
            $preparedLines[] = [
                'product_id' => $row['product_id'] ?? null,
                'return_condition' => strtoupper((string) $row['return_condition']),
                'qty' => number_format($qty, 4, '.', ''),
                'unit_price' => number_format($price, 4, '.', ''),
                'tax_rate' => number_format($taxRate, 4, '.', ''),
                'line_total' => number_format($calc['total'], 4, '.', ''),
            ];
        }

        return [
            'lines' => $preparedLines,
            'total' => round($total, 4),
        ];
    }

    /**
     * @return array{ok: true, credit_note: CreditNote, approval_item_id: string}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function submit(Tenant $tenant, Branch $branch, User $actor, CreditNote $cn, ?string $ipAddress = null): array
    {
        if ($cn->status !== 'DRAFT') {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'CN_NOT_SUBMITTABLE', 'message' => 'Only DRAFT Credit Notes can be submitted for approval.'];
        }

        return DB::transaction(function () use ($tenant, $branch, $actor, $cn, $ipAddress): array {
            $lockedCn = CreditNote::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($cn->id);

            if (! $lockedCn instanceof CreditNote || $lockedCn->status !== 'DRAFT') {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'CN_NOT_SUBMITTABLE', 'message' => 'Only DRAFT Credit Notes can be submitted for approval.'];
            }

            $lockedInvoice = SalesInvoice::query()
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($lockedCn->sales_invoice_id);

            if (! $lockedInvoice instanceof SalesInvoice || in_array($lockedInvoice->status, ['DRAFT', 'VOIDED'], true)) {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'INVOICE_NOT_CREDITABLE', 'message' => 'Cannot submit Credit Note on DRAFT or VOIDED invoice.'];
            }

            $remaining = $this->remainingCreditableBalance($tenant->id, $lockedInvoice, $lockedCn->id);
            $cnTotal = round((float) $lockedCn->total_amount, 4);
            if ($cnTotal > $remaining + 0.0001) {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'CREDIT_NOTE_EXCEEDS_INVOICE_BALANCE',
                    'message' => sprintf('Credit Note total (%.2f) exceeds remaining creditable invoice balance (%.2f).', $cnTotal, $remaining),
                ];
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
                'credit_note' => $lockedCn->fresh(['branch', 'salesInvoice.customer', 'creator', 'approver', 'lines.product']),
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
                return [
                    'ok' => false,
                    'status' => Response::HTTP_NOT_FOUND,
                    'error' => 'CN_NOT_FOUND',
                    'message' => 'Credit Note not found.',
                ];
            }

            if ($lockedCn->status !== 'DRAFT') {
                return [
                    'ok' => false,
                    'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                    'error' => 'CN_NOT_CANCELLABLE',
                    'message' => 'Only DRAFT Credit Notes can be cancelled.',
                ];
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

            return ['ok' => true, 'credit_note' => $lockedCn->fresh(['branch', 'salesInvoice.customer', 'creator', 'approver', 'lines.product'])];
        });
    }

    private function remainingCreditableBalance(string $tenantId, SalesInvoice $invoice, ?string $excludeCreditNoteId = null): float
    {
        $existingTotal = (float) CreditNote::query()
            ->where('tenant_id', $tenantId)
            ->where('sales_invoice_id', $invoice->id)
            ->whereNotIn('status', ['VOIDED', 'REJECTED', 'CANCELLED'])
            ->when($excludeCreditNoteId !== null, fn ($query) => $query->where('id', '!=', $excludeCreditNoteId))
            ->sum('total_amount');

        return max(0.0, round((float) $invoice->total_amount - $existingTotal, 4));
    }

    /**
     * Warehouse receives physical goods returned on an APPROVED Credit Note (PRD 19 §6.3).
     *
     * @return array{ok: true, credit_note: CreditNote}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function receiveReturn(Tenant $tenant, Branch $branch, User $actor, CreditNote $cn, ?string $ipAddress = null): array
    {
        if ($cn->branch_id !== $branch->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $cn->branch_id)];
        }

        if ($cn->status !== 'APPROVED') {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'CN_NOT_APPROVED', 'message' => 'Credit Note must be APPROVED before receiving returned inventory.'];
        }

        if ($cn->return_received_at !== null) {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'CN_RETURN_ALREADY_RECEIVED', 'message' => 'Physical return for this Credit Note has already been recorded.'];
        }

        if ($cn->created_by === $actor->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->selfApprovalGuard($cn->created_by, $actor->id)];
        }

        try {
            DB::transaction(function () use ($tenant, $branch, $actor, $cn, $ipAddress): void {
                $cn->loadMissing('lines');
                $restoredCostTotal = 0.0;

                foreach ($cn->lines as $line) {
                    if ($line->return_condition === 'AVAILABLE' && $line->product_id !== null) {
                        $stock = $this->valuation->lockOrCreateStock($tenant->id, $branch->id, $line->product_id);
                        $unitCost = (float) $stock->avg_unit_cost > 0 ? (float) $stock->avg_unit_cost : (float) $line->unit_price;
                        $inbound = $this->valuation->recordInbound(
                            tenantId: $tenant->id,
                            branchId: $branch->id,
                            productId: $line->product_id,
                            inQty: (float) $line->qty,
                            inUnitCost: $unitCost,
                            movementType: 'SALES_RETURN',
                            referenceType: 'CREDIT_NOTE',
                            referenceId: $cn->id,
                        );
                        $restoredCostTotal += $inbound['inventory_value_added'];
                    }
                }

                $cn->forceFill([
                    'return_received_by' => $actor->id,
                    'return_received_at' => now(),
                ])->save();

                if ($restoredCostTotal >= 0.0001) {
                    $val = round($restoredCostTotal, 4);
                    $this->ledger->post(
                        tenantId: $tenant->id,
                        branchId: $branch->id,
                        actorId: $actor->id,
                        sourceType: 'CREDIT_NOTE_RETURN',
                        sourceId: $cn->id,
                        description: "Sales Return Stock Receipt {$cn->cn_number}",
                        lines: [
                            ['coa_code' => SystemCoaCatalog::INVENTORY, 'debit' => $val, 'memo' => "Return to stock {$cn->cn_number}"],
                            ['coa_code' => SystemCoaCatalog::COGS, 'credit' => $val, 'memo' => "COGS reversal {$cn->cn_number}"],
                        ],
                    );
                }

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    eventType: 'CREDIT_NOTE_RETURN_RECEIVED',
                    targetType: 'credit_note',
                    targetId: $cn->id,
                    auditMetadata: ['cn_number' => $cn->cn_number, 'inventory_restored' => round($restoredCostTotal, 4)],
                    ipAddress: $ipAddress,
                );
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        }

        return ['ok' => true, 'credit_note' => $cn->fresh(['branch', 'salesInvoice.customer', 'creator', 'approver', 'lines.product'])];
    }

    /**
     * Accountant posts AR reversal GL entry on an APPROVED Credit Note.
     *
     * @return array{ok: true, credit_note: CreditNote}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function postReversal(Tenant $tenant, Branch $branch, User $actor, CreditNote $cn, ?string $ipAddress = null): array
    {
        if ($cn->branch_id !== $branch->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $cn->branch_id)];
        }

        if ($cn->status !== 'APPROVED') {
            return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'CN_NOT_APPROVED', 'message' => 'Credit Note must be APPROVED before posting AR reversal.'];
        }

        if ($cn->created_by === $actor->id && ! $actor->isTenantAdmin()) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->selfApprovalGuard($cn->created_by, $actor->id)];
        }

        $cn->loadMissing(['lines', 'salesInvoice']);
        $needsPhysicalReceipt = $cn->lines->contains(
            static fn (CreditNoteLine $l): bool => in_array($l->return_condition, ['AVAILABLE', 'DAMAGED_QUARANTINE'], true),
        );

        if ($needsPhysicalReceipt && $cn->return_received_at === null) {
            return [
                'ok' => false,
                'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                'error' => 'RETURN_RECEIPT_REQUIRED',
                'message' => 'Warehouse must receive returned physical goods before posting Credit Note AR adjustment.',
            ];
        }

        try {
            $result = DB::transaction(function () use ($tenant, $branch, $actor, $cn, $ipAddress): array {
                $lockedCn = CreditNote::query()
                    ->with(['lines', 'salesInvoice'])
                    ->where('tenant_id', $tenant->id)
                    ->lockForUpdate()
                    ->find($cn->id);

                if (! $lockedCn instanceof CreditNote || $lockedCn->status !== 'APPROVED') {
                    return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'CN_NOT_APPROVED', 'message' => 'Credit Note must be APPROVED before posting AR reversal.'];
                }

                $subtotal = 0.0;
                $total = 0.0;
                foreach ($lockedCn->lines as $line) {
                    $sub = round((float) $line->qty * (float) $line->unit_price, 4);
                    $subtotal += $sub;
                    $total += (float) $line->line_total;
                }
                $total = round($total, 4);
                $subtotal = round($subtotal, 4);
                $tax = max(0.0, round($total - $subtotal, 4));
                if ($subtotal > $total) {
                    $subtotal = $total;
                    $tax = 0.0;
                }

                $glLines = [];
                if ($subtotal >= 0.0001) {
                    $glLines[] = ['coa_code' => SystemCoaCatalog::SALES_RETURNS, 'debit' => $subtotal, 'memo' => "Sales return {$lockedCn->cn_number}"];
                }
                if ($tax >= 0.0001) {
                    $glLines[] = ['coa_code' => SystemCoaCatalog::VAT_OUTPUT, 'debit' => $tax, 'memo' => "VAT output reversal {$lockedCn->cn_number}"];
                }
                if ($total >= 0.0001) {
                    $glLines[] = ['coa_code' => SystemCoaCatalog::AR, 'credit' => $total, 'memo' => "AR credit note {$lockedCn->cn_number}"];
                }

                $je = count($glLines) >= 2
                    ? $this->ledger->post(
                        tenantId: $tenant->id,
                        branchId: $branch->id,
                        actorId: $actor->id,
                        sourceType: 'CREDIT_NOTE',
                        sourceId: $lockedCn->id,
                        description: "Credit Note AR reversal {$lockedCn->cn_number}",
                        lines: $glLines,
                    )
                    : null;

                $lockedCn->forceFill([
                    'status' => 'POSTED',
                    'posted_by' => $actor->id,
                    'posted_at' => now(),
                    'reversal_journal_entry_id' => $je?->id,
                ])->save();

                if ($lockedCn->sales_invoice_id !== null) {
                    $inv = SalesInvoice::query()
                        ->where('tenant_id', $tenant->id)
                        ->lockForUpdate()
                        ->find($lockedCn->sales_invoice_id);

                    if ($inv instanceof SalesInvoice) {
                        $newCredited = round((float) $inv->credited_amount + $total, 4);
                        $settled = ($newCredited + (float) $inv->paid_amount + 0.0001) >= (float) $inv->total_amount;
                        $inv->forceFill([
                            'credited_amount' => number_format($newCredited, 4, '.', ''),
                            'status' => $settled && $inv->status !== 'VOIDED' ? 'PAID' : $inv->status,
                        ])->save();
                    }
                }

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    eventType: 'CREDIT_NOTE_POSTED',
                    targetType: 'credit_note',
                    targetId: $lockedCn->id,
                    auditMetadata: ['cn_number' => $lockedCn->cn_number, 'total_amount' => $total, 'journal_entry_id' => $je?->id],
                    ipAddress: $ipAddress,
                );

                return ['ok' => true, 'credit_note' => $lockedCn->fresh(['branch', 'salesInvoice.customer', 'creator', 'approver', 'lines.product'])];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        }

        return $result;
    }
}

