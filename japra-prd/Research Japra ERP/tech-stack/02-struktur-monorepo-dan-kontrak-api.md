# §2 Struktur Monorepo & Kontrak API (PHP ↔ TS) – JapraERP

> Bagian dari: [Tech Stack & Arsitektur Monorepo – JapraERP](./00-Tech%20Stack%20%26%20Arsitektur%20Monorepo%20%E2%80%93%20JapraERP.md)

Repositori JapraERP menerapkan pola monorepo terpisah di tingkat akar:
* **`frontend/`**: Target `pnpm workspaces` dan `Turborepo` pada ekosistem Node.js 22 LTS / TypeScript / Next.js 16.x (React 19.x, Tailwind CSS v4).
* **`backend/`**: Dikelola oleh `Composer` pada ekosistem PHP 8.3+ / Laravel 13.x.

> [!NOTE]
> **Baseline Repositori Saat Ini vs Target Arsitektur (Sprint 0)**:
> * **Keadaan saat ini**: `frontend/` memakai aplikasi Next.js `16.4.3` + React `19.3.0` + Tailwind CSS v4 tunggal dengan `npm`, sedangkan `backend/` berjalan di Laravel `13.17` dengan kerangka uji `phpunit/phpunit`.
> * **Restrukturisasi Sprint 0**: Memecah `frontend/` menjadi `pnpm` + Turborepo (`apps/web-erp` & `apps/web-pos` + `packages/*`) untuk mengisolasi cache *Service Worker* kasir offline, serta memigrasi test suite backend ke **Pest PHP v3**.

### Target Build Aplikasi Frontend (`frontend/apps/`)
Arsitektur frontend mengunci dua target build terpisah:
1. **`web-erp`**: Menggabungkan rute publik (`japra.com` via Next.js SSR / RSC), portal operasional cabang (`app.japra.com`), dan konsol internal platform (`admin.japra.com`) menggunakan *Route Groups* dan *Hostname Middleware*. Cookie sesi diisolasi penuh antar-subdomain (`japra_erp_session` vs `japra_admin_session`).
2. **`web-pos`**: Beroperasi sebagai *Client-Only PWA* terisolasi pada `pos.japra.com`. Pemisahan ini menjaga ukuran *Service Worker* (@serwist/next) tetap ringan (target muat *warm-load* $p95 \le 2,0\text{ detik}$) dan mencegah rilis `web-erp` membatalkan cache kasir offline.

```text
japra-erp/
├── frontend/                         # Node.js 22 LTS / TypeScript (pnpm + Turborepo)
│   ├── apps/
│   │   ├── web-erp/                  # Next.js 16 (React 19, Tailwind v4): (public) SSR, (erp) Tenant, & (super-admin)
│   │   └── web-pos/                  # Next.js 16 Client-Only PWA (Kasir, Dexie IndexedDB 72h Offline)
│   ├── packages/
│   │   ├── ui/                       # Design system bersama (Tailwind CSS v4 + Radix UI/shadcn)
│   │   ├── api-contract/             # Tipe TypeScript & enum hasil konversi DTO Laravel
│   │   ├── shared/                   # Utilitas: formatter IDR, kalkulator pajak, helper zona waktu
│   │   └── i18n/                     # Kamus bahasa: en.json (default), id.json (POS & Gudang)
│   ├── package.json
│   ├── pnpm-workspace.yaml
│   └── turbo.json
│
├── backend/                          # PHP 8.3+ / Laravel 13.x (Composer)
│   ├── app/
│   │   ├── Actions/                  # Command mutasi atomik (pgsql_write, DB::transaction, SoD, jurnal)
│   │   ├── Queries/                  # Query baca & agregasi (pgsql_read, Supervisory View, ekspor CSV)
│   │   ├── Data/                     # DTO spatie/laravel-data (sumber kontrak tipe TypeScript)
│   │   ├── Enums/                    # Enum status, Role, PermissionTag, & 24 RuleCode SoD
│   │   ├── Events/                   # Domain events bertanda ShouldDispatchAfterCommit
│   │   ├── Http/                     # Controller, FormRequest, & Middleware (TenantScope, Idempotency)
│   │   ├── Models/                   # Model Eloquent (BelongsToTenant, BelongsToBranch, HasUuids UUIDv7)
│   │   └── Services/
│   │       ├── SoD/                  # Mesin evaluasi aturan SoD (Strict vs Light, Hard Cap, Maker/Checker)
│   │       └── Accounting/           # Buku besar append-only, kunci periode, & akun perantara
│   ├── config/typescript-transformer.php # Konfigurasi output kontrak ke frontend
│   ├── database/migrations/          # Migrasi skema PostgreSQL RLS & seeder
│   ├── routes/                       # Rute API & channels.php (Laravel Reverb)
│   ├── tests/                        # Pengujian Pest PHP v3
│   └── composer.json
```

---

## 1. Mekanisme Sinkronisasi Kontrak Data (PHP → TypeScript)

Sistem menjamin keselarasan tipe data (*end-to-end type safety*) tanpa pemeliharaan manual:
1. **Definisi DTO di Backend**: Pengembang mendefinisikan *request* dan *response* pada `backend/app/Data/` menggunakan paket `spatie/laravel-data`.
2. **Amplop Error Terstruktur (*Structured Block Payload*)**: Seluruh penolakan SoD dan kendala keamanan mengembalikan objek JSON 8 atribut standar:
   * `rule_code`: Kode kanonik aturan SoD atau error keamanan.
   * `response_category`: Kategori respons (`BLOCK`, `ESCALATE`, `EVENT`, `CONTEXT`).
   * `i18n_key`: Kunci kamus terjemahan untuk pesan antarmuka.
   * `user_message`: Pesan bawaan yang menjelaskan alasan penolakan dan instruksi perbaikan.
   * `next_step_actor`: Peran penindak lanjut (`BRANCH_MANAGER`, `TENANT_ADMIN`, `INDEPENDENT_CHECKER`, `NONE`).
   * `next_step_actor_candidates` *(opsional)*: Daftar calon approver sah jika terdapat beberapa opsi.
   * `override_policy`: Objek kebijakan pengawasan & override terstruktur: `{ mode: 'NONE' | 'SINGLE_OWNER_ALLOWED' | 'AUDITOR_SIGN_OFF_REQUIRED' | 'HARD_CAP_EXCEEDED', can_override: boolean, requires_pin_and_reason: boolean, notifies_auditor_email: boolean }`.
   * `audit_metadata` *(opsional)*: Objek rincian audit konteks (idempotensi, sisa masa pendinginan PIN, UUID struk).
3. **Ekstraksi Kontrak Otomatis**: Perintah `make gen-types` (menjalankan `php artisan typescript:transform`) mengekstraksi seluruh DTO dan Enum ke berkas `frontend/packages/api-contract/src/generated.d.ts`.

---

## 2. Tabel 24 Kode Aturan Kanonik SoD (`RuleCode`)

Tabel berikut adalah sumber kebenaran tunggal untuk seluruh evaluasi wewenang dan persetujuan di backend:

| # | Kode Aturan (`RuleCode`) | Kategori | Pemicu Penolakan / Eskalasi | Aksi Solutif Sistem |
|:---:|---|:---:|---|---|
| 1 | `SOD_SELF_APPROVAL` | `BLOCK` | Pengguna mencoba menyetujui, memverifikasi, atau membayar transaksi buatannya sendiri. | Alihkan ke approver independen lain atau eskalasi ke Tenant Admin. |
| 2 | `SOD_NO_INDEPENDENT_CHECKER` | `ESCALATE` | Cabang tidak memiliki approver independen yang sah untuk nominal terkait. | Eskalasi ke Manajer cabang lain atau ke Tenant Admin. |
| 3 | `APPROVAL_RESUBMIT_LIMIT_ESCALATED` | `ESCALATE` | Transaksi telah ditolak atau diminta revisi 2 kali oleh pemeriksa cabang. | Eskalasi otomatis ke Tenant Admin untuk putusan akhir. |
| 4 | `STRICT_TA_CREATE_BLOCKED` | `BLOCK` | Tenant Admin mencoba membuat transaksi cabang pada Profil Ketat. | Tombol buat dinonaktifkan; tugaskan staf cabang di `Workspace > Members`. |
| 5 | `MANAGER_LIMIT_EXCEEDED` | `ESCALATE` | Nominal transaksi melebihi Batas Manajer Cabang ($\le \text{Hard Cap}$). | Eskalasi ke Tenant Admin atau buka modal Single-owner override (Profil Ringan). |
| 6 | `HARD_CAP_EXCEEDED` | `BLOCK` | Nominal transaksi melampaui plafon keras ($> 5 \times \text{Batas Manajer}$). | Blokir override mandiri; wajib persetujuan approver independen kedua. |
| 7 | `DEPUTY_CONFLICT_OF_INTEREST` | `BLOCK` | Deputy mencoba menyetujui transaksi miliknya sendiri atau eskalasi dari cabangnya. | Batalkan delegasi persetujuan; alihkan ke Tenant Admin. |
| 8 | `SUBSCRIPTION_READ_ONLY_TA` | `BLOCK` | Status langganan tenant berstatus *Suspended (Read-only)*. | Tampilkan banner instruksi pembayaran paket di antarmuka Tenant Admin. |
| 9 | `SUBSCRIPTION_READ_ONLY_BRANCH` | `BLOCK` | Staf cabang mencoba mutasi data saat langganan tenant berstatus suspended. | Kunci menu operasional ke mode baca; hubungi Tenant Admin. |
| 10 | `SUBSCRIPTION_TRIAL_ENDED` | `BLOCK` | Masa evaluasi 14 hari telah berakhir tanpa pemilihan paket aktif. | Alihkan Tenant Admin ke halaman pemilihan paket di `Billing`. |
| 11 | `SUBSCRIPTION_HARD_SUSPENDED` | `BLOCK` | Tenant berstatus *Hard Suspended*; staf cabang diblokir total dari login. | Batasi navigasi Tenant Admin hanya pada 4 rute pemulihan akun. |
| 12 | `MODULE_NOT_IN_PLAN` | `BLOCK` | Modul yang diakses tidak termasuk dalam cakupan paket aktif (*Locked Module*). | Sembunyikan modul dari staf; tampilkan tombol upgrade pada navigasi admin. |
| 13 | `AUDITOR_EMAIL_REQUIRED` | `BLOCK` | Email pengawas independen belum diverifikasi setelah 7 hari paket berbayar. | Bekukan seluruh persetujuan di atas Batas Manajer hingga email terdaftar. |
| 14 | `APPROVAL_STATE_CONFLICT` | `BLOCK` | Transaksi telah disetujui, ditolak, atau diubah oleh pengguna lain (benturan konkuren). | Muat ulang antrean persetujuan (*optimistic locking* via HTTP 409). |
| 15 | `BRANCH_CONTEXT_CHANGED` | `CONTEXT` | Versi konteks pengguna (`context_version`) naik akibat mutasi cabang atau peran. | Perbarui token sesi dan muat ulang konteks antarmuka pengguna. |
| 16 | `PERIOD_LOCKED` | `BLOCK` | Periode buku akuntansi cabang telah berstatus terkunci (*Period Lock*). | Tolak transaksi bertanggal lampau; ajukan permohonan buka periode (*Reopen*). |
| 17 | `POS_OFFLINE_QUOTA_EXCEEDED` | `BLOCK` | Batas void atau diskon manual offline melampaui kuota lease shift kasir. | Blokir transaksi offline; hubungkan tablet ke internet untuk otorisasi manajer. |
| 18 | `POS_DEVICE_DECOMMISSIONED` | `BLOCK` | Tablet kasir telah dinonaktifkan secara paksa (*Force Decommission*). | Cabut token perangkat; alihkan payload sinkronisasi ke batch karantina. |
| 19 | `SUPPORT_SESSION_READ_ONLY` | `BLOCK` | Staf support platform mencoba memicu transaksi mutasi, approval, atau billing. | Terapkan pembatasan transaksi baca murni (`SET LOCAL TRANSACTION READ ONLY`). |
| 20 | `REVOKED_MANAGER_PIN_USED_OFFLINE` | `EVENT` | Transaksi offline diotorisasi memakai PIN Manajer yang telah dicabut. | Catat transaksi dengan `EVENT` (200 OK), masukkan antrean `pos_order_anomaly_audits`, dan eskalasi ke TA. |
| 21 | `SINGLE_OWNER_OVERRIDE` | `EVENT` | Tenant Admin menyetujui transaksi mandiri di atas Batas Manajer (Profil Ringan). | Catat tag `OVERRIDE` di Activity Log dan kirim email instan ke Auditor Email. |
| 22 | `SINGLE_OWNER_OVERRIDE_AUDITOR_MISSING` | `BLOCK` | Sakelar override ditekan saat Auditor Email belum terdaftar di Profil Ringan. | Nonaktifkan tombol persetujuan; arahkan pendaftaran email di Controls & SoD. |
| 23 | `ANOMALY_FLAG_NEEDS_AUDIT` | `EVENT` | Sinkronisasi mendeteksi selisih kalkulasi harga, diskon, atau pajak POS offline. | Catat `EVENT` (200 OK), masukkan baris `pos_order_anomaly_audits` ke antrean audit Manajer/TA. |
| 24 | `POS_SYNC_DUPLICATE_BATCH` | `EVENT` | Klien mengirim ulang batch sinkronisasi POS offline yang telah tercatat. | Kembalikan salinan respons commit tanpa membukukan transaksi ganda. |

---

## 3. Klasifikasi Kode Keamanan, Periode, Lifecycle, & Audit (SSOT)

Seluruh kode non-SoD di luar 24 `RuleCode` disinkronkan 1:1 antara enum PHP (`backend/app/Enums/`) dan kontrak TypeScript (`frontend/packages/api-contract`) bersama [`prd-ui-ux/07`](../prd-ui-ux/07-rbac-kontrak-backend-dan-rule-sod.md):

1. **`SecurityErrorCode`** *(Otorisasi & Keamanan Perangkat — `403` / `400` / `409`)*:
   * `PIN_RESET_COOLING_PERIOD_ACTIVE` (`403`): Masa pendinginan 24 jam pasca-reset PIN online Tenant Admin masih aktif.
   * `MFA_SETUP_REQUIRED` (`403`): Tenant Admin wajib mengaktifkan 2FA sebelum mengeksekusi aksi sensitif.
   * `DEVICE_CLOCK_TAMPERED` (`400`/`403`): Jam tablet kasir berselisih $> 15\text{ menit}$ dari server atau melompat mundur $> 300\text{ detik}$.
   * `POS_DEVICE_NOT_REGISTERED` (`403`): Kasir mencoba masuk pada peramban yang belum di-pairing ke `pos_devices`.
   * `SSO_USER_NOT_PROVISIONED` (`403`): Email SSO berhasil diautentikasi tetapi belum didaftarkan di `Workspace > Members`.
   * `BRANCH_CONTEXT_MISMATCH` (`403`): Request mencoba memutasi cabang di luar cakupan izin pengguna (`users.branch_id`).
   * `COVER_SHIFT_EXPIRED` (`403`): Durasi pergantian shift Manajer telah melampaui batas maksimal 12 jam kalender.
   * `PAYROLL_SELF_ACTION_BLOCKED` (`403`): Upaya melihat, memverifikasi, menyetujui, atau mencairkan baris gaji sendiri maupun sub-batch pimpinan yang dilarang.
   * `AUDITOR_SIGN_OFF_REQUIRED` (`403`): Percobaan pencairan *Owner Payroll* (Solo-Admin Profil Ketat) sebelum tantangan kriptografis Auditor Email disahkan (`secondary_oversight_token` belum valid).
   * `AUDITOR_EMAIL_UNVERIFIED` (`403`): Alamat `Secondary Oversight / Auditor Email` belum berstatus `VERIFIED`.
   * `EMAIL_ALREADY_REGISTERED_GLOBALLY` (`409`): Pendaftaran/undangan email ditolak karena email sudah aktif di tenant lain (`1 Email = 1 Tenant`).
2. **`PeriodLockErrorCode`** *(Pre-Lock Period Guard — HTTP `422 Unprocessable Entity`, 0-Override)*:
   * `PRE_LOCK_POS_OPEN_SHIFT`: Masih terdapat shift terminal POS fisik berstatus `OPEN`.
   * `PRE_LOCK_UNSYNCED_OFFLINE_TX`: Perangkat POS aktif belum menyelesaikan sinkronisasi antrean lokal.
   * `PRE_LOCK_PENDING_ANOMALIES`: Masih ada batch karantina `Failed`/`PENDING_REVIEW`, review opname konkuren pending, atau `pos_order_anomaly_audits` berstatus `PENDING_AUDIT` (termasuk `QRIS_LATE_SETTLEMENT_CONFLICT` dan `FLAG_MANUAL_CLOCK_CALIBRATED`).
   * `REOPEN_WINDOW_EXPIRED`: Jendela darurat buka periode 48 jam telah berakhir.
3. **`ComplianceWorkflowStatus`**:
   * `REOPEN_REJECTED_BY_COMPLIANCE`: Status terminal penolakan permohonan *Reopen Period* ke-3+ oleh tim kepatuhan platform.
   * `AWAITING_AUDITOR_SIGN_OFF`: Batch penggajian Solo-Admin Profil Ketat menunggu tantangan kriptografis 256-bit dari Auditor Email.
   * `APPROVED_FOR_DISBURSEMENT`: Batch penggajian lolos tantangan Auditor Email dan siap dicairkan.
   * `REJECTED_BY_AUDITOR`: Batch penggajian ditolak oleh Auditor Email melalui tautan tantangan satu kali.
4. **`SystemLifecycleStatus`**:
   * `EXPIRED_SANDBOX_DRAFT`: Auto-void draf transaksi Trial setelah masa tenggang 7 hari kalender pasca-upgrade berbayar.
5. **`InventorySyncEventCode` (`200 OK`) & `SecurityAuditEventType`**:
   * `InventorySyncEventCode`: `OPNAME_CONCURRENT_OFFLINE_TX` (penyesuaian baseline opname otomatis tanpa error) dan `SHIFT_CLOSED_OFFLINE` (event tutup shift offline kasir masuk ke `pos_sync_inbox`).
   * `SecurityAuditEventType`: `TAX_RETROACTIVE_AMENDMENT_REQUIRED`, `STAFF_CREDENTIAL_RESET_BY_BM`, `OWNER_PAYROLL_AUDITOR_SIGNED`, `OWNER_PAYROLL_AUDITOR_REJECTED`, `QRIS_OFFLINE_ABORT_FALLBACK`, `QRIS_LATE_SETTLEMENT_CONFLICT`, dan `FLAG_MANUAL_CLOCK_CALIBRATED`.
6. **`SubscriptionQuotaErrorCode` (`403`)**:
   * `POS_DEVICE_QUOTA_EXCEEDED`, `BRANCH_QUOTA_EXCEEDED`, `UNIT_QUOTA_EXCEEDED`: Penolakan penambahan di atas kuota paket langganan.

---

## 4. Protokol Keamanan & Kontrak Endpoint POS (`/api/pos/*`)

Komunikasi antara aplikasi kasir (`web-pos`) dan backend dilindungi oleh token Sanctum terikat perangkat (*Device-Bound Token*, masa berlaku $\le 7\text{ hari}$) serta tanda tangan Web Crypto API:
* **Header `X-POS-Device-Id`**: UUID unik perangkat kasir terdaftar di tabel `pos_devices`.
* **Header `X-POS-DPoP`**: Bukti kepemilikan kunci fisik (*proof-of-possession*) via pasangan kunci lokal non-extractable `ECDSA P-256`.

### Rangkuman Endpoint Utama POS & Pemulihan

| Endpoint | Method | Autentikasi & Header | Ringkasan Fungsi & Validasi Server |
|---|:---:|---|---|
| `/api/pos/devices/pair` | `POST` | Sesi Admin/Manajer + PIN Manajer 6 digit | **Pairing Perangkat Baru**: Memvalidasi kuota tablet, menyimpan SPKI kunci publik perangkat, dan mengembalikan token perangkat $\le 7\text{ hari}$ beserta kuota *offline lease*. |
| `/api/pos/devices/{id}/rotate-eoek` | `POST` | Sesi Admin / Perangkat Kasir Aktif | **Rotasi Kunci Cadangan Darurat (EOEK)**: Menghasilkan kunci fisik 16-karakter baru, menaikkan `eoek_version`, dan mencatat riwayat rotasi. |
| `/api/pos/auth/exchange-handoff` | `POST` | `X-POS-Device-Id` + `X-POS-DPoP` | **Pertukaran Tiket Sesi Kasir**: Menukarkan `handoff_code` sekali pakai (TTL 60s) dari portal ERP menjadi token sesi kasir aktif. |
| `/api/pos/bootstrap` | `GET` | Token Perangkat POS Terikat | **Sinkronisasi Katalog & Verifier**: Mengunduh delta produk, daftar pencabutan PIN manajer/kasir, dan memperbarui alokasi kuota offline. |
| `/api/pos/heartbeat` | `POST` | Token Perangkat POS Terikat | **Detak Jantung & Perpanjangan Sesi**: Memperbarui status shift kasir, masa aktif token, memeriksa pembaruan katalog, serta menyinkronkan daftar `committed_client_uuids`, `resolved_client_uuids`, dan `quarantined_acknowledged_uuids`. |
| `/api/pos/sync` | `POST` | Token Perangkat + `Idempotency-Key` | **Sinkronisasi Transaksi Offline**: Menulis batch ke `pos_sync_inbox` sebelum merespons ACK 202. Menolak duplikasi via *cross-check* ke tabel karantina. |
| `/api/pos/sync/batch/{id}` | `GET` | Token Perangkat POS Terikat | **Status Pemrosesan Batch**: Mengembalikan `committed_client_uuids`, `resolved_client_uuids`, `quarantined_acknowledged_uuids`, serta rincian struk gagal untuk resolusi selektif di IndexedDB. |
| `/api/pos/import-backup` | `POST` | Sesi Portal Admin Tenant (CSRF) | **Unggah Cadangan Darurat**: Mengunggah berkas `.japra-pos-backup` terenkripsi ke antrean karantina. Bebas dari blokir status `Hard Suspended`. |

---

## 5. Ringkasan Endpoint Platform & ERP Utama

### Konsol Super Admin Platform (`/api/platform/*`)
Seluruh endpoint platform mewajibkan sesi terisolasi `admin.japra.com` (`japra_admin_session`), proteksi 2FA, batas menganggur 15 menit, dan peran RBAC `EnsurePlatformRole`:
* **`/tenants` & `/tenants/{id}/custom-contract`**: Manajemen direktori tenant dan pengaturan kontrak khusus.
* **`/tenants/{id}/recovery-verify`**: Verifikasi 4 berkas hukum (KTP, NIB, SIUP, Akta) untuk pemulihan akun pemilik tunggal.
* **`/compliance/reopen-requests/{id}/decision`**: Putusan clearance pembukaan periode buku ke-3+ (SLA $\le 2\text{ hari kerja}$).
* **`/public-site/*`**: Editor CMS terstruktur halaman publik (terkunci ke koneksi database `app_platform_cms` tanpa RLS bypass).

### Rute Workspace Operasional ERP (`/api/approvals/*`, `/api/workspace/*`)
Beroperasi pada origin `app.japra.com` di bawah perlindungan `FORCE ROW LEVEL SECURITY`:
* **`/approvals/inbox` & `/{id}/decide`**: Menampilkan antrean dan mengeksekusi persetujuan berdasar matriks SoD dengan penguncian baris pesimistis.
* **`/inventory/opnames/{id}/concurrent-offline-reviews`**: Menindaklanjuti transaksi POS offline yang terjadi bersamaan dengan jadwal opname fisik.
* **`/finance/periods/{id}/lock`**: Menegakkan `Pre-Lock Period Guard` (`422 PeriodLockErrorCode`, 0-override); Akuntan mengeksekusi langsung pada Profil Ketat maupun Ringan, sedangkan cabang tanpa Akuntan dan *Reopen Period* memerlukan persetujuan Tenant Admin.
* **`/payroll/batches/{id}/disburse`**: Pencairan dana gaji massal terpisah antara staf reguler dan sub-batch eksekutif (*Owner Payroll*, menegakkan `AUDITOR_SIGN_OFF_REQUIRED` jika status bukan `APPROVED_FOR_DISBURSEMENT`).
* **`/pos/devices/{id}/force-close-shift`**: Penutupan paksa shift kasir gantung oleh Manajer atau Tenant Admin (tetap aktif saat akun *Hard Suspended*).
* **`/pos/quarantined-batches/{id}/reconcile`**: Rekonsiliasi batch offline karantina ke buku besar aktif oleh Akuntan (nilai $\le$ Batas Manajer); bila cabang tanpa Akuntan atau nilai $>$ Batas Manajer, kewenangan eskalasi dialihkan ke Tenant Admin.
