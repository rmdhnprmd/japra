> **Bagian dari**: [PRD UI/UX – ERP/POS SaaS Multi-Cabang](./00-index-dan-changelog.md)  
> **Navigasi**: ← [15-spesifikasi-konsol-super-admin-platform.md](./15-spesifikasi-konsol-super-admin-platform.md) | [📋 Indeks Utama PRD](./00-index-dan-changelog.md) | → [17-spesifikasi-halaman-branch-manager.md](./17-spesifikasi-halaman-branch-manager.md)

# Bab 17 (Modul 16): Spesifikasi Halaman & Konsol Workspace Admin Tenant (`app.japra.com`)

Dokumen ini menetapkan seluruh spesifikasi antarmuka, arsitektur sesi, tata kelola keamanan, varian sidebar lintas paket, layar operasional pengawasan, serta menu eksklusif **`Workspace`** dan **`System`** milik **Admin Tenant (*Tenant Admin* / TA)** pada portal **`app.japra.com`**.

---

## 1. Ruang Lingkup & Arsitektur Sesi Admin Tenant

Admin Tenant mengelola tata kelola lintas unit bisnis dan lintas cabang pada portal `app.japra.com`.

### 1.1 Isolasi Domain, Cookie, & Jalur Basis Data

1. **Portal & Cookie Sesi Host-Only**:
   * Berjalan pada `Route Group (erp)` untuk domain **`app.japra.com`**.
   * Menggunakan cookie sesi **`japra_erp_session`** (`HttpOnly`, `Secure`, `SameSite=Lax`, `session.domain => null`). Middleware `ResolveHostSessionCookie` menetapkan cookie ini per *request* di Laravel Octane.
   * Pertukaran sesi lintas-origin diamankan via *One-Time Auth Handoff Ticket* (`handoff_code`, TTL 60 detik di Redis, `Referrer-Policy: no-referrer`, sanitasi via `window.history.replaceState`).
2. **Isolasi Multi-Tenant Lapis Ganda (`FORCE ROW LEVEL SECURITY`)**:
   Middleware mengeksekusi urutan: `ResolveHostSessionCookie -> StartSession -> Authenticate -> TenantScope -> SubstituteBindings`.
   * **`pgsql_read` (Read-Replica, `SET LOCAL TRANSACTION READ ONLY`)**: Untuk pembacaan analitik, data master, dan laporan umum.
   * **`pgsql_write` (Primary DB, Nol Lag)**: Wajib untuk rute beranotasi `#[RequiresPrimaryRead]` (seluruh layar **`Approvals`**, mesin **SoD**, lencana antrean **`Dashboard`**, penguncian stok/kas) serta seluruh request mutasi data (`POST`/`PUT`/`PATCH`/`DELETE`). Sistem mengeksekusi `COMMIT` hanya bila respons HTTP $< 400$ tanpa exception (selebihnya wajib `ROLLBACK`).
   * **Konsistensi Tulis-ke-Baca**: Sistem menetapkan penanda `$hasWrittenInCurrentRequest` intra-request dan kunci Redis `rw_stickiness:{tenant_id}:{user_id}` (TTL 3–5 detik) antar-request.
   * **`pgsql_audit` (`app_audit_writer`)**: Menjamin pencatatan audit pemblokiran keamanan (`SUPPORT_SESSION_READ_ONLY`, HTTP `403`/`422`) tetap tersimpan permanen meski transaksi utama di-`ROLLBACK`.
   * **Streaming Ekspor Skala Besar (`#[StreamedRoute]`)**: Ekspor audit pada `Workspace > Activity Log` menggunakan *keyset pagination* 1.000 baris per transaksi singkat di `pgsql_read`.
3. **Objek Konteks Sesi (`WorkspaceContext`)**:
   Sesi memuat objek konteks dari `GET /api/auth/me`, mencakup: peran, status delegasi, kuota, zona waktu, versi konteks (`context_version`), dan status sesi bantuan aktif.

---

### 1.2 Konvensi 5 Status Akses Workspace

| Status Akses | Pemicu & Definisi | Karakteristik Antarmuka Admin Tenant |
| :--- | :--- | :--- |
| **`View` (Pengawasan)** | Mode standar TA atas operasional cabang. | Header grup `OPERATIONS` dan `ADD-ON MODULES` menampilkan lencana `View Only`. Tombol buat/ubah transaksi dinonaktifkan. Eksekusi dipusatkan di `Approvals`, `Workspace`, dan `System`. |
| **`Suspended (Read-only)`** | Masa Trial habis (30 hari) atau pasca Grace Period (60 hari). | Kartu oranye di sidebar: *"Subscription suspended. View and export only."* Seluruh menu dapat dibuka untuk melihat data dan ekspor. Tombol `Approve` dinonaktifkan (`SUBSCRIPTION_READ_ONLY_TA`). Tombol `+ Add` terkunci. |
| **`Hard Suspended`** | Masa penangguhan habis tanpa pembayaran. | Kartu merah tua di sidebar. Login seluruh staf cabang diblokir total. Sistem mengunci TA ke **4 rute pemulihan darurat** (§7.1). |
| **`Locked Module`** | Add-on non-POS pada paket Basic. | Menu add-on menampilkan ikon gembok dengan lencana abu-abu **`Upgrade`**. Data historis tetap dapat diekspor di `Settings > Data & Export`. |
| **`Archived Branch/Unit`**| Cabang/unit dinonaktifkan sengaja oleh TA. | Tidak dihitung dalam kuota paket dan tidak ditagih. Staf cabang kehilangan akses login. Data historis diakses via `Settings > Data & Export`. |

---

### 1.3 Larangan Pembuatan Transaksi Cabang (`STRICT_TA_CREATE_BLOCKED`)

Pada **Profil SoD Ketat** (wajib untuk PT, default CV), Admin Tenant dilarang membuat transaksi cabang secara mandiri guna mencegah kebuntuan persetujuan (*self-approval deadlock*):
* **Perilaku Antarmuka**: Tombol pembuatan transaksi cabang dinonaktifkan dengan pesan: *"Tenant Admin cannot create branch transactions in Strict SoD profile. Assign branch operational staff or a Branch Manager to initiate transactions."*
* **Respon Server**: Menolak request dengan HTTP 403 (`rule_code: STRICT_TA_CREATE_BLOCKED`).
* **Dua Pengecualian Sah**:
  1. Mode **Trial Sandbox Role Preview** (`is_sandbox = true`) selama masa Trial 14 hari.
  2. Mode **Acting as Branch Manager** pada paket berbayar Profil Ringan (maksimal 1 cabang).

---

## 2. Keamanan Kredensial & Delegasi Wewenang

### 2.1 Autentikasi, 2FA/MFA, & PIN Online TA (6 Digit)

1. **Penegakan 2FA/MFA Bertahap**:
   * Bersifat anjuran (*soft-nudge*) selama masa Trial 14 hari.
   * **Wajib Mutlak (*Hard-Enforced*)**: 2FA/MFA (TOTP atau Passkey + 10 kode pemulihan) wajib aktif sebelum atau tepat saat mengeksekusi **7 aksi sensitif**:
     1. Aktivasi paket berbayar (*Basic, Business, Enterprise, Custom*).
     2. Persetujuan mandiri (*Single-owner override*).
     3. Pelonggaran aturan persetujuan atau batas nominal (*Hard cap / Approval Rules*).
     4. Persetujuan pembukaan periode akuntansi (*Reopen Closed Period*).
     5. Eksekusi penonaktifan perangkat POS (`Force Decommission`) dan pembersihan karantina (`Write-off & Purge`).
     6. Penurunan profil SoD CV (`Ketat → Ringan`).
     7. Perubahan atau penggantian alamat pengawas independen (`Auditor Email`) yang telah terverifikasi.
     Pelanggaran memicu error HTTP 403 (`SecurityErrorCode: MFA_SETUP_REQUIRED`). Batas sesi menganggur (*idle timeout*) portal Tenant Admin dan Co-Admin ditetapkan **15 menit**.
2. **PIN Online 6 Digit & *24-Hour Cooling Period***:
   * Mengamankan otorisasi aksi berisiko tinggi secara terpisah dari kata sandi akun web.
   * PIN terkunci otomatis setelah **5 kali percobaan gagal berturut-turut**. Prosedur reset mewajibkan verifikasi email, kata sandi akun, dan notifikasi instan ke Auditor Email.
   * **Masa Tenang 24 Jam**: Selama 24 jam pasca-reset PIN (`PIN_RESET_COOLING_PERIOD_ACTIVE`), sistem memblokir 5 aksi: pelonggaran batas approval, persetujuan Reopen Closed Period, eksekusi Force Decommission & Purge, penurunan profil SoD CV, serta perubahan alamat `Auditor Email` terverifikasi. Transaksi operasional reguler tetap berjalan normal.

---

### 2.2 Alamat Pengawas (*Auditor Email*) & Co-Admin

Alamat `Auditor Email` wajib berbeda dari email utama Tenant Admin dan berstatus terverifikasi (`VERIFIED`):
* **Profil Ringan (UMKM)**: Wajib terverifikasi sebelum mengaktifkan toggle *Single-owner override* maupun mengeksekusi *Owner Self-Payroll* Solo-Admin. Tanpa email auditor aktif, aksi masing-masing diblokir (`SINGLE_OWNER_OVERRIDE_AUDITOR_MISSING` atau `AUDITOR_EMAIL_REQUIRED`).
* **Profil Ketat (PT/CV) Solo-Admin**: Wajib aktif dan berstatus `VERIFIED` sejak **H+0** untuk mengeksekusi **5 aksi berisiko tinggi** (pelonggaran *Approval Rules/Hard Cap*, *Period Reopen*, *Force Decommission & Purge*, penurunan profil CV→Ringan, serta *TA Self-Payroll* — diblokir dengan `AUDITOR_EMAIL_REQUIRED` / `AUDITOR_EMAIL_UNVERIFIED`), serta selambatnya **H+7 kalender pasca-aktivasi paket berbayar** untuk persetujuan operasional reguler di atas Batas Manajer. Lewat dari H+7, sistem menampilkan spanduk pemblokiran di Dashboard dan mengunci persetujuan di atas Batas Manajer (`AUDITOR_EMAIL_REQUIRED`).
* **Profil Ketat dengan $\ge 2$ Co-Admin**: Kehadiran Co-Admin pendamping mengecualikan batas H+7. Seluruh Co-Admin menerima salinan email peringatan keamanan prioritas tinggi.
* **Proteksi Rotasi `Auditor Email`**: Mengganti alamat terverifikasi mewajibkan 2FA aktif, PIN 6 digit TA, berada di luar masa tenang 24 jam, dan konfirmasi tautan pencabutan dari email lama (atau menunggu tunda keamanan 72 jam disertai peringatan prioritas ke alamat lama).

---

### 2.3 Tata Kelola Deputy Approver Sementara

Tenant Admin dapat menunjuk staf tepercaya (misal: Manajer Cabang senior) sebagai Deputy sementara di `Workspace > Members`:
* **Parameter Wajib**: Mengisi tanggal mulai (`Start Date`) dan tanggal selesai (`End Date`). Sistem mengaktifkan dan mencabut wewenang secara otomatis sesuai jadwal.
* **Isolasi Privasi & Pembatasan Akses**:
  * Deputy hanya mengakses submenu `Approvals > Needs my decision` dan `History`. Menu `Workspace` dan `Settings` disembunyikan total.
  * Submenu `Payroll final` terkunci secara default. Jika dibuka eksplisit oleh TA, Deputy tetap **diblokir mutlak** dari melihat gajinya sendiri, sub-batch *Executive Payroll*, dan sub-batch *Owner Payroll*.
  * Eksekusi pencairan kas/bank nyata (*Executive Emergency Settlement* dan Langkah 4 Payroll) **terkunci otomatis** bagi Deputy, kecuali TA mengaktifkan izin opt-in khusus: *"Grant Bank Settlement & Payroll Disbursement Authority"*.
* **Penjaga Konflik Kepentingan**:
  * Deputy dilarang memutuskan transaksi buatannya sendiri.
  * **Manager Limit Bypass Guard**: Transaksi yang dieskalasikan karena melampaui Batas Manajer dari cabang asal Deputy tetap wajib diputuskan oleh Tenant Admin.

---

### 2.4 Mode Uji Coba Trial Sandbox & Terminal `SANDBOX-POS-01`

Selama masa Trial 14 hari:
* Dropdown *"Trial Sandbox Role Preview"* di Top Bar memungkinkan Tenant Admin berpindah sudut pandang ke peran cabang aktif.
* Memilih peran *Kasir POS* otomatis mem-provision terminal virtual **`SANDBOX-POS-01` (`is_sandbox = true`)** tanpa memotong kuota tablet fisik.
* Saat aktivasi paket berbayar, sistem menutup seluruh shift virtual yang terbuka dan mengubah status terminal simulasi menjadi **`DECOMMISSIONED`**. Transaksi draf sandbox yang belum diselesaikan wajib ditutup dalam 7 hari kalender atau dibatalkan otomatis (`EXPIRED_SANDBOX_DRAFT`).

---

### 2.5 Tata Kelola Sesi Bantuan (*Support Session*)

* Staf platform dilarang masuk tanpa izin. Permintaan bantuan memicu spanduk persetujuan prioritas `#0` di antarmuka Tenant Admin.
* Sesi bantuan berjalan maksimal **60 menit** (dilengkapi hitung mundur dan tombol *"End support session"*).
* Koneksi basis data terkunci dalam mode baca-saja (`SET LOCAL TRANSACTION READ ONLY`). Seluruh aksi persetujuan, payroll, dan modifikasi paket langganan diblokir total (`SUPPORT_SESSION_READ_ONLY`).

---

## 3. Tata Letak Shell & Matriks 13 Varian Sidebar

### 3.1 Pemilih Konteks & Zona Waktu

* **Dropdown Konteks**: Menampilkan pilihan **`All business units`** (menampilkan gabungan modul aktif) atau filter cabang spesifik **`Viewing: [Unit] > [Branch]`**. Pada Profil Ringan, jika TA merangkap manajer cabang terpilih, label berubah menjadi **`Acting as Branch Manager: [Branch]`**.
* **Zona Waktu Ganda**: Transaksi operasional cabang menampilkan zona waktu lokal (`branches.timezone`). Perhitungan batas SLA Tenant Admin dan Deputy mengacu pada zona waktu kantor pusat (`tenants.default_timezone`).

---

### 3.2 Matriks 13 Varian Visual Sidebar (Sinkronisasi Aset Desain)

Sesuai master desain [`new_japra.pen`](../../assets/new_japra.pen) (spesifikasi kanonik `01-Tenant-Admin-Sidebar.html`), antarmuka Admin Tenant mendukung 13 varian visual:

| No | Nama Varian / Status | Deskripsi Visual & Menu Utama |
|:---:|:---|:---|
| 1 | **`Variant 1: TRIAL`** | Konteks selector tersembunyi. Kartu kuning *"Trial: 14 days left"*. Enam add-on aktif tanpa gembok. Menu `Integrations` dan `Security & SSO` berlabel **`Enterprise Preview`**. |
| 2 | **`Variant 2: BASIC`** | Selector cabang aktif. Lima add-on non-POS menampilkan ikon gembok + lencana **`Upgrade`**. Menu SoD Matrix, Audit Export, dan SSO disembunyikan. |
| 3 | **`Variant 3: BUSINESS` (Single Branch)** | Filter cabang tunggal. Seluruh modul aktif cabang tampil tanpa lencana Upgrade. Kuota cabang berformat `X/9`. |
| 4 | **`Variant 3: BUSINESS` (All Units)** | Konteks `All business units` menampilkan gabungan (*union*) seluruh modul aktif lintas unit. |
| 5 | **`Variant 4: ENTERPRISE`** | Header paket Enterprise (`Contract`). Membuka menu `Integrations & API`, `Security & SSO`, dan `Priority Support 24/7`. |
| 6 | **`Variant 5: CUSTOM`** | Header Custom Bespoke. Mendukung modul industri khusus, streaming SIEM/Kafka, dan dedicated TAM. |
| 7 | **`State: GRACE PERIOD`** | Kartu kuning: *"Payment overdue. [X] days left."* Operasional dan approval tetap berjalan penuh. |
| 8 | **`State: READ-ONLY`** | Kartu oranye: *"Subscription suspended. View and export only."* Tombol Approve dinonaktifkan. Tombol tambah terkunci (`+ Locked`). |
| 9 | **`State: HARD SUSPENDED`** | Kartu merah tua. Operasional terkunci pasif. Membatasi navigasi hanya pada 4 rute pemulihan darurat. |
| 10 | **`Variant 3-C: Rail (64px)`** | Bilah navigasi terlipat ramping berbasis ikon dengan flyout popover saat kursor diarahkan. |
| 11 | **`Variant 3-M: Mobile Drawer (320px)`** | Lembar navigasi responsif dengan latar scrim gelap untuk perangkat tablet dan seluler. |
| 12 | **`State: ACTING AS BRANCH MANAGER`** | Mode khusus Profil Ringan di mana TA mengelola cabang langsung; tombol operasional cabang terbuka aktif. |
| 13 | **`State: POST-TRIAL HARD SUSPENDED`** | Akun Trial pasca-masa tenggang 30 hari; hanya 4 rute pemulihan darurat yang aktif. |

---

## 4. Spesifikasi Layar Operasional & Pengawasan

### 4.1 Modul Persetujuan (`/approvals/*`)

1. **Antrean Eskalasi Keputusan (`/approvals/needs-my-decision`)**:
   * Membaca langsung dari PostgreSQL Primary (`#[RequiresPrimaryRead]`) dengan nol replication lag.
   * Menampilkan antrean dari **seluruh cabang secara default** (mengabaikan filter cabang sidebar agar tidak ada item terlewat).
   * Menampilkan kolom unit/cabang, pembuat, nominal, alasan eskalasi, **umur kumulatif dokumen**, dan sisa waktu SLA.
2. **Kriteria Persetujuan Massal (*Bulk Approve*)**:
   Hanya berlaku untuk transaksi berisiko rendah yang memenuhi 5 syarat:
   1. Nominal transaksi $\le 10\%$ dari Batas Manajer cabang terkait.
   2. Bukan item penggajian (*Payroll final*).
   3. Bukan pengajuan pembukaan periode buku (*Period Reopen*).
   4. Bebas dari penanda anomali (*Anomaly Flag* / PIN dicabut).
   5. Tidak membutuhkan otorisasi *Single-owner override*.
3. **Sub-Form Pencairan Kas/Bank di Panel Samping (*Side Drawer*)**:
   Setiap eksekusi pembayaran AP, verifikasi AR, atau settlement marketplace oleh TA menampilkan sub-form wajib: (1) Akun Kas/Bank Cabang, (2) Tanggal Bayar, (3) Nomor Referensi Transfer, dan (4) Bukti Transfer. Aksi ini memposting jurnal otomatis ke cabang terkait (*Executive Emergency Settlement*).
4. **Submenu Persetujuan Akhir Gaji (`/approvals/payroll-final`)**:
   * Menampilkan batch penggajian staf reguler untuk persetujuan akhir (*Step 3*).
   * **Sub-batch Gaji Pimpinan (*Executive / Officer Payroll*)**: Khusus memuat gaji HR, Akuntan, Manajer Cabang, dan Deputy. Tahapan persetujuan dan pencairan dana (*Step 3 & Step 4*) **selalu dieksekusi oleh TA/Co-Admin** di dalam panel ini.
   * **Sub-batch Gaji Pemilik (*Owner / Tenant Admin Payroll*)**: Wajib dialihkan ke Co-Admin kedua; **Deputy Approver dilarang mutlak mengakses, menyetujui, maupun mencairkan sub-batch ini**. Jika entitas hanya memiliki Solo-Admin pada Profil Ketat, pengajuan masuk status **`AWAITING_AUDITOR_SIGN_OFF`** (atau ditolak `AUDITOR_EMAIL_REQUIRED` jika Auditor Email belum `VERIFIED`) dan mengirim tantangan kriptografis 256-bit sekali pakai (`24 jam`) ke Auditor Email. Pencairan (`Mark as Paid` maupun `Xendit Disburse`) terkunci dengan `AUDITOR_SIGN_OFF_REQUIRED` hingga auditor mengesahkan ke status **`APPROVED_FOR_DISBURSEMENT`** (`secondary_oversight_token` valid).
   * Menegakkan potongan selisih kas otomatis dengan batas maksimal $\le 50\%$ upah bruto bulanan sesuai **PP No. 36 Tahun 2021 Pasal 65**.

---

### 4.2 Dashboard Eksekutif (`/dashboard/*`)

Seluruh widget memenuhi target kinerja $p95 \le 2,0\text{ detik warm load}$ dan $p95 \le 3,5\text{ detik cold load}$:
* **Tab Overview**:
  1. *Total Penjualan Lintas Cabang*: Akumulasi penjualan bruto dan netto pajak dari seluruh cabang aktif (refresh tiap 15 menit).
  2. *Antrean Eskalasi*: Lencana merah real-time dari PostgreSQL Primary.
  3. *Kas & Bank Cabang*: Ringkasan saldo kas dan rekening bank aktif per cabang.
  4. *Peringatan SoD Aktif*: Pemantauan multi-peran berisiko dan log override.
  5. *Cabang Lewat SLA*: Indikator cabang dengan dokumen overdue.
* **Tab Analytics**: Grafik tren penjualan lintas cabang 30/90 hari, tabel 10 cabang teratas berdasarkan pendapatan, rasio margin kotor per unit bisnis, dan matriks kepatuhan SLA persetujuan cabang (*read-only*).

---

## 5. Layar Eksklusif Workspace Admin Tenant

### 5.1 Unit Bisnis & Cabang (`/workspace/units-branches`)

1. **Pengarsipan Cabang & Unit**: Dapat dijalankan pada status normal maupun *Hard Suspended* (lencana kuning *Archiving only*). Cabang terarsip otomatis berhenti ditagih. Pengarsipan diblokir jika shift kasir masih terbuka atau transfer barang masih berjalan.
2. **Tab Perangkat POS Cabang (`?tab=pos-devices`)**:
   * **Rotasi Kunci Darurat (*Rotate EOEK*)**: Menerbitkan kunci darurat 16 karakter baru yang hanya ditampilkan sekali (*one-time reveal*) dan menaikkan versi `eoek_version`.
   * **Impor Cadangan Offline Darurat (`/api/pos/import-backup`)**: Mengunggah berkas `.japra-pos-backup` terenkripsi ke karantina server (tetap aktif pada status *Hard Suspended*).
   * **Tutup Shift Paksa (*Force Close Shift*)**: Menutup shift kasir yang tertinggal terbuka pada perangkat sehat (`FORCE_CLOSED`). Mewajibkan input fisik kas dan alokasi selisih kas (beban operasional atau klaim piutang karyawan).
   * **Decommission Paksa Perangkat Hilang (*Force Decommission*)**: Mencabut token perangkat secara permanen, menutup shift, menerbitkan opname darurat persediaan, dan memindahkan transaksi ke batch karantina.

---

### 5.2 Tata Kelola Kontrol & SoD (`/workspace/controls/*`)

1. **Submenu Overview**:
   * Memantau transaksi anomali offline, penggunaan PIN manajer yang telah dicabut, dan transaksi penjualan kasir di sela waktu Stock Opname.
   * **Pusat Penguncian Periode Akuntansi (*Lock Period*)**: Memvalidasi seluruh terminal fisik cabang telah menutup shift dan menyelesaikan sinkronisasi sebelum periode buku dikunci.
   * **Siklus Pembukaan Kembali Periode (*Reopen Closed Period*)**:
     * Reopen ke-1 dan ke-2: Membuka jendela koreksi 48 jam dengan verifikasi PIN Online 6 digit TA dan notifikasi instan ke Auditor Email.
     * Reopen ke-3 dan seterusnya: Wajib memperoleh persetujuan investigasi kepatuhan (**Platform Compliance Clearance**) dari tim Platform Support dengan SLA 2 hari kerja. Penolakan kepatuhan bersifat veto mutlak (`REOPEN_REJECTED_BY_COMPLIANCE`).
2. **Submenu Aturan Persetujuan (*Approval Rules*)**:
   * Mengatur batas nominal Manajer Cabang dan Hard Cap per jenis transaksi.
   * Melonggarkan batas kontrol mewajibkan PIN online TA, verifikasi 2FA, dan notifikasi ke Auditor Email. Memperketat batas kontrol langsung diproses tanpa jeda.

---

### 5.3 Penagihan & Langganan (`/workspace/billing`)

1. **Konsolidasi 1 Faktur per Tenant**: Perhitungan tagihan berbasis jumlah cabang aktif ditambah kuota add-on. Cabang terarsip dan perangkat dinonaktifkan tidak ditagih.
2. **Modal Dampak Upgrade / Downgrade (5 Poin Kunci)**:
   Sebelum perubahan paket dikonfirmasi, antarmuka merangkum: (1) modul yang beralih menjadi terkunci, (2) penyederhanaan batas persetujuan menjadi 1 batas manajer, (3) unit/cabang/perangkat yang wajib diarsipkan, (4) penyesuaian peran staf ke peran bawaan, dan (5) mitigasi lockout SSO dengan penerbitan kata sandi lokal.
3. **Kebijakan Penghapusan Data Bertingkat (*Tiered Purge*)**:
   * Akun Trial: Hari ke-30 pasca Hard Suspended $\rightarrow$ Penghapusan permanen 100% (total 74 hari).
   * Akun Berbayar: Grace Period 7 hari $\rightarrow$ Read-Only 60 hari $\rightarrow$ Hard Suspended $\rightarrow$ Hari ke-90 Hard Suspended $\rightarrow$ Pembuatan arsip terenkripsi final ke Cold Storage (Glacier, retensi 10 tahun UU KUP) sebelum basis data operasional dibersihkan.

---

## 6. Layar Pengaturan Sistem (`/settings/*`)

1. **`Company`**: Identitas legal badan hukum, NPWP, zona waktu kantor pusat, kalender kerja tenant, dan pendaftaran email auditor pengawas.
2. **`Modules`**: Pengaturan batas waktu maksimal penjualan POS offline per cabang (standar dan batas keras maksimal: **72 jam**).
3. **`Tax & Currency`**: Format mata uang IDR, pembulatan desimal, status PKP, dan master tarif pajak PPN/PB1.
4. **`Data & Export`**: Selalu aktif di seluruh status langganan. Mendukung ekspor data dan pemenuhan hak privasi UU PDP (*Right to Erasure*) melalui pseudonimisasi HMAC-SHA256 tanpa merusak pembukuan fiskal 10 tahun.
5. **`Account Security`**: Registrasi 2FA/Passkey, pengelolaan PIN online 6 digit TA, persetujuan sesi bantuan teknis (*Support Session*), dan alur **Transfer Ownership** (pengalihan kepemilikan Tenant Admin utama ke Co-Admin terverifikasi menggunakan 2FA + PIN 6 digit TA + notifikasi Auditor Email; bagi Solo-Admin yang berhalangan permanen, pengalihan diproses melalui verifikasi 4 dokumen legalitas pada `Recovery Queue` platform).
6. **`Security & SSO`**: Konfigurasi SAML 2.0 / OIDC (khusus Enterprise dan Custom) dengan penegakan keras *Zero JIT Auto-Provisioning*.
7. **`Priority Support 24/7`**: Akses bantuan langsung dengan SLA respons $\le 1\text{ jam}$ (Enterprise) atau dedicated TAM $\le 15\text{ menit}$ (Custom).

---

## 7. Matriks Whitelist Hard Suspended & Kontrak API

### 7.1 Empat Rute Pemulihan Darurat (*Hard Suspended Whitelist*)

Saat tenant berstatus `Hard Suspended`, seluruh peran cabang diblokir dari login. Navigasi Admin Tenant dibatasi hanya pada 4 rute pemulihan:
1. **`/workspace/billing`**: Memilih paket dan menyelesaikan pembayaran tunggakan (lencana merah *Action Req*).
2. **`/workspace/units-branches`**: Mengarsipkan cabang/unit (*Archiving only*), mengeksekusi Force Close Shift, mengimpor cadangan darurat (`.japra-pos-backup`), dan Force Decommission perangkat hilang.
3. **`/settings/data-export`**: Mengunduh cadangan data historis organisasi.
4. **`/settings/security`**: Mengatur 2FA/MFA (`/api/auth/mfa/*`) dan menyetujui sesi bantuan teknis platform (`/api/support-sessions/*`).

---

### 7.2 Ringkasan Kontrak Endpoint Inti Workspace

| Area Kerja | Endpoint Kunci | Metode | Karakteristik Akses & Basis Data |
|---|---|:---:|---|
| **Konteks & Auth** | `/api/auth/me`<br>`/api/auth/pos-handoff` | `GET`<br>`POST` | Memuat `WorkspaceContext` DDNS; menerbitkan tiket handoff ke terminal kasir POS. |
| **Keamanan & Support**| `/api/auth/mfa/*`<br>`/api/support-sessions/{id}/*` | `POST` | Dikecualikan dari blokir Hard Suspended. Mengatur 2FA dan persetujuan sesi bantuan 60 menit. |
| **Approvals & Payroll**| `/api/approvals/*` | `GET`<br>`POST` | Membaca dari Primary DB (`pgsql_write`). Eksekusi persetujuan, settlement kas/bank, dan finalisasi penggajian. |
| **Dashboard** | `/api/dashboard/summary`<br>`/api/dashboard/analytics` | `GET` | Agregasi analitik dari Read-Replica (`pgsql_read`); antrean darurat dibaca real-time dari Primary DB. |
| **Perangkat POS** | `/api/pos/devices/{id}/rotate-eoek`<br>`/api/pos/devices/{id}/force-close-shift`<br>`/api/pos/import-backup` | `POST` | Rotasi kunci darurat 16 karakter, penutupan shift paksa, dan impor berkas cadangan offline terenkripsi. |
| **Members & Peran** | `/api/workspace/members/*` | `GET`<br>`POST` | Menegakkan aturan `1 Akun = 1 Cabang`, multi-peran, penunjukan Deputy, dan pencabutan PIN manajer. |
| **Controls & Billing** | `/api/workspace/controls/*`<br>`/api/workspace/billing/*`<br>`/api/workspace/activity-logs/export` | `GET`<br>`POST` | Aturan approval, verifikasi Auditor Email, kunci periode buku, pembayaran paket, dan ekspor streaming audit log. |
