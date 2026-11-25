> **Bagian dari**: [PRD UI/UX – ERP/POS SaaS Multi-Cabang](./00-index-dan-changelog.md)  
> **Navigasi**: ← [18-spesifikasi-halaman-akuntan.md](./18-spesifikasi-halaman-akuntan.md) | [📋 Indeks Utama PRD](./00-index-dan-changelog.md) | [20-spesifikasi-halaman-kasir-pos.md](./20-spesifikasi-halaman-kasir-pos.md) →

# Bab 20 (Modul 19): Spesifikasi Halaman & Konsol Staf Gudang (*Warehouse Staff*)

Dokumen ini menetapkan spesifikasi antarmuka, tata kelola akses cabang tunggal (*Single-Branch Scope*), dan prosedur logistik fisik Staf Gudang pada portal **`app.japra.com`**. Staf Gudang mengeksekusi penerimaan barang vendor (*Inbound Goods Received / GRN*), pengeluaran pesanan penjualan (*Outbound Deliveries*), audit fisik (*Stock Opname* berbasis stempel waktu `counted_at`), transfer persediaan antar-cabang (*Branch Transfer*), serta modul manufaktur dan aset cabang.

Rujukan silang arsitektur dan aturan sistem:
- Portal Tenant Admin: [**`16-spesifikasi-halaman-admin-tenant.md`**](./16-spesifikasi-halaman-admin-tenant.md).
- Konsol Manajer Cabang: [**`17-spesifikasi-halaman-branch-manager.md`**](./17-spesifikasi-halaman-branch-manager.md).
- Konsol Akuntan Cabang: [**`18-spesifikasi-halaman-akuntan.md`**](./18-spesifikasi-halaman-akuntan.md).
- Alur Logistik, Formula Opname, & Valuasi Persediaan: [**`05-alur-inventory-purchasing-finance-payroll.md`**](./05-alur-inventory-purchasing-finance-payroll.md).
- Matriks Pemisahan Tugas (SoD) & Kode Respons Backend: [**`10-tabel-keputusan-sod.md`**](./10-tabel-keputusan-sod.md) dan [**`07-rbac-kontrak-backend-dan-rule-sod.md`**](./07-rbac-kontrak-backend-dan-rule-sod.md).
- Desain Visual 10 Varian Sidebar Staf Gudang: [**`new_japra.pen`**](../../assets/new_japra.pen) (kanonik `04-Warehouse-Sidebar.html`).

---

## 1. Ruang Lingkup Peran & Arsitektur Sesi

Staf Gudang bertindak sebagai **Pelaksana Fisik (*Maker & Physical Receiver*)** pada satu cabang tertentu. Peran ini tidak memiliki wewenang persetujuan (*Approver*) maupun akses pembukuan moneter (*Financial Controller*). Antarmuka gudang menyajikan data kuantitas fisik dan lokasi rak tanpa mengekspos jurnal buku besar, neraca, atau laporan laba rugi.

```
+----------------------------------------------------------------------------------------------------+
|                                     app.japra.com (Route Group: erp)                               |
|                                                                                                    |
|  +-----------------------------------------------------------------------------------------------+  |
|  | Header: [Logo Tenant]  Cabang: Kuta Branch (WITA)  |  Warehouse Staff   | Budi Santoso        |  |
|  +-----------------------------------------------------------------------------------------------+  |
|                                                                                                    |
|  +---------------------------+  +----------------------------------------------------------------+  |
|  | SIDEBAR STAF GUDANG       |  | KONTEN UTAMA OPERASIONAL LOGISTIK GUDANG                       |  |
|  | (Single-Branch Scope)     |  |                                                                |  |
|  |                           |  | 1. Dashboard: Ringkasan Tugas (Inbound, Outbound, Opname)      |  |
|  | OPERATIONS:               |  | 2. Purchasing: Goods Received (GRN vs Approved PO)             |  |
|  | * Dashboard (Overview)    |  | 3. Inventory: Products (Rak), Stock Movements (Outbound DO),   |  |
|  | * Purchasing (GRN Only)   |  |    Stock Opname (counted_at), Branch Transfer (Dispatch/Receive)|  |
|  | * Inventory (Penuh)       |  | 4. Add-on Manufacturing: Raw Materials Staging & FG GRN        |  |
|  |                           |  | 5. Add-on Asset: Asset Register & Maintenance Requests         |  |
|  | ADD-ON MODULES:           |  +----------------------------------------------------------------+  |
|  | * Manufacturing (Staging) |                                                                     |
|  | * Asset & Maintenance     |  +----------------------------------------------------------------+  |
|  +---------------------------+  | KONEKSI DATABASE (PostgreSQL RLS - NOBYPASSRLS)                |  |
|                                 | - pgsql_read (Replica): Pencarian katalog, barcode, daftar PO  |  |
|  TIDAK MEMILIKI AKSES KE:       | - pgsql_write (Primary): Posting GRN, DO, Opname, Transfer     |  |
|  - Workspace & System           | - pgsql_audit (Audit Writer): INSERT activity_logs             |  |
|  - Top-Level Approvals          +----------------------------------------------------------------+  |
|  - Commercial Sales / Finance   |                                                                   |
+----------------------------------------------------------------------------------------------------+
```

### 1.1 Isolasi Cabang Tunggal (*Single-Branch Scope*)
1. **Pengikatan Cabang Mutlak**: Sistem mewajibkan kolom `users.branch_id` terisi (`NOT NULL`). Seluruh kueri backend otomatis menginjeksi filter `WHERE branch_id = :current_user_branch_id`. Staf Gudang tidak memiliki pemilih cabang (*branch switcher*). Upaya memutasi stok cabang lain menghasilkan `403 Forbidden` (`rule_code: BRANCH_CONTEXT_MISMATCH`).
2. **Peniadaan Menu Administratif Platform**: Staf Gudang tidak memiliki akses ke grup menu `Workspace` dan `System` (`Units & Branches`, `Billing`, `Controls & SoD`, `Integrations & API`, `Platform Settings`).
3. **Peniadaan Menu `Approvals` Tingkat Atas**: Staf Gudang melacak status transaksi usulannya lewat tab **`My submissions`** di dalam modul terkait dan widget ringkasan pada `Dashboard`.
4. **Peniadaan Modul Komersial & Finansial**: Menu `Sales`, `Finance`, dan `HR & Payroll` disembunyikan penuh. Pengeluaran barang pesanan pelanggan B2B dan omnichannel dipusatkan pada tab **`Inventory > Stock Movements > Outbound Deliveries & Returns`**.
5. **Koneksi Database & Integritas Transaksi**:
   - Berjalan di bawah role PostgreSQL **`app_runtime` (`NOBYPASSRLS`)**.
   - `pgsql_read` melayani kueri katalog, barcode produk, dan daftar PO terbuka.
   - `pgsql_write` mengeksekusi mutasi fisik (GRN, Surat Jalan/DO, opname, dan transfer) dengan konstrain *Read-After-Write Stickiness*.
   - `pgsql_audit` mencatat rekaman mutasi ke tabel `activity_logs`.

### 1.2 Status Langganan Tenant & Dampak Akses
Sistem mengatur operasional gudang berdasarkan status langganan tenant:
- **`Active`**: Seluruh transaksi fisik berfungsi penuh.
- **`Suspended (Read-only)`**: Tombol mutasi fisik (`New GRN`, `Dispatch Order`, `Submit Count`, `Receive Transfer`) dinonaktifkan. Mengklik tombol memicu peringatan HTTP `403 Forbidden` (`rule_code: SUBSCRIPTION_READ_ONLY_BRANCH`). Operator tetap dapat memeriksa stok rak, riwayat mutasi, dan mencetak dokumen PDF.
- **`Hard Suspended`**: Sesi login diblokir total (`rule_code: SUBSCRIPTION_HARD_SUSPENDED`).

---

## 2. Tata Kelola Kredensial, Autentikasi Non-Email, & Terminal Handheld

### 2.1 Autentikasi Non-Email (`Staff ID / Username Login`)
Untuk mengakomodasi operator gudang tanpa email korporat:
- Sistem membolehkan kolom email kosong (`is_email_verified = false`).
- Staf Gudang masuk ke portal menggunakan:
  1. `tenant_slug` (identitas penyewa).
  2. `username` atau `Staff ID` (identitas staf).
  3. Kata sandi alfanumerik (minimal 8 karakter).
- Waktu tidak aktif (*idle session timeout*) dibatasi maksimal **120 menit** demi mengamankan terminal bersama (*shared terminal*).

### 2.2 Reset Kredensial Lapangan
Pemulihan kata sandi staf tanpa email dilakukan secara administratif:
1. **Tenant Admin**: melalui `Workspace > Members > Reset Staff Credentials`.
2. **Manajer Cabang**: melalui `Operations: HR & Payroll > Staff > Reset Staff Credentials` yang mewajibkan verifikasi *Step-Up PIN Authentication*.
3. Sistem menerbitkan kata sandi sementara dan mewajibkan perubahan kata sandi pada saat login pertama (*Force Change Password on First Login*).

### 2.3 Optimasi Perangkat Bergerak & Barcode Scanner
- **Autofokus Pemindai**: Kursor otomatis kembali ke kolom pindai setelah pembacaan barcode selesai.
- **Tata Letak Mobile Drawer (320px)**: Komponen antarmuka menyediakan target sentuh minimal **44x44px** (atau compact 34px ber-padding) agar operator dapat bekerja memakai sarung tangan.

---

## 3. Arsitektur Shell Navigasi & 10 Varian Sidebar

Navigasi Staf Gudang merujuk pada master visual [**`new_japra.pen`**](../../assets/new_japra.pen) (kanonik `04-Warehouse-Sidebar.html`). Lebar navigasi desktop adalah **280px**, varian *Collapsed Rail* **64px**, dan panel *Flyout Submenu* **64px + 220px**.

```
+-------------------------------------------------------------+
| [Toko Maju Jaya]                  WAREHOUSE (Badge Gelap)   |
| Unit Retail • Kuta Branch         SINGLE-BRANCH WAREHOUSE   |
+-------------------------------------------------------------+
| OPERATIONS                                                  |
| > Dashboard                                                 |
|     - Overview (Task Summary & Logistics Alerts)            |
| > Purchasing                                                |
|     - Goods Received (Inbound Receiving vs Approved PO) [5] |
| > Inventory                                                 |
|     - Products (Physical Catalog, SKU & Racks)              |
|     - Stock Movements (History & Outbound Deliveries)       |
|     - Stock Opname (Count Execution with counted_at)    [2] |
|     - Branch Transfer (Dispatch & In-Transit Receipt)   [2] |
|                                                             |
| ADD-ON MODULES (Kondisional Unit & Paket)                   |
| > Manufacturing (Raw Materials Staging & FG GRN)            |
| > Asset & Maintenance (Physical Assets & Service Requests)  |
+-------------------------------------------------------------+
| [BS] Budi Santoso • Warehouse Staff                         |
+-------------------------------------------------------------+
```

### 3.1 Aturan Tampilan Navigasi
1. **Menu Purchasing Terbatas**: Staf Gudang hanya melihat sub-item **`Goods Received`**. Sub-item komersial (`Purchase Orders`, `Supplier Bills`, `Suppliers`) disembunyikan.
2. **Pemusatan Pengeluaran Barang**: Seluruh pemrosesan pengiriman pesanan penjualan B2B dan omnichannel dipusatkan pada tab **`Outbound Deliveries & Returns`** di dalam `Inventory > Stock Movements`.
3. **Bebas Polusi Visual**: Header grup menu tidak memuat label `View Only` atau `Read Only`. Menu di luar hak akses disembunyikan sepenuhnya dari DOM.

### 3.2 Matriks 10 Varian Sidebar Staf Gudang

| No | Varian | Paket / Unit Bisnis | Lebar / State | Karakteristik Utama Antarmuka |
| :-: | :--- | :--- | :-: | :--- |
| **1** | **Trial** | Paket Trial | 280px | Menampilkan Inbound GRN, Inventory fisik, Opname, dan evaluasi add-on Asset (serta pratinjau Manufacturing pada sandbox). `Branch Transfer` disembunyikan (cabang tunggal). Banner kuning: `"Trial: 14 days left"`. |
| **2** | **Basic Tier** | Paket Basic (UMKM) | 280px | Dashboard, Purchasing (`Goods Received`), Inventory (`Products`, `Stock Movements`, `Stock Opname`, serta `Branch Transfer` hanya jika unit memiliki $\ge 2$ cabang aktif; maks. 2 unit Dagang/Jasa, 4 cabang). Modul Manufacturing dan Asset disembunyikan. |
| **3** | **Business Tier** | Paket Business | 280px | Menu Basic ditambah modul **Asset & Maintenance** dan counter badge antrean aktif. |
| **4** | **Enterprise Tier** | Paket Enterprise | 280px | Alur replenishment logistik volume tinggi, multi-lokasi rak, dan pelacakan fasilitas. |
| **5** | **Suspended** | Langganan Tertunda | 280px | Card status oranye: `"Subscription suspended. View and export only."` Seluruh tombol mutasi dikunci. |
| **6** | **Retail Store Hub** | Gudang Pusat / DC Ritel | 280px | Antarmuka cross-docking penerimaan vendor dan penerbitan Branch Transfer massal ke toko cabang. |
| **7** | **Manufacturing Plant** | Unit Manufaktur | 280px | Menampilkan menu persediaan dan modul add-on **Manufacturing** (`BOM` & `Work Orders`) untuk staging bahan baku dan GRN barang jadi. |
| **8** | **Rail (64px)** | Seluruh Paket | 64px | Navigasi vertikal tanpa teks, menampilkan ikon modul dan counter badge tugas. Cocok untuk terminal stasiun pengepakan (*packing station*). |
| **9** | **Flyout** | Seluruh Paket | 64px + 220px | Submenu melayang saat kursor menyentuh ikon modul pada mode Rail, dilengkapi pintasan keyboard (`Cmd/Ctrl+K`). |
| **10**| **Mobile Drawer** | Handheld PDA / Scanner | 320px | Drawer geser responsif dengan tombol tutup jelas dan area sentuh minimal 44x44px untuk Android scanner. |

---

## 4. Spesifikasi Halaman Dashboard Logistik

Halaman utama **`Operations: Dashboard > Overview`** (`GET /api/dashboard/summary`) berfungsi sebagai pusat kerja harian berbasis antrean tugas (*Task-Driven Workspace*).

```
+----------------------------------------------------------------------------------------------------+
| DASHBOARD LOGISTIK GUDANG — KUTA BRANCH                                                            |
| Jam Operasional: Shift Pagi (08:00 - 17:00 WITA)  |  Status: Aktif  |  Koneksi: Online Terhubung   |
+----------------------------------------------------------------------------------------------------+
| RINGKASAN TUGAS LOGISTIK & PERSEDIAAN                                                              |
| +-------------------------+ +-------------------------+ +-------------------------+ +------------+ |
| | [Inbound] 5 PO Vendor   | | [Outbound] 8 Delivery   | | [Transit] 2 Masuk       | | [Opname] 1 | |
| | Siap Diterima (GRN)     | | Pesanan Siap Kirim      | | Transfer dari DC Pusat  | | Sesi Hitung| |
| | Nilai: 340 unit         | | B2B & Omni-Channel      | | Aging: 1 Hari           | | Rak A1-A4  | |
| | [Proses Penerimaan ->]  | | [Siapkan Pengiriman ->] | | [Periksa Barang ->]     | | [Hitung ->]| |
| +-------------------------+ +-------------------------+ +-------------------------+ +------------+ |
+----------------------------------------------------------------------------------------------------+
| PERINGATAN STOK KRITIS & TITIK PEMESANAN KEMBALI (REORDER POINT)                                   |
| - 4 SKU di bawah stok minimum (Beras Ramos 5kg, Minyak 2L, Tepung Terigu, Gula Pasir)             |
| - 1 Peringatan Tabrakan Stok Fisik vs POS Offline (Out-of-Stock Conflict pada DO #SO-1082)         |
+----------------------------------------------------------------------------------------------------+
| ANTREAN SAYA (MY SUBMISSIONS)                                                                      |
| - Draf Branch Transfer #BT-0091 ke Sanur Branch (Status: Pending Approval Manajer Cabang)          |
| - Draf Penyesuaian Stock Opname Sesi #OP-044 (Status: Pending Approval Manajer Cabang)             |
+----------------------------------------------------------------------------------------------------+
```

### 4.1 Lima Komponen Ringkasan Tugas
1. **Penerimaan Masuk Menunggu Diproses (`Pending Inbound GRN`)**: Menghitung PO supplier berstatus `Approved` atau `Partially received` yang siap dibongkar muat.
2. **Pengeluaran Pesanan Siap Kirim (`Pending Outbound Deliveries`)**: Menghitung pesanan B2B (`Confirmed`) dan pesanan marketplace (`Paid`) yang siap dikemas. Menampilkan indikator konflik stok jika fisik berkurang akibat transaksi POS offline.
3. **Pengiriman Transfer Masuk (`Incoming In-Transit Transfers`)**: Menampilkan transfer antar-cabang berstatus `In transit` dengan pelacak umur (*Aging Tracker*): normal ($\le 2$ hari), peringatan ($+3$ hari kerja), dan eskalasi ($+7$ hari kerja).
4. **Sesi Opname & Stok Minimum (`Opname Schedule & Low Stock`)**: Memantau sesi audit yang sedang berlangsung dan daftar produk yang menyentuh batas pemesanan kembali (*Reorder Point* / ROP).
5. **Antrean Usulan Saya (*My Submissions*)**: Menampilkan draf usulan Staf Gudang (transfer cabang, opname, permohonan servis aset) serta catatan revisi (*Request changes*) dari Manajer Cabang atau Tenant Admin.

---

## 5. Modul Purchasing: Penerimaan Barang Masuk (`Goods Received / GRN`)

Penerimaan pasokan vendor diproses melalui **`Operations: Purchasing > Goods Received`** ([PRD 05 §6.6](./05-alur-inventory-purchasing-finance-payroll.md#66-inventory-dan-purchasing)).

```
+----------------------------------------------------------------------------------------------------+
| GOODS RECEIVED NOTE (GRN) — TERIMA PENGIRIMAN VENDOR                                               |
| No. PO Terkait: [ PO-2026-11-0082 ]  |  Vendor: PT Pangan Nusantara  |  Tanggal PO: 08 Nov 2026    |
+----------------------------------------------------------------------------------------------------+
| +----+----------------------+------------+------------+---------------+--------------------------+ |
| | No | SKU & Nama Barang    | Qty Dipesan| Sdh Terima | Diterima Skrg | Kondisi Fisik            | |
| +----+----------------------+------------+------------+---------------+--------------------------+ |
| | 1  | BRG-001 Beras Ramos  | 100 Sak    | 0 Sak      | [ 60 ] Sak    | [ Baik / Sesuai Standard]| |
| | 2  | MYK-002 Minyak 2L    | 50 Karton  | 0 Karton   | [ 50 ] Karton | [ Baik / Sesuai Standard]| |
| | 3  | GUL-003 Gula Pasir   | 20 Karung  | 0 Karung   | [ 18 ] Karung | [ 2 Sak Rusak / Reject ] | |
| +----+----------------------+------------+------------+---------------+--------------------------+ |
|                                                                                                    |
| No. Surat Jalan Vendor: [ SJ-PN-88912       ]  Lampiran Bukti Fisik: [ Unggah Foto / BAP (JPG) ]   |
| Catatan Penerimaan:     [ 2 sak gula sobek dan basah saat dibongkar                             ]  |
|                                                                                                    |
| [ Simpan Draf ]                                   [ Cetak Bukti GRN ] [ Posting GRN (Finalisasi) ] |
+----------------------------------------------------------------------------------------------------+
```

### 5.1 Prosedur Penerimaan Fisik & Aturan SoD
1. **Verifikasi PO Sah**: Staf Gudang memilih PO berstatus `Approved` atau `Partially received`. Sistem menolak penerimaan barang tanpa PO resmi berstatus sah dengan HTTP `422 Unprocessable Entity` (validasi prasyarat dokumen; sedangkan upaya pembuat PO menerima GRN buatannya sendiri diblokir dengan `rule_code: SOD_SELF_APPROVAL` pada butir 6).
2. **Penerimaan Parsial (*Partial Receipt*)**: Sistem mengizinkan penerimaan bertahap selama total akumulasi kuantitas diterima tidak melebihi kuantitas PO ($\sum \text{qty diterima} \le \text{qty PO}$). PO berganti status menjadi `Partially received` hingga terpenuhi utuh (`Fully received`).
3. **Barang Rusak & Retur Vendor**: Kuantitas rusak dialokasikan ke status retur vendor (*Return to Vendor*), tidak dimasukkan ke stok layak jual (*Available Stock*), dan mewajibkan lampiran foto fisik.
4. **Pencegahan Penerimaan Berlebih (*Over-Received Guard*)**: Sistem menolak kuantitas terima yang melebihi sisa PO. Kelebihan pasokan mewajibkan revisi PO oleh Staf Purchasing atas persetujuan Manajer Cabang.
5. **Dampak Valuasi HPP**: Penekanan tombol **`Posting GRN`** menambah saldo fisik cabang seketika. Nilai persediaan dihitung menggunakan metode **Rata-rata Tertimbang Bergerak (*Moving Average per Branch*)**. Bila saldo stok sempat negatif akibat transaksi POS offline terlambat, sistem menerapkan formula penyesuaian khusus ([PRD 05 §6.6](./05-alur-inventory-purchasing-finance-payroll.md#66-inventory-dan-purchasing)).
6. **Pemisahan Tugas (SoD)**: Pembuat PO dilarang melakukan posting GRN (`rule_code: SOD_SELF_APPROVAL`). Jika cabang tidak memiliki Staf Gudang, Manajer Cabang bertindak sebagai penerima fisik. Bila kedua posisi kosong, penerimaan dieksekusi oleh Tenant Admin dengan lampiran bukti fisik.

---

## 6. Modul Inventory: Master Produk, Mutasi Stok, & Outbound Deliveries

Modul **Inventory** aktif pada unit bisnis ber-persediaan (`Dagang/retail` dan `Manufaktur`) dan disembunyikan pada unit non-persediaan (`Jasa` dan `Agensi`).

### 6.1 Master Data Produk (`Inventory > Products`)
- **Katalog Stok Fisik**: Menyajikan SKU, nama barang, satuan hitung (*UoM*), kuantitas fisik di rak (*On-Hand*), terikat pesanan (*Committed*), dan stok tersedia (*Available*).
- **Lokasi Rak (*Bin / Rack Location*)**: Menetapkan pemetaan gang, rak, dan laci penyimpanan fisik guna mempercepat proses pengambilan barang (*picking*).
- **Pindai Barcode**: Mendukung pemindai laser USB/Bluetooth atau kamera gawai untuk membuka rincian produk secara instan.

### 6.2 Mutasi Persediaan (`Inventory > Stock Movements`)
- **Kartu Stok (*Stock Card Ledger*)**: Mencatat setiap mutasi masuk (*IN*) dan keluar (*OUT*) per transaksi (GRN, DO penjualan, transfer cabang, penyesuaian opname, dan transaksi POS).
- **Audit Trail**: Menyaring data berdasarkan rentang waktu, SKU, nomor dokumen, dan tipe pergerakan.

### 6.3 Pengeluaran Barang Pesanan (`Outbound Deliveries & Returns`)
Staf Gudang mengeksekusi pengiriman pesanan penjualan B2B dan omnichannel melalui tab **`Inventory > Stock Movements > Outbound Deliveries & Returns`** tanpa membuka modul komersial Sales.

```
+----------------------------------------------------------------------------------------------------+
| OUTBOUND DELIVERIES & RETURNS — PEMENUHAN PESANAN                                                  |
| Tab: [ Antrean Pengiriman (8) ]  |  [ Barang Retur Pelanggan (2) ]  |  [ Riwayat Pengiriman ]      |
+----------------------------------------------------------------------------------------------------+
| +-------------+---------------+--------------------+-----------+------------+--------------------+ |
| | No. Pesanan | Tipe Sumber   | Pelanggan / Tujuan | Qty Item  | Status     | Aksi Pengeluaran   | |
| +-------------+---------------+--------------------+-----------+------------+--------------------+ |
| | SO-2026-1080| Sales Order   | Toko Sentosa B2B   | 120 unit  | Confirmed  | [ Proses Kirim -> ]| |
| | SO-2026-1082| Sales Order   | Resto Segar Selalu | 45 unit   | CONFLICT ! | [ Resolusi Stok ->]| |
| | CH-TKP-44012| TikTok Shop   | Pelanggan Ritel    | 2 unit    | Paid       | [ Cetak Resi & Pack| |
| +-------------+---------------+--------------------+-----------+------------+--------------------+ |
```

#### Alur Eksekusi Pengeluaran (*Dispatch Delivery Order*)
1. Pesanan B2B berstatus `Confirmed` atau pesanan marketplace berstatus `Paid` masuk otomatis ke antrean.
2. Staf Gudang mencetak daftar ambil (*Picking List*), menyiapkan fisik barang, mengemas paket, memasukkan nomor resi/kurir, dan menekan **`Dispatch Delivery Order`**.
3. Sistem memotong kuantitas persediaan cabang, menerbitkan dokumen fisik Surat Jalan/DO, dan memperbarui status pesanan.
4. **Aturan SoD Anti-Self-Action**: Pengguna yang merangkap peran `Staf Sales + Staf Gudang` dilarang mendispatch pesanan buatannya sendiri (`rule_code: SOD_SELF_APPROVAL`).

#### Penanganan Tabrakan Stok Fisik vs POS Offline
Jika stok fisik di rak berkurang akibat transaksi POS offline yang baru tersinkronisasi (`branch_product_stocks.qty < delivery_qty`), antarmuka menandai pesanan dengan status merah **`Out-of-Stock Conflict`** dan menyajikan 2 opsi resolusi:
1. **`Partial Delivery`**: Mengirim kuantitas yang tersedia saat ini, menerbitkan Surat Jalan parsial, dan menetapkan sisa pesanan sebagai *Backorder*.
2. **`Hold Order`**: Menahan pengiriman sementara dan mengirim notifikasi darurat ke Staf Sales atau Manajer Cabang untuk memicu PO darurat atau transfer cabang.

#### Penerimaan Retur Penjualan (*Sales Returns*)
Staf Gudang memeriksa fisik barang retur pelanggan berdasarkan dokumen `Credit Note` yang disetujui Manajer Cabang:
- Barang utuh: dimasukkan kembali ke persediaan siap jual (*Available Stock*).
- Barang rusak: dialokasikan ke gudang karantina (*Quarantine Stock*).
- Penekanan tombol **`Receive Sales Return`** memperbarui kuantitas fisik dan memberi sinyal ke Akuntan untuk menyesuaikan piutang usaha (AR).

---

## 7. Modul Inventory: Audit Fisik Persediaan (`Stock Opname`)

Audit fisik berkala dikelola melalui **`Operations: Inventory > Stock Opname`** ([PRD 05 §6.6](./05-alur-inventory-purchasing-finance-payroll.md#66-inventory-dan-purchasing)).

```
+----------------------------------------------------------------------------------------------------+
| SESI STOCK OPNAME — RAK GUDANG UTAMA (SESI #OP-2026-11-044)                                        |
| Tanggal: 11 Nov 2026  |  Mulai: 09:30 WITA  |  Status: In Progress  |  Petugas: Budi Santoso       |
+----------------------------------------------------------------------------------------------------+
| [!] PERINGATAN: POS Device #02 offline 15 menit lalu. Sinkronkan sebelum mengajukan draf.          |
+----------------------------------------------------------------------------------------------------+
| +----+----------+---------------------+------------+-------------+-----------+-------------------+ |
| | No | Barcode  | SKU & Nama Produk   | Sistem Qty | Counted Qty | Selisih   | Counted At (WITA) | |
| +----+----------+---------------------+------------+-------------+-----------+-------------------+ |
| | 1  | 89912001 | BRG-001 Beras Ramos | 120 Sak    | [ 118 ] Sak | -2 Sak    | 09:42:15 WITA     | |
| | 2  | 89912002 | MYK-002 Minyak 2L   | 85 Karton  | [ 85  ] Krt | 0 Karton  | 09:55:02 WITA     | |
| | 3  | 89912003 | GUL-003 Gula Pasir  | 40 Karung  | [ 41  ] Krg | +1 Karung | 10:12:40 WITA     | |
| +----+----------+---------------------+------------+-------------+-----------+-------------------+ |
| Pindai Barcode / SKU: [ Masukkan Barcode / SKU...                       ] [Input]                  |
| [ Simpan Draf Hitungan ]                        [ Batalkan Sesi ] [ Ajukan Penyesuaian (Submit) ]  |
+----------------------------------------------------------------------------------------------------+
```

### 7.1 Pembekuan Snapshot & Stempel Waktu Baris (`counted_at`)
1. **Pembekuan Snapshot**: Memulai sesi hitung membekukan angka saldo sistem sebagai saldo acuan (**`counted_at_snapshot_qty`**). Antarmuka menampilkan banner peringatan bila ada terminal POS cabang yang sedang offline.
2. **Perekaman Stempel Baris Presisi (`line.counted_at`)**: Antarmuka mencatat stempel waktu presisi per baris item saat nilai `Counted Qty` diinput atau dipindai.
3. **Formula Variansi Selisih Fisik**:
   Sistem menghitung selisih penyesuaian (*adjustment variance*) menggunakan rumus:
   $$\text{adjustment\_variance} = \text{counted\_qty} - (\text{counted\_at\_snapshot\_qty} + \text{movements\_before\_line\_counted\_at})$$
   Pergerakan stok setelah stempel `line.counted_at` tidak dihitung sebagai selisih opname guna menghindari selisih semu.

### 7.2 Proteksi Sinkronisasi POS Offline Terlambat (*Anti-Double-Deduction*)
1. **Pencegahan Pemotongan Ganda**: Jika transaksi kasir POS offline terjadi sebelum waktu hitung baris (`transaction_timestamp < line.counted_at`) namun baru tersinkronisasi setelah opname disetujui, server tidak memotong stok fisik lagi (`qty_deducted = 0`) dan mereklasifikasi pembukuan GL di latar belakang (`Debit: COGS`, `Credit: Inventory Shrinkage`).
2. **Anomali Transaksi Bersamaan (`OPNAME_CONCURRENT_OFFLINE_TX`)**: Transaksi POS offline yang terjadi di antara pembukaan sesi dan waktu hitung baris (`opname.started_at < transaction_timestamp < line.counted_at`) ditandai status **`OPNAME_CONCURRENT_OFFLINE_TX`** (`PENDING_REVIEW`) untuk verifikasi rekonsiliasi manual Akuntan atau Manajer.

### 7.3 Pengajuan Persetujuan Penyesuaian Opname
- Staf Gudang menekan tombol **`Ajukan Penyesuaian (Submit)`** untuk mengalihkan draf ke status `Pending Approval`.
- Selisih $\le$ limit Manajer: disetujui oleh **Manajer Cabang**.
- Selisih $>$ limit Manajer: dieskalasi otomatis ke **Tenant Admin**.
- Staf Gudang dilarang menyetujui draf buatannya sendiri (`rule_code: SOD_SELF_APPROVAL`). Bila cabang tidak memiliki Staf Gudang, draf dibuat oleh Manajer Cabang dan persetujuan dieskalasi ke Tenant Admin.

---

## 8. Modul Inventory: Transfer Antar-Cabang (`Branch Transfer`)

Transfer stok antar-cabang dikelola melalui **`Operations: Inventory > Branch Transfer`** ([PRD 05 §6.6](./05-alur-inventory-purchasing-finance-payroll.md#66-inventory-dan-purchasing)). Menu tampil sesuai DDNS apabila `tier !== 'TRIAL'` dan salah satu terpenuhi: unit aktif memiliki $\ge 2$ cabang aktif, atau pada paket `Business`/`Enterprise`/`Custom` tenant memiliki $\ge 2$ unit inventori aktif (`activeInventoryUnitsCount >= 2`).

```
+----------------------------------------------------------------------------------------------------+
| TRANSFER PERSEDIAAN ANTAR-CABANG — CABANG KUTA                                                     |
| Mode: [ Transfer Keluar (Outbound) ]  |  [ Transfer Masuk (Inbound) ]  |  [ Riwayat Transfer ]     |
+----------------------------------------------------------------------------------------------------+
| +-------------+--------------------+--------------------+-----------+-------------+--------------+ |
| | No. Transfer| Cabang Asal        | Cabang Tujuan      | Total Qty | Status      | Aksi Tindakan| |
| +-------------+--------------------+--------------------+-----------+-------------+--------------+ |
| | BT-2026-0091| Kuta Branch (Sini) | Sanur Branch       | 50 unit   | Draft       | [ Edit / Krm]| |
| | BT-2026-0088| Kuta Branch (Sini) | Ubud Branch        | 100 unit  | In transit  | [ Lacak Resi]| |
| | BT-2026-0085| Denpasar DC        | Kuta Branch (Sini) | 200 unit  | In transit  | [ Terima GRN]| |
| +-------------+--------------------+--------------------+-----------+-------------+--------------+ |
```

### 8.1 Alur Pengiriman Cabang Asal (*Outbound Branch Transfer*)
1. **Pembuatan Draf**: Staf Gudang asal membuat usulan transfer, menentukan cabang tujuan, daftar SKU, kuantitas, dan moda armada pengiriman.
2. **Persetujuan & Pengiriman Tunggal (*Approve & Dispatch*)**: Pembuat draf dilarang menyetujui usulannya sendiri. Manajer Cabang asal memeriksa fisik dan menekan **`Approve & Dispatch`**. Aksi ini memotong stok cabang asal, memindahkan posisi barang ke persediaan dalam perjalanan (**`In-Transit Stock`**), dan memperbarui status menjadi `In transit`.
3. **Fallback Cabang Tanpa Staf Gudang**: Jika Manajer Cabang membuat draf transfer, persetujuan dispatch wajib dieskalasi ke **Tenant Admin** via `Approvals > Needs my decision`.

### 8.2 Alur Penerimaan Cabang Tujuan (*Inbound Branch Transfer Receipt*)
1. **Pemeriksaan Fisik**: Saat kiriman tiba, Staf Gudang tujuan memeriksa muatan, memindai barcode, dan menginput kuantitas nyata yang diterima.
2. **Konfirmasi Penerimaan**: Jika kuantitas cocok utuh, operator menekan **`Receive`**. Barang berpindah dari `In-Transit Stock` ke stok cabang tujuan.
3. **Pencegahan Pemrosesan Sendiri**: Staf Gudang yang membuat draf pengiriman di cabang asal dilarang melakukan konfirmasi penerimaan di cabang tujuan (`rule_code: SOD_SELF_APPROVAL`).
4. **Fallback Tanpa Staf Gudang**: Penerimaan dapat dilakukan oleh Manajer Cabang tujuan. Jika cabang tujuan tidak memiliki pimpinan aktif, persetujuan dialihkan ke Tenant Admin dengan lampiran berkas surat jalan penerimaan.

### 8.3 Pemantauan Umur Kiriman (*In-Transit Aging*) & Penanganan Selisih
1. **Pemantauan Umur Pengiriman**:
   - **`+3 Hari Kerja`**: Sistem menerbitkan notifikasi pengingat ke cabang tujuan jika barang belum diterima.
   - **`+7 Hari Kerja`**: Sistem otomatis mengeskalasikan transfer ke **Tenant Admin** sebagai dugaan insiden kehilangan logistik.
2. **Penanganan Selisih Kurang (*Shortage on Receipt*)**: Kuantitas fisik riil diterima diakui masuk ke stok. Kuantitas selisih yang hilang ditahan di akun transit dan dieskalasi ke Tenant Admin untuk memilih 1 dari 3 opsi alokasi:
   - **`Charge Origin Branch`**: Kerugian dibebankan ke cabang asal (kelalaian pemuatan).
   - **`Charge Destination Branch`**: Kerugian dibebankan ke cabang tujuan.
   - **`Record as Logistics Claim Receivable`**: Dicatat sebagai piutang klaim asuransi ekspedisi pihak ketiga.
3. **Penanganan Pasokan Berlebih (*Over-Received*)**: Sistem menolak penerimaan otomatis kelebihan barang, menandai dokumen sebagai **`Over-received`**, dan mengeskalasi keputusan ke Tenant Admin via antrean Approvals untuk memilih **`Accept Excess & Adjust Origin`** atau **`Reject Excess & Return/Quarantine`**.
4. **Transfer Antar-Unit Bisnis (*Inter-Unit Stock Requisition*)**: Aktif pada tab **`Inter-Unit Requisition`** di `/inventory/transfers` untuk paket **Business, Enterprise, dan Custom** dengan `activeInventoryUnitsCount >= 2`. Permintaan diajukan oleh Staf Gudang / Manajer Cabang unit pemohon (isolasi baris `origin_branch_id` / `destination_branch_id`) dan diselesaikan via *Internal Dispatch Note* (IDN) serta jurnal eliminasi *Inter-Unit Clearing Account*.
5. **Relokasi Darurat Cabang Kosong (*Emergency Stock Relocation*)**: Jika cabang asal ditutup mendadak tanpa staf aktif, Tenant Admin diberi wewenang memindahkan stok dengan melampirkan Berita Acara resmi, dan pengeluaran divalidasi fisik oleh tim cabang penerima atau auditor lapangan.

---

## 9. Modul Add-on Kondisional: Manufaktur & Pemeliharaan Aset

### 9.1 Modul Manufaktur: Staging Bahan Baku & GRN Barang Jadi
Aktif pada unit bisnis **Manufaktur** (paket Business, Enterprise, dan Custom):
- **Penyiapan Bahan Baku (*Material Staging*)**: Berdasarkan *Work Order* yang disetujui Manajer Produksi, Staf Gudang menyiapkan bahan baku sesuai *Bill of Materials* (BOM), memindai barcode, dan menekan **`Issue Materials to Production`** untuk memindahkan barang ke Barang Dalam Proses (*Work-in-Progress / WIP*).
- **Penerimaan Barang Jadi (*Finished Goods GRN*)**: Staf Gudang memeriksa standar mutu dan kuantitas hasil produksi, lalu mengeksekusi **`Receive Finished Goods`** guna menambah stok barang siap jual.

### 9.2 Modul Aset & Pemeliharaan: Inventaris Fisik & Servis Armada
Aktif pada paket Business, Enterprise, dan Custom:
- **Daftar Aset Fisik (*Asset Register*)**: Memantau peralatan cabang (forklift, timbangan digital, printer barcode, kendaraan pick-up), mencetak label barcode (*Asset Tag*), dan memindai barcode inventaris tahunan.
- **Jadwal Servis (*Maintenance Schedule*)**: Memantau jadwal pemeliharaan armada dan menerbitkan tiket servis kerusakan alat (*Maintenance Request*).
- **Usulan Pelepasan Aset Rusak (*Asset Disposal Request*)**: Staf Gudang membuat draf pelepasan alat yang rusak total. Draf diverifikasi nilai bukunya oleh Akuntan dan disetujui oleh Manajer Cabang atau Tenant Admin.

---

## 10. Matriks Penegakan SoD & Kode Respons Backend

Seluruh transaksi Staf Gudang divalidasi oleh kontrak API backend dan aturan pemisahan tugas ([PRD 07](./07-rbac-kontrak-backend-dan-rule-sod.md#tabel-24-kode-aturan-kanonik-sod-rulecode) & [PRD 10 §B.2](./10-tabel-keputusan-sod.md#b2-matriks-keputusan-sod-lintas-profil--kondisi-peran)).

### 10.1 Kode Pemblokiran SoD (`RuleCode`) & Validasi Keamanan (`SecurityErrorCode`)

| Kode Respons Backend | Tipe Kontrak | HTTP Status | Kondisi Pemicu di Antarmuka Staf Gudang | Perilaku Antarmuka (UI Action & Modal) |
|---|---| :---: | :--- | :--- |
| **`SOD_SELF_APPROVAL`** | `RuleCode` | `403 Forbidden` | (1) Pembuat draf Branch Transfer mencoba menerima kiriman di cabang tujuan.<br>(2) Staf Sales merangkap gudang mencoba mendispatch pesanan buatannya.<br>(3) Staf Gudang mencoba menyetujui selisih opname buatannya. | Tombol dinonaktifkan (*disabled*). Jika dipaksa via API, sistem memunculkan modal penolakan SoD: *"You created this transaction, so you cannot approve/verify/receive it."* |
| **`SOD_NO_INDEPENDENT_CHECKER`** | `RuleCode` | `403 Forbidden` | Cabang tidak memiliki approver aktif saat Staf Gudang mengajukan draf opname atau transfer cabang. | Draf dialihkan otomatis ke antrean Tenant Admin (`Approvals > Needs my decision`). UI menampilkan badge: *"No branch approver available. Escalated to Tenant Admin."* |
| **`BRANCH_CONTEXT_MISMATCH`** | `SecurityErrorCode` | `403 Forbidden` | Upaya membaca atau memutasi stok milik cabang lain di luar `users.branch_id`. | Ditolak seketika oleh middleware RLS. UI me-redirect ke dashboard cabang asal dengan toast pesan error konteks cabang. |
| **`STRICT_TA_CREATE_BLOCKED`** | `RuleCode` | `403 Forbidden` | Tenant Admin mencoba membuat transaksi fisik langsung di cabang pada Profil Ketat. | Pengecualian hanya berlaku pada protokol *Emergency Stock Relocation* dengan melampirkan berkas BAP penutupan cabang. |
| **`SUBSCRIPTION_READ_ONLY_BRANCH`** | `RuleCode` | `403 Forbidden` | Upaya mencatat GRN, mendispatch DO, atau menyimpan hasil opname saat langganan berstatus *Suspended*. | Tombol mutasi dinonaktifkan. Mengklik tombol memicu modal informasi: *"Workspace is in read-only mode. Contact your Tenant Admin to restore subscription."* |
| **`SUBSCRIPTION_HARD_SUSPENDED`** | `RuleCode` | `403 Forbidden` | Akun tenant berstatus *Hard Suspended* akibat gagal bayar melewati masa tenggang. | Sesi login ditolak total. Layar login menampilkan penolakan pemblokiran akun. |
| **`MODULE_NOT_IN_PLAN`** | `RuleCode` | `403 Forbidden` | Upaya mengakses modul add-on (misal Manufaktur pada paket Basic). | Mengembalikan error HTTP `403 Forbidden` (`MODULE_NOT_IN_PLAN`). Menu disembunyikan sepenuhnya dari navigasi sidebar. |

### 10.2 Event Sinkronisasi Inventori Non-Blokir (`InventorySyncEventCode`)

| Kode Event Backend | Tipe Kontrak | HTTP Status | Kondisi Pemicu | Perilaku Antarmuka |
|---|---| :---: | :--- | :--- |
| **`OPNAME_CONCURRENT_OFFLINE_TX`** | `InventorySyncEventCode` | `200 OK` | Transaksi kasir POS offline terjadi di antara `opname.started_at` dan `line.counted_at`. | Sistem menyesuaikan baseline opname tanpa memotong ganda stok fisik dan mengirim notifikasi ke antrean review Akuntan/Manajer. |

---

## 11. Standar UI/UX, Aksesibilitas WCAG 2.1 AA, & Optimasi Handheld

Desain antarmuka Staf Gudang mematuhi standar desain repositori ([PRD 08](./08-standar-ui-ux-dan-metrik.md)):

### 11.1 Konsistensi Desain Visual
- **Skema Warna Logistik**: Menggunakan palet standar Tailwind (`#FFFFFF` background, `#F5F5F5` card surface, `#E5E5E5` border garis tipis, `#0A0A0A` teks utama, dan `#171717` dark badge untuk Staf Gudang).
- **Kebersihan Tampilan**: Sidebar tidak memuat label ornamen `View Only` atau `Read Only`. Menu yang diizinkan tampil bersih, dan menu terlarang dihilangkan dari DOM.

### 11.2 Aksesibilitas WCAG 2.1 AA & Pembaca Layar
- Rasio kontras teks terhadap latar belakang minimal **4.5:1** (teks standar) dan **3.0:1** (elemen grafis aktif).
- Seluruh formulir dan tabel pemindaian dilengkapi atribut `aria-label`, `aria-describedby`, serta navigasi keyboard penuh:
  - Tombol **`Tab`**: Berpindah antar-kolom kuantitas barang secara sekuensial.
  - Tombol **`Enter`**: Mengonfirmasi baris pemindaian barcode tanpa menyentuh mouse/layar.
  - Tombol **`Escape`**: Menutup dialog popover atau membatalkan sesi pemindaian aktif.

### 11.3 Status Komponen Antarmuka & Kinerja Responsif
1. **Skeleton Loading**: Pemuatan katalog dan antrean pengiriman menyajikan animasi kerangka (*skeleton shimmer*) berdimensi presisi guna menjaga *Cumulative Layout Shift* (CLS) $< 0.1$.
2. **Empty State Edukatif**:
   - Antrean penerimaan kosong: *"Tidak ada PO vendor yang menunggu penerimaan fisik saat ini. Barang baru akan muncul saat tim Purchasing menerbitkan PO yang disetujui."*
   - Antrean pengiriman kosong: *"Semua pesanan pelanggan telah dipenuhi dan dikirim. Istirahat sejenak atau lakukan pengecekan stok rak!"*
3. **Konfirmasi Aksi Destruktif**: Pembatalan sesi opname atau penolakan kiriman rusak wajib melalui dialog konfirmasi dengan tombol merah kontras dan input alasan pembatalan.
4. **Target Performa**: Waktu muat halaman katalog dan antrean pengiriman memenuhi target **Largest Contentful Paint (LCP) $\le 2.5$ detik** dan **Interaction to Next Paint (INP) $\le 200$ ms** pada perangkat tablet acuan (Samsung Galaxy Tab A9 / Android 13) sesuai prasyarat Gate 5.

---

> 🔗 **Dokumen Terkait**:
> - [01-ringkasan-tujuan-dan-peran.md](./01-ringkasan-tujuan-dan-peran.md) · Ringkasan 8 Peran Cabang & Arsitektur Sesi
> - [02-arsitektur-informasi-dan-navigasi.md](./02-arsitektur-informasi-dan-navigasi.md) · Struktur Navigasi & Matriks Akses Sidebar
> - [05-alur-inventory-purchasing-finance-payroll.md](./05-alur-inventory-purchasing-finance-payroll.md) · Alur GRN, Opname `counted_at`, & Transfer Cabang
> - [07-rbac-kontrak-backend-dan-rule-sod.md](./07-rbac-kontrak-backend-dan-rule-sod.md) · Kontrak API Backend & 24 Kode Kanonik SoD
> - [10-tabel-keputusan-sod.md](./10-tabel-keputusan-sod.md) · Matriks Tunggal Keputusan Pemisahan Tugas (SoD)
> - [assets/new_japra.pen](../../assets/new_japra.pen) · Berkas Visual Master 10 Varian Sidebar (`04-Warehouse-Sidebar.html`)
