# Tenant Admin / Owner (Pemilik Workspace)

## Siapa Anda

Anda adalah pemilik dan pengelola tertinggi workspace JapraERP yang akunnya terbentuk otomatis saat mendaftar di `/signup`. Role bawaan di workspace dapat dikustom oleh Owner dengan menduplikasi role cabang di **Roles & Permissions**; panduan ini menjelaskan izin **DEFAULT** untuk **Tenant Admin**. Anda mengatur struktur unit bisnis, cabang, anggota, role, batas persetujuan, dan langganan, sekaligus menjadi penyetuju eksekutif (Tier 2) serta penyetuju final payroll lintas cabang.

---

## Cara masuk

- **Aplikasi utama:** **Web ERP** (`/login`, tab **Email Sign-In**) menggunakan **Work email** dan **Password** (minimal 10 karakter dengan huruf besar, huruf kecil, angka, dan simbol).
- **Keamanan:** wajib mengaktifkan **2FA (TOTP)** pada paket berbayar (saat Trial masih dapat ditunda sementara saat login). Anda juga memakai **Tenant Admin Online PIN** (6–8 digit) untuk otorisasi tindakan sensitif.
- **Aplikasi kasir:** bila perlu memasangkan terminal POS atau menutup shift darurat di toko, Anda dapat masuk ke **Web POS** (`/login`, tab **Email Manajer / Admin**) dengan email kerja dan password yang sama.

---

## Menu yang Anda lihat

Saat status workspace normal, sidebar Anda terbagi menjadi tiga kelompok utama (**OPERATIONS**, **ADD-ON MODULES**, dan **WORKSPACE**) ditambah pemilih cabang (*Workspace Scope*) di atas dan menu profil di kiri bawah (**Settings** → `/profile/security`, **Sign Out**). Di luar masa Trial (kecuali sedang dalam mode *Acting as Branch Manager*), bagian **OPERATIONS** dan **ADD-ON MODULES** menampilkan lencana **View Only** untuk menjaga pemisahan tugas (**SoD** — *Segregation of Duties*).

| Kelompok | Menu | Sub-menu | Untuk apa |
| :--- | :--- | :--- | :--- |
| **OPERATIONS** | **Approvals** | `Needs my decision`, `Payroll final`, `History` | Memutuskan pengajuan eskalasi Tier 2, persetujuan final penggajian, dan melihat riwayat keputusan (`/approvals`). |
| **OPERATIONS** | **Dashboard** | — | Ringkasan eksekutif lintas cabang: grafik penjualan, target bulanan cabang (**Set Monthly Sales Target**), kas & bank, piutang (**AR**) vs utang (**AP**), kesehatan persetujuan, peringatan SoD, dan kustomisasi widget (**Customize**) (`/dashboard`). |
| **OPERATIONS** | **Sales** | `Quotations`, `Sales Orders`, `Invoices`, `Receipts`, `Credit Notes`, `Customers` | Memantau penawaran, **SO** (*Sales Order*), faktur penjualan, bukti terima/DP (**Receipts**), nota kredit, dan saldo kredit pelanggan. |
| **OPERATIONS** | **Purchasing** | `Requisitions`, `RFQs & Quotes`, `Purchase Orders`, `Goods Received`, `Supplier Bills`, `AP Payments`, `Debit Notes`, `Suppliers` | Memantau **PR**, **RFQ**, **PO** (*Purchase Order*), **GRN** (hanya di unit berinventori), tagihan pemasok, pembayaran AP/DP (`AP Payments`), **Debit Note**, dan saldo kredit pemasok **`1125`**. |
| **OPERATIONS** | **Inventory** *(hanya unit berinventori)* | `Products`, `Stock Movements`, `Stock Opname`, `Stock Adjustments`, `Replenishment`, `Valuation & Aging`, `Branch Transfer`, `Batch, Expiry & Bins` | Memantau katalog produk, mutasi stok, **Stock Opname**, **Stock Adjustments**, **Replenishment**, **Valuation & Aging** (rekonsiliasi GL `1130` & aging), transfer antar-cabang (tersembunyi saat Trial atau bila syarat tidak terpenuhi), serta batch/kedaluwarsa. |
| **OPERATIONS** | **Finance** | `Accounts Payable`, `Cash & Bank`, `Journal Entries`, `Chart of Accounts`, `Accounting Periods`, `Financial Reports`, `Multi-Currency & Consolidation` | Memantau AP, kas & bank, jurnal, bagan akun (COA), periode akuntansi, laporan keuangan (termasuk **Cash Flow** & ekspor CSV/PDF), dan konsolidasi mata uang. |
| **OPERATIONS** | **HR & Payroll** | `Staff & Compensation`, `Attendance`, `Work Shifts`, `Leave Requests`, `Payroll Runs` | Memantau data staf, absensi, shift kerja, pengajuan cuti, serta melihat/mencairkan (`Disburse`) payroll yang sudah disetujui. |
| **ADD-ON MODULES** *(jika aktif di cabang; terkunci `Upgrade` di paket Basic selain POS)* | **Point of Sale** | `Closing & Z-Reports`, `Sync Resolution Center`, `Quarantined Batches` | Memantau **Z-Report** (laporan tutup shift kasir), status sinkronisasi offline, dan batch POS terkarantina (`/pos`). |
| **ADD-ON MODULES** | **Manufacturing** *(Add-on, paket Business+)* | — | Memantau resep produksi (BOM) dan *Work Order* (`/manufacturing`). |
| **ADD-ON MODULES** | **Projects & Timesheets** *(Add-on, paket Business+)* | `Projects`, `Timesheets` | Memantau proyek, milestone, dan catatan jam kerja (`/projects`). |
| **ADD-ON MODULES** | **CRM & Loyalty** *(Add-on, paket Business+)* | — | Memantau prospek pelanggan, voucher, dan poin loyalitas (`/crm`). |
| **ADD-ON MODULES** | **Asset & Maintenance** *(Add-on, paket Business+)* | — | Memantau aset tetap dan jadwal perawatan (`/assets`). |
| **ADD-ON MODULES** | **Sales Channels** *(Add-on, paket Business+)* | — | Memantau pesanan marketplace dan saluran penjualan (`/sales-channels`). |
| **WORKSPACE** | **Units & Branches** | — | Mengatur profil merek perusahaan, unit bisnis, cabang, dan kuota (`/workspace/units`). |
| **WORKSPACE** | **Members** | `Team Members`, `Deputy Approver` | Mengundang staf, mengatur role, memindahkan/menonaktifkan anggota, dan menunjuk delegasi persetujuan sementara (`/workspace/members`). |
| **WORKSPACE** | **Roles & Permissions** | — | Meninjau 10 role bawaan dan membuat *Custom Role* *(Business+)* dari role cabang (`/workspace/roles`). |
| **WORKSPACE** | **Controls & SoD** | — | Mengatur *Auditor Email*, profil SoD, *Single-Owner Override*, dan batas nominal/SLA persetujuan (`/workspace/controls`). |
| **WORKSPACE** | **Billing** | — | Melihat paket aktif, kuota cabang/unit/POS, dan pemulihan akun (`/workspace/billing`). |
| **WORKSPACE** | **Activity Log** | — | Meninjau jejak audit permanen dan mengekspor CSV *(Business+)* (`/workspace/activity-log`). |

> **Mode Darurat (`Hard Suspended`):** jika langganan berstatus **Hard Suspended**, sidebar berubah menjadi **RECOVERY ROUTES** yang berisi 4 rute saja: **Billing & Restore**, **Units & Branches**, **POS Backup & Quarantine**, dan **Account Security**.

---

## Alur kerja utama

### Memutuskan persetujuan eskalasi & Final Payroll
1. Buka **Approvals** (`/approvals`), lalu pilih tab **Needs my decision** (tab ini mengabaikan filter cabang di sidebar agar seluruh eskalasi lintas cabang tetap terlihat) atau tab **Payroll final**.
2. Klik baris pengajuan untuk membuka panel detail, periksa lampiran rincian dokumen, status **SLA** (*Service Level Agreement*), dan jejak pengaju.
3. Isi **Decision Notes** bila perlu (wajib diisi saat menolak/minta revisi; minimal 10 karakter untuk *Single-Owner Override*).
4. Jika diminta (mis. pembukaan periode akuntansi **Period Reopen**, **Single-Owner Override**, atau **Owner Payroll** pada profil *Light*), masukkan **Tenant Admin Online PIN**.
5. Klik **Approve** (atau **Approve (Single-Owner Override)**), **Request Changes**, atau **Reject**.
   - **Verifikasi Piutang (`AR_VERIFICATION`):** panel detail menampilkan sisa saldo terbuka invoice, Credit Note terkait, dan opsi konfirmasi **Allow Overpayment** jika nominal transfer melebihi sisa tagihan (kelebihan otomatis masuk ke `2115 Customer Credit Liability`).
   - **Refund Kredit Pelanggan (`CUSTOMER_REFUND`):** karena melibatkan uang keluar dari Kas/Bank, pengajuan refund pelanggan **wajib ditinjau satu per satu** (dikecualikan dari *Bulk Approve*). Jika Anda menunjuk **Deputy Approver**, Deputy hanya bisa memutus `CUSTOMER_REFUND` bila dicentang izin khusus **Bank Settlement**.
6. Untuk pengajuan berisiko rendah (≤ 10% *Manager Limit* dan memenuhi syarat bulk), Anda dapat mencentang beberapa baris di tabel lalu klik **Bulk Approve**.

### Mencairkan (Disburse) Payroll yang telah disetujui
1. Buka **HR & Payroll → Payroll Runs** (`/hr/payroll`).
2. Pilih batch penggajian yang sudah melewati tahap verifikasi **Branch Accountant** dan persetujuan final.
3. Jalankan aksi pencairan (*Disburse*) agar status batch selesai dibayarkan.

### Mengelola unit bisnis, cabang, dan identitas perusahaan
1. Buka **Workspace → Units & Branches** (`/workspace/units`).
2. Pada **Company Profile & Main Logo**, perbarui **Company Display Name** atau unggah logo, lalu klik **Save Changes**. Klik **Edit Legal Name** (dengan **Online PIN**) jika nama badan hukum berubah.
3. Gunakan form **Add Business Unit** dan **Add New Branch** untuk menambah unit atau cabang baru sesuai kuota paket Anda (termasuk memilih **Active Add-on Modules** cabang).
4. Gunakan tombol **Edit** (**Edit Branch Details**, termasuk pengaturan **Active Add-on Modules** per cabang), **POS Devices**, atau **Archive / Restore** pada daftar cabang untuk mengelola detail dan status cabang.
5. Di `/dashboard`, Anda juga dapat mengatur target penjualan bulanan tiap cabang lewat **Set Monthly Sales Target** serta menyesuaikan tata letak widget lewat **Customize** (dan shortcut sidebar di `/profile/security` tab **Navigation**).

### Mengundang anggota, memindahkan cabang, dan menunjuk Deputy Approver
1. Buka **Workspace → Members** (`/workspace/members`) dan klik **Add Member** untuk mendaftarkan staf baru (pakai **Work Email** untuk staf kantor/manajer, atau **Direct Staff ID** khusus untuk Kasir dan Staf Gudang).
2. Untuk memindahkan staf cabang yang aktif, buka menu aksi baris (`...`) → **Move**, periksa hasil pra-cek (tidak boleh ada shift POS terbuka), pilih **Destination Branch**, masukkan **Online PIN**, lalu konfirmasi. Sesi lama staf akan otomatis dicabut.
3. Untuk menonaktifkan staf, klik menu aksi baris (`...`) → **Deactivate** (diblokir jika masih ada shift terbuka atau saldo *shortage claim* yang belum lunas).
4. Untuk menunjuk pengganti persetujuan sementara saat Anda berhalangan, buka tab **Deputy Approver**, pilih staf cabang tepercaya (bukan admin lain dan bukan kasir murni), tentukan jadwal mulai–berakhir, centang izin khusus bila perlu, masukkan **Online PIN**, dan simpan.

### Mengatur Controls, SoD & batas persetujuan
1. Buka **Workspace → Controls & SoD** (`/workspace/controls`).
2. Daftarkan dan verifikasi **Independent Auditor Email** (wajib berbeda dari email Anda) agar fitur kontrol tingkat lanjut terbuka.
3. Pada tabel **Approval Rules**, ubah **Manager Limit**, **Hard Cap**, **Branch SLA**, atau **TA SLA**, lalu simpan (memperketat limit berlaku tanpa PIN dan langsung mengeskalasi antrean; melonggarkan limit membutuhkan 2FA, Auditor Email terverifikasi, dan **Online PIN**).
4. Untuk entitas `CV`/`UMKM`, kelola profil SoD atau toggle **Single-Owner Override** pada kartu **SoD Profile & Single-Owner Override**.

### Meninjau log audit & menangani perangkat POS darurat
- Buka **Workspace → Activity Log** (`/workspace/activity-log`) untuk memfilter catatan aktivitas berdasarkan jenis kejadian, kode aturan SoD, atau kata kunci. Pada paket **Trial**, **Business**, dan **Enterprise**, klik **Export CSV (Streaming)** untuk mengunduh log.
- Buka **Point of Sale → Quarantined Batches** (`/pos?tab=quarantine`) atau **Terminals** (`/pos?tab=devices`) bila perlu memprovisi terminal uji `SANDBOX-POS-01` (saat Trial), memaksa tutup shift yang tersangkut (*Force Close Shift*), atau merekonsiliasi batch offline terkarantina.

---

## Serah-terima dengan role lain

- **Sebelum Anda:**
  - **Branch Manager** mengirim/mengeskalasi pengajuan transaksi yang melampaui *Manager Limit* atau melewati batas SLA cabang.
  - **HR & Payroll** dan **Branch Accountant** menyusun dan memverifikasi batch payroll sebelum masuk ke tab **Payroll final** Anda.
  - **Branch Accountant** mengajukan permintaan pembukaan kembali periode akuntansi (*Period Reopen*), eskalasi verifikasi AR (`AR_VERIFICATION`), dan pengembalian dana kredit pelanggan (`CUSTOMER_REFUND`) untuk Anda putuskan.
- **Sesudah Anda:**
  - **Purchasing Staff**, **Sales Staff**, **Warehouse Staff**, dan **Branch Accountant** melanjutkan penerbitan dokumen, penerimaan **GRN**, pencocokan 3 arah (**3-way match** antara PO, GRN, dan tagihan pemasok), **Dispatch Return / Post Adjustment** pada **Debit Note**, **AP Payments / Apply Credit `1125`**, atau pembayaran setelah pengajuan disetujui.
  - Anda dapat berbagi tugas pengawasan dan persetujuan dengan **Co-Admin**, atau mendelegasikan persetujuan harian sementara kepada **Deputy Approver**.

---

## Kenapa saya tidak bisa…?

- **Q:** Kenapa menu di kelompok **OPERATIONS** bertanda **View Only** dan tombol buat transaksi (PO, SO, Jurnal) diblokir?
  **A:** Pada profil SoD **STRICT** di luar masa Trial, Tenant Admin sengaja dibatasi hanya melihat dan menyetujui (tidak membuat transaksi cabang langsung) untuk mencegah konflik pembuat–penyetuju. Pembuatan transaksi cabang dijalankan oleh staf cabang atau **Branch Manager**.

> [!NOTE] Perlu konfirmasi: Pada kode backend dan sidebar terdapat dukungan mode *Acting as Branch Manager* (`acting_as_bm_branch_id`) untuk profil `LIGHT`, namun belum ditemukan tombol atau menu di antarmuka web untuk mengaktifkan mode tersebut secara mandiri.

- **Q:** Kenapa saya tidak bisa menyetujui pengajuan yang saya buat sendiri (mis. saat masa Trial atau profil `LIGHT`)?
  **A:** Sistem memblokir *self-approval* secara default. Pada profil `LIGHT`, Anda tetap bisa melakukan **Approve (Single-Owner Override)** selama fitur *Single-Owner Override* aktif di `/workspace/controls`, **Auditor Email** sudah `VERIFIED`, **2FA** aktif, nilai transaksi tidak melebihi **Hard Cap**, Anda memasukkan **Online PIN**, dan menulis alasan minimal 10 karakter. Khusus **Owner Payroll**, jika terdapat Co-Admin aktif, maka **Co-Admin** yang wajib menyetujuinya.

- **Q:** Kenapa saya gagal melonggarkan **Manager Limit** / **Hard Cap** atau gagal menyetujui **Period Reopen**?
  **A:** Aksi berisiko tinggi mensyaratkan 4 hal sekaligus: **2FA (TOTP)** aktif di akun Anda, **Auditor Email** berstatus `VERIFIED`, workspace tidak sedang dalam masa **24-Hour High-Risk Cooling Period** (akibat reset Online PIN), dan **Online PIN** yang dimasukkan valid.

- **Q:** Kenapa saya tidak bisa menonaktifkan anggota atau mengarsipkan cabang?
  **A:** Sistem memblokir selama anggota/cabang tersebut masih memiliki shift POS berstatus `OPEN` (tutup atau *Force Close Shift* terlebih dahulu), atau anggota masih memiliki saldo selisih kas (*shortage claim*) yang belum diselesaikan, atau cabang merupakan satu-satunya cabang aktif tersisa.

- **Q:** Kenapa **Export CSV (Streaming)** di Activity Log dan **Duplicate to Custom Role** di Roles & Permissions terkunci?
  **A:** Kedua fitur tersebut tidak termasuk dalam paket **Basic** (tersedia pada paket **Trial**, **Business**, dan **Enterprise / Custom**).

---

## Tips & kesalahan umum

- **Jangan mereset Online PIN kecuali benar-benar lupa:** gunakan tab **Change (No Cooling)** di `/profile/security` jika masih ingat PIN lama. Fitur **Reset PIN (24h Cooling)** mengunci seluruh aksi berisiko tinggi di workspace selama 24 jam penuh.
- **Aktifkan 2FA TOTP dan verifikasi Auditor Email sejak masa Trial:** jangan menunggu hingga butuh melonggarkan limit atau membuka periode akuntansi karena prosesnya memerlukan verifikasi terlebih dahulu.
- **Simpan 10 Recovery Codes 2FA di tempat aman:** kode cadangan ini menjadi penyelamat saat ponsel autentikator hilang atau diganti.
- **Hapus sample data sebelum transaksi asli:** bila sempat mengaktifkan data contoh saat onboarding, klik **Clear Trial Sample Data** di `/dashboard` sebelum tim mulai menginput data produksi.

---

← Kembali ke [Daftar Isi](README.md) · Lihat juga [Alur Lintas Role](alur-lintas-role.md)
