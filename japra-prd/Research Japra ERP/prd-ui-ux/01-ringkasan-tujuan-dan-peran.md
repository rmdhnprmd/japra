> **Bagian dari**: [PRD UI/UX – ERP/POS SaaS Multi-Cabang](./00-index-dan-changelog.md)  
> **Navigasi**: [📋 Indeks Utama PRD](./00-index-dan-changelog.md) | [02-arsitektur-informasi-dan-navigasi.md](./02-arsitektur-informasi-dan-navigasi.md) →

## 1. Ringkasan Sistem

JapraERP adalah aplikasi ERP/POS SaaS terintegrasi untuk usaha mikro, kecil, dan menengah (UMKM, CV, dan PT) yang mengelola 1–3 cabang dengan kemampuan ekspansi multi-cabang sesuai paket langganan. 

Sistem mengorganisasi data dalam hierarki tiga tingkat:
1. **Tenant**: Entitas perusahaan pemilik akun.
2. **Business Unit**: Unit bisnis di bawah tenant dengan karakteristik usaha berbeda (Dagang/Ritel, Jasa, Manufaktur, atau Agensi).
3. **Cabang (*Branch*)**: Lokasi fisik operasional yang terikat pada tepat satu unit bisnis dan mengaktifkan modul sesuai kebutuhan lapangannya.

### Bahasa Antarmuka & Format Regional
* **Bahasa Default**: Modul ERP *back-office* menggunakan Bahasa Inggris dengan seluruh komponen berstandar *i18n-ready*.
* **Lokalisasi Lapangan**: Aplikasi kasir POS (`web-pos`) dan layar gudang (`Goods Received` & `Stock Opname`) menyediakan Bahasa Indonesia (`id.json`) sejak versi 1.0 untuk menekan hambatan adopsi staf lapangan.
* **Format Regional**: Sistem memformat angka, mata uang (`Rp` / `IDR`), dan tanggal mengikuti setelan tenant di `Settings > Tax & Currency`. Seluruh input nominal menerapkan pemisah ribuan otomatis tanpa desimal sen untuk mata uang Rupiah.

---

### Konvensi Status Akses Sistem

Sistem membedakan lima status akses secara tegas guna mencegah tumpang-tindih hak akses:

1. **`View` (*Supervisory View-Only*)**:  
   Sistem menampilkan menu operasional tanpa tombol aksi buat atau ubah. Status ini berlaku bagi Tenant Admin saat memantau operasional cabang secara pasif.
2. **`Suspended (Read-only)`**:  
   Sistem memblokir pembuatan dan persetujuan transaksi operasional baru di seluruh cabang. Status ini aktif ketika masa evaluasi (*Trial* 14 hari) habis tanpa memilih paket (berlaku 30 hari), atau saat masa tenggang tagihan (*Grace Period* 7 hari) paket berbayar berakhir tanpa pelunasan (berlaku 60 hari).
3. **`Hard Suspended`**:  
   Sistem mengunci total hak login seluruh staf cabang setelah masa *Suspended (Read-only)* berakhir tanpa pembayaran.  
   Tenant Admin melihat banner peringatan: *"Account hard-suspended. Billing, branch archiving, & data export only."* dan dibatasi hanya pada empat menu pemulihan:
   * **`Billing`**: Memilih paket dan melunasi tagihan langganan.
   * **`Units & Branches`**: Mengarsipkan cabang atau unit bisnis untuk penyesuaian kuota paket, mengeksekusi **`Force Close Shift`** pada terminal aktif, menjalankan **`Force Decommission Lost POS Device`**, atau mengunggah cadangan lokal melalui endpoint darurat `POST /api/pos/import-backup`.
   * **`Settings > Data & Export`**: Mengekspor salinan data historis tenant.
   * **`Settings > Account Security`**: Mengatur kredensial 2FA/MFA (`/api/auth/mfa/*`) dan mengelola persetujuan Sesi Support (`/api/support-sessions/*`).
4. **`Locked Module`**:  
   Modul tambahan (*add-on*) di luar cakupan paket langganan aktif. Data historis modul tetap aman dan dapat diekspor melalui menu pengaturan. Sistem menyembunyikan modul ini dari pengguna cabang dan menampilkan lencana `Upgrade` pada navigasi Tenant Admin.
5. **`Archived Branch / Unit`**:  
   Cabang atau unit bisnis yang dinonaktifkan oleh Tenant Admin. Sistem mengecualikan entitas terarsip dari kuota tagihan aktif. Pengguna cabang terarsip kehilangan hak login, sementara data historisnya tetap dapat diakses oleh Tenant Admin melalui `Settings > Data & Export`.

> **Catatan Status**:
> * **`Grace Period`**: Masa tenggang 7 hari pada paket berbayar. Sistem tetap membuka akses operasional normal bagi staf cabang; Tenant Admin melihat kartu peringatan tagihan berwarna kuning pada navigasi.
> * **Kombinasi Status**: Tenant Admin dapat berstatus `View` sekaligus `Suspended (Read-only)` secara bersamaan.
> * **Batas Manajer (*Manager Limit*)**: Plafon nominal transaksi yang dapat disetujui Manajer Cabang tanpa eskalasi ke Tenant Admin, diatur pada `Controls & SoD > Approval Rules`.

---

## 2. Sasaran Produk

### Tujuan Utama
* Menampilkan antarmuka dan tombol aksi yang hanya relevan dengan peran pengguna dan modul aktif cabangnya.
* Menegakkan aturan pemisahan wewenang (*Segregation of Duties* / SoD) dengan alasan blokir yang informatif dan panduan tindakan lanjutan yang jelas.
* Memastikan kasir dan staf gudang dapat mengoperasikan sistem secara mandiri tanpa pelatihan panjang.
* Memfasilitasi Tenant Admin untuk meninjau dan menyetujui transaksi eskalasi secara cepat melalui perangkat seluler.
* Memungkinkan pendaftaran mandiri tenant baru selesai dalam satu sesi melalui *wizard onboarding*.

### Batasan Rilis Awal (Non-Tujuan v1.0)
* **Perubahan Visual**: Sistem mempertahankan sistem desain Tailwind CSS dan komponen Radix UI yang ada tanpa perombakan tema visual.
* **Lokalisasi Penuh Back-Office**: Bahasa antarmuka modul ERP utama tetap menggunakan Bahasa Inggris. Terjemahan menyeluruh ke Bahasa Indonesia dijadwalkan pasca-rilis v1.0.
* **Kustomisasi Dashboard**: Dashboard menggunakan susunan *widget* bawaan tanpa fitur *drag-and-drop*.
* **Manajemen Batch & Pembayaran Gabungan**: Penilaian persediaan mengunci metode *Moving Average per Cabang* (PSAK 202) dengan pembayaran tunggal per struk POS. Pelacakan nomor *batch/lot*, tanggal kedaluwarsa (*FEFO*), dan pembayaran gabungan (*split payment*) dijadwalkan pada Roadmap v1.1+.
* **Aplikasi Native**: Sistem beroperasi penuh sebagai aplikasi web responsif (*PWA* untuk kasir tablet) tanpa aplikasi *native* Android/iOS.

---

## 3. Prinsip Desain Antarmuka

1. **Berorientasi Peran (*Role-first*)**: Menu, dashboard, dan tombol aksi tersusun berdasarkan tanggung jawab peran kerja, bukan struktur teknis modul.
2. **Visibilitas Konteks Kerja**: Pengguna selalu melihat penanda aktif tenant, unit bisnis, dan cabang pada bilah navigasi atas.
3. **Pesan Blokir Edukatif**: Saat sistem memblokir tindakan (akibat aturan SoD, hak akses, atau batas nominal), antarmuka menampilkan alasan penolakan dan langkah penyelesaian (misalnya: *"Menunggu penyetuju independen"* atau *"Dieskalasi ke Tenant Admin"*).
4. **Kecepatan Tugas Harian**: Antarmuka meminimalkan langkah klik untuk transaksi berulang seperti penjualan kasir, penerimaan barang, dan persetujuan pesanan.
5. **Konsistensi Komponen**: Setiap layar memanfaatkan pola desain, penataan formulir, dan tabel data yang seragam.
6. **Aman secara Bawaan & Berbasis *Zero-Trust* (NIST SP 800-207)**:
   * **Verifikasi Eksplisit**: Server memvalidasi ulang aturan SoD saat transaksi diajukan dan dieksekusi, memeriksa integritas versi konteks akun pengguna (`users.context_version`), serta mengikat tablet kasir melalui token fisik DPoP dan WebAuthn/TPM.
   * **Hak Akses Terkecil & Akses Tepat Waktu**: Menerapkan prinsip 1 akun = 1 cabang, membatasi Sesi Support maksimal 60 menit *read-only*, membatasi pergantian shift (*Cover Shift*) maksimal 12 jam, membuka periode buku maksimal 48 jam, dan menerapkan masa pendinginan 24 jam pasca-reset PIN online Tenant Admin.
   * **Asumsi Pelanggaran & Isolasi Data**: Mengunci isolasi data multi-tenant via PostgreSQL *Row-Level Security* (`FORCE ROW LEVEL SECURITY`) dengan peran basis data berhak sempit (`app_runtime`), memisahkan cookie sesi antar-subdomain, dan membatasi masa berlaku tautan berkas R2 selama 15 menit.

---

## 4. Klasifikasi Pengguna & Peran Sistem

Sistem mendukung 10 peran utama (1 Super Admin Platform, 1 Tenant Admin, dan 8 peran cabang operasional). Sesi Support dan Deputy Approver berstatus sebagai mode akses khusus di atas peran:

```mermaid
flowchart TD
    subgraph Platform["Tingkat Platform (admin.japra.com)"]
        SA["Super Admin Platform"]
    end

    subgraph Tenant["Tingkat Perusahaan (app.japra.com)"]
        TA["Tenant Admin (Pemilik Usaha)"]
        SS["Sesi Support (Mode Impersonasi 60 Menit)"]
    end

    subgraph Branch["Tingkat Cabang Operasional"]
        BM["Manajer Cabang"]
        ACC["Akuntan Cabang"]
        WH["Staf Gudang"]
        CS["Kasir POS"]
        PUR["Staf Purchasing"]
        SAL["Staf Sales"]
        HR["Staf HR & Payroll"]
        PM["Staf Manajemen Proyek"]
    end

    SA -.->|Izin Eksplisit TA| SS
    SS -.->|Read-Only| Tenant
    TA --> BM
    BM --> WH & CS & PUR & SAL & HR & PM
    BM <-->|Pemeriksa Independen| ACC
```

### 1. Super Admin Platform (Internal)
* **Fungsi**: Mengelola direktori tenant, permintaan demo, katalog paket, pemantauan kepatuhan lintas tenant, dan asistensi teknis.
* **Akses**: Beroperasi melalui domain khusus [`admin.japra.com`](./15-spesifikasi-konsol-super-admin-platform.md), mewajibkan 2FA/MFA, pembatasan daftar IP putih opsional, dan batas waktu sesi menganggur (*idle timeout*) 15 menit.

### 2. Sesi Support / Mode Impersonasi
* **Otorisasi**: Staf support platform hanya dapat mengakses akun tenant setelah Tenant Admin memberikan persetujuan eksplisit.
* **Durasi & Penanda**: Sesi dibatasi maksimal 60 menit tanpa perpanjangan otomatis dan dapat dihentikan sewaktu-waktu oleh Tenant Admin. Antarmuka menampilkan banner merah mencolok: *"Support session by [Nama Staf] – [MM:SS remaining]"*.
* **Keamanan Basis Data**: Sesi beroperasi dalam mode baca murni (`SET LOCAL TRANSACTION READ ONLY`). Seluruh aksi persetujuan, penggajian, dan pembayaran tagihan diblokir otomatis (`rule_code: SUPPORT_SESSION_READ_ONLY`). Pencatatan log aktivitas dialihkan ke koneksi penulis audit terisolasi (`pgsql_audit` / `app_audit_writer`).

### 3. Tenant Admin (Pemilik Usaha)
* **Fungsi**: Pengawas utama seluruh unit bisnis dan penyetuju eskalasi transaksi di atas Batas Manajer.
* **Kredensial**: Penegakan 2FA/MFA berstatus *Deferred Mandatory* (rekomendasi saat uji coba 14 hari, wajib aktif penuh sebelum aktivasi paket berbayar); batas sesi menganggur (*idle timeout*) **15 menit**.
* **Prinsip Peran**: Tenant Admin tidak merangkap peran cabang operasional kecuali pada Profil Ringan dengan penugasan cabang tunggal eksplisit.

### 4. Spesifikasi Ringkas 8 Peran Operasional Cabang

Seluruh peran cabang tunduk pada aturan isolasi `1 Akun = 1 Cabang` (kecuali mode sementara *Deputy Approver*):

| Peran Cabang | Portal & Master Sidebar Gate 3 | Kredensial & *Idle Timeout* | Wewenang Inti & Batasan SoD |
|---|---|---|---|
| **Manajer Cabang** | `app.japra.com/dashboard`<br>(`02-Branch-Manager-Sidebar.html` via [PRD 17](./17-spesifikasi-halaman-branch-manager.md)) | Email aktif + Password ($\ge 8$ kar) + PIN POS 6 digit; *idle* **120 mnt** (*Lock Screen* **15 mnt** saat *Cover Shift*). | Persetujuan Lvl 1 ($\le$ Batas Manajer), *Force Close Shift*, *Cover Shift*; dilarang verifikasi pajak/buku besar dan *Zero Self-Approval*. |
| **Akuntan Cabang** | `app.japra.com/dashboard`<br>(`03-Accountant-Sidebar.html` via [PRD 18](./18-spesifikasi-halaman-akuntan.md)) | Email aktif + Password ($\ge 8$ kar); *idle* **120 mnt**. | Verifikasi AP 3-arah, `Lock Period` (0-*override*), rekonsiliasi karantina $\le$ Limit, *Disburse* payroll staf; **PII gaji eksekutif & `Branch Transfer` disembunyikan**. |
| **Staf Gudang** | `app.japra.com/dashboard`<br>(`04-Warehouse-Sidebar.html` via [PRD 19](./19-spesifikasi-halaman-staf-gudang.md)) | Email aktif atau `tenant_slug + Staff ID` ($\ge 8$ kar); *idle* **120 mnt**. | GRN, *Outbound Delivery*, draf `Stock Opname` (`counted_at`), `Branch Transfer` & `Inter-Unit Requisition`, aset/bahan Mfg; **tanpa harga beli/margin**. |
| **Staf Purchasing** | `app.japra.com/dashboard`<br>(`05-Purchasing-Sidebar.html` via [PRD 21](./21-spesifikasi-halaman-staf-purchasing.md)) | Email aktif + Password ($\ge 8$ kar); *idle* **120 mnt**. | Buat PO, *Supplier Bills* (`View` stok/GRN), kelola pemasok; **dilarang mencatat GRN fisik** atau mencairkan kas AP. |
| **Staf Sales** | `app.japra.com/dashboard`<br>(`06-Sales-Sidebar.html` via [PRD 22](./22-spesifikasi-halaman-staf-sales.md)) | Email aktif + Password ($\ge 8$ kar); *idle* **120 mnt**. | Buat `Quotations`, `Sales Orders`, draf `Credit Notes`, `CRM Leads`, dan `Sales Channels`; **dilarang menyetujui plafon kredit/diskon sepihak**. |
| **Staf HR & Payroll** | `app.japra.com/dashboard`<br>(`07-HR-Sidebar.html` via [PRD 23](./23-spesifikasi-halaman-hr-payroll.md)) | Email aktif + Password ($\ge 8$ kar); *idle* **120 mnt**. | Kelola staf, absensi, shift, cuti, dan **Langkah 1 draf batch penggajian**; **dilarang memverifikasi (`Verify`) atau mencairkan (`Disburse`)** payroll. |
| **Kasir POS** | `pos.japra.com/pos/register`<br>(`08-Cashier-POS-Sidebar.html` via [PRD 20](./20-spesifikasi-halaman-kasir-pos.md), Top Bar/Drawer lokal) | `tenant_slug + Staff ID` ($\ge 8$ kar) / **PIN POS 6 digit**; *Lock Screen* **15 mnt**. | Transaksi kasir tunai/QRIS (*online & offline 72 jam*), *Close Register*; **terkunci pada 1 cabang**, tanpa akses antarmuka back-office ERP. |
| **Staf Manajemen Proyek** | `app.japra.com/dashboard`<br>(`09-Project-Management-Sidebar.html` via [PRD 24](./24-spesifikasi-halaman-staf-proyek.md)) | Email aktif + Password ($\ge 8$ kar); *idle* **120 mnt**. | Kelola add-on `Projects & Timesheets` pada cabang Jasa/Agensi dan ajukan draf penagihan proyek **untuk diverifikasi Akuntan (`Verify AR`)**. |

> **Catatan SSO Perusahaan**: Paket *Enterprise* dan *Custom* mendukung SAML 2.0 / OIDC untuk peran back-office ber-email dengan prinsip **Zero JIT** (pengguna wajib didaftarkan terlebih dahulu pada satu cabang).

---

### Pengecualian Perangkapan Peran Cabang

#### A. Mode Uji Coba (*Trial Sandbox Role Preview*)
* Pada masa evaluasi 14 hari (1 unit, 1 cabang), Tenant Admin dapat menguji seluruh 8 peran cabang operasional tanpa perlu mengundang anggota tim baru.
* Bilah atas antarmuka menyediakan pemilih peran *Trial Sandbox Role Preview*. Jika memilih peran Kasir POS, sistem menerbitkan terminal kasir virtual (`SANDBOX-POS-01`) tanpa mengurangi kuota fisik perangkat.
* Seluruh transaksi uji coba tercatat di log audit dengan penanda `[Role] by [Admin] (Trial Sandbox)`.
* Saat tenant mengaktifkan paket berbayar, sistem otomatis menutup shift terbuka pada terminal virtual dan menetapkan status terminal menjadi `DECOMMISSIONED`. 
* Transaksi uji coba yang belum selesai tunduk pada masa tenggang penyelesaian 7 hari dengan batas nominal maksimal $\le$ Batas Manajer paket Basic (Rp 10.000.000). Transaksi yang melewati batas tersebut otomatis dibatalkan sistem (`EXPIRED_SANDBOX_DRAFT`).

#### B. Profil SoD Ringan pada Paket Berbayar
* Tenant Admin diizinkan merangkap sebagai **Manajer Cabang** pada **maksimal satu cabang** yang ditetapkan secara eksplisit.
* Saat melihat cabang rangkapannya, antarmuka menampilkan lencana biru *"Acting as Branch Manager: [Cabang]"* dan membuka tombol persetujuan Manajer Cabang.
* Saat beralih ke cabang lain atau melihat mode agregat (*All business units*), antarmuka kembali terkunci dalam mode pengawasan pasif (`View`).

---

### Matriks Otorisasi Tunggal & Penanda Audit

Pada Profil Ringan, transaksi cabang tanpa pemeriksa kedua diatur berdasarkan plafon nominal:

| Penanda Audit | Batas Nominal | Perlakuan Antarmuka (*UI*) | Dampak Audit & Notifikasi |
|---|---|---|---|
| **`Owner approved`** | Nominal $\le$ Batas Manajer | Lencana abu-abu netral pada kartu persetujuan dan riwayat transaksi. | Masuk ke rekap kepatuhan berkala tanpa pengiriman email instan ke pengawas. |
| **`Single-owner override`** | Batas Manajer $<$ Nominal $\le$ Plafon Keras (*Hard Cap*) | Lencana oranye berikon gembok. Tombol persetujuan memicu jendela konfirmasi sensitif (wajib verifikasi PIN dan alasan tertulis). | Tercatat permanen di `Activity Log` dengan tag `OVERRIDE` dan memicu **pengiriman email audit instan** ke `Secondary Oversight / Auditor Email`. |

> **Pencegahan Kebuntuan (*Deadlock*) pada Profil Ketat**:  
> Tenant Admin dilarang membuat transaksi operasional cabang pada Profil Ketat. Tombol pembuatan transaksi dinonaktifkan dengan pesan: *"Tenant Admin cannot create branch transactions in Strict SoD profile. Assign branch operational staff or a Branch Manager to initiate transactions."*

---

### Kredensial Keamanan & Pengawasan Independen

#### 1. PIN Online Tenant Admin & Masa Pendinginan 24 Jam
* Tenant Admin menetapkan PIN numerik minimal 6 digit saat pendaftaran. Sistem mengunci PIN setelah 5 kali percobaan salah berturut-turut.
* Pengaturan ulang PIN mewajibkan verifikasi tautan email dan masukan kata sandi akun, disertai notifikasi instan ke seluruh admin aktif.
* Pasca-reset PIN, sistem menerapkan **masa pendinginan (*High-Risk Cooling Period*) selama 24 jam** yang memblokir 5 tindakan berisiko tinggi:
  1. Pelonggaran aturan persetujuan atau kenaikan plafon keras (*Hard Cap*).
  2. Persetujuan pembukaan kembali periode buku (*Period Reopen*).
  3. Penonaktifan paksa perangkat POS hilang (*Force Decommission*) dan pembersihan batch karantina (*Purge*).
  4. Penurunan profil kepatuhan SoD (Ketat ke Ringan pada badan usaha CV).
  5. Perubahan atau penggantian alamat pengawas independen (`Auditor Email`) yang telah terverifikasi.

#### 2. Email Pengawas Independen (*Secondary Oversight / Auditor Email*)
Alamat email pengawas kedua (misalnya komisaris, mitra usaha, atau akuntan eksternal) diverifikasi wajib sebelum aktif dan ditegakkan menurut profil SoD:

* **Profil Ringan**: Wajib terverifikasi sebelum sakelar *Single-owner override* maupun finalisasi mandiri *Owner Self-Payroll* diaktifkan (diblokir dengan `SINGLE_OWNER_OVERRIDE_AUDITOR_MISSING` atau `AUDITOR_EMAIL_REQUIRED` jika belum aktif). Berfungsi menerima notifikasi instan atas setiap aksi override dan payroll pemilik.
* **Profil Ketat (Akun Admin Tunggal)**: Wajib terdaftar dan berstatus `VERIFIED` sejak **H+0** untuk mengeksekusi **5 aksi berisiko tinggi** (pelonggaran *Approval Rules/Hard Cap*, *Period Reopen*, *Force Decommission & Purge*, penurunan profil CV→Ringan, serta *Owner Payroll* — diblokir dengan `AUDITOR_EMAIL_REQUIRED` / `AUDITOR_EMAIL_UNVERIFIED`), dan selambatnya **7 hari kalender** pasca-aktivasi paket berbayar untuk persetujuan operasional reguler di atas Batas Manajer (jika terlewat, seluruh persetujuan $>$ Batas Manajer dibekukan dengan `rule_code: AUDITOR_EMAIL_REQUIRED`). Untuk pengesahan *Owner Payroll* oleh Solo-Admin, sistem mewajibkan konfirmasi satu-klik bertanda tangan dari `Auditor Email` sebelum pencairan dana dapat dieksekusi (`AWAITING_AUDITOR_SIGN_OFF` → `APPROVED_FOR_DISBURSEMENT`).
* **Profil Ketat (Multi-Admin / Co-Admin)**: Akun admin pendamping otomatis bertindak sebagai pengawas internal; pendaftaran email auditor eksternal bersifat opsional.
* **Proteksi Rotasi `Auditor Email`**: Mengganti alamat `Auditor Email` terverifikasi mewajibkan 2FA aktif, PIN 6 digit TA, berada di luar masa tenang 24 jam, serta konfirmasi tautan pencabutan dari auditor lama (atau masa tunda keamanan 72 jam disertai peringatan prioritas ke alamat lama).

---

### Tata Kelola Staf Lapangan & Mutasi Cabang

#### Autentikasi Staf Lapangan Non-Email & Unik Email Global
Sistem memberlakukan keunikan alamat email secara **global di seluruh platform** (`1 Email = 1 Tenant` bagi akun aktif, dijamin melalui indeks parsial unik `LOWER(email) WHERE email IS NOT NULL`). Kasir POS dan Staf Gudang tanpa email pribadi tetap dapat masuk menggunakan kombinasi **`tenant_slug` + `username / Staff ID`** serta kata sandi/PIN. Seluruh peran penyetuju (Manajer, Akuntan, HR, dan Admin) wajib memiliki alamat email kerja unik yang terverifikasi untuk pengiriman notifikasi eskalasi SLA.

#### Aturan Satu Akun Satu Cabang & Mutasi
Satu akun staf hanya terikat pada satu cabang aktif pada satu waktu:
* **Pemeriksaan Prasyarat (*Pre-check Guard*)**: Server menolak mutasi cabang, penonaktifan pengguna, atau pencabutan peran jika staf masih memiliki sesi laci kasir terbuka atau menjalankan shift pengganti (*Cover Shift*). Manajer Cabang atau Tenant Admin harus menjalankan **`Force Close Shift`** terlebih dahulu.
* **Peralihan Tugas Otomatis**: Saat staf dimutasi atau dinonaktifkan, seluruh draf dokumen miliknya otomatis dialihkan ke Manajer Cabang lama (atau ke Tenant Admin jika tidak ada manajer lain). Dokumen tersebut tetap terikat secara permanen pada cabang asalnya.
* **Sesi Opname Berjalan**: Jika staf gudang yang dimutasi sedang menjalankan sesi *Stock Opname* aktif, sesi dialihkan ke staf gudang lain tanpa menghapus baris hitungan fisik yang telah mengantongi stempel waktu `counted_at`.
