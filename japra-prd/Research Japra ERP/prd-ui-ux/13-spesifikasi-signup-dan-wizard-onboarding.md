> **Bagian dari**: [PRD UI/UX – ERP/POS SaaS Multi-Cabang](./00-index-dan-changelog.md)  
> **Navigasi**: ← [12-spesifikasi-login-tenant-dan-super-admin.md](./12-spesifikasi-login-tenant-dan-super-admin.md) | [📋 Indeks Utama PRD](./00-index-dan-changelog.md) | [14-spesifikasi-registrasi-user-dan-manajemen-peran.md](./14-spesifikasi-registrasi-user-dan-manajemen-peran.md) →

# Bab 15.2 (Modul 13): Spesifikasi Pendaftaran & Wizard Onboarding Tenant

Dokumen ini merinci alur pendaftaran awal (*Sign-Up*), logika penentuan jumlah tahapan onboarding (**7 Langkah untuk Profil Ketat / Multi-Approver** dan **6 Langkah untuk Profil Ringan 1-Approver**), serta spesifikasi antarmuka di setiap langkah.

---

## 1. Pendaftaran Awal (`japra.com/signup`)

Calon Tenant Admin mendaftarkan akun secara mandiri (*self-service*) tanpa kartu kredit untuk evaluasi **Trial 14 Hari**:

1. **Formulir Pendaftaran**:
   * `Full Name`: Nama lengkap pemilik bisnis.
   * `Business Email Address`: Alamat email kerja aktif yang bersifat unik global (`1 Email = 1 Tenant`). Email yang sudah aktif pada tenant mana pun ditolak dengan HTTP `409 Conflict` (`EMAIL_ALREADY_REGISTERED_GLOBALLY`) memakai pesan netral.
   * `WhatsApp / Phone Number`: Nomor kontak aktif untuk notifikasi dan asistensi.
   * `Password`: Minimal 10 karakter (kombinasi huruf besar, huruf kecil, angka, dan simbol).
   * `Cloudflare Turnstile`: Verifikasi anti-bot tanpa tantangan gambar interaktif.
   * Checkbox persetujuan Ketentuan Layanan dan Kebijakan Privasi (Kepatuhan UU PDP).
2. **Verifikasi Email & Tiket Handoff**:
   * Sistem mengirimkan kode **OTP 6 digit** dan *Magic Verification Link*.
   * Pengaman Lintas-Peramban (*Cross-Browser Guard*): Jika tautan dibuka di perangkat atau peramban yang berbeda dari sesi awal, sistem mewajibkan konfirmasi kata sandi ringan sebelum menukarkan sesi.
   * Server membuat entitas `Tenant` baru berstatus **`Trial (14 Hari)`** dan menyimpan atribut `selected_plan_intent` (`trial`, `basic`, atau `business`).
   * Sistem menerbitkan **One-Time Auth Handoff Ticket (`handoff_code`, TTL 60 detik di Redis)** dan mengalihkan peramban ke `app.japra.com/onboarding?handoff_code=<uuid>`.
   * Halaman `/onboarding` menerapkan `Referrer-Policy: no-referrer`, membersihkan URL via `window.history.replaceState`, dan menukarkan tiket dengan cookie sesi `japra_erp_session`.

---

## 2. Jumlah Tahapan Wizard Onboarding

Sistem menentukan alur langkah onboarding berdasarkan profil tata kelola yang dipilih:
* **7 Langkah (Profil Ketat / Multi-Approver)**: Wajib untuk **PT**, default untuk **CV**, dan tenant dengan $\ge 2$ approver.
* **6 Langkah (Profil Ringan 1-Approver)**: Default untuk **Perorangan / UMKM**. Sistem melewati Step 5 (*Batas Manajer*) secara otomatis dan mengisi nilai bawaan secara presisi agar onboarding selesai cepat.

```mermaid
flowchart LR
    S1["1. Legalitas, Profil SoD & PIN"] --> S2["2. Unit Bisnis & Jenis Usaha"]
    S2 --> S3["3. Cabang Pertama & Timezone"]
    S3 --> S4["4. Modul & Peran Aktif"]
    S4 --> CheckSoD{"Profil Ringan<br>1-Approver?"}
    CheckSoD -->|"Tidak (PT / CV / Multi)"| S5["5. Batas Manajer & SLA"]
    CheckSoD -->|"Ya (Auto-Skip & Prepopulate)"| S6["6. Undang Tim / Staf"]
    S5 --> S6
    S6 --> S7["7. Ringkasan & Peluncuran"]
```

* **Indikator Progres**: Bilah progres atas menampilkan posisi langkah (`Step X of 7` atau `Step X of 6`).
* **Penyimpanan Otomatis (*Auto-Save*)**: Setiap klik tombol *"Continue"* menyimpan progres ke basis data (`tenants.onboarding_step`). Jika sesi terputus, login berikutnya langsung membuka langkah terakhir.

---

## 3. Spesifikasi Rinci Langkah Onboarding

### Step 1: Legalitas Usaha, Profil SoD & PIN Online (`/onboarding/step-1`)

1. **Bentuk Badan Usaha & Penetapan Profil SoD**:
   * **Perorangan / UMKM**: Default **Profil Ringan (*Flexible SoD*)**. Menyediakan pilihan cepat:
     * *"Saya mengelola transaksi cabang sendiri (1-Approver Fast Setup)"*: Menandai cabang sebagai 1-approver, melewati Step 5 otomatis, dan menetapkan Batas Manajer `Rp 10.000.000` serta Hard Cap `Rp 50.000.000`.
     * *"Saya memiliki Manajer Cabang terpisah (Multi-Approver)"*: Mengaktifkan Step 5 secara penuh.
   * **CV**: Default **Profil Ketat (*Strict SoD*)**. Penurunan ke Ringan di masa mendatang mewajibkan 2FA aktif, PIN Online 6 digit, masa tenang 24 jam, alasan tertulis permanen, dan notifikasi ke Auditor Email.
   * **PT**: Terkunci permanen pada **Profil Ketat**. Selama Trial 14 hari, 1 cabang diizinkan berjalan dalam mode simulasi sebelum wajib menunjuk staf operasional independen.
2. **Identitas Perusahaan**:
   * `Legal Company Name` & `Brand / Display Name`.
   * `Workspace URL Slug`: Nilai unik (misal: `kopi-nusantara`) untuk login Staff ID kasir dan staf gudang.
   * `NPWP` (Opsional saat pendaftaran) & `Default Tenant Timezone` (WIB, WITA, WIT).
3. **Kredensial Otorisasi PIN Online Tenant Admin**:
   * Input PIN numerik minimal **6 digit**.
   * Mengamankan otorisasi sensitif: *Single-owner override*, *Period Reopen*, perubahan batas nominal, penonaktifan perangkat, dan pembersihan karantina.
4. **Alamat Email Pengawas (*Secondary Oversight / Auditor Email*)**:
   * Wajib berbeda dari email utama Tenant Admin.
   * Bersifat opsional selama Trial, namun wajib aktif sebelum menggunakan fitur *Single-owner override* atau selambatnya 7 hari pasca-aktivasi paket berbayar pada entitas PT/CV dengan admin tunggal.

---

### Step 2: Unit Bisnis & Jenis Usaha (`/onboarding/step-2`)

1. **Nama Unit Bisnis**: Default *"Unit Bisnis Utama"*, dapat disesuaikan (misal: *"Divisi Ritel Kemang"*).
2. **Pilihan Jenis Usaha (1 dari 4 Jenis Kanonik)**:
   * **Dagang / Retail**: Ritel, grosir, minimarket, F&B, dan distribusi fisik.
   * **Jasa**: Klinik, bengkel servis, perawatan, dan layanan profesional.
   * **Manufaktur**: Pabrikasi, perakitan, dan pengolahan bahan baku (BOM & Work Orders).
   * **Agensi / Proyek**: Konsultan, agensi kreatif, dan kontraktor (Projects & Timesheets).
3. **Kesesuaian Paket**:
   * Pengguna bebas mengevaluasi ke-4 jenis usaha selama masa Trial 14 hari.
   * Paket *Basic* mendukung maksimal **2 unit bisnis** (khusus jenis **Dagang / Retail** dan **Jasa**) dengan total maksimal **4 cabang**.
   * Paket *Business* mendukung maksimal **3 unit bisnis** dari seluruh 4 jenis usaha (termasuk **Manufaktur** dan **Agensi / Proyek**).
   * Paket *Enterprise* dan *Custom* mengikuti kuota unit bisnis dan cabang sesuai perjanjian kontrak (*custom contract quota*).

---

### Step 3: Cabang Pertama & Zona Waktu (`/onboarding/step-3`)

1. **Detail Cabang**: Nama cabang (misal: *"Cabang Utama - Jakarta"*), kode cabang (`BR-001`), alamat, dan nomor telepon.
2. **Zona Waktu Cabang (*Branch Timezone*)**:
   * Pilihan: `Asia/Jakarta (WIB)`, `Asia/Makassar (WITA)`, atau `Asia/Jayapura (WIT)`.
   * Menjadi acuan lokal stempel waktu struk POS, pergantian shift, dan hitungan SLA cabang.
3. **Muat Data Contoh (*Sample Data Toggle*)**:
   Checkbox opsional untuk memuat produk, pelanggan, dan transaksi demo agar dashboard langsung menyajikan visualisasi grafik. Seluruh rekaman contoh ditandai `is_sample_data = true` dan dapat dihapus satu klik selama masa Trial (`DELETE /api/onboarding/sample-data`) melalui role `app_compliance_worker` dengan flag transaksi `SET LOCAL app.allow_sample_data_purge = 'true'` (trigger `enforce_immutable_audit_tables()` hanya meloloskan penghapusan baris `is_sample_data = true` sehingga data produksi riil tetap mutlak *append-only*).

---

### Step 4: Konfirmasi Modul & Peran Aktif (`/onboarding/step-4`)

Sistem mengaktifkan modul dan peran secara otomatis sesuai jenis usaha:

| Jenis Usaha | Modul Inti Aktif | Modul Add-on Bawaan & Opsional | Peran Cabang Aktif |
|---|---|---|---|
| **1. Dagang / Retail** | Approvals, Dashboard, Sales, Purchasing, Inventory, Finance, HR & Payroll | Bawaan: POS, CRM, Sales Channels.<br>Opsional: Asset Maintenance. | Manajer Cabang, Akuntan, Purchasing, Gudang, HR, Kasir.<br>*Staf Sales aktif kondisional jika melayani B2B.* |
| **2. Jasa** | Approvals, Dashboard, Sales Jasa, Purchasing Non-stok, Finance, HR & Payroll | Bawaan: Projects, CRM.<br>Opsional: POS, Asset. | Manajer Cabang, Akuntan, Purchasing, HR, Sales, Proyek.<br>*Kasir aktif jika add-on POS dipilih.* |
| **3. Manufaktur** | Approvals, Dashboard, Sales, Purchasing, Inventory, Finance, HR & Payroll | Bawaan: Manufacturing BOM/WO, Asset.<br>Opsional: CRM. | Manajer Cabang, Akuntan, Purchasing, Gudang, HR, Sales. |
| **4. Agensi / Proyek** | Approvals, Dashboard, Sales Termin, Purchasing Jasa, Finance, HR & Payroll | Bawaan: Projects, CRM.<br>Opsional: Asset. | Manajer Cabang, Akuntan, HR, Sales, Proyek.<br>*Purchasing opsional.* |

---

### Step 5: Batas Manajer & SLA Persetujuan (`/onboarding/step-5`)

> *Langkah ini dilewati otomatis pada Profil Ringan 1-Approver. Nilai default langsung diisi: Batas Manajer `Rp 10.000.000` dan Hard Cap `Rp 50.000.000`.*

1. **Pilihan Preset Batas Manajer**:
   Sistem mengunci formula baku: $\text{Hard Cap} = 5 \times \text{Batas Manajer}$.
   * **Konservatif**: Batas Manajer `Rp 5.000.000` $\rightarrow$ Hard Cap `Rp 25.000.000`.
   * **Sedang (Rekomendasi)**: Batas Manajer `Rp 10.000.000` $\rightarrow$ Hard Cap `Rp 50.000.000`.
   * **Longgar**: Batas Manajer `Rp 25.000.000` $\rightarrow$ Hard Cap `Rp 125.000.000`.
2. **Penyesuaian per Jenis Transaksi**: Menyesuaikan limit nominal untuk PO, Tagihan AP, Penjualan B2B, Void POS, dan Penyesuaian Stok.
3. **SLA Bawaan**: Ditetapkan **1 Hari Kerja (*Business Day*)** untuk tingkat Manajer Cabang dan **1 Hari Kerja** untuk eskalasi Tenant Admin.
4. **Opsi "Atur Nanti"**: Menerapkan preset Sedang sementara dengan banner pengingat di Dashboard.

---

### Step 6: Undang Tim Cabang Pertama (`/onboarding/step-6`)

1. **Undangan Cepat (*Quick Team Invite*)**:
   * Nama Staf dan Metode Login: **Email** (wajib untuk peran manajerial/back-office) atau **Staff ID / PIN** (khusus Kasir dan Staf Gudang).
   * Pilihan Peran Cabang: Mendukung pemilihan multi-peran dengan deteksi bentrokan SoD instan.
   * Jika tenant profil Ringan 1-approver memilih mengundang `Manajer Cabang` pada langkah ini, antarmuka memunculkan kartu konfirmasi untuk mengesahkan batas nominal `Rp 10.000.000`.
2. **Opsi Lewati & Eksplorasi Mandiri (*Role Preview*)**:
   Pemilik dapat menekan *"Skip & Invite Later"*. Sistem mengaktifkan fitur **Trial Sandbox Role Preview** di Top Bar, memungkinkan pemilik menguji tampilan seluruh peran (termasuk terminal kasir virtual `SANDBOX-POS-01`) tanpa melanggar batasan `STRICT_TA_CREATE_BLOCKED`.

---

### Step 7: Ringkasan & Peluncuran Workspace (`/onboarding/step-7`)

1. **Kartu Ringkasan Setup**:
   * Entitas & Legalitas: Badan usaha, profil SoD, status PIN online, dan Auditor Email.
   * Struktur Organisasi: Unit bisnis, cabang pertama, dan zona waktu.
   * Konfigurasi Operasional: Modul aktif, batas manajer, dan jumlah staf terdaftar.
2. **Urutan Pra-Pembayaran Deterministik (Jika Memilih Paket Berbayar)**:
   * **Verifikasi 2FA/MFA Wajib**: Menampilkan modal aktivasi 2FA dan 10 kode pemulihan jika belum aktif (`403 MFA_SETUP_REQUIRED`).
   * **Konversi Atomik Unit**: Jika memilih paket *Basic* namun unit pada Step 2 adalah Manufaktur/Agensi, wizard mengeksekusi langkah atomik: membuat unit Dagang/Jasa baru, mengarsipkan unit lama, dan mengikat ulang seluruh pengguna ke Cabang #1.
   * **Pembersihan Terminal Virtual**: Sistem menutup shift terbuka dan menonaktifkan (`DECOMMISSIONED`) terminal simulasi `SANDBOX-POS-01`.
3. **Peluncuran Workspace**:
   Klik **"Launch JapraERP Workspace"** menetapkan `onboarding_completed_at = NOW()`, mengirimkan undangan email ke staf terdaftar, dan mengarahkan Tenant Admin langsung ke `/dashboard` (*Executive Overview*).
