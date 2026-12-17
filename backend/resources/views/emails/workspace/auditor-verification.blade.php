<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <title>Verifikasi Email Auditor Independen</title>
</head>
<body style="font-family: Arial, Helvetica, sans-serif; color: #18181b; line-height: 1.6; margin: 0; padding: 24px; background-color: #fafafa;">
    <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e4e4e7; border-radius: 10px; padding: 28px;">
        <p style="margin: 0 0 6px; font-size: 12px; color: #71717a; text-transform: uppercase; letter-spacing: 0.04em;">
            {{ $tenantName }} &middot; Tata Kelola &amp; Pengawasan Independen
        </p>
        <h2 style="margin: 0 0 16px; font-size: 20px; color: #18181b;">
            @if ($mode === 'rotation')
                Konfirmasi Rotasi Email Auditor Independen
            @else
                Verifikasi Email Auditor Independen
            @endif
        </h2>

        <p style="margin: 0 0 12px; font-size: 14px;">
            Yth. Auditor / Pengawas Independen (<strong>{{ $auditorEmail }}</strong>),
        </p>
        <p style="margin: 0 0 16px; font-size: 14px;">
            <strong>{{ $initiatedByName }}</strong> dari <strong>{{ $tenantName }}</strong> menunjuk alamat email ini sebagai
            <strong>Email Auditor Independen</strong> pada JapraERP untuk menerima notifikasi keamanan kritis,
            persetujuan pencairan payroll pemilik (Solo-Admin Strict), dan jejak pengawasan Separation of Duties (SoD).
        </p>

        @if ($mode === 'rotation')
            <div style="margin: 0 0 16px; padding: 12px; background-color: #fff7ed; border: 1px solid #fed7aa; border-radius: 8px; font-size: 13px; color: #9a3412;">
                Rotasi alamat auditor dilindungi oleh masa tunggu keamanan <strong>72 jam</strong>.
                Verifikasi ini berlaku hingga <strong>{{ $expiresAtIso }}</strong>.
            </div>
        @endif

        <div style="margin: 22px 0;">
            <a href="{{ $verificationUrl }}"
               style="display: inline-block; background-color: #18181b; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 600; padding: 12px 22px; border-radius: 8px;">
                Verifikasi Email Auditor
            </a>
        </div>

        <p style="margin: 0 0 8px; font-size: 13px; color: #52525b;">
            Atau berikan kode verifikasi 6 digit berikut kepada administrator workspace jika diperlukan konfirmasi manual:
        </p>
        <p style="margin: 0 0 18px; font-family: monospace; font-size: 22px; font-weight: 700; letter-spacing: 0.2em; color: #18181b; background-color: #f4f4f5; padding: 12px 16px; border-radius: 8px; display: inline-block;">
            {{ $verificationCode }}
        </p>

        <p style="margin: 0 0 8px; font-size: 12px; color: #71717a;">
            Tautan verifikasi kedaluwarsa pada <strong>{{ $expiresAtIso }}</strong>:
        </p>
        <p style="margin: 0 0 18px; font-size: 12px; word-break: break-all; color: #3f3f46; background-color: #f4f4f5; padding: 10px; border-radius: 6px;">
            {{ $verificationUrl }}
        </p>

        <hr style="border: none; border-top: 1px solid #e4e4e7; margin: 20px 0 12px;">
        <p style="margin: 0; font-size: 12px; color: #71717a;">
            Jika Anda tidak mengenal organisasi ini atau tidak menyetujui penunjukan ini, abaikan email ini dan jangan bagikan kode verifikasi.
        </p>
    </div>
</body>
</html>
