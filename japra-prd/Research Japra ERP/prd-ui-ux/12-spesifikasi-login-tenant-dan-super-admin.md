> **Bagian dari**: [PRD UI/UX – ERP/POS SaaS Multi-Cabang](./00-index-dan-changelog.md)  
> **Navigasi**: ← [11-spesifikasi-halaman-publik-dan-company-profile.md](./11-spesifikasi-halaman-publik-dan-company-profile.md) | [📋 Indeks Utama PRD](./00-index-dan-changelog.md) | [13-spesifikasi-signup-dan-wizard-onboarding.md](./13-spesifikasi-signup-dan-wizard-onboarding.md) | [15-spesifikasi-konsol-super-admin-platform.md](./15-spesifikasi-konsol-super-admin-platform.md) →

# Bab 15.1 (Modul 12): Spesifikasi Login User Admin Tenant & Super Admin Platform

Dokumen ini menetapkan arsitektur isolasi domain autentikasi, spesifikasi alur login **Tenant Admin dan Staf Cabang (`app.japra.com/login`)**, serta konsol internal **Super Admin Platform (`admin.japra.com/login`)** beserta tata kelola Sesi Bantuan (*Support Session*).

---

## 1. Arsitektur Domain & Isolasi Sesi Autentikasi

Sistem memisahkan pintu masuk autentikasi berdasarkan *hostname* dan *Host-Only Session Cookie* untuk mencegah kebocoran sesi (*session leakage*) antar-domain:

| Jalur Akses & Pengguna | Hostname & Route Group | Token / Cookie Sesi | Spesifikasi Keamanan & Batasan |
| :--- | :--- | :--- | :--- |
| **1. Portal Workspace ERP**<br>*(Tenant Admin & Staf Cabang)* | `app.japra.com/login`<br>*(Route Group `(erp)`)* | `japra_erp_session`<br>*(Sanctum Cookie)* | Atribut: `HttpOnly`, `Secure`, `SameSite=Lax`, **Host-Only** (`session.domain => null`). Di-resolve via middleware `ResolveHostSessionCookie`. Mendukung 2FA/MFA, validasi `users.context_version`, dan *idle timeout* 15 mnt (TA/Co-Admin) / 120 mnt (staf cabang back-office). |
| **2. Konsol Super Admin**<br>*(Tim Internal Japra)* | `admin.japra.com/login`<br>*(Route Group `(super-admin)`)* | `japra_admin_session`<br>*(Sanctum Cookie)* | Atribut: `HttpOnly`, `Secure`, `SameSite=Strict`, **Host-Only**. Wajib 2FA/Passkey 100%, IP Allowlist opsional, **Idle Timeout 15 menit**, log audit terpisah. |
| **3. Terminal Kasir POS**<br>*(Kasir & Manajer Cabang)* | `pos.japra.com/login`<br>*(PWA Mandiri `web-pos`)* | `Device-Bound Token` + `X-POS-Device-Id` + `DPoP` | Masa berlaku token perangkat $\le 7\text{ hari}$ (batas transaksi offline $\le 72\text{ jam}$). Kredensial lokal dienkripsi via `PBKDF2-HMAC-SHA256` ($\ge 600.000$ iterasi) atau WebAuthn TPM. Handoff dari portal ERP menggunakan tiket sekali pakai (`handoff_code`, TTL 60 detik). |
| **4. Pendaftaran Publik**<br>*(Calon Tenant Admin)* | `japra.com/signup`<br>*(Route Group `(public)`)* | Tiket Pendaftaran Sementara | Dilindungi Cloudflare Turnstile & Rate Limiter. Pasca verifikasi OTP, sistem menerbitkan `handoff_code` (TTL 60 detik di Redis) untuk mengarahkan pengguna ke `app.japra.com/onboarding`. |

```mermaid
flowchart TD
    Public["Halaman Publik (japra.com)"] -->|"Masuk Portal ERP"| ErpLogin["Login Portal Tenant (app.japra.com/login)"]
    PosDirect["Terminal POS (pos.japra.com/login)"] -->|"Login Kasir / PIN Lokal"| PosScreen["Layar POS (pos.japra.com/pos/register)"]
    
    ErpLogin -->|"Tab 1: Email + Password (+ 2FA)"| RoleRouter{"Evaluasi Peran & Status"}
    ErpLogin -->|"Tab 2: Tenant Slug + Staff ID"| RoleRouter
    
    RoleRouter -->|"Tenant Admin (Onboarding Belum Selesai)"| Onboarding["Wizard Onboarding (/onboarding/step-1..7)"]
    RoleRouter -->|"Tenant Admin (Aktif)"| DashboardTA["Executive Overview (/dashboard)"]
    RoleRouter -->|"Staf Cabang Back-Office"| DashboardBranch["Dashboard Cabang (/dashboard)"]
    RoleRouter -->|"Kasir Murni / Manajer Cover Shift"| PosRedirect["Handoff ke POS (pos.japra.com/pos/register?handoff_code=...)"]
    PosRedirect --> PosScreen
    
    SuperAdmin["Konsol Super Admin (admin.japra.com/login)"] -->|"IP + Kredensial + Wajib 2FA/Passkey"| PlatformDashboard["Konsol Platform (/platform/*)"]
```

---

## 2. Spesifikasi Login Portal Tenant (`app.japra.com/login`)

Portal `app.japra.com/login` menyediakan dua tab identitas untuk mengakomodasi pengguna manajerial dan staf lapangan:

### 2.1 Pilihan Metode Identitas Masuk

1. **Tab 1: Masuk dengan Email (*Email Sign-In* — Bawaan)**
   * **Pengguna**: Tenant Admin, Co-Admin, Deputy, Manajer Cabang, Akuntan, HR, Sales, Purchasing, Manajemen Proyek, dan staf ber-email.
   * **Keunikan Global Tanpa `tenant_slug`**: Email aktif bersifat unik global (`1 Email = 1 Tenant`). Tab 1 tidak memerlukan input `tenant_slug` karena autentikasi pra-RLS mencari tenant langsung via role database sempit `app_auth_lookup` (`tenants.status` + `users`).
   * **Komponen Input**: `Work Email Address`, `Password` (minimal 10 karakter kompleks untuk Admin/Co-Admin; minimal 8 karakter alfanumerik untuk peran cabang), tautan *"Forgot password?"*, dan tombol utama **"Sign In to Workspace"**.
   * **Enterprise SSO (SAML 2.0 / OIDC)**:
     * Tersedia pada paket *Enterprise* dan *Custom*.
     * Mendukung Google Workspace, Microsoft Entra ID, dan Okta via alur *Home-Realm Discovery (HRD)*.
     * **Larangan Auto-Provisioning (Zero JIT)**: Pengguna wajib terdaftar sebelumnya oleh Tenant Admin di `Workspace > Members` dan terikat ke satu cabang (`1 Akun = 1 Cabang`). Permintaan pengguna yang belum terdaftar ditolak dengan error `403 SSO_USER_NOT_PROVISIONED`.
     * SSO hanya menggantikan autentikasi web; otorisasi transaksi sensitif tetap mensyaratkan PIN Online 6 digit.

2. **Tab 2: Masuk dengan ID Staf (*Staff ID* — Kasir & Staf Gudang UMKM)**
   * **Pengguna**: Staf operasional cabang tanpa alamat email pribadi.
   * **Komponen Input**: `Workspace Code / Tenant Slug`, `Username / Staff ID` (misal: `KASIR-01`), dan `Password` (minimal 8 karakter alfanumerik) / `PIN POS` (6 digit numerik untuk terminal kasir offline).
   * **Proteksi Laju Trafik**: Batas 5 kali percobaan gagal dihitung per kombinasi **`(identifier + tenant_slug + IP)`**, mencegah pemblokiran alamat IP cabang secara merata.

---

### 2.2 Kebijakan 2FA / MFA Tenant Admin

Sistem menerapkan penegakan 2FA bertahap:
* **Masa Trial 14 Hari**: Sistem menampilkan anjuran aktivasi 2FA (*Soft-Nudge*) dengan opsi *"Skip for now (Trial mode)"*.
* **Aktivasi Wajib (*Hard-Enforced*)**: 2FA/MFA (aplikasi TOTP atau Passkey) wajib aktif sebelum atau tepat saat mengeksekusi 7 aksi sensitif:
  1. Aktivasi paket berbayar (*Basic, Business, Enterprise, Custom*).
  2. Otorisasi persetujuan mandiri (*Single-owner override*).
  3. Pelonggaran aturan persetujuan atau batas nominal (*Hard cap / Approval Rules*).
  4. Persetujuan pembukaan kembali periode akuntansi (*Reopen Closed Period*).
  5. Eksekusi penonaktifan perangkat POS (`Force Decommission`) dan pembersihan batch karantina (`Write-off & Purge`).
  6. Penurunan profil SoD CV (`Ketat → Ringan`).
  7. Perubahan atau penggantian alamat pengawas independen (`Auditor Email`) yang telah terverifikasi.
  Permintaan tanpa 2FA aktif ditolak dengan HTTP 403 (`SecurityErrorCode: MFA_SETUP_REQUIRED`).
* **Kode Pemulihan**: Sistem menghasilkan 10 kode pemulihan sekali pakai (*Backup Recovery Codes*) saat setup 2FA.

---

### 2.3 Perilaku Pengalihan (*Post-Login Routing*)

| Kondisi Akun | Peran Login | Tujuan Pengalihan & Perilaku Sistem |
| :--- | :--- | :--- |
| **Onboarding Belum Selesai** | Tenant Admin | Mengarahkan ke langkah wizard terakhir di `/onboarding/step-[N]`. |
| **Aktif Normal / Trial / Grace Period** | Tenant Admin | Mengarahkan ke `/dashboard` (*Executive Overview*). |
| **Aktif Normal / Trial / Grace Period** | 7 Peran Back-Office | Mengarahkan ke `/dashboard` sesuai peran cabang. |
| **Aktif Normal / Trial / Grace Period** | Kasir Murni | Mengalihkan ke `pos.japra.com/pos/register` via tiket handoff 60 detik (`handoff_code`). Kasir tidak memiliki dashboard ERP. |
| **Suspended (Read-only)** | Tenant Admin & Back-Office | Mengizinkan akses data historis dan ekspor laporan. Seluruh tombol buat transaksi baru dan tombol `Approve` dinonaktifkan. Tenant Admin tetap dapat mengakses Billing dan Settings. |
| **Hard Suspended** | Tenant Admin | Mengarahkan ke `/workspace/billing`. Membatasi akses hanya pada Billing, Arsip Cabang, Ekspor Data, 2FA, dan Sesi Support. |
| **Hard Suspended / Cabang Diarsipkan** | Seluruh Peran Cabang | Memblokir login dengan pesan: *"Access temporarily unavailable. Your organization's workspace or assigned branch is currently inactive. Please contact your Tenant Admin."* |

---

### 2.4 Manajemen Kredensial & Kunci PIN

1. **Reset Kata Sandi Akun**: Pengguna ber-email menerima tautan reset kata sandi dengan masa aktif 30 menit. Pembaruan sandi otomatis mencabut seluruh sesi aktif lain.
2. **Pemulihan Kredensial Staf Lapangan**: Tenant Admin (via `Workspace > Members`) atau Manajer Cabang (via `HR & Payroll > Staff`) dapat menerbitkan kredensial sementara sekali pakai untuk kasir dan staf gudang tanpa email.
3. **PIN Online Tenant Admin (6 Digit) & *24-Hour Cooling Period***:
   * Mengamankan otorisasi aksi berisiko tinggi. Terkunci setelah 5 kali gagal berturut-turut.
   * Reset PIN mewajibkan verifikasi tautan email dan kata sandi akun, serta mengirimkan notifikasi instan ke `Secondary Oversight / Auditor Email`.
   * **Masa Tenang 24 Jam**: Selama 24 jam pasca-reset (`PIN_RESET_COOLING_PERIOD_ACTIVE`), sistem memblokir sementara 5 aksi: pelonggaran Approval Rules/Hard cap, persetujuan Reopen Closed Period, eksekusi Force Decommission & Purge, penurunan profil SoD CV, serta perubahan alamat `Auditor Email` terverifikasi. Transaksi operasional reguler tetap berjalan normal.
4. **PIN POS Manajer Cabang (6 Digit)**:
   * Mengamankan pairing perangkat kasir (`/api/pos/devices/pair`), verifikasi void/diskon offline, dan shift darurat (*Cover Shift*).
   * Tenant Admin dapat mengeksekusi pencabutan paksa (`Force Reset Manager POS PIN`) di `Workspace > Members`, yang otomatis memutakhirkan daftar `revoked_manager_ids` ke seluruh tablet cabang.
5. **Protokol Pemulihan Pemilik Tunggal (*Enterprise Recovery*)**:
   Jika Tenant Admin tunggal kehilangan perangkat 2FA dan kode pemulihan, pembukaan akun wajib melalui verifikasi manual dokumen legalitas (KTP Direktur, NIB, SIUP, Akta Notaris) oleh tim kepatuhan platform.

---

## 3. Spesifikasi Login Super Admin Platform (`admin.japra.com/login`)

Konsol Super Admin adalah portal internal terisolasi bagi tim operasional PT Japra Solusi Teknologi.

### 3.1 Karakteristik Keamanan

1. **Isolasi Domain & Cookie**: Menggunakan domain eksklusif `admin.japra.com` dan cookie sesi `japra_admin_session` (`SameSite=Strict`, Host-Only).
2. **Tanpa Pendaftaran Publik**: Akun internal dibuat hanya melalui penugasan administratif oleh *Platform Root Administrator*.
3. **Otentikasi Berlapis (Zero-Trust)**:
   * Validasi daftar IP resmi kantor/VPN (jika diaktifkan).
   * Kredensial email korporat (`@japra.id` / `@japra.com`) dan kata sandi master.
   * Wajib 2FA/MFA 100% menggunakan kunci keamanan perangkat keras (FIDO2 / Passkey) atau TOTP. Tidak ada opsi lewati.
4. **Batas Waktu Diam (*15-Minute Idle Timeout*)**: Sesi terkunci otomatis setelah 15 menit tanpa aktivitas dan mewajibkan verifikasi ulang Passkey/TOTP.

---

### 3.2 Tata Kelola Sesi Bantuan (*Support Session / Impersonation*)

Tim dukungan platform dapat mengakses workspace tenant hanya melalui prosedur terkontrol:

```mermaid
sequenceDiagram
    autonumber
    participant Support as Staf Support (admin.japra.com)
    participant TA as Tenant Admin (app.japra.com)
    participant Platform as Backend Platform
    participant DB as PostgreSQL (Tenant Data)

    Support->>Platform: Ajukan Tiket Sesi Bantuan
    Platform->>TA: Tampilkan Banner Persetujuan di Portal Tenant
    TA->>Platform: Setujui Akses Dukungan Teknis
    Platform->>Support: Terbitkan Tiket Handoff (TTL 60 detik)
    Support->>Platform: Tukarkan Tiket & Buka Sesi Impersonate (app.japra.com)
    Platform->>DB: SET LOCAL TRANSACTION READ ONLY;
    Note over Support,DB: Sesi Terbatas Maksimal 60 Menit (Read-Only)
    TA->>Platform: Klik "End Support Session" / Timer Habis
    Platform->>Support: Putus Sesi Seketika
```

1. **Persetujuan Eksplisit Tenant Admin**: Staf platform tidak dapat memasuki workspace tenant secara sepihak. Akses mewajibkan persetujuan aktif dari Tenant Admin melalui banner sistem (tetap aktif meski tenant berstatus *Hard Suspended*).
2. **Batas Waktu Keras 60 Menit**: Sistem menerbitkan sesi terisolasi berdurasi maksimal 60 menit via tiket handoff sekali pakai (TTL 60 detik di Redis). Tenant Admin dapat menghentikan sesi kapan saja.
3. **Spanduk Keamanan Wajib**: Layar tenant menampilkan spanduk merah mencolok: *"Support session by [Nama Staf] – [MM:SS remaining]"*.
4. **Akses Mutlak Hanya-Baca (*Enforced Read-Only*)**:
   Koneksi basis data berjalan dalam mode `SET LOCAL TRANSACTION READ ONLY;` tanpa hak `BYPASSRLS`. Seluruh mutasi data, persetujuan transaksi, modifikasi payroll, dan perubahan paket langganan diblokir total (`rule_code: SUPPORT_SESSION_READ_ONLY`).
