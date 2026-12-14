<?php

declare(strict_types=1);

namespace App\Services\Purchasing;

use App\Models\PurchaseOrder;
use App\Models\Tenant;
use App\Services\Pdf\A4PdfHelper;
use App\Services\Rbac\DigitalSignaturePolicy;
use App\Services\Rbac\PermissionCatalog;
use App\Services\Workspace\BrandIdentityResolver;

/**
 * Prepares brand, metadata, line-item, and signature payloads for Purchase Order PDFs.
 */
final class PurchaseOrderPdfDataBuilder
{
    public function __construct(
        private readonly A4PdfHelper $pdf,
        private readonly BrandIdentityResolver $brandResolver,
    ) {}

    /**
     * Loads missing relations and returns shared branding, timezone, watermark, and header strip data.
     *
     * @return array{
     *   timezone: string,
     *   brand: array<string, mixed>,
     *   branch_label: string,
     *   terms_days: int,
     *   watermark: ?string,
     *   metadata_items: list<array{label: string, value: string, mono?: bool}>
     * }
     */
    public function prepareContext(Tenant $tenant, PurchaseOrder $po): array
    {
        $relations = ['branch.businessUnit', 'supplier', 'lines.product'];
        if ($po->exists) {
            $relations[] = 'creator.roles:id,code,name,base_built_in_code';
            $relations[] = 'approver.roles:id,code,name,base_built_in_code';
        } else {
            $relations[] = 'creator';
            $relations[] = 'approver';
        }
        $po->loadMissing($relations);

        $timezone = A4PdfHelper::resolveWorkspaceTimezone($po->branch?->timezone, $tenant->default_timezone);
        $brand = $this->brandResolver->resolve($tenant, $po->branch?->businessUnit, $po->branch);
        $branchLabel = $this->pdf->formatBranchLabel($brand);
        $termsDays = $po->supplier?->payment_terms_days ?? 30;
        $deliveryLabel = $po->expected_delivery_date ? $po->expected_delivery_date->format('d M Y') : 'As Scheduled';

        return [
            'timezone' => $timezone,
            'brand' => $brand,
            'branch_label' => $branchLabel,
            'terms_days' => $termsDays,
            'watermark' => $this->resolveWatermarkText($po->status),
            'metadata_items' => [
                ['label' => 'PO NUMBER', 'value' => $po->po_number, 'mono' => true],
                ['label' => 'ISSUE DATE', 'value' => $this->pdf->formatWorkspaceTimestamp($po->created_at, $timezone)],
                ['label' => 'TARGET DELIVERY', 'value' => $deliveryLabel],
                ['label' => 'PAYMENT TERMS', 'value' => 'Net '.$termsDays.' Days'],
            ],
        ];
    }

    /**
     * Builds supplier, ship-to authorization lines, and formatted approver label for two-column info cards.
     *
     * @param  array<string, mixed>  $brand
     * @return array{
     *   supplier_lines: list<array<string, mixed>>,
     *   auth_lines: list<array<string, mixed>>,
     *   approver_label: string
     * }
     */
    public function buildInfoCardsData(
        PurchaseOrder $po,
        array $brand,
        string $branchLabel,
        int $termsDays,
        float $innerMaxWidth,
    ): array {
        $supplier = $po->supplier;
        $supplierLines = $this->pdf->buildPartyContactLines(
            name: $supplier?->name,
            code: null,
            address: null,
            email: $supplier?->contact_email,
            phone: $supplier?->phone_number,
            npwp: $supplier?->tax_id_npwp,
            maxWidth: $innerMaxWidth,
            fallbackName: 'Supplier',
            includeAddress: false,
            picName: $supplier?->pic_name,
        );

        $approverFallback = ($po->status === 'DRAFT' || $po->status === 'PENDING_APPROVAL') ? 'Pending Approval' : '-';
        $approverLabel = PermissionCatalog::formatUserDisplayWithRole($po->approver, $approverFallback);

        $hasBranchAddress = ! empty($brand['branch_address']);
        $authLines = [];
        $this->pdf->appendWrappedInfoLine(
            $authLines,
            'Ship To: '.$branchLabel,
            $innerMaxWidth,
            A4PdfHelper::FONT_SANS_BOLD,
            9.2,
            '0.07 0.09 0.15',
            $hasBranchAddress ? 12.5 : 14.5,
        );
        if ($hasBranchAddress) {
            $this->pdf->appendWrappedInfoLine(
                $authLines,
                $brand['branch_address'],
                $innerMaxWidth,
                A4PdfHelper::FONT_SANS,
                8.2,
                '0.35 0.39 0.46',
                12.2,
            );
        }
        $creatorPicName = trim((string) ($po->creator?->full_name ?? ''));
        if ($creatorPicName !== '') {
            $this->pdf->appendWrappedInfoLine(
                $authLines,
                'PIC: '.$creatorPicName,
                $innerMaxWidth,
                A4PdfHelper::FONT_SANS,
                8.6,
                '0.28 0.32 0.38',
                13.0,
            );
        }
        $creatorPicPhone = trim((string) ($po->creator?->phone_number ?? ''));
        if ($creatorPicPhone !== '') {
            $this->pdf->appendWrappedInfoLine(
                $authLines,
                'Phone / WA: '.$creatorPicPhone,
                $innerMaxWidth,
                A4PdfHelper::FONT_SANS,
                8.6,
                '0.28 0.32 0.38',
                13.0,
            );
        }
        $authLines[] = ['text' => 'Payment Terms: Net '.$termsDays.' days', 'font' => A4PdfHelper::FONT_SANS, 'size' => 8.6, 'color' => '0.28 0.32 0.38', 'step' => 13.0];

        return [
            'supplier_lines' => $supplierLines,
            'auth_lines' => $authLines,
            'approver_label' => $approverLabel,
        ];
    }

    /**
     * Formats PO line table rows and computes subtotal, tax, and grand total.
     *
     * @return array{
     *   rows: list<array<string, mixed>>,
     *   subtotal: float,
     *   tax_amount: float,
     *   total_amount: float
     * }
     */
    public function buildLineRowsAndTotals(PurchaseOrder $po): array
    {
        $subtotal = 0.0;
        $rows = [];
        foreach ($po->lines as $line) {
            $qty = (float) $line->ordered_qty;
            $unitPrice = (float) $line->unit_price;
            $taxRate = (float) $line->tax_rate;
            $lineTotal = (float) $line->line_total;
            $subtotal += $qty * $unitPrice;

            $rows[] = [
                'title' => trim((string) ($line->product?->name ?? 'Product')),
                'sku' => $line->product?->sku,
                'cells' => [
                    ['x' => 338.0, 'text' => $this->pdf->formatQty($qty).' '.$line->uom_name, 'font' => A4PdfHelper::FONT_MONO_BOLD, 'size' => 8.0, 'color' => '0.18 0.21 0.27'],
                    ['x' => 422.0, 'text' => $this->pdf->formatIdr($unitPrice), 'font' => A4PdfHelper::FONT_MONO, 'size' => 8.0, 'color' => '0.18 0.21 0.27'],
                    ['x' => 464.0, 'text' => number_format($taxRate * 100, 0).'%', 'font' => A4PdfHelper::FONT_MONO, 'size' => 8.0, 'color' => '0.35 0.39 0.46'],
                    ['x' => A4PdfHelper::RIGHT_X - 10.0, 'text' => $this->pdf->formatIdr($lineTotal), 'font' => A4PdfHelper::FONT_MONO_BOLD, 'size' => 8.2, 'color' => '0.07 0.09 0.15'],
                ],
            ];
        }

        $totalAmount = (float) $po->total_amount;

        return [
            'rows' => $rows,
            'subtotal' => $subtotal,
            'tax_amount' => max(0.0, round($totalAmount - $subtotal, 2)),
            'total_amount' => $totalAmount,
        ];
    }

    /**
     * Builds creator and approver signature card descriptors using the resolved workspace timezone.
     *
     * @return list<array{
     *   title: string,
     *   signer: string,
     *   caption: string,
     *   image: ?array{width: int, height: int, data: string},
     *   image_key: ?string
     * }>
     */
    public function buildSignatureCards(PurchaseOrder $po, string $approverLabel, string $timezone): array
    {
        $creatorImage = $this->pdf->encodeSignatureAsJpeg(
            DigitalSignaturePolicy::resolveCreatorSignature($po->creator_signature, $po->status, $po->creator),
        );
        $approverImage = $this->pdf->encodeSignatureAsJpeg(
            DigitalSignaturePolicy::resolveApproverSignature($po->approver_signature, $po->status, $po->approver),
        );

        $creatorName = PermissionCatalog::formatUserDisplayWithRole($po->creator, 'Purchasing Staff');
        $creatorMeta = $po->creator_signed_at
            ? 'Digitally Signed | '.$this->pdf->formatWorkspaceTimestamp($po->creator_signed_at, $timezone)
            : 'Purchasing Authorization';
        $approverMeta = $po->approved_at
            ? 'Approved | '.$this->pdf->formatWorkspaceTimestamp($po->approved_at, $timezone)
            : 'Management Approval';

        return [
            [
                'title' => 'PREPARED BY',
                'signer' => $creatorName,
                'caption' => $creatorMeta,
                'image' => $creatorImage,
                'image_key' => $creatorImage !== null ? 'ImCreator' : null,
            ],
            [
                'title' => 'AUTHORIZED & APPROVED BY',
                'signer' => $approverLabel,
                'caption' => $approverMeta,
                'image' => $approverImage,
                'image_key' => $approverImage !== null ? 'ImApprover' : null,
            ],
        ];
    }

    private function resolveWatermarkText(string $status): ?string
    {
        return match ($status) {
            'DRAFT' => 'DRAFT',
            'PENDING_APPROVAL' => 'PENDING APPROVAL',
            'CANCELLED' => 'CANCELLED',
            default => null,
        };
    }
}
