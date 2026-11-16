# §6 Keamanan, Real-Time WebSocket & File Storage – JapraERP

> Bagian dari: [Tech Stack & Arsitektur Monorepo – JapraERP](./00-Tech%20Stack%20%26%20Arsitektur%20Monorepo%20%E2%80%93%20JapraERP.md)

---

## 1. Prinsip Arsitektur Keamanan Zero-Trust (NIST SP 800-207)

JapraERP menerapkan arsitektur **Zero-Trust (NIST SP 800-207)** tanpa memberikan kepercayaan implisit berdasarkan lokasi jaringan, antarmuka klien, atau sesi tanpa validasi berlapis:

| Pilar Zero-Trust | Prinsip Inti | Penerapan Konkret di JapraERP |
| :--- | :--- | :--- |
| **1. *Verify Explicitly***<br>(Selalu Verifikasi) | Sistem mengautentikasi dan mengotorisasi setiap mutasi menggunakan konteks lengkap: identitas, versi cabang/peran, perangkat fisik, tanda tangan digital, dan matriks SoD. | • **Evaluasi Ganda (*Dual-Phase SoD*)**: Server mengevaluasi aturan SoD saat routing pengajuan dan memvalidasi ulang secara atomik (`SELECT ... FOR UPDATE`) saat eksekusi ([PRD 03 §6.3](../prd-ui-ux/03-alur-onboarding-dashboard-dan-approval.md#63-approval-inbox)).<br>• **Validasi Versi Sesi Real-Time (`users.context_version`)**: Perubahan cabang, pencabutan peran, atau habisnya masa Deputy langsung membatalkan sesi aktif (`409 BRANCH_CONTEXT_CHANGED`).<br>• **Device-Bound POS (DPoP)**: Permintaan kasir `/api/pos/*` memvalidasi `X-POS-Device-Id`, sidik jari perangkat, tanda tangan DPoP (`ECDSA P-256` non-extractable di Web Crypto), dan Passkey WebAuthn (TPM/Secure Enclave).<br>• **Zero-Trust Payload Offline**: Server memvalidasi manipulasi jam (`DEVICE_CLOCK_TAMPERED`), sewa kuota offline (*quota lease*), deviasi harga (`ANOMALY_FLAG_NEEDS_AUDIT`), transaksi usang $> 30\text{ hari}$ (`quarantined_offline_batches`), serta integritas berkas cadangan (`RSA-OAEP-256` + `ECDSA P-256`). |
| **2. *Use Least Privilege Access***<br>(Hak Akses Minimal & Berbatas Waktu) | Sistem membatasi hak akses pada ruang lingkup terkecil yang dibutuhkan dan menerapkan batas waktu ketat untuk aksi istimewa (*Just-In-Time*). | • **1 Akun = 1 Cabang & 9 Penanda Tugas SoD**: Akses operasional terikat ke 1 cabang (`BelongsToBranch`) dan 9 penanda tugas dengan 24 kode kanonik SoD ([PRD 07 §6.10–6.11](../prd-ui-ux/07-rbac-kontrak-backend-dan-rule-sod.md)).<br>• **RBAC Internal Platform (`EnsurePlatformRole`)**: Lima peran internal terpisah di `admin.japra.com` ([PRD 15 §2](../prd-ui-ux/15-spesifikasi-konsol-super-admin-platform.md#2-matriks-hak-akses-peran-internal-ensureplatformrole)). Peran `PLATFORM_CONTENT_EDITOR` hanya mengakses CMS situs publik via `app_platform_cms` tanpa akses ke data tenant.<br>• **Sesi Bantuan Berbatas Waktu**: Sesi Support wajib disetujui Tenant Admin, otomatis kedaluwarsa dalam **60 menit**, dan dipaksa `SET LOCAL TRANSACTION READ ONLY` tanpa wewenang bypass (`SUPPORT_SESSION_READ_ONLY`).<br>• **Cover Shift Manajer**: Dibatasi maksimal **12 jam** dan mengunci manajer dari menyetujui pembatalan/void pada shift-nya sendiri.<br>• **Deputy Approver**: Izin sementara berbatas tanggal; akses otorisasi pencairan kas dan transfer bank terkunci secara default dan mutlak terblokir untuk sub-batch *Executive & Owner Payroll*.<br>• **Penguncian Periode & Masa Tenang PIN**: Periode akuntansi terkunci otomatis dalam **48 jam** pasca-reopen, dan reset PIN Tenant Admin memicu **24-Hour High-Risk Cooling Period** (`PIN_RESET_COOLING_PERIOD_ACTIVE`). |
| **3. *Assume Breach & Micro-Segmentation***<br>(Isolasi Berlapis & Fail-Closed) | Sistem dirancang dengan asumsi lapisan luar dapat disusupi, sehingga basis data dan penyimpanan menerapkan isolasi gagal-tertutup (*fail-closed*). | • **PostgreSQL RLS Fail-Closed**: Setiap transaksi menyuntikkan `SET LOCAL app.current_tenant_id` via listener `TransactionBeginning`. Tanpa variabel ini, kebijakan RLS mengembalikan 0 baris data.<br>• **Pemisahan Role Database**: Runtime aplikasi berjalan sebagai role non-owner `app_runtime` (`NOBYPASSRLS`) yang dicabut hak `UPDATE`, `DELETE`, dan `TRUNCATE` pada tabel buku besar (`enforce_immutable_audit_tables()`). Role ini terpisah dari `app_audit_writer`, `app_compliance_worker`, dan `app_platform_cms`.<br>• **Isolasi Subdomain & Cookie Host-Only**: Sesi `admin.japra.com` (`japra_admin_session`, `SameSite=Strict`), `app.japra.com` (`japra_erp_session`), dan `pos.japra.com` tidak berbagi cookie lintas subdomain.<br>• **Isolasi Bucket Penyimpanan**: Berkas operasional tenant disimpan di bucket privat (`/tenants/{tenant_id}/...`, akses via *Presigned URL* 15 menit), terpisah mutlak dari CDN aset publik (`/public-assets/...`). |

---

## 2. Autentikasi Pengguna & Tata Kelola Sesi

### 2.1 Autentikasi Super Admin Platform (`admin.japra.com`)
1. **2FA/MFA Wajib**: Seluruh akun platform wajib mengaktifkan WebAuthn/Passkey FIDO2 atau TOTP tanpa opsi lewati (*no skip*).
2. **Domain Terisolasi**: Konsol beroperasi di domain terpisah `admin.japra.com` dengan cookie *Host-Only* (`japra_admin_session`, `SameSite=Strict`).
3. **Session Timeout 15 Menit**: Sesi tanpa aktivitas selama 15 menit otomatis memicu layar penguncian (*Platform Lock Screen*) yang mewajibkan autentikasi ulang Passkey/TOTP.
4. **Isolasi Database & Hak Akses CMS (Opsi B)**:
   - Akun internal disimpan di tabel global `platform_users` dan diautentikasi lewat middleware `AuthenticatePlatform`.
   - Modul `Public Site & Company Profile` dan role `PLATFORM_CONTENT_EDITOR` dieksekusi di bawah koneksi database `app_platform_cms` (`NOBYPASSRLS`) yang memiliki 0 wewenang terhadap tabel tenant.
5. **Log Audit Platform (`platform_audit_logs`)**: Seluruh aktivitas konsol internal dicatat di tabel append-only `platform_audit_logs` yang terpisah dari log aktivitas tenant.

### 2.2 Autentikasi Tenant Admin (`app.japra.com`)
1. **2FA/MFA Wajib**: Tenant Admin wajib mengaktifkan TOTP atau Passkey selambat-lambatnya saat aktivasi paket berbayar.
2. **Kode Pemulihan Cadangan**: Sistem mewajibkan penyimpanan 10 kode pemulihan terenkripsi (*backup recovery codes*) saat aktivasi 2FA guna mencegah penguncian akun permanen.
3. **PIN Transaksi Online 6 Digit**: Digunakan untuk mengotorisasi pencairan gaji, perubahan aturan persetujuan, dan pembukaan kembali periode buku (*Period Reopen*).
4. **Masa Tenang 24 Jam Pasca-Reset PIN (*24-Hour Cooling Period*)**:
   - Reset PIN Tenant Admin memicu masa tenang 24 jam yang memblokir 5 tindakan berisiko tinggi: (1) pelonggaran batas persetujuan atau plafon keras (*Hard Cap*), (2) persetujuan *Period Reopen*, (3) eksekusi *Force Decommission* POS & pembersihan karantina, (4) penurunan profil SoD CV, dan (5) perubahan atau penggantian alamat *Secondary Oversight / Auditor Email* yang telah terverifikasi.
   - Server mengembalikan respons HTTP `403 Forbidden` terstruktur:
     ```json
     {
       "rule_code": "PIN_RESET_COOLING_PERIOD_ACTIVE",
       "response_category": "BLOCK",
       "i18n_key": "security.error.pin_reset_cooling_period_active",
       "user_message": "High-risk action is locked for 24 hours after a Tenant Admin PIN reset.",
       "next_step_actor": "TENANT_ADMIN",
       "override_policy": {
         "mode": "FORBIDDEN",
         "can_override": false,
         "requires_pin_and_reason": false,
         "notifies_auditor_email": false
       },
       "audit_metadata": {
         "cooling_period_ends_at": "<ISO-8601 TIMESTAMPTZ>",
         "remaining_seconds": 86400
       }
     }
     ```
   - Antarmuka menampilkan banner peringatan keamanan dengan penghitung waktu mundur (*countdown timer*).

### 2.3 Sesi Web ERP & Kredensial Staf Lapangan
1. **Pemisahan Cookie Host-Only Dynamic Middleware**:
   - Middleware `ResolveHostSessionCookie` menetapkan konfigurasi sesi dinamis per request sebelum `StartSession`: `japra_erp_session` (`SameSite=Lax`) di `app.japra.com` dan `japra_admin_session` (`SameSite=Strict`) di `admin.japra.com`.
   - Host header divalidasi terhadap daftar aman (`config('app.trusted_hosts')`); host di luar whitelist ditolak dengan kode `400 Bad Request`.
   - Seluruh endpoint `/api/*` mengirim header `Cache-Control: no-store, no-cache, must-revalidate, private` guna mencegah peracunan cache CDN (*CDN Cache Poisoning*).
2. **Transisi Lintas-Subdomain via One-Time Auth Handoff Ticket**:
   - Perpindahan sesi dari `app.japra.com` ke `pos.japra.com` (misalnya saat *Cover Shift* atau *Sandbox Role Preview*) memanggil endpoint `POST /api/auth/pos-handoff` untuk menghasilkan **One-Time Handoff Ticket** (UUIDv7, TTL 60 detik via operasi atomik `GETDEL` di Redis).
   - Layar penerima menukarkan tiket di `POST /api/pos/auth/exchange-handoff`, menetapkan header `Referrer-Policy: no-referrer`, dan membersihkan URL via `window.history.replaceState`.
3. **Autentikasi Non-Email Operator Kasir & Gudang**:
   - Operator kasir dan staf gudang dapat masuk menggunakan kombinasi `tenant_slug + username / Staff ID` + kata sandi tanpa kewajiban memiliki email pribadi.
   - Peran penyetuju (*Manajer Cabang, Akuntan, HR, Tenant Admin*) wajib memiliki email aktif untuk menerima notifikasi SLA dan eskalasi.
   - Reset kredensial staf lapangan dilakukan oleh Manajer Cabang via *Step-Up PIN Authentication*.

### 2.4 Sesi Bantuan Pengawasan (*Support Session / Impersonation*)
1. **Otorisasi Eksplisit Tenant Admin**: Sesi bantuan jarak jauh Super Admin hanya dapat dimulai setelah disetujui secara tertulis oleh Tenant Admin pada kartu banner sistem atau pengaturan akun.
2. **Batas Waktu Keras 60 Menit**: Tiket handoff sesi support memiliki batas waktu keras maksimal 60 menit dan dapat dibatalkan sewaktu-waktu oleh Tenant Admin.
3. **Penegakan Mode Baca-Saja Database (*Read-Only Enforcement*)**:
   - Listener koneksi menyuntikkan perintah `SET LOCAL TRANSACTION READ ONLY; SET LOCAL app.current_tenant_id = '<target_uuid>';` pada role `app_runtime` (`NOBYPASSRLS`).
   - Setiap upaya manipulasi mutasi data ditolak seketika oleh basis data dengan kode `403 SUPPORT_SESSION_READ_ONLY`.
   - Jejak audit tetap tersimpan aman karena `SecurityAuditLogger` menulis log aktivitas melalui koneksi terpisah `pgsql_audit` menggunakan role `app_audit_writer`.

---

## 3. Keamanan Aplikasi Kasir POS Offline & Siklus Perangkat

```mermaid
flowchart TD
    subgraph Pairing["Registrasi Perangkat (Online)"]
        A1["Pairing Request"] --> A2["Generate ECDSA P-256 (non-extractable)"]
        A2 --> A3["Generate EOEK (16 Char Plaintext)"]
        A3 --> A4["Store PBKDF2 Hash di Server"]
        A3 --> A5["Cetak / Salin Fisik ke Brankas"]
    end

    subgraph OfflineOp["Operasional Offline (≤ 72 Jam)"]
        B1["Transaksi Kasir"] --> B2["Verifikasi PIN Lokal (PBKDF2 ≥ 600k)"]
        B2 --> B3["Validasi Quota Lease Bertanda Tangan Server"]
        B3 --> B4["Simpan Transaksi di IndexedDB (UUIDv7)"]
    end

    subgraph Sync["Sinkronisasi Pemulihan"]
        C1["Koneksi Internet Pulih"] --> C2["DPoP Signature + X-POS-Device-Id"]
        C2 --> C3["POST /api/pos/sync (ACK ≤ 500ms)"]
        C3 --> C4["Worker Horizon Commit ke PostgreSQL"]
        C4 --> C5["WebSocket PosBatchCommittedEvent"]
        C5 --> C6["Delete-After-Commit di Tablet"]
    end

    Pairing --> OfflineOp
    OfflineOp --> Sync
```

### 3.1 Kriptografi Kunci Perangkat & PIN Kasir
1. **Batas Penjualan (72 Jam) vs Batas Autentikasi (7 Hari)**:
   - **72 Jam**: Batas penguncian penjualan (*sales lock*). Kasir dilarang memproses transaksi baru guna mencegah distorsi stok fisik dan kas laci.
   - **$\le 7$ Hari**: Masa berlaku token perangkat. Kasir dan manajer tetap dapat membuka layar kunci, mengeksekusi tutup register (*Close Register*), dan mengunduh cadangan lokal.
   - **Setelah Hari ke-7**: Token Sanctum dan cache PIN lokal kedaluwarsa. Pasangan kunci `ECDSA P-256` dan public key server `RSA-OAEP-256` tetap tersimpan aman di IndexedDB.
2. **Kunci Ekspor Darurat (*Emergency Offline Export Key / EOEK*)**:
   - Dihasilkan satu kali saat pairing perangkat (string acak 16 karakter) untuk disalin/dicetak ke brankas fisik cabang.
   - Server hanya menyimpan hash satu arah `PBKDF2-HMAC-SHA256` (`eoek_hash`).
   - Tenant Admin dapat memicu pembuatan EOEK baru via endpoint `POST /api/pos/devices/{device_id}/rotate-eoek` yang disiarkan ke tablet melalui event `PosDeviceKeyRotatedEvent`.
3. **Penyimpanan Verifier PIN Kasir & Manajer**:
   - PIN 6 digit di-hash secara lokal menggunakan `PBKDF2-HMAC-SHA256` ($\ge 600.000$ iterasi) dengan garam unik perangkat (*device salt*).
   - Kunci enkripsi disimpan di IndexedDB sebagai `CryptoKey AES-GCM 256-bit` berstatus *non-extractable*.
   - Counter kegagalan diikat dengan stempel waktu monotonik (*hard lockout* setelah 5 kali salah berturut-turut).
4. **Sewa Kuota Offline Bertanda Tangan Server (*Server-Signed Offline Quota Lease*)**:
   - Server menerbitkan pool lease multi-shift (hingga 8 shift / 72 jam) yang diverifikasi secara lokal di IndexedDB.
   - Kuota default per shift: pembatalan (*void*) maksimal 3 item atau Rp 200.000, serta diskon manual maksimal 10% atau Rp 300.000 per shift.
   - Jika kuota sewa habis sebelum 72 jam, kasir beralih ke mode darurat *Zero-Quota Fallback* (penjualan tunai normal diizinkan, fitur void dan diskon manual dikunci).
   - Perangkat tablet yang mendukung hardware chip (TPM / Secure Enclave) wajib mengaktifkan autentikasi Passkey WebAuthn platform.

### 3.2 Penanganan Perangkat Hilang (*Force Decommission*)
1. **Pencabutan Akses & Akuntansi Selisih**:
   - Tenant Admin mengeksekusi dekomisi paksa melalui menu `Units & Branches > POS Devices`.
   - Server mencabut token perangkat secara permanen, membukukan kas terselamatkan, dan mengalokasikan selisih saldo buku ke akun sementara **`Unreconciled POS Device Loss / Suspense`** (maksimal umur 60 hari kalender).
   - Mengharuskan pelaksanaan opname darurat (*Ad-hoc Stock Opname*) untuk mencatat penyusutan stok (*Inventory Shrinkage*).
2. **Karantina Perangkat yang Ditemukan Kembali**:
   - Jika perangkat yang telah didekomisi menyala kembali dan mengirim data ke `/api/pos/sync`, server menolak muatan dengan status `403 POS_DEVICE_DECOMMISSIONED` dan mengalihkan rekaman ke tabel `quarantined_offline_batches` serta `pos_quarantined_items` (`status = 'PENDING_REVIEW'`).
   - Tablet menangkap respons karantina, menghapus token lokal, mengubah status transaksi di IndexedDB menjadi `QUARANTINED_ARCHIVED`, dan mengunci layar dengan *Hard Lock Overlay*.
   - Tenant Admin memutuskan status transaksi melalui antrean `Approvals > Needs my decision`: `FORCE_COMMIT_TO_ACTIVE_LEDGER`, `REJECT_AND_WRITE_OFF`, atau `RECONCILE_WITH_ADJUSTMENT`.

### 3.3 Penyelamatan Berkas Cadangan Darurat (`.japra-pos-backup`)
1. **Format Enkripsi Berkas Biner**:
   - Menggunakan enkripsi simetris **AES-256-GCM** dengan Data Encryption Key (DEK) sekali pakai.
   - DEK dibungkus (*envelope encryption*) menggunakan public key server **`RSA-OAEP-256`** (`SHA-256`).
   - Integritas berkas ditandatangani secara asimetris menggunakan kunci privat **ECDSA P-256** perangkat.
2. **Pengecualian Endpoint `POST /api/pos/import-backup`**:
   - Tetap dapat diakses oleh Tenant Admin saat langganan berstatus `Hard Suspended`.
   - Transaksi diimpor secara idempoten ke tabel `quarantined_offline_batches` dan `pos_quarantined_items` berdasarkan `client_generated_uuid` unik guna mencegah pencatatan ganda (*double-posting*).

---

## 4. Komunikasi Real-Time, Antrean Latar, & Notifikasi

### 4.1 Layanan WebSocket (Laravel Reverb & Echo)
- **Kanal Notifikasi ERP**: Menyebarkan pembaruan angka badge `Approvals`, notifikasi pengguna, dan peringatan konflik konkurensi antar-penyetuju.
- **Kanal Privat Perangkat POS (`private-tenant.{tenantId}.pos-device.{deviceId}`)**:
  - Diotorisasi via Device-Bound Token dan header `X-POS-Device-Id`.
  - Memancarkan event **`PosBatchCommittedEvent`** setelah antrean Redis Horizon selesai memproses transaksi ke basis data PostgreSQL.
  - Memberi sinyal bagi tablet kasir untuk mengeksekusi penghapusan per-struk (*delete-after-commit*) dari basis data lokal IndexedDB.
  - Memancarkan event **`PosDeviceKeyRotatedEvent`** saat kunci darurat EOEK diperbarui.

### 4.2 Pemrosesan Antrean Latar Belakang (Laravel Horizon di atas Redis)
1. **Penghitung Mundur SLA Persetujuan**: Menghitung tenggat waktu dokumen dalam satuan **Hari Kerja** berdasarkan kalender operasional dan daftar libur nasional masing-masing penyewa.
2. **Peringatan Keterlambatan (*Overdue Alerts*)**: Mengirimkan notifikasi eskalasi pada $+1$ dan $+2$ hari kerja melewati batas SLA.
3. **Penyelarasan Dokumen Berjalan (*In-Flight Re-evaluation*)**: Mengalihkan dokumen transaksi berstatus `Pending` secara otomatis ke Tenant Admin jika pemeriksa cabang dinonaktifkan atau dipindahtugaskan (*orphaned items*).
4. **Otomasi Siklus Hidup Akun Langganan**:
   - *Trial (14 Hari)*: Peringatan H-7, H-3, H-1 $\to$ *Suspended Read-only* (30 hari) $\to$ *Hard Suspended* $\to$ Pembersihan total (*Hard Purge*) pada hari ke-30 pasca-hard suspended.
   - *Paket Berbayar*: Masa tenggang *Grace Period* (Hari 1–7) $\to$ *Suspended Read-only* (Hari 8–67) $\to$ *Hard Suspended* (setelah Hari ke-67) $\to$ Pembuatan arsip ekspor terenkripsi ke *S3/R2 Glacier Cold Storage* (retensi 10 tahun).

### 4.3 Saluran Notifikasi Sistem
- **Email Transaksional**: Terkirim melalui layanan Resend atau AWS SES. Wajib aktif untuk persetujuan transaksi, eskalasi, dan penagihan.
- **Web Push (VAPID)**: Menghantarkan peringatan darurat ke peramban desktop dan tablet operasional.
- **WhatsApp Gateway**: Disediakan arsitektur adaptor untuk integrasi resmi WhatsApp Business API pada rilis lanjutan.

---

## 5. Pencetakan Struk, Ekspor Data & Penyimpanan Dokumen

| Layanan | Komponen Teknologi | Spesifikasi Implementasi |
| :--- | :--- | :--- |
| **Cetak Struk POS** | Generator ESC/POS Klien (*WebUSB, WebBluetooth, Network Bridge*) | Dihasilkan 100% di sisi klien tanpa latensi server; dilengkapi fallback cetak browser `@media print` untuk lebar kertas 58mm dan 80mm. |
| **Dokumen Cetak PDF** | `Spatie Laravel PDF` (Chromium Headless) | Penerbitan dokumen resmi: Faktur Invoice, Purchase Order, Slip Gaji Karyawan, dan Laporan Tutup Shift (Z-Report). |
| **Ekspor Data CSV** | `Spatie Simple Excel` (Streaming Chunked) | Dieksekusi pada replika baca `pgsql_read` menggunakan penomoran halaman *keyset pagination* (`WHERE id > :last_uuidv7 LIMIT 1000`) dalam transaksi terisolasi singkat guna mencegah kelebihan beban memori dan replikasi basis data. |
| **Penyimpanan Dokumen & Arsip Dingin** | Cloudflare R2 / AWS S3 Glacier | • **Bucket Privat Tenant**: Direktori `/tenants/{tenant_id}/...` dilindungi isolasi RLS dan hanya dapat diakses melalui **Temporary Signed URL (maks. 15 menit)**.<br>• **Bucket Publik CDN**: Direktori `/public-assets/...` terpisah mutlak, melayani aset publik profil perusahaan dan logo mitra industri. |

### 5.1 Tata Kelola Enkripsi Arsip Retensi 10 Tahun (UU KUP)
1. **Envelope Encryption**: Berkas ekspor final pasca-dekomisi dienkripsi menggunakan Data Encryption Key (DEK) lokal, kemudian DEK dibungkus dengan Key Encryption Key (KEK) di Cloud KMS dengan kebijakan perlindungan retensi minimal 10 tahun.
2. **Protokol Pemulihan Akses Pasca-Purge**:
   - Mantan pemilik bisnis mengajukan permohonan pembukaan arsip melalui modul `Tenants > Recovery Protocol Queue` di Konsol Super Admin Platform.
   - Pemohon wajib melampirkan 4 berkas legalitas hukum (KTP Direktur, NIB, SIUP, dan Akta Notaris).
   - Tim kepatuhan platform (`PLATFORM_COMPLIANCE` / `PLATFORM_ROOT_ADMIN`) memverifikasi keabsahan dokumen sebelum menerbitkan tautan unduh bertanda tangan (*Temporary Signed URL* berlaku 24 jam).

---

> 🔗 **Dokumen Terkait**:
> - [00-Tech Stack & Arsitektur Monorepo – JapraERP.md](./00-Tech%20Stack%20%26%20Arsitektur%20Monorepo%20%E2%80%93%20JapraERP.md) · Fondasi Arsitektur Sistem
> - [02-struktur-monorepo-dan-kontrak-api.md](./02-struktur-monorepo-dan-kontrak-api.md) · Kontrak API & DTO
> - [04-backend-database-orm.md](./04-backend-database-orm.md) · Skema PostgreSQL, RLS, & Role Database
> - [05-acid-dan-idempotency.md](./05-acid-dan-idempotency.md) · Mesin Idempotensi & Transaksi Atomik
> - [15-spesifikasi-konsol-super-admin-platform.md](../prd-ui-ux/15-spesifikasi-konsol-super-admin-platform.md) · Konsol Super Admin Platform
> - [16-spesifikasi-halaman-admin-tenant.md](../prd-ui-ux/16-spesifikasi-halaman-admin-tenant.md) · Tata Kelola Portal Tenant Admin
