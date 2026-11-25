> **Bagian dari**: [PRD UI/UX – ERP/POS SaaS Multi-Cabang](./00-index-dan-changelog.md)  
> **Navigasi**: ← [16-spesifikasi-halaman-admin-tenant.md](./16-spesifikasi-halaman-admin-tenant.md) | [18-spesifikasi-halaman-akuntan.md](./18-spesifikasi-halaman-akuntan.md) → | [📋 Indeks Utama PRD](./00-index-dan-changelog.md)

# Bab 18 (Modul 17): Spesifikasi Halaman & Konsol Manajer Cabang (*Branch Manager*)

Dokumen ini menetapkan spesifikasi antarmuka, arsitektur navigasi berlingkup cabang tunggal (*Single-Branch Scope*), alur persetujuan tingkat pertama (*Level 1 Approver*), operasional kasir POS (*Cover Shift*, *Force Close Shift*, *Sync Resolution Center*), serta penegakan aturan *Segregation of Duties* (SoD) untuk peran **Manajer Cabang (*Branch Manager*)** pada portal **`app.japra.com`**.

---

## 1. Ruang Lingkup Peran & Arsitektur Sesi

Manajer Cabang memimpin operasional harian di lokasi cabang fisik tertentu. Peran ini bertindak sebagai **Penyetuju Tingkat Pertama (*Level 1 Approver*)** untuk transaksi operasional bernilai hingga batas wewenangnya (**Batas Manajer / *Manager Limit***).

```mermaid
flowchart TD
    subgraph Context["Konteks Navigasi (Single-Branch Scope)"]
        BM["Manajer Cabang"] --> Scope["Terikat Mutlak ke 1 Cabang Fisik (users.branch_id)"]
        Scope --> NoBilling["Bebas dari Menu Workspace & Billing"]
        Scope --> Timezone["Mengikuti Zona Waktu Lokal Cabang (WIB/WITA/WIT)"]
    end

    subgraph Operations["Area Kerja Operasional"]
        Scope --> Approvals["Approvals: Pending (<= Limit) & Escalated (> Limit)"]
        Scope --> Dash["Dashboard: Overview, Analytics, Reports (Nol PII Gaji)"]
        Scope --> POSHub["POS Hub: Closing Z-Reports, Cover Shift, Sync Resolution"]
        Scope --> OpsModules["Modul Cabang: Sales, Purchasing, Inventory, Finance, HR"]
    end

    subgraph DBEnforce["Penegakan Basis Data (app_runtime)"]
        Approvals --> Primary["PostgreSQL Primary: Approvals, Mutasi, POS (pgsql_write)"]
        Dash --> Replica["PostgreSQL Replica: Katalog & Laporan (pgsql_read)"]
        POSHub --> Audit["Audit Writer: Log Permanen (pgsql_audit)"]
    end
```

### 1.1 Isolasi Cabang Tunggal (*Single-Branch Scope*)

1. **Pengikatan Cabang Mutlak**:
   * Akun Manajer Cabang memiliki kolom `users.branch_id` yang **wajib terisi (`NOT NULL`)**.
   * Bilah navigasi tidak menyediakan pemilih cabang (*branch switcher*). Sistem secara otomatis menambahkan filter `WHERE branch_id = :current_user_branch_id` pada seluruh kueri database.
   * Percobaan mengakses data cabang lain ditolak dengan HTTP 403 (`rule_code: BRANCH_CONTEXT_MISMATCH`).
2. **Ketiadaan Menu Administratif Platform**:
   * Mengikuti prinsip *Least Privilege*, Manajer Cabang dibebaskan dari menu `Workspace` dan `System` (Billing, Aturan SoD, Integrasi API, Pengaturan Perusahaan).
   * Manajer Cabang tidak melihat banner penagihan langganan atau tombol upgrade paket.
3. **Pemisahan Kueri Basis Data**:
   * **`pgsql_read` (Replica)**: Untuk pembacaan katalog produk, status register kasir, dan laporan operasional cabang.
   * **`pgsql_write` (Primary)**: Wajib untuk rute `#[RequiresPrimaryRead]` (seluruh aksi di `Approvals`, resolusi sinkronisasi POS, inisiasi *Cover Shift*, *Force Close Shift*, dan draf *Stock Opname*).
   * **`pgsql_audit` (`app_audit_writer`)**: Mencatat setiap persetujuan, penolakan dokumen, dan audit anomali kasir ke `activity_logs`.

---

### 1.2 Status Akses Akun Manajer Cabang

| Status Tenant | Dampak Antarmuka Manajer Cabang | Hak Aksi & Penegakan Server |
| :--- | :--- | :--- |
| **`Active` (Normal)** | Navigasi penuh operasional cabang sesuai modul aktif. | Menyetujui transaksi $\le$ Batas Manajer, supervisi kasir, dan ekspor laporan. |
| **`Suspended (Read-only)`** | Kartu status oranye: *"Subscription suspended. View and export only."* | Tombol `Approve` dinonaktifkan (`SUBSCRIPTION_READ_ONLY_BRANCH`). Manajer tetap dapat membuka transaksi dan mengunduh laporan. Timer SLA persetujuan **DIBEKUKAN (*PAUSED*)**. |
| **`Hard Suspended`** | **Sesi login diblokir total**. | Menolak login dengan HTTP 403 (`SUBSCRIPTION_HARD_SUSPENDED`) hingga pembayaran diselesaikan oleh Tenant Admin. |
| **`Deputy Approver` (Aktif)** | Kartu status biru: *"Acting as Deputy until [Date]"*. | Membuka akses sementara ke antrean eskalasi lintas cabang di `Approvals > Needs my decision` dengan penegakan *Manager Limit Bypass Guard* (§9). |

---

## 2. Manajemen Kredensial & Kunci PIN Manajer

### 2.1 Kredensial Login & Wajib Email Terverifikasi
* Manajer Cabang wajib mendaftar menggunakan alamat email kerja aktif.
* Email menerima notifikasi batas waktu SLA persetujuan (*SLA overdue alerts*), eskalasi dokumen, dan anomali sinkronisasi POS offline.
* Batas waktu sesi web tidak aktif (*idle timeout*) adalah **120 menit**.

### 2.2 PIN POS Manajer 6 Digit (*Branch Manager POS PIN*)
1. **Penetapan PIN Wajib**:
   * Manajer Cabang wajib menyetel 6 digit angka `Branch Manager POS PIN` saat aktivasi akun (terpisah dari kata sandi login web).
   * Disimpan di server dalam bentuk hash PBKDF2 ($\ge 600.000$ iterasi).
2. **Distribusi Offline ke Terminal Kasir**:
   * Hash verifier PIN disinkronkan ke seluruh tablet POS cabang melalui endpoint `GET /api/pos/bootstrap` dan disimpan di `IndexedDB` lokal.
   * Digunakan untuk mengotorisasi transaksi *Void* atau diskon khusus di layar kasir secara offline tanpa sambungan internet.
3. **Pencabutan & Reset PIN Mandiri**:
   * Manajer dapat mereset PIN melalui menu `Profile > Security`.
   * Reset PIN menaikkan versi `verifiers_version` dan memasukkan ID Manajer ke daftar cabut (`revoked_manager_ids`).
   * Penggunaan PIN lama pada terminal offline diberi penanda **`REVOKED_MANAGER_PIN_USED_OFFLINE`** untuk diaudit setelah koneksi pulih.

### 2.3 Reset Kredensial Staf Non-Email Cabang
* Manajer Cabang berwenang mereset kata sandi dan PIN kasir/staf gudang non-email melalui menu `HR & Payroll > Staff` via endpoint `POST /api/hr/staff/{id}/reset-credentials`.
* Mewajibkan **Step-Up Authentication** dengan menginput PIN POS Manajer 6 digit milik sendiri. Aksi dicatat dengan kode audit `STAFF_CREDENTIAL_RESET_BY_BM`, mengirim **notifikasi alert instan ke Tenant Admin**, dan mewajibkan staf mengganti kata sandi serta PIN POS 6 digit pada login/shift pertamanya (*Force Change Password & PIN*).

---

## 3. Tata Letak Navigasi & Varian Sidebar

Sidebar desktop Manajer Cabang menggunakan lebar standar **280px** dan mendukung varian ringkas *Collapsed Rail* **64px** (mengacu master [`new_japra.pen`](../../assets/new_japra.pen), kanonik `02-Branch-Manager-Sidebar.html`).

```text
app.japra.com (Sidebar Manajer Cabang - Single-Branch Scope)
├── Header Konteks: [Nama Cabang] • LEVEL 1 APPROVER • NO BILLING UI
├── OPERATIONS
│   ├── Approvals            [Badge Pending] (/approvals)
│   ├── Dashboard            (/dashboard)
│   ├── Sales                (/sales)
│   ├── Purchasing           (/purchasing)
│   ├── Inventory            (/inventory)
│   ├── Finance              (/finance)
│   └── HR & Payroll         (/hr)
└── ADD-ON MODULES (Kondisional Aktif di Cabang)
    ├── Point of Sale        [Badge Anomali] (/pos)
    ├── CRM & Loyalty        (/crm)
    ├── Asset & Maintenance  (/assets)
    └── Sales Channels       (/channels)
```

### Matriks Varian Desain Sidebar (11 Varian)

1. **`Variant 1: TRIAL`**: Seluruh modul cabang aktif untuk evaluasi sandbox 14 hari.
2. **`Variant 2: BASIC`**: Modul inti aktif ditambah *Point of Sale*. Add-on non-POS disembunyikan bersih tanpa ikon gembok.
3. **`Variant 3: BUSINESS`**: Operasional ritel lengkap (POS, CRM, Asset, Channels).
4. **`Variant 4: ENTERPRISE`**: Skala besar dengan sinkronisasi multi-kanal dan prioritas tinggi.
5. **`Variant 3-SERVICES`**: Modul gudang (Inventory) ditiadakan; digantikan oleh *Projects & Timesheets*.
6. **`Variant 3-MFG`**: Menambahkan modul *Manufacturing* (BOM & Work Orders).
7. **`State: READ-ONLY`**: Kartu oranye penanda suspensi aktif; tombol submit transaksi dinonaktifkan.
8. **`State: DEPUTY APPROVER`**: Kartu biru penanda delegasi aktif; membuka tab *Needs my decision* (khusus item operasional dan gaji staf reguler).
9. **`Variant 3-C: COLLAPSED`**: Tampilan rel ikon `64px` dengan hover tooltip.
10. **`Variant 3-F: FLYOUT`**: Panel submenu melayang `240px` saat kursor menyentuh ikon pada mode rel `64px`.
11. **`Variant 3-M: MOBILE`**: Lembar laci drawer responsif `320px` untuk tablet portrait dan ponsel.

---

## 4. Beranda Operasional Cabang (`/dashboard`)

Dashboard Manajer Cabang terbagi ke dalam 3 tab:

### 4.1 Tab Overview (Target $p95 \le 2,0\text{ detik}$)
1. **Penjualan Cabang Hari Ini**: Menghitung omzet bruto dan netto pajak dari kasir POS dan penjualan B2B cabang pada hari kalender berjalan (mengikuti zona waktu cabang).
2. **Antrean Persetujuan Cabang**: Menampilkan jumlah dokumen pending tingkat Manajer dari PostgreSQL Primary (`COUNT(approval_items WHERE status = 'PENDING')`).
3. **Stok Kritis & Peringatan Sinkronisasi**: Menampilkan daftar produk dengan stok di bawah titik pesan ulang (*Reorder Point*) dan peringatan struk kasir offline gagal sinkron.
4. **Selisih Kas Shift Terakhir**: Menampilkan selisih uang fisik kasir pada shift terakhir (`closing_cash_variance`) dan tombol jalan pintas **`"Start Cover Shift"`**.
5. **Timesheet & Prospek Pending**: Menampilkan pengajuan jam kerja proyek dan penawaran penjualan yang masih terbuka.

### 4.2 Tab Analytics
Menyajikan tren penjualan 7 & 30 hari, daftar 10 produk terlaris, dan estimasi margin kotor cabang berbasis HPP *Moving Average*.

### 4.3 Tab Reports (Nol PII Gaji)
* Menyajikan laporan penjualan kasir, mutasi persediaan barang, dan ringkasan Z-Report.
* **Isolasi Privasi Gaji (*Zero Salary PII*)**: Laporan dilarang memuat rincian nominal gaji, upah lembur, atau data finansial karyawan. Mendukung ekspor format CSV dan PDF.

---

## 5. Pusat Persetujuan Cabang (`/approvals`)

Terdiri atas 3 submenu: **`Pending`** ($\le$ Batas Manajer), **`Escalated`** ($>$ Batas Manajer atau konflik SoD), dan **`History`** (riwayat keputusan).

### 5.1 Matriks Wewenang Persetujuan Tingkat 1 Manajer Cabang

| Jenis Dokumen | Pembuat (*Maker*) | Wewenang Manajer Cabang (`Approve`) | Kondisi Eskalasi ke Tenant Admin |
| :--- | :--- | :--- | :--- |
| **Purchase Order (PO)** | Purchasing / BM Fallback | Disahkan jika nominal $\le$ Batas Manajer (`Maker != Approver`). | Nominal $>$ Batas Manajer atau Manajer adalah pembuat draf (`SOD_SELF_APPROVAL`). |
| **Supplier Bill (AP Jalur 1)** | Purchasing / Sistem | `Approve` pembayaran $\le$ Batas Manajer setelah `Verify` Akuntan. | Nominal $>$ Batas Manajer (`MANAGER_LIMIT_EXCEEDED`). |
| **Supplier Bill (AP Jalur 2)** | Akuntan Cabang | Melakukan `Verify`. Pada Profil Ringan, dapat `Approve` $\le$ Limit. | Pada Profil Ketat atau nominal $>$ Limit wajib eskalasi ke TA (`SOD_NO_INDEPENDENT_CHECKER`). |
| **Supplier Bill (AP Jalur 3 — Tanpa Akuntan)** | Purchasing | Melakukan `Verify` (3-way match). Ringan: `Approve & Pay` $\le$ Limit. Ketat: `Pay` $\le$ Limit setelah `Approve` TA. | Pada Profil Ketat, `Approve` selalu naik ke TA; nominal `Pay` $>$ Limit selalu ke TA via Approvals. |
| **Sales Order Kredit / Diskon** | Staf Sales | Disahkan jika nominal $\le$ Batas Manajer. | Nominal $>$ Batas Manajer atau Manajer adalah pembuat draf. |
| **Credit Note (Retur Penjualan)**| Staf Sales | Disahkan jika $\le$ Batas Manajer setelah fisik retur diterima gudang. | Nominal $>$ Batas Manajer (`MANAGER_LIMIT_EXCEEDED`). |
| **Stock Opname Variance** | Staf Gudang | Disahkan langsung jika nilai selisih $\le$ Batas Manajer (menunggu review Akuntan lebih dulu bila ada antrean `OPNAME_CONCURRENT_OFFLINE_TX`). | Nilai selisih $>$ Batas Manajer atau Manajer adalah pembuat draf. |
| **Manual Journal Entry** | Akuntan Cabang | Disahkan jika nominal $\le$ Batas Manajer (`Maker != Approver`). | Nominal $>$ Batas Manajer atau cabang tanpa akuntan pada Profil Ketat. |
| **Branch Transfer Keluar** | Staf Gudang Asal | Eksekusi `Approve & Dispatch` $\le$ Batas Manajer. | Nilai transfer $>$ Batas Manajer atau draf dibuat oleh Manajer asal. |

### 5.2 Kriteria Persetujuan Massal (*Bulk Approve*)
Hanya berlaku untuk transaksi berisiko rendah yang memenuhi **5 kriteria deterministik**:
1. Nominal transaksi $\le 10\%$ dari Batas Manajer (misal: $\le \text{Rp } 1.000.000$).
2. Bukan item penggajian (*Payroll final*).
3. Bukan permohonan pembukaan periode buku (*Period Reopen*).
4. Bebas dari penanda anomali (*Anomaly Flag* / PIN dicabut).
5. Tidak membutuhkan otorisasi *Single-owner override*.

Dokumen di atas 10% Batas Manajer ditandai gembok kecil (`[🔒]`) dan wajib ditinjau individual melalui panel detail samping.

---

## 6. Pengecualian Kasir POS, Sinkronisasi, & Cover Shift (`/pos/*`)

### 6.1 Rekonsiliasi Kas & Tutup Shift Paksa (*Force Close Shift*)
1. **Penyelesaian Selisih Kas**: Jika terjadi selisih uang fisik kasir (`closing_cash_variance != 0`), Manajer memilih 1 dari 2 opsi akuntansi:
   * **Opsi 1**: `Record as Cash Shortage / Overage Expense` (beban operasional selisih kas).
   * **Opsi 2**: `Charge Shortage to Staff Receivable` (piutang karyawan kasir, dipotong gaji bulan berikutnya maksimal 50% sesuai PP No. 36/2021).
2. **Eksekusi Tutup Shift Paksa (*Force Close Shift*)**:
   * Dijalankan via endpoint `POST /api/pos/devices/{device_id}/force-close-shift` ketika kasir meninggalkan shift terbuka pada perangkat sehat (`status = 'FORCE_CLOSED'`). Perangkat tetap aktif tanpa perlu di-decommission.
   * **Larangan Menutup Shift Sendiri**: Manajer dilarang mengeksekusi Force Close Shift atas sesi *Cover Shift* miliknya sendiri (`rule_code: SOD_SELF_APPROVAL`). Sesi tersebut wajib dieskalasikan ke Tenant Admin.

### 6.2 Pusat Resolusi Sinkronisasi (*Sync Resolution Center*)
* Menangani transaksi offline kasir yang gagal sinkron pada tabel `pos_sync_failed_items`.
* **Tiga Opsi Resolusi**:
  1. `Retry with Master Data Sync`: Menyinkronkan ulang data master terbaru.
  2. `Edit Mapping & Re-submit`: Memetakan kode item yang salah ke master produk yang benar.
  3. `Discard with Suspense Journal`: Membatalkan transaksi ke akun penampung kerugian (*Cash Suspense*) dan otomatis menerbitkan tugas penyesuaian fisik persediaan (*Ad-hoc Stock Opname*).

### 6.3 Alur Kerja Shift Darurat Kasir (*Cover Shift*)
Digunakan saat kasir berhalangan hadir dan Manajer menggantikan operasional kasir:
* **Batas Waktu Maksimal 12 Jam**: Ditandai `is_cover_shift = true`. Setelah 12 jam, sistem mengunci fungsi penjualan dan mewajibkan penutupan laci kasir (`Close Register`).
* **Handoff & Tombol Kembali**: Menampilkan tombol eksplisit **`"← Back to Branch Workspace"`** di Top Bar POS.
* **Eskalasi Selisih Kas Otomatis**: Jika terdapat selisih kas saat tutup shift, wewenang persetujuan dikunci dari Manajer dan diteruskan ke Tenant Admin di antrean `Approvals > Needs my decision`.
* **Larangan Void Mandiri**: Manajer dilarang menyetujui void atas transaksi buatannya sendiri menggunakan PIN miliknya (`SOD_SELF_APPROVAL`).

---

## 7. Operasional Modul Cabang Lainnya

* **Inventory**: Menyetujui penyesuaian selisih Stock Opname $\le$ Batas Manajer dan meninjau transaksi penjualan offline saat opname (`opname_concurrent_offline_reviews`).
* **Purchasing**: Menyetujui PO $\le$ Batas Manajer dan memvalidasi keselarasan *3-Way Match*.
* **Sales B2B**: Menyetujui pesanan penjualan bertempo atau berdiskon khusus $\le$ Batas Manajer. Pesanan dari marketplace (*Sales Channels*) tidak memerlukan approval Manajer karena telah dibayar penuh di platform.
* **HR & Payroll**: Mengatur jadwal shift mingguan staf dan mereset kredensial kasir/gudang. Manajer memverifikasi rekap absensi staf, namun **diblokir mutlak dari nominal gaji pokok dan mutasi pencairan kasir/bank**.
* **Finance**: Menyetujui draf Jurnal Manual buatan Akuntan $\le$ Batas Manajer. Mengoordinasikan persiapan pra-kunci periode buku bulanan (*Period Pre-Lock Coordination*).

---

## 8. Matriks Penegakan Backend & Kode Aturan SoD

| Kode Aturan Backend | Kategori | Skenario Pemicu pada Manajer Cabang | Aksi Sistem |
|---|:---:|---|---|
| **`MANAGER_LIMIT_EXCEEDED`** | `ESCALATE` | Nominal transaksi melampaui Batas Manajer (Rp 10.000.000). | Dokumen dialihkan otomatis ke antrean Tenant Admin. |
| **`SOD_SELF_APPROVAL`** | `BLOCK` | Manajer mencoba menyetujui transaksi buatannya sendiri. | Tombol disahkan dinonaktifkan: *"You created this transaction, cannot approve it."* |
| **`BRANCH_CONTEXT_MISMATCH`**| `BLOCK` | Percobaan akses data cabang di luar `users.branch_id`. | Permintaan ditolak dengan HTTP 403 Forbidden. |
| **`SUBSCRIPTION_READ_ONLY_BRANCH`**| `BLOCK` | Tenant berstatus Suspended; Manajer mencoba menyetujui transaksi. | Menampilkan pesan: *"Workspace is in read-only mode. Contact Tenant Admin."* |
| **`COVER_SHIFT_EXPIRED`** | `BLOCK` | Sesi Cover Shift Manajer telah melampaui batas 12 jam kalender. | Terminal kasir mengunci fungsi transaksi; wajib tutup shift. |
| **`REVOKED_MANAGER_PIN_USED_OFFLINE`**| `EVENT` | Penggunaan PIN Manajer lama yang telah dicabut pada terminal offline. | Transaksi tersimpan dan ditandai untuk diaudit supervisor. |
| **`ANOMALY_FLAG_NEEDS_AUDIT`**| `EVENT` | Perbedaan harga atau tarif pajak pada struk kasir offline. | Ditandai bendera anomali pada dashboard untuk ditinjau. |
| **`SOD_NO_INDEPENDENT_CHECKER`**| `ESCALATE` | Cabang tidak memiliki staf independen untuk verifikasi transaksi. | Dokumen dialihkan server ke antrean eskalasi Tenant Admin. |

---

## 9. Penugasan Khusus: Wewenang `Deputy Approver`

Ketika ditunjuk sebagai Deputy Approver sementara oleh Tenant Admin:
1. **Perubahan Antarmuka**: Muncul kartu indikator biru: *"Acting as Deputy until [Tanggal Berakhir]"* dan membuka submenu `Approvals > Needs my decision` lintas cabang. Menu `Workspace` dan `Settings` tetap tersembunyi total.
2. **Manager Limit Bypass Guard**: Manajer Cabang **DILARANG KERAS** menyetujui transaksi dari **cabangnya sendiri** yang dieskalasikan akibat melampaui Batas Manajer (`MANAGER_LIMIT_EXCEEDED`). Transaksi tersebut tetap wajib menunggu keputusan Tenant Admin asli.
3. **Isolasi Privasi Gaji & Kontrol Mutasi Kas**: Submenu `Payroll final` terkunci secara default (dan selalu diblokir mutlak untuk gaji Deputy sendiri, sub-batch *Executive Payroll*, maupun *Owner Payroll*). Hak transfer pencairan uang riil pada pembayaran payroll reguler dan *Executive Emergency Settlement* terkunci secara bawaan (`DISABLED`), kecuali Tenant Admin mengaktifkan izin opt-in eksplisit *"Grant Bank Settlement & Payroll Disbursement Authority"* (tetap **dilarang mutlak** untuk sub-batch *Executive & Owner Payroll*).
