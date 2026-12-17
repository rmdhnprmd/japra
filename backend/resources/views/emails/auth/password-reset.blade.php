<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <title>Reset Password JapraERP</title>
</head>
<body style="font-family: Arial, Helvetica, sans-serif; color: #18181b; line-height: 1.6; margin: 0; padding: 24px; background-color: #fafafa;">
    <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e4e4e7; border-radius: 10px; padding: 28px;">
        <p style="margin: 0 0 6px; font-size: 12px; color: #71717a; text-transform: uppercase; letter-spacing: 0.04em;">
            {{ $tenantDisplayName }} &middot; Keamanan Akun JapraERP
        </p>
        <h2 style="margin: 0 0 16px; font-size: 20px; color: #18181b;">
            Permintaan Reset Password
        </h2>

        <p style="margin: 0 0 12px; font-size: 14px;">
            Halo <strong>{{ $recipientName }}</strong>,
        </p>
        <p style="margin: 0 0 16px; font-size: 14px;">
            Kami menerima permintaan untuk menyetel ulang password akun JapraERP Anda (<strong>{{ $email }}</strong>).
            Klik tombol di bawah ini untuk membuat password baru:
        </p>

        <div style="margin: 24px 0;">
            <a href="{{ $resetUrl }}"
               style="display: inline-block; background-color: #18181b; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 600; padding: 12px 22px; border-radius: 8px;">
                Setel Ulang Password
            </a>
        </div>

        <p style="margin: 0 0 12px; font-size: 13px; color: #52525b;">
            Tautan ini bersifat sekali pakai dan kedaluwarsa dalam <strong>{{ $expiresInMinutes }} menit</strong>.
            Setelah password diperbarui, seluruh sesi login aktif di perangkat lain akan otomatis dicabut.
        </p>

        <p style="margin: 0 0 8px; font-size: 12px; color: #71717a;">
            Jika tombol di atas tidak berfungsi, salin dan buka tautan berikut di browser Anda:
        </p>
        <p style="margin: 0 0 18px; font-size: 12px; word-break: break-all; color: #3f3f46; background-color: #f4f4f5; padding: 10px; border-radius: 6px;">
            {{ $resetUrl }}
        </p>

        <hr style="border: none; border-top: 1px solid #e4e4e7; margin: 20px 0 12px;">
        <p style="margin: 0; font-size: 12px; color: #71717a;">
            Jika Anda tidak meminta reset password, abaikan email ini. Password akun Anda tetap aman dan tidak berubah.
        </p>
    </div>
</body>
</html>
