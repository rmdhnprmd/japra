> **Bagian dari**: [PRD UI/UX – ERP/POS SaaS Multi-Cabang](./00-index-dan-changelog.md)  
> **Navigasi**: ← [17-spesifikasi-halaman-branch-manager.md](./17-spesifikasi-halaman-branch-manager.md) | [📋 Indeks Utama PRD](./00-index-dan-changelog.md) | [19-spesifikasi-halaman-staf-gudang.md](./19-spesifikasi-halaman-staf-gudang.md) →

# Bab 19 (Modul 18): Spesifikasi Halaman & Konsol Akuntan Cabang (*Branch Accountant*)

Dokumen ini menetapkan spesifikasi antarmuka, arsitektur navigasi berlingkup cabang tunggal (*Single-Branch Scope*), alur verifikasi pencocokan tiga arah (*3-Way Matching* AP), tata kelola piutang (*AR-Only Sales*), audit valuasi persediaan, penggajian staf reguler, rekonsiliasi kasir POS, serta penutupan periode buku (*Period Lock*) untuk peran **Akuntan Cabang (*Branch Accountant*)** pada portal **`app.japra.com`**.

---

## 1. Ruang Lingkup Peran & Arsitektur Sesi

Akuntan Cabang bertindak sebagai pengendali keuangan (*Financial Controller*) di tingkat cabang fisik tertentu. Peran ini memelihara integritas buku besar (*General Ledger*), memverifikasi utang-piutang (AP & AR), merekonsiliasi kas/bank, mengunci periode akuntansi, dan memverifikasi penggajian staf reguler.

```mermaid
flowchart TD
    subgraph Context["Konteks Navigasi (Single-Branch Scope)"]
        Acc["Akuntan Cabang"] --> Scope["Terikat Mutlak ke 1 Cabang (users.branch_id)"]
        Scope --> NoAdmin["Bebas dari Menu Workspace & System"]
        Scope --> InModule["Pemeriksaan Berbasis Modul (Tanpa Menu Approvals Tingkat Atas)"]
    end

    subgraph CoreFinance["Domain Kerja Utama Finance"]
        Scope --> AR["Accounts Receivable (Faktur & Pelunasan)"]
        Scope --> AP["Accounts Payable (3-Way Matching)"]
        Scope --> CashBank["Cash & Bank (Rekonsiliasi & Pencairan)"]
        Scope --> GL["General Ledger & Lock Period"]
        Scope --> Payroll["Payroll (Step 2 Verify & Step 4 Pay)"]
    end

    subgraph DBEnforce["Penegakan Basis Data (app_runtime)"]
        GL --> Primary["PostgreSQL Primary: Jurnal, 3-Way Match, Kunci Periode (pgsql_write)"]
        AR --> Replica["PostgreSQL Replica: Buku Besar & Laporan Finansial (pgsql_read)"]
        CashBank --> Audit["Audit Writer: Pencatatan Log Permanen (pgsql_audit)"]
    end
```

### 1.1 Isolasi Cabang Tunggal & Batasan Hak Akses

1. **Pengikatan Cabang Mutlak**:
   * Akun Akuntan Cabang wajib memiliki nilai `users.branch_id`.
   * Bilah navigasi tidak menyediakan pemilih cabang (*branch switcher*). Sistem secara otomatis menambahkan filter `WHERE branch_id = :current_user_branch_id` pada seluruh kueri database.
   * Percobaan mengakses data buku besar cabang lain ditolak dengan HTTP 403 (`rule_code: BRANCH_CONTEXT_MISMATCH`).
2. **Ketiadaan Menu Administratif & Menu Approvals Tingkat Atas**:
   * Akuntan Cabang dibebaskan dari menu `Workspace` dan `System` (Billing, Aturan SoD, Integrasi API, Pengaturan Perusahaan).
   * **Tidak Memiliki Menu `Approvals` Tingkat Atas**: Seluruh aksi verifikasi dan rekonsiliasi dijalankan langsung di dalam modul fungsional terkait (misal: tab *Needs 3-Way Match* pada tagihan AP atau tab *Unverified Payments* pada AR).
   * **Menu `Branch Transfer` Disembunyikan**: Mutasi fisik barang dikelola oleh Staf Gudang dan Manajer Cabang; Akuntan memantau dampaknya melalui akun perantara buku besar *Inter-branch Due To / Due From*.
3. **Pemisahan Kueri Basis Data**:
   * **`pgsql_read` (Replica)**: Untuk penarikan laporan keuangan (Neraca, Laba Rugi, Arus Kas) dan penelusuran buku besar.
   * **`pgsql_write` (Primary)**: Wajib untuk posting jurnal, verifikasi 3-way match, pencairan kas/bank, dan penguncian periode buku.
   * **`pgsql_audit` (`app_audit_writer`)**: Mencatat setiap posting jurnal, pembayaran tagihan, dan penguncian periode ke `activity_logs`.

---

### 1.2 Status Akses Akun Akuntan Cabang

| Status Tenant | Dampak Antarmuka Akuntan Cabang | Hak Aksi & Penegakan Server |
| :--- | :--- | :--- |
| **`Active` (Normal)** | Navigasi penuh operasional keuangan cabang. | Posting jurnal manual, rekonsiliasi bank, verifikasi 3-way match, pencairan utang, verifikasi payroll, dan penguncian periode. |
| **`Suspended (Read-only)`** | Kartu status oranye: *"Subscription suspended. View and export only."* | Seluruh aksi posting jurnal dan pencairan kas dinonaktifkan (`SUBSCRIPTION_READ_ONLY_BRANCH`). Akuntan tetap dapat meninjau buku besar dan mengunduh laporan keuangan. |
| **`Hard Suspended`** | **Sesi login diblokir total**. | Menolak login dengan HTTP 403 (`SUBSCRIPTION_HARD_SUSPENDED`) hingga pembayaran diselesaikan oleh Tenant Admin. |

---

## 2. Manajemen Kredensial & Privasi Gaji Pimpinan

### 2.1 Kredensial Login & Keharusan Email
* Akuntan Cabang wajib mendaftar menggunakan alamat email kerja aktif terverifikasi.
* Email menerima pengingat jadwal penutupan buku bulanan (*Period Lock Due*) dan notifikasi selisih rekonsiliasi.
* Batas waktu sesi web tidak aktif (*idle timeout*) adalah **120 menit**.

### 2.2 Isolasi Mutlak Privasi Gaji Eksekutif (*Zero Executive Salary PII Exposure*)
* Akuntan Cabang **diblokir mutlak dari melihat, memverifikasi, atau mencairkan baris gaji miliknya sendiri maupun gaji pejabat cabang** (Manajer Cabang, HR, Deputy, dan Tenant Admin).
* Gaji pejabat dipecah otomatis (*auto-split*) ke sub-batch terisolasi **`Executive / Officer Payroll`** dan **`Owner / Tenant Admin Payroll`** yang hanya dapat diakses oleh Tenant Admin / Co-Admin di antrean `Approvals > Payroll final`.
* Antarmuka Payroll yang dibuka Akuntan Cabang pada Langkah 2 (*Verify*) dan Langkah 4 (*Disburse*) **hanya menampilkan baris gaji staf reguler non-pimpinan**.

---

## 3. Tata Letak Navigasi & Varian Sidebar

Sidebar desktop Akuntan Cabang menggunakan lebar standar **280px** dan mendukung varian ringkas *Collapsed Rail* **64px** (mengacu master [`new_japra.pen`](../../assets/new_japra.pen), kanonik `03-Accountant-Sidebar.html`).

```text
app.japra.com (Sidebar Akuntan Cabang - Single-Branch Scope)
├── Header Konteks: [Nama Cabang] • ACCOUNTANT • SINGLE-BRANCH SCOPE
├── OPERATIONS
│   ├── Dashboard            (/dashboard)
│   ├── Sales (AR-Only)      [Invoices, Credit Notes, Customers]
│   ├── Purchasing           [PO (View), GRN (View), Bills (3-Way Match)]
│   ├── Inventory            [Products, Movements, Opname Review]
│   ├── Finance              [AR, AP, Cash & Bank, Journals, COA, Tax]
│   └── HR & Payroll         [Payroll (Staf Reguler Saja)]
└── ADD-ON MODULES (Kondisional Aktif di Cabang)
    ├── Point of Sale        [Closing, Sync Resolution, Quarantined]
    ├── Manufacturing        [BOM Standard Costing, WIP Tracking]
    ├── Projects             [Milestone & Timesheet Billing]
    ├── Asset & Maintenance  [Asset Register & Depreciation]
    └── Sales Channels       [Marketplace Settlement Reconciliation]
```

### Matriks Varian Desain Sidebar

1. **`Variant 1: TRIAL`**: Portofolio lengkap modul keuangan untuk evaluasi 14 hari.
2. **`Variant 2: BASIC`**: Modul finansial inti plus **Point of Sale** (khusus unit Ritel untuk rekonsiliasi Z-Report & batch karantina). Add-on non-aktif (*Sales Channels, Manufacturing, Projects, Assets*) disembunyikan bersih tanpa ikon gembok.
3. **`Variant 3: BUSINESS`**: Unit Ritel menampilkan **Point of Sale** dan **Sales Channels**; sementara **Manufacturing, Projects, dan Assets** tampil adaptif sesuai tipe unit cabang (`Variant 6/7`) atau add-on aktif.
4. **`Variant 4: ENTERPRISE`**: Portofolio lengkap mencakup **Point of Sale**, **Sales Channels**, **Manufacturing** (BOM standard costing), **Projects** (Costing), dan **Asset Maintenance** (Depresiasi) sesuai tipe unit dan kuota kontrak.
5. **`Variant 5: SUSPENDED`**: Kartu oranye penanda suspensi aktif; fungsi posting jurnal dibekukan.
6. **`Variant 6: SERVICES`**: Modul fisik persediaan (Inventory) ditiadakan; digantikan oleh penagihan proyek.
7. **`Variant 7: MANUFACTURING`**: Mengaktifkan modul akuntansi biaya pabrik (BOM dan mutasi barang dalam proses/WIP).
8. **`Variant 8: RAIL (64px)`**: Mode ringkas berbasis ikon navigasi vertikal.
9. **`Variant 9: FLYOUT`**: Panel melayang yang muncul saat kursor diarahkan ke ikon bilah rail.
10. **`Variant 10: MOBILE`**: Lembar navigasi responsif untuk perangkat layar sentuh.

---

## 4. Beranda Ringkasan Tugas Finansial (`/dashboard`)

Dashboard Akuntan Cabang berfokus pada ringkasan antrean tugas pembukuan harian:

1. **Tagihan Supplier Menunggu 3-Way Match**: Menghitung tagihan berstatus `PENDING_VERIFICATION` dengan tombol jalan pintas ke `Purchasing > Supplier Bills`.
2. **Pelunasan Piutang Menunggu Verifikasi**: Menghitung konfirmasi transfer bank pelanggan yang belum diverifikasi lunas (`PENDING_AR_VERIFICATION`).
3. **Selisih Rekonsiliasi Kas & Bank**: Menampilkan selisih antara saldo buku besar dengan mutasi rekening koran terakhir.
4. **Indikator Kesiapan Tutup Buku (*Period Closing Readiness Gauge*)**: Menilai kesiapan cabang menjelang akhir bulan berdasarkan 3 prasyarat *Pre-Lock Period Guard*.
5. **Antrean Saya (*My Submissions*)**: Memantau status draf jurnal penyesuaian atau tagihan manual buatan Akuntan yang menunggu persetujuan Manajer Cabang atau Tenant Admin.

---

## 5. Modul Finance: Pusat Operasional Pembukuan

### 5.1 Piutang Usaha (*Accounts Receivable* / AR)
* Mengelola faktur penjualan komersial dan memverifikasi tanda terima transfer bank pelanggan.
* **Pemeriksaan Pelunasan Independen (*Verify AR*)**: Pada alur pesanan standar dari Sales/BM, Akuntan bertindak sebagai pemeriksa sah tanpa perlu eskalasi (*Maker $\ne$ Verifier*).
* **Anti-Self Action pada Faktur Manual**: Jika Akuntan membuat faktur manual, tombol verifikasi pelunasan dikunci (`rule_code: SOD_SELF_APPROVAL`) dan dialihkan ke Akuntan kedua atau Manajer Cabang.

### 5.2 Utang Usaha (*Accounts Payable* / AP) & Verifikasi 3-Way Match

```mermaid
flowchart LR
    PO["1. Purchase Order (PO)<br>Kuantitas & Harga Dipesan"] --> Match{"Panel 3-Way Match<br>(Pencocokan Presisi)"}
    GRN["2. Goods Receipt (GRN)<br>Kuantitas Fisik Diterima"] --> Match
    Bill["3. Supplier Bill<br>Faktur & Pajak Vendor"] --> Match
    Match -->|Cocok 100%| Verify["Verify 3-Way Match<br>(Akuntan Cabang)"]
    Verify --> Approve["Approve Tagihan<br>(Manajer Cabang <= Limit)"]
    Approve --> Pay["Pencairan Dana AP<br>(Akuntan di Cash & Bank)"]
```

* **Jalur 1 (Standar)**: Staf Purchasing membuat Bill $\to$ Akuntan memverifikasi keselarasan 3-Way Match $\to$ Manajer Cabang menyetujui ($\le$ Batas Manajer) $\to$ Akuntan mengeksekusi pembayaran di Cash & Bank.
* **Jalur 2 (Tagihan Manual Akuntan)**: Akuntan membuat Bill $\to$ Akuntan dilarang memverifikasi dan dilarang membayar tagihan buatannya sendiri (`SOD_SELF_APPROVAL`). Verifikasi dilakukan Manajer Cabang, persetujuan dieskalasi ke Tenant Admin (Profil Ketat), dan pembayaran dieksekusi oleh pihak independen.

### 5.3 Manajemen Kas, Bank, & Rekonsiliasi
* **Pencairan Utang (`Pay AP`)**: Memasukkan nomor referensi transfer bank, melampirkan berkas bukti transfer, dan membukukan jurnal otomatis (`Kredit: Kas/Bank`, `Debit: Utang Usaha`).
* **Rekonsiliasi Bank**: Mengimpor mutasi rekening koran (CSV/MT940) dan mencocokkan mutasi kas. Penyesuaian selisih biaya bank $\le$ Batas Manajer disetujui Manajer Cabang; di atas batas itu dieskalasi ke Tenant Admin.

### 5.4 Jurnal Penyesuaian & Buku Besar (*General Ledger*)
* Penelusuran buku besar (*General Ledger Inquiry*) dengan filter akun, tanggal, dan nomor dokumen.
* **Jurnal Manual**: Mewajibkan nilai seimbang (*Debit == Credit*). Draf buatan Akuntan wajib disetujui Manajer Cabang ($\le$ Batas Manajer) atau Tenant Admin ($>$ Batas Manajer) sebelum terposting ke buku besar aktif.

### 5.5 Bagan Akun, Saldo Awal, Pelunasan Klaim Kasir, & Kepatuhan Pajak Cabang
* **Bagan Akun (COA) & Saldo Awal (*Opening Balance*)**: Struktur akun induk ditetapkan terpusat oleh Tenant Admin; Akuntan mengelola sub-akun cabang (mengikat `branch_id` dengan kode unik per tenant via `uq_coa_tenant_code`, mis. `1101-BR01`) dan menyusun **Saldo Awal Neraca/Stok/AR/AP** di `Finance > Opening Balances` (`POST /api/finance/opening-balances`, akun penyeimbang `3999 Opening Balance Equity`) sebelum dikunci bersama Tenant Admin.
* **Pelunasan Tunai Klaim Selisih Kasir**: Akuntan memverifikasi dan membukukan pembayaran tunai/transfer dari kasir atas klaim `OPEN` / `PARTIALLY_SETTLED` (`POST /api/finance/shortage-claims/{id}/cash-settlement`; jurnal `Debit: Kas/Bank Cabang`, `Credit: Piutang Karyawan`) lengkap dengan lampiran kuitansi.
* **Pajak Cabang & Tindak Lanjut `TAX_RETROACTIVE_AMENDMENT_REQUIRED`**:
  * Merekapitulasi saldo PPN Kurang/Lebih Bayar, PB1 restoran, bukti potong PPh 21 karyawan, dan PPh 23 vendor untuk SPT Masa.
  * Menyediakan tab **`SPT Pembetulan (Late Offline Tax)`** untuk menampung transaksi POS offline lintas periode pasca tanggal 15 bulan berikutnya yang ber-flag `TAX_RETROACTIVE_AMENDMENT_REQUIRED` ([PRD 09 §13.1](./09-prasyarat-gate-v1-dan-lampiran.md)). Akuntan mengekspor draf CSV/PDF SPT Pembetulan dan menutup status menjadi **`AMENDMENT_FILED`** dengan menginput nomor Bukti Penerimaan Elektronik (BPE) DJP.

---

## 6. Operasional Modul Terkait & Siklus Penggajian

* **Sales (AR-Only)**: Akuntan hanya mengakses Invoices, Credit Notes, dan Direktori Pelanggan. Akuntan dilarang membuat penawaran harga (*Quotations*) maupun pesanan penjualan (*Sales Orders*).
* **Purchasing (View)**: Akses baca pada PO dan bukti penerimaan fisik (GRN) untuk mendukung proses verifikasi tagihan.
* **Inventory (Valuation Audit)**: Memantau master produk dan nilai HPP *Moving Average per Branch* (PSAK 202). Pada tab *Concurrent Offline Sales Review*, Akuntan menyelesaikan temuan penjualan kasir offline yang terjadi di sela waktu opname fisik (`ADJUSTMENT_POSTED` vs `ACCEPTED_AS_IS`).
* **Siklus Penggajian 4 Tahap**:
  1. *Langkah 2: Pemeriksaan Independen (Verify)*: Akuntan memvalidasi hitungan PPh 21, BPJS, serta potongan klaim kasir (maksimal 50% upah bruto bulanan sesuai **PP No. 36 Tahun 2021 Pasal 65**).
  2. *Langkah 4: Pencairan Dana (Disburse)*: Pasca-persetujuan akhir Tenant Admin, Akuntan mengeksekusi pencairan melalui `Finance > Cash & Bank` (atau memicu XenPayouts) dan membukukan jurnal beban gaji otomatis. Bila webhook XenPayouts melaporkan penolakan rekening tujuan (`PARTIALLY_FAILED_DISBURSEMENT`), sistem memposting jurnal pembalik (*append-only*) ke `Hutang Gaji Tertunda` dan membuka aksi `Retry Failed Payout Items` hanya bagi penerima gagal.

---

## 7. Modul Add-on dalam Pengawasan Akuntan

* **Point of Sale (POS)**: Memeriksa laporan Z-Report tutup shift kasir dan merekonsiliasi batch offline karantina bernilai $\le$ Batas Manajer ke buku besar aktif cabang (`POST /api/pos/quarantined-batches/{id}/reconcile`); bila nilai $>$ Batas Manajer atau cabang tanpa Akuntan, kewenangan dieskalasi ke Tenant Admin (`SOD_NO_INDEPENDENT_CHECKER`).
* **Manufacturing**: Memantau biaya standar bahan baku (BOM) dan membukukan mutasi persediaan barang dalam proses (*WIP*) menjadi barang jadi (*Finished Goods*).
* **Projects**: Memvalidasi jam kerja yang dapat ditagihkan (*Billable Hours*) untuk penerbitan faktur milestone proyek.
* **Asset & Maintenance**: Memantau jadwal depresiasi aset garis lurus bulanan dan bertindak sebagai verifikator nilai buku pada pelepasan aset (*Asset Disposal*).
* **Sales Channels**: Merekonsiliasi pencairan saldo bersih dompet marketplace (*Settlement Payout*) dan membukukan beban komisi platform.

---

## 8. Tata Kelola Penutupan Periode Buku (`Lock Period`)

Penguncian bulanan dijalankan langsung oleh Akuntan Cabang pada **Profil Ketat maupun Profil Ringan** melalui menu `Finance > Journal Entries` (tab *Accounting Periods*, endpoint `POST /api/finance/periods/{id}/lock`) dengan **0 mekanisme *override* manual**. Hanya **cabang tanpa Akuntan aktif** dan permohonan **Reopen Period** yang diajukan ke Tenant Admin.

```mermaid
flowchart TD
    StartLock["Akuntan Klik Lock Period"] --> CheckShift{"Kondisi (a):<br>Shift POS fisik OPEN?"}
    CheckShift -->|Ya| BlockA["Tolak: PRE_LOCK_POS_OPEN_SHIFT<br>(Tutup shift kasir terlebih dahulu)"]
    CheckShift -->|Tidak| CheckSync{"Kondisi (b):<br>Ada tablet aktif belum sync?"}
    CheckSync -->|Ya| BlockB["Tolak: PRE_LOCK_UNSYNCED_OFFLINE_TX<br>(Sinkronkan antrean lokal tablet)"]
    CheckSync -->|Tidak| CheckAnomaly{"Kondisi (c):<br>Ada anomali / karantina pending?"}
    CheckAnomaly -->|Ya| BlockC["Tolak: PRE_LOCK_PENDING_ANOMALIES<br>(Selesaikan review anomali/karantina)"]
    CheckAnomaly -->|Tidak| SuccessLock["SUKSES: Periode Buku Resmi Terkunci"]
```

### 8.1 Tiga Prasyarat Mutlak Pre-Lock Period Guard (`422` — 0-Override)
1. **Kondisi (a) — Shift POS Terbuka**: Seluruh sesi laci kasir terminal fisik wajib berstatus tertutup (`CLOSED`). Pelanggaran ditolak dengan kode **`PRE_LOCK_POS_OPEN_SHIFT`**.
2. **Kondisi (b) — Antrean Offline Tertinggal**: Tidak boleh ada perangkat POS aktif ($\le 7\text{ hari}$) yang memiliki antrean lokal belum terserap (`pending_queue_count > 0`). Pelanggaran ditolak dengan kode **`PRE_LOCK_UNSYNCED_OFFLINE_TX`**.
3. **Kondisi (c) — Anomali & Karantina Tertahan**: Antrean `pos_sync_inbox` bebas dari status `Failed`, batch karantina bebas dari `PENDING_REVIEW`, review opname konkuren berstatus `PENDING_REVIEW` bersih, dan tabel `pos_order_anomaly_audits` bebas dari status `PENDING_AUDIT` (termasuk `QRIS_LATE_SETTLEMENT_CONFLICT` dan `FLAG_MANUAL_CLOCK_CALIBRATED`). Pelanggaran ditolak dengan kode **`PRE_LOCK_PENDING_ANOMALIES`**.

> **Catatan**: Penutupan ulang tidak memerlukan izin terpisah setelah 3 prasyarat di atas terpenuhi; API mengembalikan `422 Unprocessable Entity` (`PeriodLockErrorCode`) tanpa tombol *override* apabila salah satu gagal.

### 8.2 Alur Pembukaan Kembali Periode (*Reopen Closed Period*)
* **Pengajuan Akuntan**: Mengajukan permohonan tertulis di tab *Accounting Periods*.
* **Otorisasi Eksklusif Tenant Admin**: Wajib disetujui Tenant Admin menggunakan PIN Online 6 digit.
* **Jendela Darurat 48 Jam**: Periode buku terbuka selama maksimal 48 jam (dilengkapi hitung mundur `HH:MM:SS` pada header Finance) dan otomatis mengunci kembali. Notifikasi instan dikirim ke Auditor Email.
* **Reopen ke-3 dan Seterusnya**: Wajib memperoleh persetujuan investigasi kepatuhan (*Platform Compliance Clearance*) dari tim Support Platform dengan SLA 2 hari kerja.

### 8.3 Struk Kasir Offline Terlambat vs Dokumen Online
* **Struk POS Offline Terlambat**: Transaksi fisik tidak ditolak; sistem membukukan nilai finansialnya pada **tanggal hari pertama periode aktif yang sedang terbuka (`Posting Date = First Day of Current Open Period`)** sambil mempertahankan waktu asli kejadian (`Transaction Date = Original Offline Timestamp`).
* **Dokumen Online Bertanggal Mundur**: Transaksi online yang diberi tanggal mundur ke periode terkunci ditolak mutlak (`rule_code: PERIOD_LOCKED`).

---

## 9. Matriks Penegakan SoD & Kode Error Backend

| Kode Error Backend | Tipe Kontrak | Kategori | Skenario Pemicu pada Akuntan Cabang | Aksi Sistem |
|---|---|:---:|---|---|
| **`SOD_SELF_APPROVAL`** | `RuleCode` | `BLOCK` | Akuntan mencoba memverifikasi atau membayar tagihan buatannya sendiri. | Tombol dinonaktifkan: *"You created this transaction, cannot verify/pay it."* |
| **`SOD_NO_INDEPENDENT_CHECKER`**| `RuleCode` | `ESCALATE` | Tidak ada pemeriksa independen lain di cabang untuk tagihan manual. | Dokumen dialihkan otomatis ke antrean eskalasi Tenant Admin. |
| **`PERIOD_LOCKED`** | `RuleCode` | `BLOCK` | Mencoba membuat transaksi online bertanggal mundur ke periode terkunci. | Permintaan ditolak dengan pesan: *"Accounting period is locked."* |
| **`PRE_LOCK_POS_OPEN_SHIFT`** | `PeriodLockErrorCode` | `BLOCK` (`422`) | Penguncian periode ditolak karena masih ada shift kasir fisik yang buka. | Modal memunculkan daftar terminal yang wajib ditutup shift (0-override). |
| **`PRE_LOCK_UNSYNCED_OFFLINE_TX`**| `PeriodLockErrorCode` | `BLOCK` (`422`) | Penguncian periode ditolak karena tablet POS aktif belum sinkron. | Menampilkan peringatan antrean transaksi offline yang tertinggal (0-override). |
| **`PRE_LOCK_PENDING_ANOMALIES`** | `PeriodLockErrorCode` | `BLOCK` (`422`) | Penguncian periode ditolak karena masih ada batch karantina/anomali, `QRIS_LATE_SETTLEMENT_CONFLICT`, atau `FLAG_MANUAL_CLOCK_CALIBRATED` pending. | Mengarahkan Akuntan menyelesaikan review anomali terlebih dahulu (0-override). |
| **`REOPEN_WINDOW_EXPIRED`** | `PeriodLockErrorCode` | `BLOCK` (`422`) | Mencoba posting transaksi setelah batas waktu jendela 48 jam habis. | Sistem menolak posting; periode otomatis terkunci kembali. |
| **`PAYROLL_SELF_ACTION_BLOCKED`**| `SecurityErrorCode` | `BLOCK` (`403`) | Percobaan mengakses atau memverifikasi baris gaji Akuntan sendiri. | Baris gaji disembunyikan total dari tampilan antarmuka Akuntan. |
