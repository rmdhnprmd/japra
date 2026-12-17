<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Data\StructuredBlockPayload;
use App\Exceptions\DomainBlockException;
use App\Models\GoodsReceivedNote;
use App\Models\GoodsReceivedNoteLine;
use App\Models\LandedCostAllocation;
use App\Models\LandedCostVoucher;
use App\Models\Tenant;
use App\Models\User;
use App\Services\Accounting\LedgerPostingService;
use App\Services\Accounting\SystemCoaCatalog;
use App\Services\Inventory\InventoryValuationStrategy;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Posts a DRAFT Landed Cost Voucher:
 * - Distributes total landed cost across linked GRN lines by BY_VALUE, BY_QTY, BY_WEIGHT, or EQUAL
 * - Revalues inventory via InventoryValuationStrategy (AVCO / FIFO / STANDARD) & splits sold stock to COGS
 * - Posts a balanced GL journal (1130 Inventory + 5101 COGS + 5106 PPV vs expense/clearing COA)
 */
final class PostLandedCostAction
{
    public function __construct(
        private readonly InventoryValuationStrategy $valuation,
        private readonly LedgerPostingService $ledger,
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, float>  $weightOverridesByGrnLineId
     * @return array{ok: true, voucher: LandedCostVoucher}|array{ok: false, status: int, block?: StructuredBlockPayload, error?: string, message?: string}
     */
    public function execute(
        Tenant $tenant,
        User $actor,
        LandedCostVoucher $voucher,
        array $weightOverridesByGrnLineId = [],
        ?string $ipAddress = null,
    ): array {
        try {
            return DB::transaction(function () use ($tenant, $actor, $voucher, $weightOverridesByGrnLineId, $ipAddress): array {
                $locked = LandedCostVoucher::query()
                    ->where('tenant_id', $tenant->id)
                    ->lockForUpdate()
                    ->find($voucher->id);

                if (! $locked instanceof LandedCostVoucher) {
                    return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'LANDED_COST_NOT_FOUND', 'message' => 'Landed Cost Voucher was not found.'];
                }

                if ($locked->status !== 'DRAFT') {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'LANDED_COST_NOT_POSTABLE',
                        'message' => "Landed Cost Voucher {$locked->voucher_number} must be DRAFT before posting (current: {$locked->status}).",
                    ];
                }

                $locked->load(['goodsReceivedNotes.lines.product']);
                $grnLines = [];
                foreach ($locked->goodsReceivedNotes as $grn) {
                    /** @var GoodsReceivedNote $grn */
                    if ($grn->status !== 'POSTED') {
                        return [
                            'ok' => false,
                            'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                            'error' => 'GRN_NOT_POSTED',
                            'message' => "Linked GRN {$grn->grn_number} is no longer POSTED.",
                        ];
                    }
                    foreach ($grn->lines as $line) {
                        /** @var GoodsReceivedNoteLine $line */
                        $goodQty = round((float) $line->received_qty, 4);
                        if ($goodQty <= 0.0) {
                            continue;
                        }
                        $conversion = max(0.0001, (float) $line->conversion_to_base);
                        $baseQty = round($goodQty * $conversion, 4);
                        $valueBasis = round((float) $line->line_total, 4);
                        if ($valueBasis <= 0.0) {
                            $valueBasis = round($baseQty * (float) $line->unit_cost, 4);
                        }
                        $unitWeight = $weightOverridesByGrnLineId[$line->id]
                            ?? (float) ($line->product?->unit_weight_kg ?? 0.0);
                        $weightBasis = round($baseQty * max(0.0, (float) $unitWeight), 4);

                        $grnLines[] = [
                            'grn' => $grn,
                            'line' => $line,
                            'base_qty' => $baseQty,
                            'value_basis' => $valueBasis,
                            'weight_basis' => $weightBasis,
                        ];
                    }
                }

                if ($grnLines === []) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'NO_ELIGIBLE_GRN_LINES',
                        'message' => 'No eligible GRN lines found for landed cost allocation.',
                    ];
                }

                $method = strtoupper((string) $locked->allocation_method);
                $totalBasis = 0.0;
                foreach ($grnLines as $item) {
                    $totalBasis += match ($method) {
                        'BY_QTY' => $item['base_qty'],
                        'BY_WEIGHT' => $item['weight_basis'],
                        'EQUAL' => 1.0,
                        default => $item['value_basis'],
                    };
                }

                if ($totalBasis <= 0.00001) {
                    return [
                        'ok' => false,
                        'status' => Response::HTTP_UNPROCESSABLE_ENTITY,
                        'error' => 'ZERO_ALLOCATION_BASIS',
                        'message' => "Total allocation basis for {$method} is zero. Check product weights or line values.",
                    ];
                }

                $totalCostIdr = round((float) $locked->total_cost, 4);
                $allocatedRunning = 0.0;
                $totalInventoryCap = 0.0;
                $totalCogsAdj = 0.0;
                $totalVariance = 0.0;
                $count = count($grnLines);
                $postedAt = now();

                LandedCostAllocation::query()
                    ->where('tenant_id', $tenant->id)
                    ->where('landed_cost_voucher_id', $locked->id)
                    ->delete();

                foreach ($grnLines as $idx => $item) {
                    /** @var GoodsReceivedNote $grn */
                    $grn = $item['grn'];
                    /** @var GoodsReceivedNoteLine $line */
                    $line = $item['line'];
                    $basis = match ($method) {
                        'BY_QTY' => $item['base_qty'],
                        'BY_WEIGHT' => $item['weight_basis'],
                        'EQUAL' => 1.0,
                        default => $item['value_basis'],
                    };

                    if ($idx === $count - 1) {
                        $allocated = round($totalCostIdr - $allocatedRunning, 4);
                    } else {
                        $allocated = round($totalCostIdr * ($basis / $totalBasis), 4);
                        $allocatedRunning = round($allocatedRunning + $allocated, 4);
                    }

                    $applied = $this->valuation->applyLandedCost(
                        tenantId: $tenant->id,
                        branchId: $locked->branch_id,
                        productId: $line->product_id,
                        grnId: $grn->id,
                        grnLineId: $line->id,
                        baseQty: $item['base_qty'],
                        allocatedCost: $allocated,
                        voucherId: $locked->id,
                        occurredAt: $locked->voucher_date ?? $postedAt,
                    );

                    LandedCostAllocation::create([
                        'id' => Uuid::v7()->toRfc4122(),
                        'tenant_id' => $tenant->id,
                        'branch_id' => $locked->branch_id,
                        'landed_cost_voucher_id' => $locked->id,
                        'goods_received_note_id' => $grn->id,
                        'goods_received_note_line_id' => $line->id,
                        'product_id' => $line->product_id,
                        'base_qty' => number_format($item['base_qty'], 4, '.', ''),
                        'remaining_qty' => number_format($applied['remaining_qty'], 4, '.', ''),
                        'sold_qty' => number_format($applied['sold_qty'], 4, '.', ''),
                        'weight_basis' => number_format($item['weight_basis'], 4, '.', ''),
                        'value_basis' => number_format($item['value_basis'], 4, '.', ''),
                        'allocated_cost' => number_format($allocated, 4, '.', ''),
                        'inventory_capitalized_amount' => number_format($applied['inventory_capitalized'], 4, '.', ''),
                        'cogs_adjustment_amount' => number_format($applied['cogs_adjustment'], 4, '.', ''),
                        'variance_amount' => number_format($applied['variance_amount'], 4, '.', ''),
                        'unit_cost_increment' => number_format($applied['unit_cost_increment'], 4, '.', ''),
                    ]);

                    $totalInventoryCap = round($totalInventoryCap + $applied['inventory_capitalized'], 4);
                    $totalCogsAdj = round($totalCogsAdj + $applied['cogs_adjustment'], 4);
                    $totalVariance = round($totalVariance + $applied['variance_amount'], 4);
                }

                $journalLines = [];
                if ($totalInventoryCap >= 0.0001) {
                    $journalLines[] = [
                        'coa_code' => SystemCoaCatalog::INVENTORY,
                        'debit' => $totalInventoryCap,
                        'memo' => "Landed cost capitalized {$locked->voucher_number}",
                    ];
                }
                if ($totalCogsAdj >= 0.0001) {
                    $journalLines[] = [
                        'coa_code' => SystemCoaCatalog::COGS,
                        'debit' => $totalCogsAdj,
                        'memo' => "Landed cost COGS adjustment (sold units) {$locked->voucher_number}",
                    ];
                }
                if ($totalVariance >= 0.0001) {
                    $journalLines[] = [
                        'coa_code' => SystemCoaCatalog::PURCHASE_PRICE_VARIANCE,
                        'debit' => $totalVariance,
                        'memo' => "Landed cost standard variance {$locked->voucher_number}",
                    ];
                }

                $totalDebit = round($totalInventoryCap + $totalCogsAdj + $totalVariance, 4);
                $creditDiff = round($totalCostIdr - $totalDebit, 4);
                if (abs($creditDiff) >= 0.0001) {
                    if ($creditDiff > 0) {
                        $journalLines[] = [
                            'coa_code' => SystemCoaCatalog::COGS_VARIANCE,
                            'debit' => $creditDiff,
                            'memo' => "Landed cost rounding adjustment {$locked->voucher_number}",
                        ];
                    } else {
                        $journalLines[] = [
                            'coa_code' => SystemCoaCatalog::COGS_VARIANCE,
                            'credit' => abs($creditDiff),
                            'memo' => "Landed cost rounding adjustment {$locked->voucher_number}",
                        ];
                    }
                }

                $creditLine = [
                    'credit' => $totalCostIdr,
                    'memo' => "Landed cost clearing/offset {$locked->voucher_number}",
                ];
                if ($locked->expense_coa_id !== null) {
                    $creditLine['coa_id'] = $locked->expense_coa_id;
                } else {
                    $creditLine['coa_code'] = SystemCoaCatalog::GRN_CLEARING;
                }
                $journalLines[] = $creditLine;

                $journal = $this->ledger->post(
                    tenantId: $tenant->id,
                    branchId: $locked->branch_id,
                    actorId: $actor->id,
                    sourceType: 'LANDED_COST',
                    sourceId: $locked->id,
                    description: "Landed Cost Allocation {$locked->voucher_number} ({$method})",
                    lines: $journalLines,
                    postingDate: $locked->voucher_date ?? $postedAt,
                    currencyCode: (string) ($locked->currency_code ?: 'IDR'),
                    exchangeRate: (float) ($locked->exchange_rate ?: 1.0),
                    defaultCostCenterId: $locked->cost_center_id,
                    defaultDepartmentId: $locked->department_id,
                    defaultProjectId: $locked->project_id,
                );

                $locked->forceFill([
                    'status' => 'POSTED',
                    'journal_entry_id' => $journal->id,
                    'posted_by' => $actor->id,
                    'posted_at' => $postedAt,
                ])->save();

                $this->auditLogger->logTenantEvent(
                    tenantId: $tenant->id,
                    branchId: $locked->branch_id,
                    actorId: $actor->id,
                    eventType: 'LANDED_COST_VOUCHER_POSTED',
                    targetType: 'landed_cost_voucher',
                    targetId: $locked->id,
                    auditMetadata: [
                        'voucher_number' => $locked->voucher_number,
                        'allocation_method' => $method,
                        'total_cost' => $totalCostIdr,
                        'inventory_capitalized' => $totalInventoryCap,
                        'cogs_adjustment' => $totalCogsAdj,
                        'variance_amount' => $totalVariance,
                        'journal_entry_id' => $journal->id,
                    ],
                    ipAddress: $ipAddress,
                );

                return [
                    'ok' => true,
                    'voucher' => $locked->fresh([
                        'branch',
                        'goodsReceivedNotes.lines.product',
                        'allocations.product',
                        'allocations.goodsReceivedNote:id,grn_number',
                        'expenseCoa:id,code,name',
                        'supplierBill:id,bill_number',
                        'journalEntry:id,journal_number,posting_date',
                        'creator:id,full_name',
                        'poster:id,full_name',
                    ]),
                ];
            });
        } catch (DomainBlockException $e) {
            return ['ok' => false, 'status' => $e->httpStatus, 'block' => $e->payload];
        }
    }
}
