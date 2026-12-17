<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <title>Pengingat Tagihan Langganan JapraERP</title>
</head>
<body style="font-family: Arial, Helvetica, sans-serif; color: #18181b; line-height: 1.6; margin: 0; padding: 24px; background-color: #fafafa;">
    <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e4e4e7; border-radius: 10px; padding: 28px;">
        <p style="margin: 0 0 6px; font-size: 12px; color: #71717a; text-transform: uppercase; letter-spacing: 0.04em;">
            {{ $tenantName }} &middot; JapraERP SaaS Billing
        </p>
        <h2 style="margin: 0 0 16px; font-size: 20px; color: #18181b;">
            Pengingat Pembayaran Langganan (Tahap {{ $dunningLevel }}/3)
        </h2>

        <p style="margin: 0 0 12px; font-size: 14px;">
            Yth. <strong>{{ $recipientName }}</strong>,
        </p>
        <p style="margin: 0 0 16px; font-size: 14px;">
            Periode langganan paket <strong>{{ $planCode }}</strong> untuk workspace <strong>{{ $tenantName }}</strong>
            telah berakhir dan saat ini berada dalam masa tenggang (<em>Grace Period</em>).
            @if ($graceEndsAtIso)
                Harap selesaikan pembayaran sebelum <strong>{{ $graceEndsAtIso }}</strong> agar operasional cabang tidak beralih ke mode Read-Only.
            @endif
        </p>

        <div style="margin: 22px 0;">
            <a href="{{ $billingUrl }}"
               style="display: inline-block; background-color: #18181b; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 600; padding: 12px 22px; border-radius: 8px;">
                Bayar Tagihan via Xendit
            </a>
        </div>

        <hr style="border: none; border-top: 1px solid #e4e4e7; margin: 20px 0 12px;">
        <p style="margin: 0; font-size: 12px; color: #71717a;">
            Pembayaran otomatis mengaktifkan kembali seluruh modul dan cabang Anda tanpa kehilangan data.
        </p>
    </div>
</body>
</html>
