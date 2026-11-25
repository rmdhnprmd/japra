> **Bagian dari**: [PRD UI/UX – ERP/POS SaaS Multi-Cabang](./00-index-dan-changelog.md)  
> **Navigasi**: ← [01-ringkasan-tujuan-dan-peran.md](./01-ringkasan-tujuan-dan-peran.md) | [📋 Indeks Utama PRD](./00-index-dan-changelog.md) | [03-alur-onboarding-dashboard-dan-approval.md](./03-alur-onboarding-dashboard-dan-approval.md) →

## 5. Arsitektur Informasi dan Navigasi

### 5.1 Struktur Utama Antarmuka

Antarmuka JapraERP menerapkan tata letak tiga zona: sidebar kiri, header atas, dan area konten utama.
- **Masukan Render Sidebar**: Mesin perender menyusun sidebar dari tiga data: peran pengguna, modul aktif di cabang, dan paket langganan tenant.
- **Penyaringan Akses**: Sistem menyembunyikan menu di luar hak akses pengguna. Menu yang sah tetapi berada di luar paket langganan tampil dengan label peningkatan (*Upgrade*) khusus bagi Tenant Admin.

---

### 5.2 Sidebar per Peran Pengguna

Desain visual 10 varian sidebar mengacu pada berkas master [`new_japra.pen`](../../assets/new_japra.pen) menggunakan nomenklatur kanonik berikut (memenuhi prasyarat Gate 3 pada [PRD 09 §13.1](./09-prasyarat-gate-v1-dan-lampiran.md#gate-3-penyelesaian-desain-visual-sidebar-10-peran-status-terpenuhi-penuh--lulus)):
1. Tenant Admin: [13 varian visual](./16-spesifikasi-halaman-admin-tenant.md) (`01-Tenant-Admin-Sidebar.html`).
2. Manajer Cabang: [11 varian visual](./17-spesifikasi-halaman-branch-manager.md) (`02-Branch-Manager-Sidebar.html`).
3. Super Admin Platform: [9 varian visual](./15-spesifikasi-konsol-super-admin-platform.md) (`00-Super-Admin-Sidebar.html`).
4. Tujuh peran cabang: Akuntan (`03-Accountant-Sidebar.html`), Staf Gudang (`04-Warehouse-Sidebar.html`), Staf Purchasing (`05-Purchasing-Sidebar.html`), Staf Sales (`06-Sales-Sidebar.html`), HR (`07-HR-Sidebar.html`), Kasir POS (`08-Cashier-POS-Sidebar.html`), dan Staf Manajemen Proyek (`09-Project-Management-Sidebar.html`).

#### Matriks Akses Modul Sidebar per Peran (Tenant & Cabang)

Keterangan:
- **Penuh**: Akses lihat, buat, dan ubah sesuai wewenang peran.
- **View**: Akses lihat pengawasan (*supervisory view-only*).
- **Terbatas**: Akses sub-item atau aksi tertentu sesuai batasan peran.
- **—**: Menu disembunyikan sepenuhnya dari DOM.

| Grup & Menu Sidebar | Tenant Admin | Manajer Cabang | Akuntan | Staf Sales | Staf Purchasing | Staf Gudang | HR | Kasir | Staf Proyek |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Operations: Approvals** | Penuh (`Needs my decision`, `Payroll final`, `History`) | Penuh (`Pending`, `Escalated`, `History`) | — | — | — | — | — | — | — |
| **Operations: Dashboard** | Penuh (`Overview`, `Analytics`) | Penuh (`Overview`, `Analytics`, `Reports` view) | Ringkasan tugas | Ringkasan tugas | Ringkasan tugas | Ringkasan tugas | Ringkasan tugas | — (Langsung ke POS) | Ringkasan tugas |
| **Operations: Sales** | View | Penuh | Terbatas (`Invoices`, `Credit Notes`, `Customers`) | Terbatas (`Quotations`, `SO`, `Credit Notes`, `Customers`) | — | — | — | — | — |
| **Operations: Purchasing** | View | Penuh (`PO`, `Goods Received`, `Bills`, `Suppliers`) | Terbatas (`Verify Bills`, `View PO/GRN/Suppliers`, `Create Bills` manual fallback) | — | Penuh (`PO`, `Supplier Bills`, `Suppliers`; tanpa `GRN`) | Terbatas (`Goods Received` bila modul aktif) | — | — | — |
| **Operations: Inventory** | View | Penuh (termasuk fallback transfer & opname) | Terbatas (`View` & Review Tab `Concurrent Offline Sales`) | View (cek stok) | View (cek stok) | Penuh (`Products`, `Stock Movements`, `Stock Opname`, `Branch Transfer`) | — | — | — |
| **Operations: Finance** | View | Terbatas (anti-self-action & fallback saat 0 Akuntan) | Penuh (`AR`, `AP`, `Cash & Bank`, `Journal Entries`, `COA`, `Tax`) | — | — | — | — | — | — |
| **Operations: HR & Payroll** | View | Terbatas (`Staff`, `Attendance`, `Shifts`, `Leave`; fallback draf payroll staf non-manajer bila 0 HR & 0 Akuntan) | Terbatas (Verifikasi payroll; atau fallback draf bila 0 HR) | — | — | — | Penuh (`Staff`, `Attendance`, `Shifts`, `Leave`, `Payroll`) | — | — |
| **Add-on: Point of Sale** | View (`Z-Reports`, `Sync Resolution`, `Quarantined Batches`) | Terbatas (`Z-Reports`, `Force Close Shift`, `Sync Resolution`, `Cover shift`) | Terbatas (`Z-Reports` view, rekonsiliasi `Quarantined Batches`) | — | — | — | — | Penuh (Register, Orders, Shift, Close Register) | — |
| **Add-on: Manufacturing** | View | Penuh (cabang Mfg) | Terbatas (View HPP/biaya) | — | View (kebutuhan bahan) | Terbatas (bahan & barang jadi) | — | — | — |
| **Add-on: Projects & Timesheets** | View | Penuh (cabang Jasa/Agensi) | Terbatas (Create Invoice & Verify AR) | — | — | — | View (rekap jam) | — | Penuh (`Projects`, `Timesheets`) |
| **Add-on: CRM & Loyalty** | View | Penuh | — | Terbatas (`Leads`, `Loyalty & Points`) | — | — | — | Terbatas (cek poin kasir online) | — |
| **Add-on: Asset & Maintenance** | View | Penuh | Terbatas (Verify penyusutan) | — | — | Penuh (fisik & jadwal) | — | — | — |
| **Add-on: Sales Channels** | View | Penuh | Terbatas (Verify settlement & rekonsiliasi) | Penuh (`Channels`, `Orders`) | — | — | — | — | — |
| **Workspace & System** | Penuh | — | — | — | — | — | — | — | — |

#### Ketentuan Khusus Peran dan Tampilan Navigasi
1. **Navigasi Kasir POS**: Kasir murni beroperasi di antarmuka POS lokal (Top Bar & Drawer kasir) tanpa sidebar ERP. Pengguna yang memegang peran gabungan (misalnya Manajer merangkap Kasir via *Cover shift*) melihat sidebar ERP beserta menu POS yang relevan.
2. **Super Admin Platform**: Beroperasi di portal terisolasi `admin.japra.com` dengan 5 peran internal dan 8 menu kanonik: `Tenants`, `Plans & Pricing`, `Subscriptions & Invoices`, `Module Catalog`, `Compliance & Audits`, `Support & Impersonate`, `Public Site & Company Profile` (Opsi B CMS terstruktur via role `app_platform_cms` tanpa `BYPASSRLS`), dan `System` ([PRD 15](./15-spesifikasi-konsol-super-admin-platform.md)).
3. **Aturan Deputy Approver**:
   - Sidebar Deputy menampilkan kartu indikator `"Acting as Deputy until [Date]"`.
   - Secara bawaan, Deputy hanya dapat mengakses submenu **`Needs my decision`** dan **`History`** pada menu Approvals lintas cabang.
   - Submenu **`Payroll final` terkunci secara bawaan** (*disabled* berikon gembok) demi kerahasiaan data gaji, kecuali Tenant Admin mencentang opsi izin eksplisit `Grant access to Payroll Final Approval`. Baris gaji Deputy sendiri dan pejabat eksekutif lain tetap disembunyikan.
   - Eksekusi mutasi uang riil kas/bank (*Executive Emergency Settlement* dan Langkah 4 *Record Payroll Disbursement*) terkunci secara bawaan, kecuali Tenant Admin mencentang izin eksplisit `Grant Bank Settlement & Payroll Disbursement Authority`.
   - Deputy tidak dapat mengakses menu `Workspace` dan `System`.
4. **Penggabungan Multi-Peran**: Sistem menggabungkan (*union*) menu yang berhak diakses dan mengelompokkannya per modul sesuai urutan baku sidebar tanpa duplikasi item.
5. **Antrean Usulan Staf (`My submissions`)**: Peran pelaksana (*maker*) memantau status usulan dokumen melalui tab `My submissions` di dalam modul masing-masing dan widget ringkasan pada dashboard.
6. **Menu Profil Pribadi (`Profile > Security` — `/profile/security`)**: Seluruh pengguna web ERP (Tenant Admin dan 7 peran back-office) mengakses pengaturan profil pribadi, ubah kata sandi, 2FA pribadi, dan reset PIN POS Manajer Cabang melalui menu avatar di pojok bawah sidebar (terpisah dari menu `System` eksklusif Tenant Admin).

---

### 5.3 Konteks Cabang, Zona Waktu, dan Penempatan Banner

1. **Header Atas & Pemilih Konteks**:
   - Tenant Admin mengontrol filter data melalui pemilih konteks di atas sidebar (`All business units` atau `Viewing: [Unit] > [Branch]`).
   - Peran cabang terikat ke satu cabang fisik dan tidak memiliki pemilih cabang (kecuali pemilih *read-only* saat aktif sebagai Deputy Approver).
2. **Mode Pengawasan Tenant Admin**:
   - Menampilkan label pemilih konteks `"Viewing: [Unit] > [Branch]"` dan badge **`View Only`** pada header grup menu `OPERATIONS` dan `ADD-ON MODULES`.
   - Seluruh tombol mutasi dinonaktifkan, kecuali saat Tenant Admin merangkap Manajer Cabang pada profil Ringan (`"Acting as Branch Manager: [Branch]"`).
3. **Standar Desain Badge dan Larangan Polusi Visual**:
   - Sistem tidak menggunakan badge bernama `Read Only` pada navigasi sidebar.
   - Badge `View Only` bersifat eksklusif untuk Tenant Admin. Seluruh 8 peran cabang tidak pernah melihat badge `View Only` maupun `Read Only` di sidebar.
   - Sistem melarang penempelan ikon gembok pada sub-item saat akun berstatus *Suspended*. Pengguna pada status *Suspended (Read-only)* tetap berhak membuka menu dan mengekspor laporan.
   - Ikon gembok pada sidebar hanya digunakan untuk dua kondisi:
     1. **Modul Terkunci Paket (*Locked Module*)**: Pada sidebar Tenant Admin paket Basic untuk add-on non-POS, disertai badge pill **`Upgrade`**.
     2. **Privasi Gaji Deputy Approver**: Pada submenu `Approvals > Payroll final` saat penugasan Deputy tidak mencakup izin data gaji.
4. **Zona Waktu Cabang (*Branch Timezone*)**:
   - Setiap cabang menetapkan atribut zona waktu (`Asia/Jakarta` WIB, `Asia/Makassar` WITA, atau `Asia/Jayapura` WIT).
   - Seluruh transaksi, tenggat shift, dan laporan Z-Report dicatat serta ditampilkan mengacu pada zona waktu cabang terkait. Tampilan lintas cabang menyertakan label zona waktu eksplisit (misal `14:30 WITA`).
5. **Penempatan Banner & Aturan Penumpukan (*Banner Stacking*)**:
   - **Kartu Status Sidebar (tepat di bawah pemilih konteks)**: Menampilkan maksimal 1 kartu status dengan urutan prioritas:
     1. `Account hard-suspended` (Merah Tua, tombol *"Pay to restore"* / *"Choose a plan"*).
     2. `Subscription suspended` (Oranye, tombol *"Pay now"* / *"Choose a plan"*).
     3. `Payment overdue / Grace Period` (Kuning, tombol *"Pay now"*).
     4. `Trial: [X] days left` (Kuning, tombol *"Choose a plan"*).
     5. `Acting as Deputy until [Date]` (Biru).
   - **Banner Sistem Teratas (Top System Banner di atas Header Halaman)**: Dibatasi maksimal 1 baris banner dengan urutan prioritas:
     1. Prioritas 0: `Support Session Request` (`"[Nama Super Admin] requests read-only support access"`).
     2. Prioritas 1: `Support session by [Nama] – [MM:SS remaining]` (Merah).
     3. Prioritas 2: `Approval preset / Setup reminder` (Netral).
     Peringatan lain yang aktif bersamaan ditampung di dalam pill popover **`+N more alerts`**.

---

### 5.4 Paket Langganan, Kuota, dan Urutan Navigasi

Paket menentukan batas unit bisnis, total cabang, kuota perangkat POS aktif per cabang, jenis unit usaha, dan ketersediaan modul add-on:

| Paket Langganan | Kuota Unit | Kuota Cabang Total | Kuota POS Aktif per Cabang | Jenis Unit Usaha | Modul Add-on | Aturan Approval | Ekspor Audit |
| :--- | :---: | :---: | :---: | :--- | :--- | :--- | :--- |
| **Trial (14 Hari)**| 1 | 1 | Maks. 2 perangkat | Bebas pilih 1 jenis saat onboarding | Seluruh add-on aktif untuk evaluasi | Lengkap | Tampil (CSV) |
| **Basic** | 2 | 4 | Maks. 2 perangkat (+ add-on extra device) | Dagang/retail dan Jasa | Hanya POS | Batas Manajer tunggal | Disembunyikan |
| **Business** | 3 | 9 | Maks. 5 perangkat (+ add-on extra device) | 4 Jenis (Mfg, Dagang, Agensi, Jasa) | Seluruh add-on standar | Multi-tier & SoD | Tampil (CSV) |
| **Enterprise** | Sesuai Kontrak | Sesuai Kontrak | Sesuai Kontrak | Seluruh jenis unit | Seluruh add-on standar | Lengkap + SLA | Lengkap (CSV, XLSX) |
| **Custom** | Kustom Bebas | Kustom Bebas | Kustom Bebas | Seluruh jenis + Alur Khusus | Seluruh add-on + Bespoke modules | Kustom Bebas | Streaming SIEM/S3 |

Urutan baku grup dan menu pada sidebar Tenant Admin:
1. **Operations**: `Approvals`, `Dashboard`, `Sales`, `Purchasing`, `Inventory`, `Finance`, `HR & Payroll`.
2. **Add-on Modules**: `Point of Sale`, `Manufacturing`, `Projects & Timesheets`, `CRM & Loyalty`, `Asset & Maintenance`, `Sales Channels`, serta modul kustom.
3. **Workspace**: `Units & Branches`, `Members`, `Roles & Permissions`, `Controls & SoD`, `Billing`, `Activity Log`, `Integrations & API`.
4. **System**: `Settings` (`Company`, `Modules`, `Tax & Currency`, `Data & Export`, `Account Security`, `Security & SSO`), `Priority Support 24/7`.

#### Perilaku Agregat Mode `All business units`
Saat Tenant Admin memilih konteks `All business units`:
- Sidebar menampilkan gabungan (*union*) dari modul yang aktif di seluruh unit bisnis.
- Halaman operasional menyajikan tabel agregat lintas cabang dengan kolom **`Unit & Branch`** dan barisan filter cepat. Modul yang hanya aktif di sebagian cabang menyertakan label informasi `"Showing [X] of [Y] branches where [Module] is active"`.
- Menu `Branch Transfer` tampil ketika minimal satu unit bisnis memiliki $\ge 2$ cabang aktif, **atau** ketika tenant paket `Business`, `Enterprise`, atau `Custom` mengoperasikan $\ge 2$ unit bisnis inventaris aktif (membuka sub-tab **`Internal Unit Transfer`** dan **`Inter-Unit Requisition`** di rute `/inventory/transfers` dengan isolasi baca terbatas pada `origin_branch_id` atau `destination_branch_id` cabang pengguna).
  - *Catatan*: Paket `Basic` (maks. 2 unit Dagang/Jasa, 4 cabang) hanya membuka `Internal Unit Transfer` saat salah satu unit memiliki $\ge 2$ cabang aktif; tab `Inter-Unit Requisition` dikunci khusus paket `Business`, `Enterprise`, dan `Custom`.

---

#### 5.4.1 Matriks Detail Ketersediaan Sub-Item Sidebar: Hak Akses Peran × Paket Langganan

| Grup | Menu Utama | Sub-Item Sidebar | Peran yang Berhak Mengakses | Trial | Basic | Business | Enterprise | Custom | Keterangan Teknis & Batasan UI |
| :--- | :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **Operations** | **Approvals** | `Needs my decision` | Tenant Admin (dan Deputy aktif) | Aktif | Aktif | Aktif | Aktif | Aktif | Counter antrean keputusan. Basic terbatas batas tunggal; tier lain mendukung multi-tier. |
| | | `Payroll final` | Tenant Admin (Deputy khusus staf reguler jika berizin) | Aktif | Aktif | Aktif | Aktif | Aktif | Otorisasi transfer gaji. Terkunci untuk Deputy tanpa izin eksplisit; sub-batch *Executive* & *Owner Payroll* selalu terblokir mutlak dari Deputy. |
| | | `History` | Tenant Admin, Manajer Cabang | Aktif | Aktif | Aktif | Aktif | Aktif | Riwayat keputusan dokumen dengan filter status dan tanggal. |
| | *(Cabang)* | `Pending` & `Escalated` | Manajer Cabang | Aktif | Aktif | Aktif | Aktif | Aktif | Pengganti antrean keputusan khusus di cabang. |
| **Operations** | **Dashboard** | `Overview` | Seluruh peran (kecuali Kasir) | Aktif | Aktif | Aktif | Aktif | Aktif | Ringkasan KPI dan antrean kerja tugas harian. |
| | | `Analytics` | Tenant Admin, Manajer Cabang | Aktif | Aktif | Aktif | Aktif | Aktif | Grafik performa penjualan dan komparasi laba kotor. |
| | *(Cabang)* | `Reports` | Manajer Cabang | Aktif | Aktif | Aktif | Aktif | Aktif | Laporan operasional internal cabang (view-only). |
| **Operations** | **Sales** | `Quotations` | Tenant Admin (View), Manajer, Sales | Aktif | Aktif | Aktif | Aktif | Aktif | Penawaran harga B2B/B2C dan konversi ke Sales Order. |
| | | `Sales Orders` | Tenant Admin (View), Manajer, Sales | Aktif | Aktif | Aktif | Aktif | Aktif | Pengelolaan pemenuhan pesanan penjualan pelanggan. |
| | | `Invoices` | Tenant Admin (View), Manajer, Akuntan | Aktif | Aktif | Aktif | Aktif | Aktif | Faktur penagihan AR. Disembunyikan dari Staf Sales demi SoD. |
| | | `Credit Notes` | Tenant Admin (View), Manajer, Akuntan, Sales | Aktif | Aktif | Aktif | Aktif | Aktif | Retur penjualan dan penyesuaian piutang buku besar. |
| | | `Customers` | Tenant Admin (View), Manajer, Akuntan, Sales | Aktif | Aktif | Aktif | Aktif | Aktif | Direktori pelanggan dan ketentuan termin kredit. |
| **Operations** | **Purchasing** | `Purchase Orders`| Tenant Admin (View), Manajer, Purchasing, Akuntan (View) | Aktif | Aktif | Aktif | Aktif | Aktif | Pembuatan PO ke pemasok. Disembunyikan dari Sales, Gudang, HR. |
| | | `Goods Received` | Tenant Admin (View), Manajer (fallback), Gudang, Akuntan (View) | Kondisional | Kondisional | Kondisional | Kondisional | Kondisional | Penerimaan fisik barang. Disembunyikan dari Purchasing demi SoD. Hanya aktif bila modul Inventory aktif. |
| | | `Supplier Bills` | Tenant Admin (View), Manajer, Purchasing (Draft), Akuntan (Match/AP) | Aktif | Aktif | Aktif | Aktif | Aktif | Verifikasi tagihan vendor via *3-way matching* dan pengakuan utang. |
| | | `Suppliers` | Tenant Admin (View), Manajer, Purchasing, Akuntan (View) | Aktif | Aktif | Aktif | Aktif | Aktif | Direktori pemasok dan riwayat pengadaan barang. |
| **Operations** | **Inventory** | `Products` | Tenant Admin (View), Manajer, Gudang, Akuntan (View), Sales (Stok), Purchasing (Stok) | Kondisional | Kondisional | Kondisional | Kondisional | Kondisional | Katalog SKU fisik, harga, dan posisi rak. Aktif hanya pada unit Dagang dan Manufaktur. |
| | | `Stock Movements`| Tenant Admin (View), Manajer, Gudang, Akuntan (View) | Kondisional | Kondisional | Kondisional | Kondisional | Kondisional | Riwayat mutasi persediaan, termasuk tab `Outbound Deliveries & Returns` untuk dispatch pesanan penjualan. |
| | | `Stock Opname` | Tenant Admin (View), Manajer, Gudang (Hitung), Akuntan (Review) | Kondisional | Kondisional | Kondisional | Kondisional | Kondisional | Audit fisik berbasis stempel waktu `counted_at` dan tab rekonsiliasi penjualan POS offline bersamaan. |
| | | `Branch Transfer`| Tenant Admin (View), Manajer, Gudang (termasuk Requester Inter-Unit) | — | Kondisional | Kondisional | Kondisional | Kondisional | Transfer stok internal cabang (`activeBranchesInUnitCount >= 2`) dan tab `Inter-Unit Requisition` (`Business`/`Enterprise`/`Custom` saat `activeInventoryUnitsCount >= 2`). Disembunyikan pada Trial. |
| **Operations** | **Finance** | `AR, AP, Kas, Jurnal, COA, Pajak` | Tenant Admin (View), Akuntan, Manajer (terbatas anti-self-action & fallback) | Aktif | Aktif | Aktif | Aktif | Aktif | Pembukuan buku besar, rekonsiliasi bank, jurnal *append-only*, dan penguncian periode akuntansi. |
| **Operations** | **HR & Payroll** | `Staff, Absensi, Shifts, Cuti` | Tenant Admin (View), Manajer, HR | Aktif | Aktif | Aktif | Aktif | Aktif | Manajemen karyawan dan jam kerja. Aksi `Reset Staff Credentials` khusus untuk Manajer Cabang. |
| | | `Payroll` | Tenant Admin (Final/Disbursement), HR (Draft), Akuntan (Verifikasi/Fallback), Manajer (Fallback non-manajer bila 0 HR & 0 Akuntan) | Aktif | Aktif | Aktif | Aktif | Aktif | Perhitungan slip gaji, PPh 21, dan BPJS. Disembunyikan dari Manajer Cabang secara default demi privasi. |
| **Add-on** | **Point of Sale**| `Closing & Z-Reports` | Tenant Admin (View), Manajer, Akuntan (View) | Aktif | Aktif | Aktif | Aktif | Aktif | Rekap tutup kas harian dan eksekusi `Force Close Shift` atas shift kasir yang ditinggalkan. |
| | | `Sync Resolution`| Tenant Admin (View), Manajer, Akuntan (View) | Aktif | Aktif | Aktif | Aktif | Aktif | Resolusi batch transaksi kasir offline yang gagal sinkronisasi. |
| | | `Quarantined Batches` | Tenant Admin (View), Akuntan (Rekonsiliasi), Manajer (View) | Aktif | Aktif | Aktif | Aktif | Aktif | Rekonsiliasi transaksi offline yang kedaluwarsa (>30 hari) atau pasca pemulihan suspensi sistem. |
| | | *Aplikasi Kasir* | Kasir (Penuh), Manajer (saat Cover Shift aktif) | Aktif | Aktif | Aktif | Aktif | Aktif | Aplikasi transaksi kasir dengan penyimpanan offline IndexedDB hingga 72 jam. |
| **Add-on** | **Manufacturing**| `BOM & Work Orders` | Tenant Admin (View), Manajer, Gudang (Bahan/FG), Purchasing (Kebutuhan), Akuntan (HPP) | Aktif | **TA: Upgrade; Cabang: —** | Aktif | Aktif | Aktif | Perintah kerja dan perakitan barang di cabang Manufaktur. Pada Basic berlabel `Upgrade` di TA dan disembunyikan dari cabang. |
| **Add-on** | **Projects** | `Projects & Timesheets` | Tenant Admin (View), Manajer, Staf Proyek, Akuntan (Billing), HR (Jam) | Aktif | **TA: Upgrade; Cabang: —** | Aktif | Aktif | Aktif | Pengelolaan penugasan proyek klien dan tagihan termin. Peran Staf Proyek dinonaktifkan pada paket Basic. |
| **Add-on** | **CRM & Loyalty** | `Leads, Loyalty, Vouchers` | Tenant Admin (View), Manajer, Sales, Kasir (Poin) | Aktif | **TA: Upgrade; Cabang: —** | Aktif | Aktif | Aktif | Pipeline prospek, tingkatan anggota, dan kupon diskon. |
| **Add-on** | **Asset** | `Assets & Maintenance` | Tenant Admin (View), Manajer, Gudang, Akuntan (Penyusutan) | Aktif | **TA: Upgrade; Cabang: —** | Aktif | Aktif | Aktif | Inventaris aset fisik cabang dan tiket servis armada/mesin. |
| **Add-on** | **Sales Channels**| `Channels & Orders` | Tenant Admin (View), Manajer, Sales, Akuntan (Settlement) | Aktif | **TA: Upgrade; Cabang: —** | Aktif | Aktif | Aktif | Integrasi marketplace (Shopee, Tokopedia, TikTok Shop) dan rekonsiliasi pencairan saldo. |
| **Workspace** | **Entitas & User**| `Units, Members, Roles, Controls` | **Hanya Tenant Admin** | Aktif | Aktif | Aktif | Aktif | Aktif | Tata kelola struktur cabang, pengguna, RBAC, dan matriks SoD. Disembunyikan dari seluruh staf cabang. |
| | **Billing & Audit** | `Billing, Activity Log` | **Hanya Tenant Admin** | Aktif | Aktif | Aktif | Aktif | Aktif | Pengaturan pembayaran langganan dan log audit transaksi. Fitur ekspor audit disembunyikan pada Basic. |
| | **Integrasi** | `API Keys & Webhooks` | **Hanya Tenant Admin** | Preview | — | — | Aktif | Dedicated | Manajemen token REST API dan integrasi sistem eksternal. Eksklusif Enterprise dan Custom. |
| **System** | **Settings** | `Company, Modules, Tax, Security` | **Hanya Tenant Admin** | Aktif | Aktif | Aktif | Aktif | Aktif | Konfigurasi profil hukum, pajak, ekspor data, dan keamanan 2FA/PIN. Tetap aktif saat akun ditangguhkan. |
| | **SSO & Support** | `Security & SSO, Priority Support` | **Hanya Tenant Admin** | Preview | — | — | Aktif | Dedicated | Integrasi SSO (SAML/OIDC) dan jalur darurat bantuan teknis 24/7 dengan jaminan SLA. |

---

#### 5.4.2 Matriks Ringkasan Tampilan Sidebar per Peran per Paket Langganan

| Peran Pengguna | Trial (14 Hari) | Basic Tier | Business Tier | Enterprise Tier | Custom Tier |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1. Tenant Admin** | Seluruh modul aktif (view-only), tanpa Branch Transfer, Workspace & System aktif penuh, API/SSO preview | Modul inti aktif (view-only); add-on non-POS berlabel `Upgrade`; Workspace aktif (tanpa Audit Export, API, SSO) | Modul inti dan 6 add-on aktif penuh; SoD & Audit Export aktif; tanpa API/SSO | Seluruh fitur aktif + Integrations & API + Security & SSO + Priority Support 24/7 | Seluruh fitur Enterprise + Bespoke Add-ons + Dedicated API + BYOK KMS + Dedicated TAM |
| **2. Manajer Cabang** | Seluruh modul cabang aktif (Pending/Escalated, Reports, Sales, Purchasing, Inventory, Finance terbatas, HR, seluruh Add-on) | Modul inti aktif + POS (Z-Reports, Sync Resolution, Void/Anomaly, Cover Shift). Seluruh add-on non-POS disembunyikan penuh | Modul inti + seluruh 6 add-on cabang aktif sesuai jenis unit usaha cabang | Sama dengan Business (skala cabang) | Sama dengan Enterprise + sub-item modul kustom bila ditugaskan ke cabang |
| **3. Akuntan** | Finance penuh, Sales (Invoice/Credit Note), Purchasing (Bills/Match), POS (Z-Report/Karantina), Payroll (Verifikasi) | Finance penuh, Sales, Purchasing, POS, Payroll. Seluruh add-on non-POS disembunyikan penuh | Finance penuh + sub-item finansial seluruh add-on (HPP Mfg, Tagihan Proyek, Depresiasi Aset, Settlement) | Sama dengan Business | Sama dengan Business + verifikasi pembukuan modul kustom bila ada |
| **4. Staf Sales** | Sales (`Quotations`, `SO`, `Credit Notes`, `Customers`), Inventory view stok, CRM, Channels | Sales (`Quotations`, `SO`, `Credit Notes`, `Customers`), Inventory view stok. CRM & Channels disembunyikan | Sales + CRM & Loyalty + Sales Channels aktif penuh | Sama dengan Business | Sama dengan Business + portal B2B kustom bila ada |
| **5. Staf Purchasing** | Purchasing (`PO`, `Bills`, `Suppliers`; tanpa `GRN`), Inventory view stok, Manufacturing view BOM | Purchasing (`PO`, `Bills`, `Suppliers`), Inventory view stok. Manufacturing disembunyikan | Purchasing + Manufacturing (kebutuhan bahan) aktif | Sama dengan Business | Sama dengan Business + konektor EDI vendor bila ada |
| **6. Staf Gudang** | Purchasing (`GRN`), Inventory (`Products`, `Movements`, `Opname`), Mfg bahan/FG, Asset fisik | Purchasing (`GRN`), Inventory (`Products`, `Movements`, `Opname`, `Branch Transfer` bila cabang $\ge 2$). Mfg & Asset disembunyikan | Seluruh logistik gudang + Mfg (bahan/FG) + Asset & Maintenance fisik aktif | Sama dengan Business | Sama dengan Business + modul WMS lanjutan bila ada |
| **7. HR** | HR & Payroll (`Staff`, `Absensi`, `Shifts`, `Cuti`, `Payroll`), Timesheets view jam | HR & Payroll (`Staff`, `Absensi`, `Shifts`, `Cuti`, `Payroll`). Projects & Timesheets disembunyikan | HR & Payroll + Projects & Timesheets (rekap jam kerja) aktif | Sama dengan Business | Sama dengan Business + integrasi HRIS eksternal bila ada |
| **8. Kasir** | Beroperasi di aplikasi POS; layar bayar mendukung cek poin loyalitas CRM | Beroperasi di aplikasi POS; beroperasi tanpa fitur poin CRM | Beroperasi di aplikasi POS; fitur poin loyalitas & voucher aktif | Sama dengan Business | Sama dengan Business + integrasi terminal bank kustom bila ada |
| **9. Staf Proyek** | Add-on Projects & Timesheets dan Dashboard aktif | **Peran dinonaktifkan** (paket Basic tidak mendukung modul proyek) | Add-on Projects & Timesheets aktif penuh di unit Jasa/Agensi | Sama dengan Business | Sama dengan Business + alur kerja proyek kustom bila ada |

---

#### 5.4.3 Dampak Perubahan Paket (Upgrade & Downgrade)

Perubahan paket langganan menyesuaikan kuota entitas dan visibilitas modul tanpa menghapus data historis:
1. **Trial $\to$ Basic**: Kuota menjadi maks. 2 unit (hanya Dagang & Jasa), 4 cabang, dan 2 POS/cabang. Add-on non-POS beralih status menjadi **`Locked Module`** (data aman, disembunyikan dari staf cabang, berlabel `Upgrade` di Tenant Admin). Peran Staf Proyek dinonaktifkan. Aturan persetujuan disederhanakan menjadi **1 kolom `Manager Limit` per jenis transaksi**.
2. **Trial $\to$ Business/Enterprise/Custom**: Seluruh add-on dan data Trial tetap aktif. Aturan persetujuan multi-tier dipertahankan. Enterprise dan Custom membuka Integrations & API, SSO, serta Priority Support.
3. **Basic $\to$ Business/Enterprise/Custom**: Kuota naik sesuai paket tujuan, keempat jenis unit terbuka, dan add-on yang sebelumnya berstatus `Locked Module` langsung aktif kembali beserta data historisnya.
4. **Downgrade (Enterprise/Custom $\to$ Business, atau Business $\to$ Basic)**: Unit dan cabang di atas kuota paket tujuan wajib dialihkan ke status **`Archived`** terlebih dahulu. Perangkat POS berlebih wajib di-*decommission* atau dialihkan ke add-on berbayar *extra POS device*. Penurunan ke Basic menyembunyikan ekspor audit dan add-on non-POS.

---

### 5.5 Resep Bawaan Modul per Jenis Unit Bisnis

Jenis unit bisnis yang dipilih saat onboarding menetapkan modul dan peran yang langsung aktif:

| Parameter | Dagang/Retail | Jasa | Manufaktur | Agensi |
| :--- | :---: | :---: | :---: | :---: |
| **Modul Inventory** | Ya | Tidak (`Goods Received` disembunyikan) | Ya | Tidak (`Goods Received` disembunyikan) |
| **Add-on Bawaan Aktif** | POS, CRM, Channels | Projects & Timesheets, CRM | Manufacturing, Asset | Projects & Timesheets, CRM |
| **Add-on Opsional** | Asset & Maintenance | POS, Asset & Maintenance | CRM & Loyalty | Asset & Maintenance |
| **Manajer, Akuntan, HR** | Aktif | Aktif | Aktif | Aktif |
| **Staf Purchasing** | Aktif | Aktif | Aktif | Opsional |
| **Staf Gudang** | Aktif | Tidak | Aktif | Tidak |
| **Kasir POS** | Aktif | Hanya bila POS aktif | Tidak | Tidak |
| **Staf Sales** | Aktif bila melayani B2B/PO | Aktif | Aktif | Aktif |
| **Staf Manajemen Proyek** | Tidak | Aktif (selain paket Basic) | Tidak | Aktif (selain paket Basic) |

---

### 5.6 Skema Navigasi Berbasis Data (DDNS) & Mesin Resolver

Sistem menerapkan **Data-Driven Navigation Schema (DDNS)** untuk menyusun hierarki menu dari satu sumber kebenaran deklaratif. Komponen sidebar berfungsi sebagai perender murni (*dumb renderer*) dari output **Navigation Resolver Engine**.

```mermaid
flowchart TD
    subgraph Inputs["Masukan Konteks Sesi"]
        A1["Peran Pengguna & Deputy Flag"]
        A2["Paket Langganan (Tier)"]
        A3["Modul Aktif Cabang / Unit"]
        A4["Kondisi Operasional (Jumlah Cabang Aktif)"]
    end

    subgraph Schema["Spesifikasi Deklaratif"]
        B1["DATA-DRIVEN NAVIGATION SCHEMA (DDNS)"]
    end

    subgraph Engine["Navigation Resolver Engine"]
        C1["1. Evaluasi Hak Akses Peran"]
        C2["2. Filter Workspace & System (Khusus TA)"]
        C3["3. Evaluasi Tier & Status Terkunci (Upgrade Pill vs Hide)"]
        C4["4. Evaluasi Modul Aktif Unit/Cabang"]
        C5["5. Evaluasi Aturan Kondisional Dinamis"]
        C6["6. Pemangkasan Grup & Header Kosong"]
        C1 --> C2 --> C3 --> C4 --> C5 --> C6
    end

    Inputs --> Engine
    Schema --> Engine
    Engine --> D["Resolved Navigation Tree"]
    D --> E["Sidebar UI Component"]
    D --> F["Route Guard Middleware"]
```

#### 5.6.1 Kontrak Antarmuka TypeScript

```typescript
export type UserRole =
  | 'TENANT_ADMIN'
  | 'BRANCH_MANAGER'
  | 'ACCOUNTANT'
  | 'SALES_STAFF'
  | 'PURCHASING_STAFF'
  | 'WAREHOUSE_STAFF'
  | 'HR_STAFF'
  | 'CASHIER'
  | 'PROJECT_STAFF';

export type SubscriptionTier = 'TRIAL' | 'BASIC' | 'BUSINESS' | 'ENTERPRISE' | 'CUSTOM';

export type NavGroupKey = 'OPERATIONS' | 'ADDONS' | 'WORKSPACE' | 'SYSTEM';

export type NavItemStatus =
  | 'ACTIVE'           // Berfungsi normal dan dapat diakses
  | 'VIEW_ONLY'        // Mode pengawasan (supervisory view-only)
  | 'LOCKED_UPGRADE'   // Terkunci dengan label pill "Upgrade" (hanya untuk TA pada paket Basic)
  | 'LOCKED_PRIVACY'   // Terkunci disabled dengan ikon gembok (misal: Payroll final pada Deputy)
  | 'PREVIEW'          // Label badge "Preview" fitur Enterprise pada masa Trial
  | 'HIDDEN';          // Dieliminasi 100% dari DOM

export interface WorkspaceContext {
  roles: UserRole[];
  isActingAsBranchManager: boolean;
  sandboxPreviewRole?: UserRole | null;
  isDeputyActive: boolean;
  deputyHasPayrollAccess: boolean;
  hasExportPermission: boolean;
  tier: SubscriptionTier;
  unitType: 'RETAIL' | 'SERVICES' | 'MANUFACTURING' | 'AGENCY' | 'ALL';
  activeModules: string[];
  activeBranchesInUnitCount: number;
  activeInventoryUnitsCount: number;
  hasMultiBranchUnit: boolean;
  branchHasHrOrAccountant: boolean;
  isAllUnitsView: boolean;
  isSuspended: boolean;
  isHardSuspended: boolean;
}

export interface NavSubItemSchema {
  id: string;
  label: string;
  href: string;
  roles: UserRole[] | '*';
  tiers: SubscriptionTier[];
  requiredModules?: string[];
  condition?: (ctx: WorkspaceContext) => boolean;
  lockedBehavior?: 'UPGRADE_PILL' | 'HIDE' | 'PREVIEW';
  badgeResolver?: (ctx: WorkspaceContext) => string | number | null;
}

export interface NavItemSchema {
  id: string;
  label: string;
  icon: string;
  href?: string;
  subItems?: NavSubItemSchema[];
  roles?: UserRole[] | '*';
  tiers?: SubscriptionTier[];
  requiredModules?: string[];
  condition?: (ctx: WorkspaceContext) => boolean;
  lockedBehavior?: 'UPGRADE_PILL' | 'HIDE' | 'PREVIEW';
}

export interface NavGroupSchema {
  id: NavGroupKey;
  label: string;
  viewOnlyHeaderBadge?: boolean;
  items: NavItemSchema[];
}

export type NavigationSchema = NavGroupSchema[];
```

#### 5.6.2 Tahapan Evaluasi Resolver Engine

Resolver Engine memproses item navigasi melalui 5 tahapan berurutan:
1. **Hak Akses Peran (*Role Entitlement*)**:
   - Menentukan himpunan peran aktif (`effectiveRoles`). Jika `ctx.sandboxPreviewRole` aktif, gunakan peran simulasi tersebut. Jika `isActingAsBranchManager === true`, gabungkan `['TENANT_ADMIN', 'BRANCH_MANAGER']`.
   - Pada mode Deputy aktif (`isDeputyActive === true`), submenu `Approvals` (`Needs my decision`, `History`, `Payroll final`) diizinkan lolos evaluasi peran.
   - Menu grup `WORKSPACE` dan `SYSTEM` otomatis berstatus **`HIDDEN`** jika peran pengguna tidak mencakup `TENANT_ADMIN`.
   - Item tanpa kecocokan peran pengguna berstatus **`HIDDEN`**. Multi-peran menghasilkan gabungan (*union*) menu.
2. **Paket Langganan (*Subscription Tier*)**:
   - Jika `tier` pengguna tidak terdaftar di konfigurasi `tiers` item:
     - Tenant Admin: Item berstatus **`LOCKED_UPGRADE`** jika `lockedBehavior === 'UPGRADE_PILL'`, **`PREVIEW`** jika paket Trial, atau **`HIDDEN`** jika `lockedBehavior === 'HIDE'`.
     - Peran Cabang: Item otomatis berstatus **`HIDDEN`** (dihilangkan dari DOM).
3. **Modul Aktif (*Module Activation*)**:
   - Jika modul pada `requiredModules` tidak terdaftar di `activeModules`, item berstatus **`HIDDEN`**. Mode `All business units` menerapkan aturan gabungan modul aktif.
4. **Aturan Kondisional Dinamis**:
   - `Branch Transfer`: Mengharuskan `ctx.tier !== 'TRIAL' && (ctx.activeBranchesInUnitCount >= 2 || (['BUSINESS', 'ENTERPRISE', 'CUSTOM'].includes(ctx.tier) && ctx.activeInventoryUnitsCount >= 2))`. Halaman `/inventory/transfers` menampilkan tab `Inter-Unit Requisition` hanya saat kondisi kedua terpenuhi.
   - `Payroll` Manajer Cabang: Terbuka khusus untuk menyusun draf staf non-manajer bila cabang memiliki 0 HR dan 0 Akuntan (`!ctx.branchHasHrOrAccountant`).
   - `Payroll final` Deputy: Menghasilkan status **`LOCKED_PRIVACY`** jika `deputyHasPayrollAccess === false` (serta selalu memblokir sub-batch gaji *Executive* dan *Owner*).
5. **Status Hard Suspended & Pemangkasan Grup Kosong**:
   - Pada kondisi `isHardSuspended === true`, seluruh item `OPERATIONS` dan `ADDONS` berstatus **`HIDDEN`**. Tenant Admin hanya dapat mengakses 4 rute pemulihan: `/workspace/billing`, `/workspace/units-branches`, `/settings/data-export`, dan `/settings/security`.
   - Jika seluruh sub-item berstatus `HIDDEN`, item induk menjadi `HIDDEN`. Jika seluruh item dalam grup `HIDDEN`, kontainer grup tidak dirender ke DOM.

#### 5.6.3 Integrasi Ganda UI dan Middleware
Skema deklaratif ini digunakan secara terintegrasi:
- **Perender Sidebar**: Dieksekusi melalui hook `useNavigation(activeContext)` di tingkat komponen React.
- **Route Guard Middleware**: Middleware Next.js memeriksa kecocokan URL tujuan terhadap DDNS. Permintaan menuju rute berstatus `HIDDEN`, `LOCKED_UPGRADE`, atau `LOCKED_PRIVACY` langsung dialihkan ke halaman peringatan 403 atau dashboard utama.

---

> 🔗 **Dokumen Terkait**:
> - [00-index-dan-changelog.md](./00-index-dan-changelog.md) · Indeks Utama PRD & Changelog
> - [01-ringkasan-tujuan-dan-peran.md](./01-ringkasan-tujuan-dan-peran.md) · Ringkasan Peran & Isolasi Cabang
> - [07-rbac-kontrak-backend-dan-rule-sod.md](./07-rbac-kontrak-backend-dan-rule-sod.md) · Kontrak API & Kode Respons SoD
> - [10-tabel-keputusan-sod.md](./10-tabel-keputusan-sod.md) · Matriks Tunggal Pemisahan Tugas (SoD)
> - [16-spesifikasi-halaman-admin-tenant.md](./16-spesifikasi-halaman-admin-tenant.md) · Spesifikasi Portal Tenant Admin
> - [assets/new_japra.pen](../../assets/new_japra.pen) · Berkas Visual Master HTML 10 Peran Sidebar
