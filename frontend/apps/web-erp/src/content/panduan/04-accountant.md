# Branch Accountant (Akuntan Cabang)

## 1. Siapa Anda

Anda adalah pengelola pembukuan, verifikasi transaksi keuangan, rekonsiliasi kas/bank, dan penutupan periode akuntansi di cabang tempat Anda ditugaskan. Dalam desain Pemisahan Tugas / **SoD** (*Segregation of Duties* — aturan agar satu orang tidak bisa membuat, menyetujui, dan membayar transaksi yang sama sendirian), Anda berperan sebagai pemeriksa independen (*checker*), pencatat jurnal, dan penagih/pembayar yang sah.

> [!NOTE]
> Pemilik bisnis (**Tenant Admin** / **Co-Admin**) dapat menyesuaikan izin setiap role di **Workspace → Roles & Permissions**. Panduan ini menjelaskan izin **bawaan (default)** untuk Branch Accountant.

---

## 2. Cara masuk

1. Buka halaman login workspace (`app.japra.com/login`).
2. Pastikan Anda berada di tab **Email Sign-In** (Akuntan masuk menggunakan email kerja, bukan Staff ID).
3. Masuk menggunakan:
   - **Work email** dan **Password** Anda, lalu klik **Sign In to Workspace**; atau
   - Tombol SSO jika perusahaan Anda mengaktifkannya.
4. Jika autentikasi dua faktor (**2FA/MFA**) diwajibkan, masukkan kode 6 digit dari aplikasi authenticator Anda.
5. Setelah berhasil, Anda langsung diarahkan ke **Dashboard** cabang Anda (`/dashboard`).

---

## 3. Menu yang Anda lihat

Menu di sidebar berubah otomatis menyesuaikan cabang dan modul add-on yang aktif di workspace Anda.

| Menu | Sub-menu | Untuk apa |
| --- | --- | --- |
| **My Submissions** | **Active**, **History** | Memantau pengajuan Anda yang menunggu persetujuan atasan (misalnya Manual Journal atau Opening Balance) di `/approvals`. |
| **Dashboard** | — | Ringkasan metrik keuangan dan operasional cabang (`/dashboard`). |
| **Sales** | **Quotations** | Melihat daftar penawaran harga ke pelanggan (`/sales/quotations`). |
| **Sales** | **Sales Orders** | Melihat pesanan penjualan (**SO**) yang sudah terkonfirmasi sebelum ditagihkan (`/sales/orders`). |
| **Sales** | **Invoices** | Menerbitkan **Sales Invoice** (Faktur Penjualan) dan memverifikasi pelunasan **AR** (*Accounts Receivable* / piutang usaha) (`/sales/invoices`). |
| **Sales** | **Receipts** | Mencatat penerimaan pembayaran multi-invoice sekaligus, **Customer Deposit / Uang Muka (DP)**, dan memantau riwayat bukti bayar pelanggan (`/sales/receipts`). |
| **Sales** | **Credit Notes** | Melihat dan mem-posting Credit Note (nota kredit/retur) yang telah disetujui (`/sales/credit-notes`). |
| **Sales** | **Customers** | Melihat daftar pelanggan, memantau saldo piutang dan **Customer Credit Balance (`2115`)**, serta mengajukan **Customer Refund** (`/sales/customers`). |
| **Purchasing** | **Requisitions** | Melihat daftar Purchase Requisition (**PR**) cabang *(hanya lihat)* (`/purchasing/requisitions`). |
| **Purchasing** | **RFQs & Quotes** | Melihat permintaan penawaran (**RFQ**) dan perbandingan harga vendor *(hanya lihat)* (`/purchasing/rfqs`). |
| **Purchasing** | **Purchase Orders** | Melihat **PO** (*Purchase Order* / Pesanan Pembelian) sebagai pembanding saat 3-way match (`/purchasing/orders`). |
| **Purchasing** | **Goods Received** | Melihat **GRN** (*Goods Received Note* / Penerimaan Barang) sebagai bukti fisik barang masuk *(muncul jika modul Inventory aktif di cabang)* (`/purchasing/grn`). |
| **Purchasing** | **Supplier Bills** | Melihat daftar tagihan supplier yang dibuat Purchasing dan menerapkan kredit supplier **`1125`** (`/purchasing/bills`). |
| **Purchasing** | **AP Payments** | Mencatat pembayaran AP gabungan (*multi-bill*) dan uang muka supplier (**Supplier Deposit / DP PO**) (`/purchasing/payments`). |
| **Purchasing** | **Debit Notes** | Mem-posting jurnal penyesuaian **Purchase Debit Note** (`Post Adjustment`) setelah disetujui/dikirim retur (`/purchasing/debit-notes`). |
| **Purchasing** | **Suppliers** | Melihat direktori supplier, rekening bank penerima, serta mengelola **Supplier Overpayment & Credit Ledger (`1125`)** (`/purchasing/suppliers`). |
| **Inventory** *(jika modul Inventory aktif)* | **Products** | Melihat katalog produk, stok cabang, dan valuasi harga rata-rata bergerak (*Moving Average*) (`/inventory/products`). |
| **Inventory** | **Stock Movements** | Melihat buku mutasi stok cabang (`/inventory/movements`). |
| **Inventory** | **Stock Opname** | Melihat sesi hitung fisik stok (**Stock Opname**) (`/inventory/opnames`). |
| **Inventory** | **Stock Adjustments** | Melihat dokumen penyesuaian stok beserta dampak nilai GL-nya (`/inventory/adjustments`). |
| **Inventory** | **Replenishment** | Memantau stok di bawah reorder point dan antrean PO/transfer masuk (`/inventory/replenishment`). |
| **Inventory** | **Valuation & Aging** | Membuka laporan valuasi persediaan vs GL COA **`1130`** & umur stok/dead-stock serta ekspor CSV/PDF (`/inventory/reports`). |
| **Inventory** | **Batch, Expiry & Bins** | Melihat daftar batch, masa kedaluwarsa, dan lokasi rak (`/inventory/warehouse`). |
| **Finance** | **Accounts Payable** | Melakukan **3-way match** (*PO vs GRN vs Supplier Bill*) dan membayar utang supplier (**AP** / *Accounts Payable*) (`/finance/ap`). |
| **Finance** | **Cash & Bank** | Mengelola akun kas/bank cabang, transfer internal antar akun, dan rekonsiliasi mutasi rekening koran (`/finance/cash-bank`). |
| **Finance** | **Journal Entries** | Melihat jurnal **GL** (*General Ledger* / Buku Besar), membuat **Manual Journal**, ekspor CSV/PDF, dan membuat jurnal pembalik (*Reversal*) (`/finance/journals`). |
| **Finance** | **Chart of Accounts** | Mengelola daftar akun (**COA** / *Chart of Accounts*) dan mengajukan saldo awal (**Opening Balance**) (`/finance/coa`). |
| **Finance** | **Accounting Periods** | Menutup/mengunci periode akuntansi, membuat **Tax Amendments** (SPT Pembetulan), dan memantau **Shortage Claims** kasir (`/finance/periods`). |
| **Finance** | **Financial Reports** | Membuka dan mengekspor (CSV/PDF) laporan Trial Balance, Profit & Loss, Balance Sheet, dan Cash Flow (`/finance/reports`). |
| **Finance** | **Multi-Currency & Consolidation** | Mengelola mata uang asing, sinkronisasi kurs **BI JISDOR**, dan revaluation selisih kurs (FX Gain/Loss) (`/finance/currencies`). |
| **HR & Payroll** | **Payroll Runs** | Memverifikasi batch penggajian karyawan reguler sebelum masuk ke antrean approval (`/hr/payroll`). |
| **Point of Sale** *(Add-on POS)* | **Closing & Z-Reports**, **Sync Resolution Center**, **Quarantined Batches** | Melihat laporan tutup kasir (**Z-Report**), memantau sinkronisasi POS, merekonsiliasi batch offline yang dikarantina, dan menyelesaikan konflik opname offline (`/pos`). |
| **Manufacturing** *(Add-on, non-Basic)* | — | Melihat Bill of Materials (BOM) dan Work Orders secara baca-saja (`/manufacturing`). |
| **Projects & Timesheets** *(Add-on, non-Basic)* | **Projects**, **Timesheets** | Melihat daftar proyek dan timesheet secara baca-saja (`/projects`). |
| **Asset & Maintenance** *(Add-on, non-Basic)* | — | Memverifikasi penyusutan aset bulanan dan Nilai Buku Bersih pelepasan aset (`/assets`). |
| **Sales Channels** *(Add-on, non-Basic)* | — | Memantau pesanan marketplace dan antrean settlement (`/sales-channels`). |

---

## 4. Alur kerja utama

### Menerbitkan Sales Invoice & Verifikasi AR

**Sales Invoice** adalah tagihan resmi ke pelanggan; **AR** (*Accounts Receivable*) adalah pencatatan pelunasan piutang dari pelanggan.

1. Buka **Sales → Invoices** (`/sales/invoices`), lalu klik tombol buat **Sales Invoice** (`/sales/invoices/create`).
2. Pilih sumber tagihan: **Sales Order** yang sudah terkonfirmasi atau buat **Manual Invoice** dengan memilih pelanggan.
3. Lengkapi **Due Date** dan nomor **Faktur Pajak** bila diperlukan.
4. Klik **Save as Draft** untuk menyimpan tanpa mem-posting ke GL (status `DRAFT`), atau klik **Issue Sales Invoice** untuk langsung menerbitkan invoice (status `ISSUED` — otomatis mem-posting Debit Piutang `1120`, Kredit Penjualan, dan Kredit PPN Keluaran ke GL).
5. Jika masih `DRAFT`, Anda dapat menerbitkannya nanti dari daftar lewat aksi **Issue Invoice** atau membatalkannya lewat **Cancel Draft**.
6. Untuk memverifikasi pembayaran pelanggan yang masuk pada satu invoice:
   - Buka invoice berstatus `ISSUED` atau `PARTIALLY_PAID`, lalu pilih **Verify AR Settlement** (atau buka detail `/sales/invoices/[id]`).
   - Pilih akun **Cash/Bank**, masukkan nominal yang diterima, dan isi **Transfer / Bank Statement Ref** (nomor referensi mutasi bank).
   - **Jika terjadi Kelebihan Bayar (*Overpayment*):** jika nominal transfer lebih besar dari sisa piutang terbuka (misalnya karena ada **Credit Note** yang terbit setelah pelanggan mentransfer nominal penuh), sistem menampilkan rincian kelebihan bayar dan meminta konfirmasi eksplisit (**Allow Overpayment**). Sisa piutang terbuka (`1120`) dilunasi tepat sesuai tagihan, sementara kelebihannya otomatis masuk ke **2115 Customer Overpayment Liability (Saldo Kredit Pelanggan)**.
   - Klik **Confirm AR Receipt**.
   - **Perhatian SoD:** Jika Anda sendiri yang membuat/menerbitkan invoice tersebut, tombol konfirmasi AR langsung dikunci (*SoD Maker Guard*). Gunakan **Escalate to Tenant Admin** agar transaksi diverifikasi oleh atasan (atau minta Akuntan lain di cabang memverifikasinya).

> [!TIP]
> Jika ada **Credit Note** (nota kredit/retur) yang sudah disetujui di **Sales → Credit Notes** (`/sales/credit-notes`), Anda dapat mem-postingnya ke buku besar dari halaman tersebut. Bila invoice sudah terlanjur dibayar (sebagian atau lunas), selisih lebih dari Credit Note otomatis masuk ke **2115 Customer Credit Liability** (bukan menjadi AR minus).

---

### Mencatat Multi-Invoice Receipt & Customer Deposit (DP)

Gunakan menu **Sales → Receipts** (`/sales/receipts`) saat pelanggan melakukan satu transfer gabungan untuk banyak invoice, atau saat pelanggan membayar **Uang Muka / Customer Deposit (DP)** sebelum invoice terbit.

1. Buka **Sales → Receipts** (`/sales/receipts`) lalu klik **Record Receipt / Deposit** (`/sales/receipts/create`). Anda juga bisa langsung masuk dari halaman detail **Sales Order** (**Record Deposit (DP)**) atau dari detail **Customer** (**Record Receipt / Deposit**).
2. Pilih **Customer** dan cabang, lalu pilih mode pencatatan:
   - **Invoice Settlement (Pelunasan 1 atau Multi-Invoice):** masukkan total uang masuk pada **Cash/Bank**, lalu bagikan ke satu atau beberapa invoice terbuka milik pelanggan yang sama (tersedia tombol bantu **Auto-Allocate FIFO** dari jatuh tempo terlama). Jika total transfer melebihi total alokasi, aktifkan konfirmasi **Allow Overpayment** agar selisihnya masuk ke **2115 Customer Credit Liability**. Sistem tetap menerapkan **Strict SoD** jika Anda adalah pembuat salah satu invoice yang dipilih.
   - **Customer Deposit (DP / Uang Muka):** catat uang muka pelanggan sebelum invoice terbit (dapat ditautkan ke **Sales Order** aktif bila ada). Jurnal otomatis mencatat **Debit Kas/Bank** dan **Kredit 2115 Customer Overpayment Liability**, serta langsung menambah **Customer Credit Balance**.
3. Isi **Payment Date** dan **Transfer / Bank Statement Ref**, periksa pratinjau jurnal **GL**, lalu klik **Confirm Receipt** (`RCV-...`).

---

### Mengelola Saldo Kredit Pelanggan (2115), Apply Credit & Customer Refund

Kelebihan bayar (*overpayment*), surplus Credit Note pasca-bayar, maupun **Customer Deposit (DP)** terkumpul pada **Saldo Kredit Pelanggan (`2115`)** untuk digunakan ke tagihan berikutnya atau dikembalikan ke pelanggan.

1. **Cek Saldo & Sumber Kredit:** buka **Sales → Customers → [Nama Pelanggan]** (`/sales/customers/[id]`) untuk melihat kartu **Customer Credit Balance (2115)** beserta rincian saldo tersedia, saldo tertahan untuk refund tertunda, sumber kredit (*Receipts*, *Deposits*, *Post-Paid CN*), serta riwayat pemakaian/refund.
2. **Apply Customer Credit ke Invoice (FIFO):**
   - Buka detail **Sales Invoice** berstatus `ISSUED` atau `PARTIALLY_PAID` (`/sales/invoices/[id]`) milik pelanggan yang memiliki saldo kredit di cabang tersebut.
   - Klik **Apply Customer Credit** pada banner kredit yang tersedia, lalu masukkan nominal yang ingin dipotongkan.
   - Sistem mengonsumsi sumber kredit tertua terlebih dahulu secara **FIFO** (`CRA-...`) dan langsung mem-posting jurnal internal **Debit 2115 / Kredit 1120** tanpa perlu antrean approval karena tidak ada kas/bank keluar.
3. **Request Customer Refund (Pengembalian Dana ke Bank Pelanggan):**
   - Jika saldo kredit perlu ditransfer balik ke pelanggan, buka detail **Customer** lalu klik **Request Customer Refund**.
   - Pilih akun **Cash/Bank** cabang, isi nominal, tanggal, referensi transfer, dan alasan refund, lalu kirim (**Submit Refund Request**, `RFD-...`).
   - Selama status masih `PENDING_APPROVAL`, porsi saldo kredit yang diminta otomatis **direservasi** agar tidak terpakai ganda, dan pengajuan masuk ke **Approval Inbox** (**Branch Manager** Tier 1 atau **Owner / Co-Admin** Tier 2 — wajib review satuan, tidak bisa *Bulk Approve*).
   - Jurnal **Debit 2115 / Kredit Cash/Bank** dan pengurangan saldo kas/bank baru terposting setelah pengajuan disetujui. Selama masih `PENDING_APPROVAL`, Anda juga dapat membatalkannya (**Cancel Refund**) untuk melepaskan reservasi kredit.

---

### Verifikasi 3-Way Match Supplier Bill & Pembayaran AP

**3-Way Match** adalah pencocokan antara **PO** (pesanan pembelian), **GRN** (barang yang benar-benar diterima gudang), dan **Supplier Bill** (tagihan yang dikirim supplier). **AP** (*Accounts Payable*) adalah utang usaha ke supplier.

1. Buka **Finance → Accounts Payable** (`/finance/ap`).
2. Pilih tab **Pending Verification** atau klik nomor tagihan untuk melihat rincian di `/finance/ap/[id]`.
3. Periksa kartu **3-Way Match & 4-Path SoD Routing**: bandingkan nilai **PO Subtotal**, **GRN Received**, **Billed Subtotal**, dan **Billed Tax**, serta pastikan rekening bank penerima supplier sudah terdaftar.
4. Jika sudah cocok dan tagihan bukan buatan Anda sendiri, klik **Verify 3-Way Match**.
   - Sistem akan mem-posting jurnal akrual AP (`2105` ke `2101`) dan mengirim tagihan ke Approval Inbox (**Branch Manager** atau **Tenant Admin** sesuai batas limit persetujuan).
   - Bila cabang memiliki kondisi khusus (misalnya cabang hanya punya 1 Akuntan dan tagihan dibuat manual oleh Akuntan tersebut), gunakan **Escalate Verify (TA)** dari menu aksi.
5. Setelah tagihan disetujui (status `APPROVED` atau `PARTIALLY_PAID`), buka kembali `/finance/ap/[id]` dan klik **Pay AP**.
6. Pilih akun **Cash/Bank** cabang, isi jumlah pembayaran, masukkan **Transfer Reference**, lalu klik **Confirm Disbursement**. Jurnal pelunasan AP (`2101` terhadap akun Kas/Bank) akan tercatat otomatis.
   - Jika jalur SoD membutuhkan persetujuan darurat dari pemilik (misalnya melebihi batas atau tidak ada Akuntan independen), klik **Request TA Settlement**.

---

### Mencatat AP Payments (Multi-Bill & DP PO), Saldo Kredit Supplier (`1125`), & Debit Note

Selain membayar satu tagihan dari `/finance/ap/[id]`, Anda dapat mengelola pembayaran gabungan, uang muka supplier, serta retur pembelian di menu **Purchasing**:

1. **AP Payments Multi-Bill & Supplier Deposit (DP PO) (`/purchasing/payments`):**
   - Buka **Purchasing → AP Payments** (`/purchasing/payments`) lalu klik **Record AP Payment / Supplier Deposit** (`/purchasing/payments/create`).
   - Pilih cabang, **Supplier**, akun **Cash/Bank**, **Payment Date**, **Transfer Reference**, serta lampiran bukti bayar (opsional).
   - **Mode Pelunasan Tagihan (*Settlement*):** pilih satu atau beberapa tagihan `APPROVED` / `PARTIALLY_PAID` (tersedia tombol **Auto-Allocate FIFO** dari jatuh tempo terlama). Jika transfer melebihi total tagihan yang dipilih, aktifkan konfirmasi kelebihan bayar agar selisihnya masuk ke **Supplier Credit Receivable (`1125`)**.
   - **Mode Uang Muka (*Supplier Deposit / DP PO*):** catat uang muka ke supplier sebelum tagihan terbit (opsional ditautkan ke PO aktif). Sistem otomatis mem-posting **Debit `1125` Supplier Credit Receivable / Kredit Cash/Bank** dan Anda dapat mengunduh voucher PDF maupun ekspor CSV. Aturan **4-Path AP SoD** tetap berlaku bila Anda pembuat tagihan yang dilunasi.
2. **Mengelola Saldo Kredit Supplier (`1125`) & Apply Credit:**
   - Buka **Purchasing → Suppliers → [Nama Supplier]** (`/purchasing/suppliers/[id]`) untuk melihat panel **Supplier Overpayment & Credit Ledger (`1125`)** yang merangkum sumber kredit (*DP PO*, *AP Overpayment*, dan *Surplus Debit Note*) serta riwayat pemakaiannya.
   - Untuk memotongkan saldo kredit `1125` ke tagihan AP terbuka (`APPROVED` / `PARTIALLY_PAID`), klik **Apply Credit to Bill** di detail supplier atau klik **Apply Credit** langsung pada detail tagihan (`/purchasing/bills/[id]`). Sistem mengonsumsi kredit tertua secara **FIFO** (`1125` → `2101`).
3. **Posting Penyesuaian Purchase Debit Note (`/purchasing/debit-notes`):**
   - Setelah **Purchasing Staff** mengajukan **Debit Note** dan disetujui (serta **Warehouse Staff** menjalankan **Dispatch Return** jika ada barang fisik yang dikembalikan), buka `/purchasing/debit-notes/[id]`.
   - Periksa rincian barang/penyesuaian dan klik **Post Adjustment** untuk mem-posting jurnal penyesuaian AP ke GL (mengurangi utang bill terkait atau menambah **Supplier Credit Receivable `1125`**).

---

### Mengelola Chart of Accounts (COA) & Saldo Awal (Opening Balance)

**COA** (*Chart of Accounts*) adalah daftar kode akun akuntansi perusahaan.

1. Buka **Finance → Chart of Accounts** (`/finance/coa`).
2. Untuk menambah akun baru khusus cabang atau tenant:
   - Klik **New COA Account** (`/finance/coa/accounts/create`), isi kode akun, nama, tipe, dan cabang, lalu simpan.
   - Dari tabel COA, Anda juga dapat mengubah nama/detail, menonaktifkan/mengaktifkan, atau menghapus akun yang belum memiliki transaksi.
3. Untuk memasukkan **Saldo Awal (Opening Balance)**:
   - Klik **Submit Opening Balance** (`/finance/coa/opening-balances/create`).
   - Pilih **Posting Date** dan metode input (**Manual Lines** atau **Bulk CSV**).
   - Masukkan saldo debit/kredit per akun. Selisih keseimbangan otomatis diarahkan ke akun penyeimbang `3999 Opening Balance Equity`.
   - Klik **Submit Opening Balance** — pengajuan akan masuk ke persetujuan tingkat 2 (**Tenant Admin**) sebelum diposting ke GL.

---

### Membuat Manual Journal & Jurnal Pembalik (Reversal)

Buku besar (**GL**) di JapraERP bersifat *append-only* (tidak bisa diedit atau dihapus setelah diposting). Koreksi dilakukan lewat **Manual Journal** atau **Reversal**.

1. Buka **Finance → Journal Entries** (`/finance/journals`).
2. Untuk membuat jurnal penyesuaian manual:
   - Klik **New Manual Journal** (`/finance/journals/create`).
   - Isi **Posting Date**, deskripsi, serta baris akun Debit dan Kredit hingga status keseimbangan menunjukkan **Balanced** (selisih Rp 0).
   - Klik **Submit Manual Journal**. Jurnal akan masuk ke **Approval Inbox** atasan sebelum diposting ke GL; pantau statusnya di **My Submissions** atau kartu pengajuan pending di halaman **Journals**.
3. Untuk membalik jurnal yang salah posting:
   - Buka detail jurnal di `/finance/journals/[id]` atau pilih opsi pembalik pada daftar jurnal.
   - Masukkan alasan pembalikan (*reason*) dan tanggal posting pembalik, lalu konfirmasi. Sistem akan membuat jurnal pembalik baru tanpa menghapus histori jurnal asli.

---

### Cash & Bank, Internal Transfer & Rekonsiliasi Rekening Koran

1. Buka **Finance → Cash & Bank** (`/finance/cash-bank`).
2. Untuk mendaftarkan kas atau rekening bank baru, klik **New Cash / Bank Account** (`/finance/cash-bank/accounts/create`) dan hubungkan ke akun COA yang sesuai. Anda juga dapat mengedit detail akun atau menonaktifkan/mengaktifkan kembali akun dari daftar.
3. Untuk memindahkan dana antar dua akun Kas/Bank aktif dalam cabang yang sama, klik **Internal Transfer**, pilih akun sumber & tujuan, isi nominal, tanggal, dan referensi, lalu konfirmasi agar jurnal transfer seimbang otomatis terposting.
4. Untuk melakukan rekonsiliasi bank:
   - Klik **Start Bank Reconciliation** (`/finance/cash-bank/reconciliations/create`).
   - Pilih akun bank, tanggal rekening koran (*Statement Date*), saldo akhir rekening koran (*Statement Ending Balance*), dan unggah/input baris mutasi bank.
   - Setelah draft terbuat, buka halaman detail rekonsiliasi (`/finance/cash-bank/reconciliations/[id]`).
   - Centang baris mutasi di **Statement Lines** yang cocok dengan catatan buku besar.
   - Jika tidak ada selisih, klik **Match & Reconcile**.
   - Jika terdapat selisih saldo (*variance*), centang **Create adjustment entry for ... variance**, isi catatan penyesuaian, lalu klik **Match & Escalate Adjustment** agar jurnal penyesuaiannya disetujui melalui Approval Inbox. Anda juga dapat mengunduh/mencetak PDF hasil rekonsiliasi.

---

### Menutup/Mengunci Accounting Periods, Shortage Claims & Tax Amendments

1. Buka **Finance → Accounting Periods** (`/finance/periods`). Halaman ini memiliki 3 tab: **Accounting Periods**, **Tax Amendments**, dan **Shortage Claims**.
2. **Mengunci Periode Akuntansi (Tab Accounting Periods):**
   - Pastikan periode bulan berjalan sudah tersedia (atau buat melalui form persiapan periode).
   - Buka detail periode (`/finance/periods/[id]`) untuk melihat **0-Override Pre-Lock Guard Checklist**. Ada 3 syarat wajib yang tidak bisa dilangkahi: tidak ada shift kasir terbuka, tidak ada perangkat POS yang belum tersinkron, dan tidak ada anomali POS yang belum selesai.
   - Jika 3/3 syarat berstatus **Clear**, klik **Lock Period (0-Override)** dari daftar atau detail periode.
   - Jika periode terkunci perlu dibuka sementara untuk koreksi audit, ajukan lewat panel **Request 48-Hour Reopen** dengan mengisi alasan minimal 5 karakter dan klik **Submit to TA PIN Approval** (pembukaan ke-3 dan seterusnya memerlukan eskalasi **Escalate to Platform Compliance**).
3. **Menyelesaikan Shortage Claims (Tab Shortage Claims):**
   - Jika ada selisih kurang (*shortage*) pada tutup kasir POS yang menjadi klaim karyawan, buka tab **Shortage Claims**.
   - Pada klaim terbuka, tersedia opsi penyelesaian: **1. Cash Settlement** (klik **Record Cash Settlement**), **2. Payroll Deduction** dengan batas maksimal 50% gaji bruto sesuai PP 36/2021 (klik **Deduct (Auto Cap <= 50%)**), atau **3. Write-Off** yang wajib persetujuan Tenant Admin.
4. **Mengajukan SPT Pembetulan (Tab Tax Amendments):**
   - Klik **New Tax Amendment** (atau **Create Tax Amendment**) untuk membuat draft pembetulan PPN/pajak (`/finance/periods/tax-amendments/create`).
   - Setelah mengekspor CSV untuk diunggah ke DJP e-Faktur / Coretax, buka detail catatan SPT tersebut dan catat nomor BPE resmi pada formulir **Record BPE Filing Receipt** lalu klik **Mark Filed**.

---

### Verifikasi Payroll (Penggajian)

1. Buka **HR & Payroll → Payroll Runs** (`/hr/payroll`).
2. Anda akan melihat batch penggajian yang sudah dibuat oleh HR & Payroll (`DRAFT` atau `SUBMITTED`).
3. Periksa daftar penerima, tunjangan, potongan PPh 21/BPJS, dan potongan klaim selisih kasir pada sub-batch **Regular Staff**.
4. Klik **Verify → Approval** untuk mengesahkan perhitungan (atau **Disburse & Post GL** pada sub-batch `REGULAR_STAFF` yang sudah disetujui final bila izin pencairan berlaku). Batch akan berstatus `VERIFIED` dan masuk ke antrean **Approval Inbox** (Tenant Admin) sebelum dicairkan.

> [!NOTE] Perlu konfirmasi:
> Pada UI **Payroll Runs** (`/hr/payroll`), tombol **Verify → Approval** hanya aktif untuk sub-batch **REGULAR_STAFF** berstatus `DRAFT` atau `SUBMITTED`. Sub-batch gaji manajer atau eksekutif ditampilkan dalam mode tersamar (*redacted*) oleh kontrol privasi payroll.

---

### Rekonsiliasi POS Quarantine & Opname Offline *(jika Add-on POS aktif)*

1. Buka **Point of Sale → Quarantined Batches** (`/pos?tab=quarantine`).
2. **Quarantined Transaction Batches** berisi transaksi POS offline yang tertahan (misalnya dari perangkat yang lama offline >30 hari atau perangkat hilang):
   - Tinjau jumlah struk dan total nominalnya pada batch berstatus `PENDING_REVIEW`.
   - Pilih salah satu keputusan: **Commit to Active Ledger** (masukkan ke buku aktif), **Commit with Adjustment** (masukkan dengan penyesuaian), atau **Reject & Write Off** (tolak & hapus buku).
3. **Offline Sales vs. Stock Opname Conflicts** (di bagian bawah halaman yang sama) menampilkan transaksi POS offline yang bentrok waktunya dengan sesi **Stock Opname**:
   - Pilih **Accept (Net Zero)** jika selisih sudah tertangani di hitungan fisik, atau **Post Shrinkage Journal** untuk mem-posting jurnal penyusutan/penyesuaian stok.
4. Anda juga dapat memantau laporan harian kasir di **Point of Sale → Closing & Z-Reports** (`/pos?tab=orders`) dan antrean sinkronisasi gagal di **Sync Resolution Center** (`/pos?tab=sync`).

---

### Verifikasi Depresiasi Aset & Nilai Buku Disposal *(jika Add-on Asset & Maintenance aktif)*

1. Buka **Asset & Maintenance** (`/assets`), lalu pilih tab **Depreciation Schedule**.
2. Pilih **Period (YYYY-MM)** dan periksa tabel **Straight-Line Preview**.
3. Jika Warehouse/BM sudah membuat *Draft Run*, klik **Verify & Post** pada tabel **Depreciation Runs & Journal History**; atau Anda dapat langsung klik **Verify & Post Journal (6301/1502)** untuk menjalankan sekaligus mem-posting beban penyusutan bulanan ke GL (sistem mencegah penyusutan ganda pada periode yang sama).
4. Jika ada pengajuan pelepasan/penjualan aset di tab **Asset Disposal** (berstatus `DRAFT` dan bukan buatan Anda sendiri), klik **Verify NBV** untuk memverifikasi Nilai Buku Bersih (*Net Book Value*) sebelum disetujui oleh Branch Manager atau Tenant Admin.

---

### Memantau Settlement Marketplace *(jika Add-on Sales Channels aktif)*

1. Buka **Sales Channels** (`/sales-channels`).
2. Pada bagian **Marketplace Orders & Settlement Queue**, Anda dapat memantau **External Order**, **Provider** (Shopee, Tokopedia, TikTok Shop), nilai **Gross**, **Net Settlement**, dan status pesanan (misalnya `PAYOUT_SETTLED` / `Payout Settled`).

> [!NOTE] Perlu konfirmasi:
> Meskipun role Branch Accountant memiliki akses lihat dan cakupan rekonsiliasi settlement pada modul **Sales Channels**, halaman `/sales-channels` saat ini baru menyediakan tabel pemantauan antrean order & settlement (`Marketplace Orders & Settlement Queue`) serta tombol **Re-check Mapping** untuk status `UNMAPPED_SKU_HOLD` (memerlukan izin kelola channel). Belum terdapat tombol atau form khusus di UI untuk menandai/merekonsiliasi settlement payout secara manual.

---

### Membuka Laporan Keuangan, Valuasi Persediaan & Multi-Currency

1. Buka **Finance → Financial Reports** (`/finance/reports`).
2. Pilih tab laporan yang dibutuhkan: **Trial Balance** (Neraca Saldo), **Profit & Loss** (Laba Rugi), **Balance Sheet** (Neraca), atau **Cash Flow** (Arus Kas). Khusus Owner/Co-Admin dapat beralih antara tampilan **Branch Scope** dan **Consolidated**.
3. Atur filter tanggal (**Date From** / **Date To** atau **As of Date** untuk Balance Sheet), gunakan pencarian akun atau preset rentang cepat, lalu klik **Export CSV** atau **Export PDF** untuk mengunduh/mencetak laporan resmi.
4. Untuk memeriksa kesesuaian sub-ledger persediaan dengan akun GL **`1130`** (*Inventory*) serta umur stok, buka **Inventory → Valuation & Aging** (`/inventory/reports`) yang juga mendukung **Export CSV** dan **Export PDF**.
5. Jika cabang bertransaksi dalam mata uang asing, buka **Finance → Multi-Currency & Consolidation** (`/finance/currencies`) untuk memeriksa **Currencies & Exchange Rates** (termasuk tombol **Sync BI JISDOR** untuk menyinkronkan kurs referensi Bank Indonesia, serta edit/hapus kurs) dan **FX Gain/Loss & Revaluation**. Anda juga dapat mengunduh voucher/laporan PDF serta CSV di modul **Journals**, **Cash & Bank**, **Tax Amendments**, dan **Multi-Currency**.

---

## 5. Serah-terima dengan role lain

- **Sebelum Anda:**
  - **Sales Staff** membuat **Quotation** dan **Sales Order** terkonfirmasi → Anda menerbitkan **Sales Invoice** dan memverifikasi **AR**.
  - **Purchasing Staff** membuat **PR/RFQ/PO**, **Debit Note**, dan draf **Supplier Bill**, sementara **Warehouse Staff** mencatat **GRN** & **Dispatch Return** → Anda melakukan **3-Way Match**, **Pay AP / AP Payments**, **Apply Credit (`1125`)**, serta **Post Adjustment** pada **Debit Note**.
  - **Warehouse Staff** membuat **Stock Opname** dan mengelola daftar **Asset** → Anda memverifikasi penyusutan/NBV aset dan merekonsiliasi konflik opname offline.
  - **HR & Payroll** menyusun **Payroll Runs** → Anda memverifikasi perhitungan gaji sebelum diajukan ke approval final.
  - **POS Cashier** & **Branch Manager** menutup shift POS → Anda memeriksa **Z-Report**, **Quarantined Batches**, dan menyelesaikan **Shortage Claims**.
- **Sesudah Anda:**
  - **Branch Manager** atau **Tenant Admin** menyetujui dokumen yang Anda ajukan atau verifikasi (**Manual Journal**, **Opening Balance**, **AP Bill** terverifikasi, **AR Verification Escalation** (`AR_VERIFICATION`), **Customer Refund** (`CUSTOMER_REFUND`), **Reversal**, **Reopen Period**, **Payroll Batch** terverifikasi) di **Approval Inbox** (`/approvals`).

---

## 6. Kenapa saya tidak bisa…?

- **Q: Kenapa saya tidak bisa langsung mengklik "Verify AR Settlement" pada Sales Invoice yang baru saya buat?**
  - **A:** Aturan **SoD Maker Guard** melarang pembuat invoice memverifikasi penerimaan pembayaran atas invoicenya sendiri. Gunakan **Escalate to Tenant Admin** agar diverifikasi atasan, atau minta Branch Accountant lain di cabang yang sama memverifikasinya.
- **Q: Kenapa tombol "Approve" di menu Approvals tidak ada, dan menu saya tertulis "My Submissions"?**
  - **A:** Branch Accountant bukan role *approver* secara bawaan. Persetujuan transaksi dilakukan oleh **Branch Manager** (dalam batas limit) atau **Tenant Admin / Co-Admin** (di atas limit / level eksekutif).
- **Q: Kenapa saya tidak bisa mencairkan gaji ("Disburse Payroll & Post GL") setelah memverifikasi Payroll Run?**
  - **A:** Pencairan dana payroll (*disbursement*) dikunci eksklusif untuk **Tenant Admin / Co-Admin** setelah melewati persetujuan akhir (dan tanda tangan auditor eksternal bila berlaku).
- **Q: Kenapa saya tidak bisa membuat Purchase Order (PO) atau mencatat GRN?**
  - **A:** Pembuatan PO adalah tugas **Purchasing Staff**, dan penerimaan fisik barang (**GRN**) adalah tugas **Warehouse Staff**. Memisahkan ketiganya mencegah manipulasi pembelian hingga pembayaran oleh satu orang.
- **Q: Kenapa pengajuan "Customer Refund" masuk ke Approval Inbox, sedangkan "Apply Customer Credit" langsung terposting?**
  - **A:** **Apply Customer Credit** hanya memindahkan saldo internal dari liabilitas pelanggan (`2115`) ke piutang invoice (`1120`) tanpa uang keluar dari perusahaan. Sebaliknya, **Customer Refund** mengeluarkan uang nyata dari akun **Cash/Bank** sehingga wajib melewati persetujuan berjenjang (**Branch Manager** / **Owner**) dan tidak dapat di-*Bulk Approve*.
- **Q: Kenapa sistem meminta konfirmasi eksplisit saat nominal transfer melebihi sisa piutang invoice?**
  - **A:** Agar salah ketik nominal tidak langsung tercatat keliru. Jika memang ada kelebihan bayar (misalnya karena **Credit Note** baru terbit setelah pelanggan mentransfer penuh), centang konfirmasi **Allow Overpayment** sehingga kelebihannya rapi tercatat di akun **2115 Customer Credit Liability** untuk dipakai ke invoice berikutnya atau direfund.
- **Q: Kapan saya memakai "Pay AP" di `/finance/ap/[id]` vs "AP Payments" di `/purchasing/payments`?**
  - **A:** Gunakan **Pay AP** di `/finance/ap/[id]` untuk pembayaran cepat satu tagihan atau saat perlu eskalasi SoD khusus (*Request TA Settlement*). Gunakan **Purchasing → AP Payments** (`/purchasing/payments`) saat melunasi banyak tagihan sekaligus dalam satu transfer (*multi-bill*), mencatat **Supplier Deposit / DP PO (`1125`)**, atau menangani kelebihan bayar ke supplier.
- **Q: Kenapa saya tidak bisa menutup/mengunci Accounting Period?**
  - **A:** Pastikan seluruh **3 Pre-Lock Guards** di `/finance/periods/[id]` berstatus **Clear** (tidak ada shift kasir yang masih buka, tidak ada terminal POS yang belum tersinkron, dan tidak ada anomali POS tertunda). Anda atau **Branch Manager** harus membereskan guard tersebut terlebih dahulu.

---

## 7. Tips & kesalahan umum

- **Jangan membuat dan memverifikasi dokumen yang sama:** Jika cabang hanya memiliki 1 Akuntan dan Anda terpaksa membuat draft transaksi (misalnya Manual AP Bill), sistem akan meminta eskalasi ke **Branch Manager** atau **Tenant Admin** karena tidak ada *checker* independen.
- **Cek rekening bank supplier sebelum 3-way match:** Pastikan **Beneficiary Bank Account** sudah diisi oleh Purchasing di data Supplier sebelum Anda melakukan pembayaran AP.
- **Perhatikan status langganan workspace:** Jika workspace masuk status **Grace Period**, segera ingatkan Owner. Jika berubah menjadi **Suspended (Read-Only)** atau **Hard Suspended**, Anda hanya bisa melihat data/ekspor dan tidak bisa mem-posting jurnal, faktur, atau pembayaran.
- **Jangan hapus jurnal:** Bila salah mencatat, selalu gunakan mekanisme jurnal pembalik (**Reversal**) agar jejak audit tetap utuh.

---

← Kembali ke [Daftar Isi](README.md) · Lihat juga [Alur Lintas Role](alur-lintas-role.md)
