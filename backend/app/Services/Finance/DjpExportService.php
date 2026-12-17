<?php

declare(strict_types=1);

namespace App\Services\Finance;

use App\Models\Tenant;
use App\Models\WithholdingTaxCertificate;
use DOMDocument;
use Illuminate\Database\Eloquent\Collection;

/**
 * Generates DJP-compliant e-Faktur CSV, Coretax XML, and e-Bupot Unifikasi CSV/XML exports.
 */
final class DjpExportService
{
    private const UTF8_BOM = "\xEF\xBB\xBF";

    public function __construct(
        private readonly SptPpn1111Service $sptPpn,
    ) {}

    public function exportEfakturCsv(string $tenantId, ?string $branchId, string $periodYm, string $direction = 'OUTPUT'): string
    {
        $dir = strtoupper(trim($direction)) === 'INPUT' ? 'INPUT' : 'OUTPUT';
        $calc = $this->sptPpn->previewOrCalculate($tenantId, $branchId, $periodYm, persist: false);
        [$year, $month] = explode('-', $periodYm);

        $rows = [];
        if ($dir === 'OUTPUT') {
            $rows[] = ['FK', 'KD_JENIS_TRANSAKSI', 'FG_PENGGANTI', 'NOMOR_FAKTUR', 'MASA_PAJAK', 'TAHUN_PAJAK', 'TANGGAL_FAKTUR', 'NPWP', 'NAMA', 'ALAMAT_LENGKAP', 'JUMLAH_DPP', 'JUMLAH_PPN', 'JUMLAH_PPNBM', 'ID_KETERANGAN_TAMBAHAN', 'FG_UANG_MUKA', 'UANG_MUKA_DPP', 'UANG_MUKA_PPN', 'UANG_MUKA_PPNBM', 'REFERENSI'];
            foreach ($calc['output_items'] as $item) {
                $npwp = $this->digitsOrZero((string) ($item['counterparty_npwp'] ?? ''));
                $rows[] = [
                    'FK',
                    $this->sanitizeCell((string) ($item['tax_transaction_code'] ?? '01')),
                    '0',
                    $this->sanitizeCell((string) ($item['tax_invoice_no'] ?? $item['document_number'])),
                    (string) ((int) $month),
                    $year,
                    $this->formatDjpDate((string) $item['document_date']),
                    $npwp,
                    $this->sanitizeCell((string) $item['counterparty_name']),
                    '-',
                    $this->formatIntAmount((float) $item['dpp_amount']),
                    $this->formatIntAmount((float) $item['ppn_amount']),
                    '0',
                    '0',
                    '0',
                    '0',
                    '0',
                    '0',
                    $this->sanitizeCell((string) $item['document_number']),
                ];
            }
        } else {
            $rows[] = ['FM', 'KD_JENIS_TRANSAKSI', 'FG_PENGGANTI', 'NOMOR_FAKTUR', 'MASA_PAJAK', 'TAHUN_PAJAK', 'TANGGAL_FAKTUR', 'NPWP', 'NAMA', 'ALAMAT_LENGKAP', 'JUMLAH_DPP', 'JUMLAH_PPN', 'JUMLAH_PPNBM', 'IS_CREDITABLE', 'REFERENSI'];
            foreach ($calc['input_items'] as $item) {
                $npwp = $this->digitsOrZero((string) ($item['counterparty_npwp'] ?? ''));
                $rows[] = [
                    'FM',
                    '01',
                    '0',
                    $this->sanitizeCell((string) ($item['tax_invoice_no'] ?? $item['document_number'])),
                    (string) ((int) $month),
                    $year,
                    $this->formatDjpDate((string) $item['document_date']),
                    $npwp,
                    $this->sanitizeCell((string) $item['counterparty_name']),
                    '-',
                    $this->formatIntAmount((float) $item['dpp_amount']),
                    $this->formatIntAmount((float) $item['ppn_amount']),
                    '0',
                    ($item['is_vat_creditable'] ?? true) ? '1' : '0',
                    $this->sanitizeCell((string) $item['document_number']),
                ];
            }
        }

        return $this->encodeCsv($rows, ';');
    }

    public function exportCoretaxXml(Tenant $tenant, ?string $branchId, string $periodYm, string $direction = 'OUTPUT'): string
    {
        $dir = strtoupper(trim($direction)) === 'INPUT' ? 'INPUT' : 'OUTPUT';
        $calc = $this->sptPpn->previewOrCalculate($tenant->id, $branchId, $periodYm, persist: false);
        [$year, $month] = explode('-', $periodYm);
        $items = $dir === 'OUTPUT' ? $calc['output_items'] : $calc['input_items'];

        $dom = new DOMDocument('1.0', 'UTF-8');
        $dom->formatOutput = true;

        $root = $dom->createElement('TaxInvoiceBulk');
        $root->setAttribute('xmlns:xsd', 'http://www.w3.org/2001/XMLSchema');
        $root->setAttribute('xmlns:xsi', 'http://www.w3.org/2001/XMLSchema-instance');
        $dom->appendChild($root);

        $root->appendChild($dom->createElement('TIN', $this->xmlText($tenant->slug ?: '0000000000000000')));
        $root->appendChild($dom->createElement('Direction', $dir));
        $root->appendChild($dom->createElement('TaxPeriodMonth', str_pad((string) ((int) $month), 2, '0', STR_PAD_LEFT)));
        $root->appendChild($dom->createElement('TaxPeriodYear', $year));

        $list = $dom->createElement('ListOfTaxInvoice');
        $root->appendChild($list);

        foreach ($items as $item) {
            $node = $dom->createElement('TaxInvoice');
            $node->appendChild($dom->createElement('SourceType', $this->xmlText((string) $item['source'])));
            $node->appendChild($dom->createElement('ReferenceNumber', $this->xmlText((string) $item['document_number'])));
            $node->appendChild($dom->createElement('InvoiceNumber', $this->xmlText((string) ($item['tax_invoice_no'] ?? $item['document_number']))));
            $node->appendChild($dom->createElement('TaxInvoiceDate', $this->xmlText((string) $item['document_date'])));
            $node->appendChild($dom->createElement('TransactionCode', $this->xmlText((string) ($item['tax_transaction_code'] ?? '04'))));
            $node->appendChild($dom->createElement('CounterpartyTIN', $this->digitsOrZero((string) ($item['counterparty_npwp'] ?? ''))));
            $node->appendChild($dom->createElement('CounterpartyName', $this->xmlText((string) $item['counterparty_name'])));
            $node->appendChild($dom->createElement('DPP', $this->formatDecimalAmount((float) $item['dpp_amount'])));
            $node->appendChild($dom->createElement('PPN', $this->formatDecimalAmount((float) $item['ppn_amount'])));
            $node->appendChild($dom->createElement('PPnBM', '0.00'));
            $node->appendChild($dom->createElement('IsCreditable', ($item['is_vat_creditable'] ?? true) ? 'true' : 'false'));
            $list->appendChild($node);
        }

        return (string) $dom->saveXML();
    }

    public function exportEbupotCsv(string $tenantId, ?string $branchId, string $periodYm, ?string $taxCategory = null): string
    {
        $certificates = $this->queryCertificates($tenantId, $branchId, $periodYm, $taxCategory);

        $rows = [
            ['NO_BUKTI_POTONG', 'TANGGAL', 'MASA_PAJAK', 'JENIS_PPH', 'ARAH', 'KODE_OBJEK_PAJAK', 'NPWP_DIPOTONG', 'NAMA_DIPOTONG', 'DPP', 'TARIF_PERSEN', 'PPH_DIPOTONG', 'STATUS', 'REFERENSI'],
        ];

        foreach ($certificates as $cert) {
            $rows[] = [
                $this->sanitizeCell($cert->certificate_number),
                $cert->certificate_date?->toDateString() ?? '',
                $cert->period_ym,
                $cert->tax_category,
                $cert->direction,
                $this->sanitizeCell($cert->tax_object_code),
                $this->digitsOrZero((string) ($cert->counterparty_npwp ?? '')),
                $this->sanitizeCell($cert->counterparty_name),
                $this->formatDecimalAmount((float) $cert->dpp_amount),
                number_format((float) $cert->tax_rate, 2, '.', ''),
                $this->formatDecimalAmount((float) $cert->tax_amount),
                $cert->status,
                $this->sanitizeCell($cert->source_type),
            ];
        }

        return $this->encodeCsv($rows, ',');
    }

    public function exportEbupotXml(Tenant $tenant, ?string $branchId, string $periodYm, ?string $taxCategory = null): string
    {
        $certificates = $this->queryCertificates($tenant->id, $branchId, $periodYm, $taxCategory);
        [$year, $month] = explode('-', $periodYm);

        $dom = new DOMDocument('1.0', 'UTF-8');
        $dom->formatOutput = true;

        $root = $dom->createElement('EbupotUnifikasiBulk');
        $dom->appendChild($root);

        $root->appendChild($dom->createElement('TaxpayerName', $this->xmlText($tenant->legal_name ?: $tenant->display_name)));
        $root->appendChild($dom->createElement('TaxPeriodMonth', str_pad((string) ((int) $month), 2, '0', STR_PAD_LEFT)));
        $root->appendChild($dom->createElement('TaxPeriodYear', $year));

        $list = $dom->createElement('ListOfWithholdingSlip');
        $root->appendChild($list);

        foreach ($certificates as $cert) {
            $slip = $dom->createElement('WithholdingSlip');
            $slip->appendChild($dom->createElement('CertificateNumber', $this->xmlText($cert->certificate_number)));
            $slip->appendChild($dom->createElement('CertificateDate', $cert->certificate_date?->toDateString() ?? ''));
            $slip->appendChild($dom->createElement('TaxCategory', $this->xmlText($cert->tax_category)));
            $slip->appendChild($dom->createElement('Direction', $this->xmlText($cert->direction)));
            $slip->appendChild($dom->createElement('TaxObjectCode', $this->xmlText($cert->tax_object_code)));
            $slip->appendChild($dom->createElement('CounterpartyTIN', $this->digitsOrZero((string) ($cert->counterparty_npwp ?? ''))));
            $slip->appendChild($dom->createElement('CounterpartyName', $this->xmlText($cert->counterparty_name)));
            $slip->appendChild($dom->createElement('TaxBaseAmount', $this->formatDecimalAmount((float) $cert->dpp_amount)));
            $slip->appendChild($dom->createElement('TaxRatePercent', number_format((float) $cert->tax_rate, 2, '.', '')));
            $slip->appendChild($dom->createElement('WithheldTaxAmount', $this->formatDecimalAmount((float) $cert->tax_amount)));
            $slip->appendChild($dom->createElement('Status', $this->xmlText($cert->status)));
            $list->appendChild($slip);
        }

        return (string) $dom->saveXML();
    }

    /**
     * @return Collection<int, WithholdingTaxCertificate>
     */
    private function queryCertificates(string $tenantId, ?string $branchId, string $periodYm, ?string $taxCategory)
    {
        return WithholdingTaxCertificate::query()
            ->where('tenant_id', $tenantId)
            ->when($branchId !== null, static fn ($q) => $q->where('branch_id', $branchId))
            ->where('period_ym', $periodYm)
            ->when($taxCategory !== null && trim($taxCategory) !== '', static fn ($q) => $q->where('tax_category', strtoupper(trim($taxCategory))))
            ->where('status', '!=', 'VOID')
            ->orderBy('certificate_date')
            ->orderBy('certificate_number')
            ->get();
    }

    private function formatDjpDate(string $isoDate): string
    {
        if (preg_match('/^(\d{4})-(\d{2})-(\d{2})/', $isoDate, $m) === 1) {
            return "{$m[3]}/{$m[2]}/{$m[1]}";
        }

        return $isoDate;
    }

    private function digitsOrZero(string $raw): string
    {
        $digits = preg_replace('/\D+/', '', $raw) ?? '';

        return $digits !== '' ? $digits : '0000000000000000';
    }

    private function formatIntAmount(float $amount): string
    {
        return (string) (int) round($amount);
    }

    private function formatDecimalAmount(float $amount): string
    {
        return number_format($amount, 2, '.', '');
    }

    private function xmlText(string $value): string
    {
        return htmlspecialchars($value, ENT_XML1 | ENT_QUOTES, 'UTF-8');
    }

    private function sanitizeCell(string $value): string
    {
        if ($value !== '' && preg_match('/^[=+\-@\t\r]/', $value) === 1) {
            return "'".$value;
        }

        return $value;
    }

    /**
     * @param  list<list<string>>  $rows
     */
    private function encodeCsv(array $rows, string $delimiter): string
    {
        $fp = fopen('php://temp', 'r+');
        if ($fp === false) {
            return self::UTF8_BOM;
        }

        foreach ($rows as $row) {
            fputcsv($fp, $row, $delimiter);
        }

        rewind($fp);
        $content = stream_get_contents($fp);
        fclose($fp);

        return self::UTF8_BOM.($content !== false ? $content : '');
    }
}
