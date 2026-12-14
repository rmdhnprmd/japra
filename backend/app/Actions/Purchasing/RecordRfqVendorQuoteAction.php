<?php

declare(strict_types=1);

namespace App\Actions\Purchasing;

use App\Models\PurchaseRfq;
use App\Models\PurchaseRfqLine;
use App\Models\PurchaseRfqVendor;
use App\Models\PurchaseRfqVendorQuote;
use App\Models\Tenant;
use App\Models\User;
use App\Services\SecurityAuditLogger;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\Uid\Uuid;

/**
 * Records or updates a supplier quotation (or decline) for an OPEN or EVALUATING RFQ.
 */
final class RecordRfqVendorQuoteAction
{
    public function __construct(
        private readonly SecurityAuditLogger $auditLogger,
    ) {}

    /**
     * @param  array<string, mixed>  $data
     * @return array{ok: true, rfq: PurchaseRfq}|array{ok: false, status: int, error: string, message: string}
     */
    public function execute(Tenant $tenant, User $actor, PurchaseRfq $rfq, array $data, ?string $ipAddress = null): array
    {
        return DB::transaction(function () use ($tenant, $actor, $rfq, $data, $ipAddress): array {
            $lockedRfq = PurchaseRfq::query()
                ->with('lines')
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->find($rfq->id);

            if (! $lockedRfq instanceof PurchaseRfq) {
                return ['ok' => false, 'status' => Response::HTTP_NOT_FOUND, 'error' => 'RFQ_NOT_FOUND', 'message' => 'Request for Quotation not found.'];
            }
            if (! in_array($lockedRfq->status, ['OPEN', 'EVALUATING'], true)) {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'RFQ_NOT_QUOTABLE', 'message' => 'Vendor quotations can only be recorded on OPEN or EVALUATING RFQs.'];
            }

            $vendor = PurchaseRfqVendor::query()
                ->where('tenant_id', $tenant->id)
                ->where('purchase_rfq_id', $lockedRfq->id)
                ->where('supplier_id', (string) $data['supplier_id'])
                ->lockForUpdate()
                ->first();

            if (! $vendor instanceof PurchaseRfqVendor) {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'RFQ_VENDOR_NOT_INVITED', 'message' => 'Selected supplier was not invited to this RFQ.'];
            }
            if ($vendor->quote_status === 'AWARDED') {
                return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'RFQ_VENDOR_AWARDED', 'message' => 'Awarded vendor quote cannot be modified.'];
            }

            $quoteStatus = strtoupper((string) ($data['quote_status'] ?? 'QUOTED'));
            $cleanNotes = isset($data['notes']) && trim((string) $data['notes']) !== '' ? trim((string) $data['notes']) : null;

            if ($quoteStatus === 'DECLINED') {
                PurchaseRfqVendorQuote::query()->where('tenant_id', $tenant->id)->where('purchase_rfq_vendor_id', $vendor->id)->delete();
                $vendor->forceFill([
                    'quote_status' => 'DECLINED',
                    'quote_reference' => isset($data['quote_reference']) ? trim((string) $data['quote_reference']) : null,
                    'quoted_total' => null,
                    'lead_time_days' => null,
                    'payment_terms_notes' => null,
                    'valid_until' => null,
                    'quoted_at' => now(),
                    'notes' => $cleanNotes,
                ])->save();
            } else {
                /** @var array<string, PurchaseRfqLine> $linesById */
                $linesById = $lockedRfq->lines->keyBy('id');
                $submittedByLine = [];
                foreach ((array) ($data['line_quotes'] ?? []) as $row) {
                    $lineId = (string) ($row['rfq_line_id'] ?? '');
                    if (! isset($linesById[$lineId])) {
                        return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'RFQ_LINE_MISMATCH', 'message' => 'Submitted quote contains an invalid RFQ line ID.'];
                    }
                    $submittedByLine[$lineId] = $row;
                }

                if (count($submittedByLine) !== $linesById->count()) {
                    return ['ok' => false, 'status' => Response::HTTP_UNPROCESSABLE_ENTITY, 'error' => 'RFQ_QUOTE_INCOMPLETE', 'message' => 'All RFQ lines must have a quoted unit price.'];
                }

                PurchaseRfqVendorQuote::query()->where('tenant_id', $tenant->id)->where('purchase_rfq_vendor_id', $vendor->id)->delete();

                $quotedTotal = 0.0;
                foreach ($linesById as $lineId => $line) {
                    $row = $submittedByLine[$lineId];
                    $unitPrice = round((float) $row['quoted_unit_price'], 4);
                    $lineTotal = round((float) $line->qty_requested * $unitPrice, 4);
                    $quotedTotal += $lineTotal;

                    PurchaseRfqVendorQuote::create([
                        'id' => Uuid::v7()->toRfc4122(),
                        'tenant_id' => $tenant->id,
                        'purchase_rfq_vendor_id' => $vendor->id,
                        'purchase_rfq_line_id' => $lineId,
                        'quoted_unit_price' => number_format($unitPrice, 4, '.', ''),
                        'quoted_line_total' => number_format($lineTotal, 4, '.', ''),
                        'notes' => isset($row['notes']) && trim((string) $row['notes']) !== '' ? trim((string) $row['notes']) : null,
                    ]);
                }

                $vendor->forceFill([
                    'quote_status' => 'QUOTED',
                    'quote_reference' => isset($data['quote_reference']) && trim((string) $data['quote_reference']) !== '' ? trim((string) $data['quote_reference']) : null,
                    'quoted_total' => number_format(round($quotedTotal, 4), 4, '.', ''),
                    'lead_time_days' => isset($data['lead_time_days']) ? (int) $data['lead_time_days'] : null,
                    'payment_terms_notes' => isset($data['payment_terms_notes']) && trim((string) $data['payment_terms_notes']) !== '' ? trim((string) $data['payment_terms_notes']) : null,
                    'valid_until' => $data['valid_until'] ?? null,
                    'quoted_at' => now(),
                    'notes' => $cleanNotes,
                ])->save();

                if ($lockedRfq->status === 'OPEN') {
                    $lockedRfq->forceFill(['status' => 'EVALUATING'])->save();
                }
            }

            $this->auditLogger->logTenantEvent(
                tenantId: $tenant->id,
                branchId: $lockedRfq->branch_id,
                actorId: $actor->id,
                eventType: 'PURCHASE_RFQ_QUOTE_RECORDED',
                targetType: 'purchase_rfq',
                targetId: $lockedRfq->id,
                auditMetadata: [
                    'rfq_number' => $lockedRfq->rfq_number,
                    'supplier_id' => $vendor->supplier_id,
                    'quote_status' => $vendor->quote_status,
                    'quoted_total' => $vendor->quoted_total !== null ? (float) $vendor->quoted_total : null,
                ],
                ipAddress: $ipAddress,
            );

            return [
                'ok' => true,
                'rfq' => $lockedRfq->fresh(['branch', 'purchaseRequisition', 'creator', 'awardedSupplier', 'awardedPurchaseOrder', 'awardedBy', 'lines.product', 'vendors.supplier', 'vendors.lineQuotes']),
            ];
        });
    }
}
