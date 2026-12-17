<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <title>Pemberitahuan Rotasi Email Auditor</title>
</head>
<body style="font-family: Arial, Helvetica, sans-serif; color: #18181b; line-height: 1.6; margin: 0; padding: 24px; background-color: #fafafa;">
    <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e4e4e7; border-radius: 10px; padding: 28px;">
        <p style="margin: 0 0 6px; font-size: 12px; color: #71717a; text-transform: uppercase; letter-spacing: 0.04em;">
            {{ $tenantName }} &middot; Peringatan Keamanan Prioritas
        </p>
        <h2 style="margin: 0 0 16px; font-size: 20px; color: #b91c1c;">
            Permintaan Rotasi Email Auditor (Masa Tunggu 72 Jam)
        </h2>

        <p style="margin: 0 0 12px; font-size: 14px;">
            Yth. Auditor Independen (<strong>{{ $currentAuditorEmail }}</strong>),
        </p>
        <p style="margin: 0 0 16px; font-size: 14px;">
            <strong>{{ $initiatedByName }}</strong> baru saja mengajukan penggantian Email Auditor Independen pada workspace
            <strong>{{ $tenantName }}</strong> menuju alamat baru:
            <strong>{{ $pendingAuditorEmail }}</strong>.
        </p>

        <div style="margin: 0 0 16px; padding: 14px; background-color: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; font-size: 13px; color: #991b1b;">
            Perubahan ini dilindungi masa tunggu keamanan <strong>72 jam</strong> dan dapat dibatalkan kapan saja oleh
            Tenant Admin sebelum efektif pada <strong>{{ $effectiveAtIso }}</strong>.
        </div>

        <hr style="border: none; border-top: 1px solid #e4e4e7; margin: 20px 0 12px;">
        <p style="margin: 0; font-size: 12px; color: #71717a;">
            Jika Anda tidak mengetahui atau tidak menyetujui perubahan ini, segera hubungi pemilik perusahaan / administrator keamanan {{ $tenantName }}.
        </p>
    </div>
</body>
</html>
