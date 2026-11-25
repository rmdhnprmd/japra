> **Bagian dari**: [PRD UI/UX – ERP/POS SaaS Multi-Cabang](./00-index-dan-changelog.md)  
> **Navigasi**: ← [14-spesifikasi-registrasi-user-dan-manajemen-peran.md](./14-spesifikasi-registrasi-user-dan-manajemen-peran.md) | [📋 Indeks Utama PRD](./00-index-dan-changelog.md) | [16-spesifikasi-halaman-admin-tenant.md](./16-spesifikasi-halaman-admin-tenant.md) →

# Bab 16 (Modul 15): Spesifikasi Konsol Super Admin Platform & Manajemen Konten Publik

Dokumen ini menetapkan arsitektur antarmuka, pembagian peran internal (*Internal Platform RBAC*), struktur 8 menu sidebar kanonik, serta modul manajemen konten terstruktur situs publik (**Opsi B**) di dalam **Konsol Super Admin Platform (`admin.japra.com`)**.

---

## 1. Ruang Lingkup & Arsitektur Keamanan Portal

Konsol Super Admin adalah portal terisolasi bagi tim pengelola PT Japra Solusi Teknologi. Akun tenant maupun staf cabang tidak dapat mengakses portal ini.

```mermaid
flowchart TD
    subgraph InternalUsers["Pengguna Internal Platform"]
        Root["Platform Root Admin"]
        Billing["Platform Ops & Billing"]
        Compliance["Platform Compliance"]
        Support["Platform Support"]
        Editor["Platform Content Editor"]
    end

    subgraph AuthLayer["Autentikasi & Guard (admin.japra.com)"]
        IP["Validasi IP Allowlist"]
        Creds["Email Internal + Master Password"]
        MFA["Wajib 2FA / Passkey 100%"]
        Timeout["Idle Timeout 15 Menit"]
    end

    subgraph DBPool["Pemisahan Jalur Basis Data"]
        JalurA["Jalur A: app_super_admin (BYPASSRLS)<br>Manajemen Tenant, Billing, Kepatuhan Reopen"]
        JalurB["Jalur B: app_platform_cms (NOBYPASSRLS)<br>Tabel public_site_contents (Opsi B)"]
        JalurC["Jalur C: app_runtime (NOBYPASSRLS)<br>Sesi Support Read-Only 60 Menit"]
    end

    InternalUsers --> AuthLayer
    AuthLayer --> DBPool
```

### Karakteristik Keamanan & Pemisahan Akses

1. **Domain & Cookie Terisolasi**: Berjalan pada `admin.japra.com` menggunakan cookie sesi terisolasi **`japra_admin_session`** (`HttpOnly`, `Secure`, `SameSite=Strict`, Host-Only).
2. **Keamanan Sesi Ketat**:
   * **2FA/MFA Wajib 100%**: Setiap akun wajib mengaktifkan Passkey FIDO2 atau TOTP 6 digit (tanpa tombol lewati).
   * **IP Allowlist Opsional**: Memeriksa daftar CIDR resmi kantor atau VPN korporat.
   * **Idle Timeout 15 Menit**: Sesi mengunci otomatis setelah 15 menit tanpa aktivitas dan mewajibkan verifikasi ulang Passkey/TOTP.
   * **Bebas dari Shell Tenant**: Antarmuka tidak memiliki pemilih cabang (*Branch Switcher*) atau lencana langganan tenant.
3. **Pemisahan Peran Basis Data Berbasis Hak Akses Minimal**:
   * **Jalur A (`app_super_admin`, `BYPASSRLS`)**: Mengelola data tenant, penagihan, antrean kepatuhan Reopen, dan pemulihan darurat. Seluruh aksi dicatat ke tabel **`platform_audit_logs`** (bukan `activity_logs` milik tenant).
   * **Jalur B (`app_platform_cms`, `NOBYPASSRLS`)**: Digunakan khusus oleh peran `PLATFORM_CONTENT_EDITOR`. Koneksi ini hanya dapat membaca dan menulis tabel **`public_site_contents`** serta menulis ke `platform_audit_logs`. Peran ini diblokir total dari tabel tenant.
   * **Jalur C (`app_runtime`, `NOBYPASSRLS`)**: Berjalan saat sesi bantuan (*Support Session*) berdurasi maksimal 60 menit dengan instruksi paksa `SET LOCAL TRANSACTION READ ONLY;` pasca persetujuan eksplisit Tenant Admin.

---

## 2. Matriks Hak Akses Peran Internal (`EnsurePlatformRole`)

Sistem menerapkan prinsip *Least Privilege* (NIST SP 800-207) melalui 5 peran internal bawaan:

| Menu Kanonik | `ROOT_ADMIN` | `OPS_BILLING` | `COMPLIANCE` | `SUPPORT` | `CONTENT_EDITOR` |
|---|:---:|:---:|:---:|:---:|:---:|
| **1. `Tenants`** *(Direktori, Leads, Recovery)* | Penuh | Direktori & Leads | Recovery Queue Penuh | Direktori (View) | — *(Blokir 403)* |
| **2. `Plans & Pricing`** | Penuh | Penuh | View-Only | View-Only | — *(Blokir 403)* |
| **3. `Subscriptions & Invoices`** | Penuh | Penuh | View (Cold Storage) | — | — *(Blokir 403)* |
| **4. `Module Catalog`** | Penuh | Penuh | View-Only | View-Only | — *(Blokir 403)* |
| **5. `Compliance & Audits`** *(Reopen 3+, Privasi)* | Penuh | — | **Penuh (Veto Mutlak)** | — | — *(Blokir 403)* |
| **6. `Support & Impersonate`** | Penuh | — | — | **Penuh (Tiket & Handoff)**| — *(Blokir 403)* |
| **7. `Public Site & Profile`** *(Opsi B)* | Penuh | — | — | — | **Penuh (Tanpa RLS)** |
| **8. `System`** *(Audit Trail, Health, Libur)* | Penuh | Hari Libur | Audit Trail (View) | Health Server (View) | — *(Blokir 403)* |

*Catatan Tata Kelola*:
* Keputusan kepatuhan (*Compliance Clearance*) dieksekusi secara independen dari sesi support tenant.
* Akun `PLATFORM_CONTENT_EDITOR` langsung mendarat di `/platform/public-site` tanpa akses ke data tenant.
* Hanya `PLATFORM_ROOT_ADMIN` yang berwenang menambah akun internal dan mengatur daftar IP Allowlist.

---

## 3. Struktur 8 Menu Sidebar Kanonik

Sidebar platform menyembunyikan menu yang tidak berhak dari struktur DOM:

```text
admin.japra.com Sidebar
├── PLATFORM OPERATIONS
│   ├── 1. Tenants                 (/platform/tenants)        [Directory, Demo Leads, Recovery Queue]
│   ├── 2. Plans & Pricing         (/platform/plans)          [5 Tier Paket, Add-on Cabang/POS]
│   ├── 3. Subscriptions & Invoices(/platform/subscriptions)  [Penagihan SaaS, e-Faktur, Monitor Purge]
│   └── 4. Module Catalog          (/platform/modules)        [6 Add-on Inti & Modul Industri Kustom]
├── COMPLIANCE & SUPPORT
│   ├── 5. Compliance & Audits     (/platform/compliance)     [Reopen 3+ SLA <= 2 Hari, Audit UU PDP]
│   └── 6. Support & Impersonate   (/platform/support)        [Tiket Bantuan, Handoff Read-Only 60 Menit]
├── PUBLIC WEBSITE (OPSI B)
│   └── 7. Public Site & Profile   (/platform/public-site)    [Hero, About, Social Proof, Footer, SEO]
└── PLATFORM SYSTEM
    └── 8. System                  (/platform/system)         [Server Health, Audit Trail, Libur, Admins]
```

---

## 4. Spesifikasi Alur Kerja Kritis Platform

### 4.1 Manajemen Tenant, Prospek & Pemulihan (`/platform/tenants`)

1. **Direktori Tenant**: Memantau status langganan seluruh tenant (Trial, Active, Suspended, Archived), kuota cabang/POS, serta konfigurasi kuota kontrak kustom (*Contract Quota Override*) untuk tier Enterprise.
2. **Antrean Prospek (*Demo Leads*)**: Menampung kiriman formulir booking demo dari situs publik (`POST /api/public/demo-requests`). Mengelola status tindak lanjut: `NEW` $\to$ `CONTACTED` $\to$ `SCHEDULED_DEMO` $\to$ `CONVERTED`.
3. **Antrean Protokol Pemulihan (*Recovery Queue*)**:
   * Menangani pemulihan akun pemilik tunggal yang kehilangan 2FA dan kode pemulihan, serta permohonan unduhan arsip dingin (*Cold Storage*) 10 tahun pasca-penghapusan.
   * Petugas wajib memeriksa dan mencentang keabsahan 4 dokumen legalitas resmi: **(1) KTP Direktur, (2) NIB, (3) SIUP, dan (4) Akta Notaris**.
   * Menghasilkan reset 2FA ber-audit atau *Temporary Signed URL* arsip berumur maksimal **24 jam**.

### 4.2 Kepatuhan & Audit Periode Akuntansi (`/platform/compliance`)

Menangani pengajuan pembukaan kembali periode buku (*Period Reopen*) ke-3 dan seterusnya dalam kurun waktu 12 bulan:
* **SLA Peninjauan**: Maksimal **2 Hari Kerja (*Business Days*)** mengacu pada tabel `system_holidays`.
* **Dua Opsi Keputusan (*Compliance Clearance*)**:
  1. **`Approve Compliance Clearance`**: Mengizinkan pembukaan periode; membuka kunci tombol Approve di antrean Tenant Admin.
  2. **`Veto Reject Period Permanently`**: Menolak pengajuan dengan status mutlak **`REOPEN_REJECTED_BY_COMPLIANCE`**. Tombol Reopen untuk periode tersebut dikunci mati permanen; perbaikan catatan diarahkan ke Jurnal Penyesuaian Retrospektif pada periode aktif.

### 4.3 Tata Kelola Sesi Bantuan (*Support & Impersonate*)

Alur kerja investigasi teknis berbatas waktu:
1. **Permintaan Akses**: Staf Support memilih tenant dan memasukkan alasan investigasi. Sistem memicu spanduk persetujuan di portal Tenant Admin.
2. **Persetujuan Tenant Admin**: Akses masuk hanya aktif setelah disetujui oleh Tenant Admin.
3. **Sesi Terbatas 60 Menit**:
   * Sistem menerbitkan tiket handoff sekali pakai (TTL 60 detik di Redis) menuju `app.japra.com`.
   * Layar menampilkan hitungan mundur 60 menit tanpa opsi perpanjangan otomatis.
   * Basis data terkunci dalam mode baca-saja (`SET LOCAL TRANSACTION READ ONLY`). Seluruh aksi mutasi dan persetujuan diblokir (`rule_code: SUPPORT_SESSION_READ_ONLY`).

### 4.4 Editor Konten Terstruktur Situs Publik (Opsi B)

Formulir berbasis skema JSON (mencegah celah XSS dan menjaga skor LCP $\le 1.8\text{ detik}$ serta CLS $\le 0.05$):
* **5 Sub-Seksi Konten**:
  1. `Hero & Metrics`: Judul H1, sub-judul, tombol aksi, dan 8 kartu jaminan (*Capabilities Dial*).
  2. `About & Milestones`: Profil perusahaan, visi, 3 poin misi, dan tonggak sejarah.
  3. `Social Proof & Testimonials`: Logo klien dan kartu kutipan testimoni (aset gambar disimpan pada bucket publik `/public-assets/` yang terpisah dari berkas tenant).
  4. `Footer, Legal & Docs`: Alamat operasional, kontak korporat, dan tautan dokumen legalitas.
  5. `SEO & Metadata`: Judul meta, deskripsi, OpenGraph, dan skema JSON-LD.
* **Siklus Publikasi & Pembersihan Cache**:
  Simpan Draf $\to$ Pratinjau Staging bertanda tangan (`?preview_token=`) $\to$ Publikasi. Klik publikasi mengubah status menjadi `PUBLISHED`, mencatat entri audit log, memicu **On-Demand ISR Revalidation (`revalidateTag('public-site')`)**, dan membersihkan cache CDN Cloudflare.

### 4.5 Kesehatan Layanan & Manajemen Sistem (`/platform/system`)

Menu `System` menyatukan pemantauan internal dan tata kelola platform, terpisah dari *Public Status Page* eksternal:
* ***Public Status Page* Eksternal (`status.japra.com`)**: Layanan eksternal terpisah (Better Stack, UptimeRobot, Atlassian Statuspage, atau Uptime Kuma independen) menyajikan riwayat *uptime* 90 hari, status *outage*, dan pembaruan insiden di luar codebase `web-erp` agar tetap tersedia saat server utama padam.
* **Tab `Server Health` (`ROOT_ADMIN` & `SUPPORT` *View-Only*)**: Menyajikan status langsung komponen inti dari `GET /api/platform/system/health` (Core API, PostgreSQL Primary/Replica, Redis Persistent/Cache, Laravel Horizon, Laravel Reverb, dan Xendit) serta tautan pintas ke panel insiden `status.japra.com` dan *observability* infrastruktur.
* **Tab Tata Kelola**: `Audit Trail` (`platform_audit_logs`, *view-only* bagi `COMPLIANCE`), `System Holidays` (`system_holidays`, dikelola `OPS_BILLING` & `ROOT_ADMIN`), dan `Platform Admins & IP Allowlist` (khusus `ROOT_ADMIN`).

---

## 5. Matriks Varian Sidebar (Panduan Desain Gate 3)

Board desain menyajikan 9 varian antarmuka untuk konsol platform:

| No | Varian Tampilan | Deskripsi Karakteristik Visual |
|---|---|---|
| 1 | **Root Admin Desktop (280px)** | Seluruh 8 menu kanonik aktif, dilengkapi lencana antrean prospek dan kepatuhan. |
| 2 | **Operations & Billing** | Menampilkan menu Operasional dan Sistem terbatas; menu Kepatuhan, Support, dan CMS disembunyikan. |
| 3 | **Compliance Officer** | Menyorot antrean Reopen Period ke-3+ dengan timer SLA merah dan antrean pemulihan 2FA. |
| 4 | **Support Agent** | Menyorot tiket bantuan teknis dan status sesi impersonate aktif. |
| 5 | **Content Editor (Opsi B)** | Hanya menampilkan menu *Public Site & Company Profile* dengan lencana *Zero-Trust Isolated*. |
| 6 | **Idle Lock Screen (15 Menit)** | Layar kerja terkunci modal blur yang mewajibkan verifikasi ulang Passkey/TOTP. |
| 7 | **Rail Terlipat (64px)** | Mode ringkas berbasis ikon navigasi dengan lencana notifikasi tetap terlihat. |
| 8 | **Flyout Popover (240px)** | Menu melayang yang muncul saat kursor diarahkan ke ikon bilah rail. |
| 9 | **Mobile Drawer (320px)** | Lembar navigasi responsif untuk penanganan insiden darurat di perangkat seluler. |

---

## 6. Kontrak Skema Basis Data & Endpoint API Platform

### Tabel Global Tambahan

1. **`public_site_contents` (Non-Tenant RLS)**:
   * Mengelola konten terstruktur situs publik: `id UUID PRIMARY KEY`, `section_key VARCHAR(64)`, `version INT`, `status VARCHAR(20)` (`DRAFT`, `PUBLISHED`, `ARCHIVED`), `payload JSONB`, dan stempel waktu publikasi.
   * Indeks parsial unik menjamin maksimal satu baris berstatus `PUBLISHED` per seksi.
2. **`platform_audit_logs` (Append-Only)**:
   * Merekam seluruh aksi admin internal secara imutabel: `id UUID`, `platform_actor_id UUID`, `platform_role VARCHAR(50)`, `event_type VARCHAR(80)`, `target_type VARCHAR(64)`, `target_id UUID`, `ip_address INET`, `metadata JSONB`.

### Kontrak Endpoint API

| Endpoint | Metode | Autentikasi & Hak Akses | Fungsi Operasional |
|---|:---:|---|---|
| `/api/public/site-config` | `GET` | Publik (Stateless, Cacheable CDN, ISR Tag `public-site`) | Menyuplai konten publik aktif untuk rendering SSR halaman utama `japra.com`. |
| `/api/platform/public-site/{key}` | `GET`/`PUT` | `AuthenticatePlatform` + `CONTENT,ROOT` (`app_platform_cms`) | Membaca riwayat versi dan menyimpan draft seksi situs publik. |
| `/api/platform/public-site/publish` | `POST` | `AuthenticatePlatform` + `CONTENT,ROOT` (`app_platform_cms`) | Mengaktifkan status publikasi dan memicu pembersihan cache CDN. |
| `/api/platform/demo-requests` | `GET`/`PATCH` | `AuthenticatePlatform` + `OPS_BILLING,ROOT` (`app_super_admin`) | Mengelola antrean dan status tindak lanjut prospek demo. |
| `/api/platform/compliance/reopen-requests/{id}/decision` | `POST` | `AuthenticatePlatform` + `COMPLIANCE,ROOT` (`app_super_admin`) | Menetapkan putusan `APPROVED` atau `VETO_REJECTED` permohonan pembukaan periode akuntansi. |
| `/api/platform/tenants/{id}/recovery-verify` | `POST` | `AuthenticatePlatform` + `COMPLIANCE,ROOT` (`app_super_admin`) | Memverifikasi 4 dokumen legalitas untuk reset 2FA atau akses arsip cold storage. |
| `/api/platform/system-holidays` | `GET`/`POST`/`DELETE` | `AuthenticatePlatform` + `OPS_BILLING,ROOT` (`app_super_admin`) | Mengelola kalender hari libur nasional acuan timer SLA. |
| `/api/platform/system/health` | `GET` | `AuthenticatePlatform` + `SUPPORT,ROOT` (`app_super_admin`) | Mengembalikan status kesehatan subsistem internal (*read-only*) untuk tab `System > Server Health`. |
