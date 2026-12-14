<?php

declare(strict_types=1);

namespace App\Actions\Sales;

use App\Data\StructuredBlockPayload;
use App\Enums\RuleCode;
use App\Exceptions\DomainBlockException;
use App\Models\Branch;
use App\Models\CreditNote;
use App\Models\SalesInvoice;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Rbac\BranchRoleDirectoryService;
use App\Services\Sales\SalesDocumentSupportService;
use App\Services\SecurityAuditLogger;
use App\Services\Sod\SodRuleEngine;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;

/**
 * Handles Accountant AR reversal GL posting, SoD enforcement, and invoice settlement sync for Credit Notes.
 */
final class CreditNotePostingHandler
{
    public function __construct(
        private readonly SalesDocumentSupportService $support,
        private readonly LedgerPostingService $ledger,
        private readonly SodRuleEngine $sodEngine,
        private readonly BranchRoleDirectoryService $roleDirectory,
        private readonly SecurityAuditLogger $auditLogger,
        private readonly CreditNoteSupport $cnSupport,
    ) {}

    /**
     * Accountant posts AR reversal GL entry on an APPROVED Credit Note.
     *
     * @return array{ok: true, credit_note: CreditNote}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function postReversal(Tenant $tenant, Branch $branch, User $actor, CreditNote $cn, ?string $ipAddress = null): array
    {
        $cn->loadMissing(['lines', 'salesInvoice']);
        if ($precheckError = $this->reversalEligibilityError($tenant, $branch, $actor, $cn)) {
            return $precheckError;
        }

        try {
            $result = DB::transaction(function () use ($tenant, $branch, $actor, $cn, $ipAddress): array {
                $lockedInvoice = $this->cnSupport->lockInvoice($tenant->id, $cn->sales_invoice_id);
                $lockedCn = CreditNote::query()
                    ->with(['lines', 'salesInvoice'])
                    ->where('tenant_id', $tenant->id)
                    ->lockForUpdate()
                    ->find($cn->id);

                if (! $lockedCn instanceof CreditNote) {
                    return $this->cnSupport->fail(Response::HTTP_NOT_FOUND, 'CN_NOT_FOUND', 'Credit Note not found.');
                }

                if ($lockedError = $this->reversalEligibilityError($tenant, $branch, $actor, $lockedCn)) {
                    return $lockedError;
                }

                if ($lockedCn->sales_invoice_id !== null && ! $lockedInvoice instanceof SalesInvoice) {
                    $lockedInvoice = $this->cnSupport->lockInvoice($tenant->id, $lockedCn->sales_invoice_id);
                }

                ['subtotal' => $subtotal, 'tax' => $tax, 'total' => $total] = $this->computeReversalBreakdown($lockedCn);

                $arCreditAmount = $total;
                $liabilityCreditAmount = 0.0;

                if ($lockedCn->sales_invoice_id !== null) {
                    if (! $this->cnSupport->isCreditableInvoice($lockedInvoice)) {
                        return $this->cnSupport->notCreditableError('Cannot post Credit Note reversal on DRAFT or VOIDED invoice.');
                    }

                    $alreadyPaid = max(0.0, round((float) $lockedInvoice->paid_amount, 4));
                    $alreadyCredited = max(0.0, round((float) $lockedInvoice->credited_amount, 4));
                    $remainingCreditable = max(0.0, round((float) $lockedInvoice->total_amount - $alreadyCredited, 4));

                    if ($total > ($remainingCreditable + 0.0001)) {
                        return $this->cnSupport->exceedsBalanceError($total, $remainingCreditable);
                    }

                    $openArBefore = max(0.0, round((float) $lockedInvoice->total_amount - $alreadyPaid - $alreadyCredited, 4));
                    $arCreditAmount = min($total, $openArBefore);
                    $liabilityCreditAmount = max(0.0, round($total - $arCreditAmount, 4));
                }

                $glLines = $this->buildReversalGlLines($lockedCn, $subtotal, $tax, $arCreditAmount, $liabilityCreditAmount);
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
                    'ar_credited_amount' => number_format($arCreditAmount, 4, '.', ''),
                    'credit_liability_amount' => number_format($liabilityCreditAmount, 4, '.', ''),
                    'credit_liability_remaining' => number_format($liabilityCreditAmount, 4, '.', ''),
                    'posted_by' => $actor->id,
                    'posted_at' => now(),
                    'reversal_journal_entry_id' => $je?->id,
                ])->save();

                if ($lockedInvoice instanceof SalesInvoice) {
                    $this->syncInvoiceSettlement($tenant->id, $lockedInvoice, $total);
                }

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $branch->id,
                    actorId: $actor->id,
                    eventType: 'CREDIT_NOTE_POSTED',
                    targetType: 'credit_note',
                    targetId: $lockedCn->id,
                    auditMetadata: [
                        'cn_number' => $lockedCn->cn_number,
                        'total_amount' => $total,
                        'ar_credited_amount' => $arCreditAmount,
                        'credit_liability_amount' => $liabilityCreditAmount,
                        'journal_entry_id' => $je?->id,
                    ],
                    ipAddress: $ipAddress,
                );

                return ['ok' => true, 'credit_note' => $this->cnSupport->freshCreditNote($lockedCn)];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        }

        return $result;
    }

    /**
     * @return ?array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    private function reversalEligibilityError(Tenant $tenant, Branch $branch, User $actor, CreditNote $cn): ?array
    {
        if ($cn->branch_id !== $branch->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->branchContextMismatch($branch->id, $cn->branch_id)];
        }

        if ($cn->status !== 'APPROVED') {
            return $this->cnSupport->fail(Response::HTTP_UNPROCESSABLE_ENTITY, 'CN_NOT_APPROVED', 'Credit Note must be APPROVED before posting AR reversal.');
        }

        if ($cn->created_by === $actor->id) {
            return ['ok' => false, 'status' => Response::HTTP_FORBIDDEN, 'block' => $this->sodEngine->selfApprovalGuard($cn->created_by, $actor->id)];
        }

        if ($sodBlock = $this->postReversalSodBlock($tenant, $branch, $actor, $cn)) {
            return $sodBlock;
        }

        if ($this->cnSupport->needsPhysicalReceipt($cn) && $cn->return_received_at === null) {
            return $this->cnSupport->fail(
                Response::HTTP_UNPROCESSABLE_ENTITY,
                'RETURN_RECEIPT_REQUIRED',
                'Warehouse must receive returned physical goods before posting Credit Note AR adjustment.',
            );
        }

        return null;
    }

    /**
     * @return array{subtotal: float, tax: float, total: float}
     */
    private function computeReversalBreakdown(CreditNote $lockedCn): array
    {
        $subtotal = 0.0;
        $total = 0.0;
        foreach ($lockedCn->lines as $line) {
            $subtotal += round((float) $line->qty * (float) $line->unit_price, 4);
            $total += (float) $line->line_total;
        }

        $total = round($total, 4);
        $subtotal = round($subtotal, 4);
        $tax = max(0.0, round($total - $subtotal, 4));
        if ($subtotal > $total) {
            $subtotal = $total;
            $tax = 0.0;
        }

        return ['subtotal' => $subtotal, 'tax' => $tax, 'total' => $total];
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function buildReversalGlLines(
        CreditNote $lockedCn,
        float $subtotal,
        float $tax,
        float $arCreditAmount,
        float $liabilityCreditAmount,
    ): array {
        $glLines = [];
        if ($subtotal >= 0.0001) {
            $glLines[] = ['coa_code' => SystemCoaCatalog::SALES_RETURNS, 'debit' => $subtotal, 'memo' => "Sales return {$lockedCn->cn_number}"];
        }
        if ($tax >= 0.0001) {
            $glLines[] = ['coa_code' => SystemCoaCatalog::VAT_OUTPUT, 'debit' => $tax, 'memo' => "VAT output reversal {$lockedCn->cn_number}"];
        }
        if ($arCreditAmount >= 0.0001) {
            $glLines[] = ['coa_code' => SystemCoaCatalog::AR, 'credit' => $arCreditAmount, 'memo' => "AR credit note {$lockedCn->cn_number}"];
        }
        if ($liabilityCreditAmount >= 0.0001) {
            $glLines[] = [
                'coa_code' => SystemCoaCatalog::CUSTOMER_OVERPAYMENT_LIABILITY,
                'credit' => $liabilityCreditAmount,
                'memo' => "Customer overpayment credit from {$lockedCn->cn_number}",
            ];
        }

        return $glLines;
    }

    private function syncInvoiceSettlement(string $tenantId, SalesInvoice $lockedInvoice, float $total): void
    {
        $newCredited = round((float) $lockedInvoice->credited_amount + $total, 4);
        $settled = ($newCredited + (float) $lockedInvoice->paid_amount + 0.0001) >= (float) $lockedInvoice->total_amount;
        $lockedInvoice->forceFill([
            'credited_amount' => number_format($newCredited, 4, '.', ''),
            'status' => $settled ? 'PAID' : $lockedInvoice->status,
        ])->save();

        if ($lockedInvoice->sales_order_id !== null) {
            $this->support->syncSalesOrderPaymentStatus($tenantId, $lockedInvoice->sales_order_id);
        }
    }

    /**
     * Enforces Strict SoD rules for posting a Credit Note AR reversal (mirroring VerifyArAction).
     *
     * @return ?array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    private function postReversalSodBlock(Tenant $tenant, Branch $branch, User $actor, CreditNote $cn): ?array
    {
        $actor->loadMissing('roles');
        $isBm = ! $actor->isTenantAdmin() && $actor->hasRole('BRANCH_MANAGER') && ! $actor->hasRole('ACCOUNTANT');

        if ($tenant->sod_profile === 'STRICT' && $cn->approved_by === $actor->id) {
            return [
                'ok' => false,
                'status' => Response::HTTP_FORBIDDEN,
                'block' => new StructuredBlockPayload(
                    ruleCode: RuleCode::SOD_NO_INDEPENDENT_CHECKER,
                    responseCategory: RuleCode::SOD_NO_INDEPENDENT_CHECKER->category(),
                    i18nKey: 'sod.error.no_checker',
                    userMessage: 'In Strict SoD profile, an approver who approved this Credit Note cannot also post its AR reversal journal.',
                    nextStepActor: 'ACCOUNTANT',
                    auditMetadata: ['credit_note_id' => $cn->id, 'approved_by' => $cn->approved_by],
                ),
            ];
        }

        if ($isBm && $tenant->sod_profile === 'STRICT' && $this->roleDirectory->hasActiveAccountant($tenant->id, $branch->id)) {
            return $this->cnSupport->fail(
                Response::HTTP_FORBIDDEN,
                'ACCOUNTANT_VERIFIER_REQUIRED',
                'Credit Note AR reversal posting must be executed by an independent Branch Accountant.',
            );
        }

        return null;
    }
}
