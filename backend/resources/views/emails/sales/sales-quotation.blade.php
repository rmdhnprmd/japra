<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <title>Sales Quotation {{ $quotation->quotation_number }}</title>
</head>
<body style="font-family: Arial, Helvetica, sans-serif; color: #18181b; line-height: 1.5; margin: 0; padding: 24px;">
    <div style="max-width: 640px; margin: 0 auto; border: 1px solid #e4e4e7; border-radius: 10px; padding: 24px;">
        <p style="margin: 0 0 4px; font-size: 12px; color: #71717a; text-transform: uppercase;">
            {{ $tenant->legal_name ?: $tenant->display_name }} &middot; {{ $quotation->branch?->name ?? 'Branch' }}
        </p>
        <h2 style="margin: 0 0 16px; font-size: 20px; color: #18181b;">
            Sales Quotation {{ $quotation->quotation_number }}
        </h2>

        <p style="margin: 0 0 12px; font-size: 14px;">
            Yth. <strong>{{ $quotation->customer?->name ?? 'Pelanggan' }}</strong>,
        </p>
        <p style="margin: 0 0 14px; font-size: 14px;">
            Berikut kami kirimkan penawaran harga resmi beserta lampiran dokumen PDF (<code>{{ $quotation->quotation_number }}.pdf</code>).
        </p>

        @if (!empty($customMessage))
            <div style="margin: 0 0 16px; padding: 12px; background-color: #f4f4f5; border-radius: 8px; font-size: 13px;">
                {{ $customMessage }}
            </div>
        @endif

        <table style="width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 13px;">
            <thead>
                <tr style="background-color: #f4f4f5; text-align: left;">
                    <th style="padding: 8px; border-bottom: 1px solid #d4d4d8;">Item</th>
                    <th style="padding: 8px; border-bottom: 1px solid #d4d4d8; text-align: right;">Qty</th>
                    <th style="padding: 8px; border-bottom: 1px solid #d4d4d8; text-align: right;">Harga Satuan</th>
                    <th style="padding: 8px; border-bottom: 1px solid #d4d4d8; text-align: right;">Total</th>
                </tr>
            </thead>
            <tbody>
                @foreach ($quotation->lines as $line)
                    <tr>
                        <td style="padding: 8px; border-bottom: 1px solid #e4e4e7;">
                            <strong>{{ $line->product?->sku }}</strong> {{ $line->product?->name }}
                        </td>
                        <td style="padding: 8px; border-bottom: 1px solid #e4e4e7; text-align: right;">
                            {{ rtrim(rtrim(number_format((float) $line->qty, 4, ',', '.'), '0'), ',') }} {{ $line->uom_name }}
                        </td>
                        <td style="padding: 8px; border-bottom: 1px solid #e4e4e7; text-align: right;">
                            Rp {{ number_format((float) $line->unit_price, 0, ',', '.') }}
                        </td>
                        <td style="padding: 8px; border-bottom: 1px solid #e4e4e7; text-align: right;">
                            Rp {{ number_format((float) $line->line_total, 0, ',', '.') }}
                        </td>
                    </tr>
                @endforeach
            </tbody>
        </table>

        <p style="margin: 12px 0 4px; font-size: 14px; text-align: right;">
            <strong>Grand Total: Rp {{ number_format((float) $quotation->total_amount, 0, ',', '.') }}</strong>
        </p>

        @if ($quotation->valid_until)
            <p style="margin: 8px 0 0; font-size: 13px; color: #52525b;">
                Berlaku hingga: <strong>{{ $quotation->valid_until->format('d M Y') }}</strong>
            </p>
        @endif

        @if ($quotation->notes)
            <p style="margin: 8px 0 0; font-size: 13px; color: #52525b;">
                Catatan: {{ $quotation->notes }}
            </p>
        @endif

        <hr style="border: none; border-top: 1px solid #e4e4e7; margin: 20px 0 12px;">
        <p style="margin: 0; font-size: 12px; color: #71717a;">
            Disiapkan oleh: {{ $quotation->creator?->full_name ?? 'Sales Staff' }}
        </p>
    </div>
</body>
</html>
