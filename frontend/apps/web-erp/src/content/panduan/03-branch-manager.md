# Branch Manager (Manajer Cabang)

## 1. Siapa Anda

Anda adalah pemimpin operasional di satu cabang. Anda menyetujui transaksi cabang pada **Approval Level 1** (batas nilai *Manager Limit*), mengawasi penjualan, pembelian, stok gudang, serta jadwal, absensi, dan cuti staf cabang. Jika modul **Point of Sale (POS)** aktif, Anda juga menjadi supervisor kasir—memasangkan perangkat, menutup paksa shift, mengotorisasi void dengan PIN 6 digit, dan meninjau anomali offline.

> [!NOTE]
> Hak akses di panduan ini adalah setelan **bawaan (default)**. Owner (*Tenant Admin*) atau Co-Admin dapat mengubah izin role Anda kapan saja melalui menu **Workspace → Roles & Permissions**. Anda selalu terikat ke **satu cabang** (`1 Account = 1 Branch`), kecuali jika Owner menunjuk Anda sebagai *Deputy Approver* sementara.

---

## 2. Cara masuk

1. Buka aplikasi web ERP di `/login` dan pilih tab **Email Sign-In**.
2. Masukkan email kerja dan kata sandi Anda, lalu selesaikan verifikasi **2FA/MFA** (kode 6 digit dari aplikasi autentikator) jika diminta.
3. Setelah masuk, Anda langsung berada di cakupan cabang Anda. Jika Anda berstatus *Deputy Approver* aktif, pemilih cabang di bagian atas sidebar (**Cross-Branch Context (Read-Only)**) akan muncul agar Anda bisa memantau cabang lain.
4. Segera buka halaman profil keamanan Anda di `/profile/security` tab **POS & Online PINs** untuk mengatur **6-digit Manager POS PIN** (PIN pengawas POS; dibutuhkan untuk memasangkan terminal POS, void transaksi, dan mereset kredensial staf non-email). Jika sistem meminta tanda tangan digital (*Digital Signature*), lengkapi juga tab **Digital Signature**.

> [!TIP]
> Status langganan workspace memengaruhi akses Anda: saat **Grace Period**, semua operasional tetap berjalan; saat **Suspended (Read-Only)**, Anda hanya dapat melihat/ekspor data dan menolak (*Reject*) atau meminta revisi (*Request Changes*) persetujuan—tombol **Approve** dan pembuatan dokumen baru dikunci; saat **Hard-Suspended**, seluruh akses operasional cabang dihentikan sementara hingga Owner melunasi tagihan.

---

## 3. Menu yang Anda lihat

Menu di sidebar kiri menyesuaikan modul yang aktif di cabang Anda (*DDNS*). Berikut daftar menu bawaan untuk Branch Manager:

| Menu | Sub-menu | Untuk apa |
| --- | --- | --- |
| **Approvals** | **Pending (Branch)**, **Escalated**, **My Submissions**, **History** *(ditambah **Needs my decision** jika sedang menjadi Deputy)* | Memutus persetujuan transaksi cabang Level 1, memantau transaksi yang naik ke Owner, serta mengajukan/melacak dokumen milik sendiri |
| **Dashboard** | — | Memantau ringkasan kinerja cabang harian (penjualan, target bulanan via **Set Monthly Sales Target**, kas, stok, dan antrean kerja), menyesuaikan widget lewat **Customize**, serta mengekspor laporan |
| **Sales** | **Quotations**, **Sales Orders**, **Invoices** *(lihat saja)*, **Receipts** *(lihat saja)*, **Credit Notes**, **Customers** | Membuat penawaran, pesanan penjualan (SO = *Sales Order*), draf nota kredit, mengelola data pelanggan B2B, serta melihat tagihan, bukti bayar/DP, dan saldo kredit pelanggan |
| **Purchasing** | **Requisitions**, **RFQs & Quotes**, **Purchase Orders**, **Goods Received** *(jika modul Inventory aktif)*, **Supplier Bills**, **AP Payments**, **Debit Notes**, **Suppliers** | Membuat/memantau permintaan (**PR**), penawaran (**RFQ**), dan pesanan pembelian (**PO**), mencatat penerimaan barang (**GRN**) atau retur (**Dispatch Return**), memantau tagihan pemasok/pembayaran AP/kredit `1125`, serta mengelola daftar pemasok |
| **Inventory** *(jika unit/cabang memiliki modul Inventory)* | **Products**, **Stock Movements**, **Stock Opname**, **Stock Adjustments**, **Replenishment**, **Valuation & Aging**, **Branch Transfer** *(disembunyikan saat paket Trial)*, **Batch, Expiry & Bins** | Mengelola katalog produk (termasuk arsip/pulihkan & detail SKU), mutasi stok & tracking DO, hitung fisik (*Stock Opname*), penyesuaian stok (*Stock Adjustments*), *Replenishment* (buat Draft PR/Transfer), laporan *Valuation & Aging*, transfer antarcabang, serta batch/kedaluwarsa |
| **Finance** | **Accounts Payable**, **Cash & Bank**, **Journal Entries**, **Chart of Accounts**, **Accounting Periods**, **Financial Reports**, **Multi-Currency & Consolidation** | **Hanya lihat** (*view-only*) laporan keuangan, utang usaha (AP = *Accounts Payable*), kas/bank, dan jurnal cabang |
| **HR & Payroll** | **Staff & Compensation**, **Attendance**, **Work Shifts**, **Leave Requests** *(ditambah **Payroll Runs** hanya jika cabang belum memiliki staf HR/Accountant)* | Mengelola profil staf cabang (gaji tetap disembunyikan), mereset kata sandi/PIN staf non-email, mencatat absensi, menyusun jadwal shift, dan menyetujui cuti |
| **Point of Sale** *(Add-on)* | **Terminals & Cover Shift**, **Closing & Z-Reports**, **Sync Resolution Center**, **Quarantined Batches**, **Void, Refund & Anomaly** | Memasangkan tablet POS, membuka *Cover Shift*, menutup paksa shift kasir, meninjau Z-Report (laporan tutup shift kasir), menyelesaikan gagal sinkronisasi, impor cadangan offline, dan audit anomali |
| **Manufacturing** *(Add-on, paket Business+)* | — | Melihat daftar resep produksi (*BOM*) dan mengelola perintah kerja (*Work Orders*) |
| **Projects & Timesheets** *(Add-on, paket Business+)* | **Projects**, **Timesheets** | Mengelola proyek cabang, milestone, dan catatan jam kerja (*timesheets*) |
| **CRM & Loyalty** *(Add-on, paket Business+)* | — | Mengelola prospek (*leads*), voucher, dan program loyalitas pelanggan |
| **Asset & Maintenance** *(Add-on, paket Business+)* | — | Mengelola aset fisik cabang dan jadwal pemeliharaan |
| **Sales Channels** *(Add-on, paket Business+)* | — | Melihat dan mengelola pesanan dari kanal *marketplace* |

*(Branch Manager tidak melihat grup menu **Workspace**—pengaturan cabang, pengguna, role, profil SoD, billing, dan Activity Log eksklusif untuk Owner/Co-Admin.)*

---

## 4. Alur kerja utama

### 4.1 Memutus Persetujuan Level 1 (Approvals) & Eskalasi ke Owner

JapraERP menerapkan **SoD** (*Segregation of Duties* — pemisahan tugas antara pembuat transaksi/*Maker* dan penyetuju/*Checker*). Setiap dokumen di bawah batas **Manager Limit** (bawaan sistem umumnya Rp 10.000.000 per transaksi, atau preset Rp 5 juta / Rp 10 juta / Rp 25 juta yang diatur Owner di **Workspace → Controls & SoD**) masuk ke antrean Anda.

1. Buka **Approvals → Pending (Branch)** (`/approvals?tab=pending`).
2. Gunakan tab filter cepat (**All**, **Overdue**, **Bulk Eligible**, **Tier 1**) atau kotak pencarian untuk memilih dokumen.
3. Klik baris dokumen untuk membuka panel detail, lalu periksa ringkasan, nilai transaksi, dan riwayat dokumen.
4. Pilih salah satu keputusan di bagian **Decision**:
   - **Approve**: menyetujui dokumen jika nilai transaksi tidak melebihi *Manager Limit* cabang dan Anda bukan pembuatnya.
   - **Request Changes**: mengembalikan dokumen ke pembuat untuk direvisi (wajib isi **Decision Notes**).
   - **Reject**: menolak dokumen secara permanen (wajib isi **Decision Notes**).
5. **Bulk Approve (persetujuan massal)**: centang beberapa item di tabel lalu klik **Bulk Approve** di kanan atas. Fitur ini hanya memproses dokumen yang memenuhi syarat risiko rendah (nilai maksimal **10% dari Manager Limit**, bukan *Payroll final*, bukan *Period reopen*, bukan **Customer Credit Refund (`CUSTOMER_REFUND`)**, tidak memiliki bendera anomali, dan bukan *Single-Owner Override*).
   - **Customer Refund (`CUSTOMER_REFUND`):** sebagai pengawas cabang Tier 1, Anda memutus pengajuan pengembalian saldo kredit pelanggan (`2115`) dari **Accountant** yang nilainya ≤ **Manager Limit** (jika bukan Anda sendiri yang mengajukan). Item ini wajib ditinjau satu per satu.
6. **Eskalasi otomatis ke Owner**: jika nilai transaksi melampaui *Manager Limit* (termasuk jika Owner baru saja memperketat *Manager Limit* saat dokumen masih menunggu), sistem otomatis mengalihkan dokumen ke Tier 2 (**Escalated**, `/approvals?tab=escalated`) agar diputus oleh Owner, Co-Admin, atau *Deputy Approver*.

### 4.2 Mengawasi Operasional Cabang (Penjualan, Pembelian, Stok, & HR)

1. **Penjualan (Sales)**:
   - Di **Sales → Quotations** atau **Sales → Sales Orders**, buat atau tinjau penawaran dan pesanan penjualan, serta kelola data pelanggan B2B di **Sales → Customers**.
   - Untuk pembatalan/koreksi piutang, buat draf di **Sales → Credit Notes**. Jika Credit Note disetujui setelah invoice terlanjur dibayar, selisih lebihnya otomatis tercatat sebagai **Customer Credit Balance (`2115`)**. Penerbitan faktur (**Invoices**), pencatatan bukti terima/DP (**Receipts**), **Apply Customer Credit**, dan pengajuan **Customer Refund** merupakan ranah **Accountant** (BM hanya memiliki akses fallback verifikasi AR / Apply Credit pada invoice tunggal jika cabang belum memiliki Accountant aktif dan nilainya ≤ *Manager Limit*).
2. **Pembelian (Purchasing)**:
   - Di **Purchasing → Requisitions**, **RFQs & Quotes**, atau **Purchase Orders**, tinjau atau buat PR, RFQ, dan draf PO (`/purchasing/orders/create`) lalu klik **Submit for Approval**. Ingat: PR, PO, atau **Debit Note** yang Anda buat sendiri tidak boleh Anda setujui sendiri—harus diputus Owner atau pemutus independen lain sesuai aturan SoD.
   - Setelah barang fisik tiba dari pemasok, Anda (atau Warehouse Staff) dapat mencatat penerimaan fisik di **Purchasing → Goods Received** (`/purchasing/grn/create`), atau mengirim retur fisik (**Dispatch Return**) pada **Debit Note** yang disetujui (`/purchasing/debit-notes`).
   - Untuk pengeluaran pembayaran AP lintas-tagihan atau uang muka **DP PO (`1125`)**, Anda juga dapat memantau atau mengeksekusi **AP Payments** (`/purchasing/payments`) sesuai batas wewenang SoD.
3. **Persediaan (Inventory)**:
   - Kelola master produk (termasuk detail `/inventory/products/[id]`, **Archive Product**, & **Restore**), konversi multi-satuan, dan cetak/unduh PDF dokumen DO, Opname, Adjustment, maupun Transfer.
   - Jalankan hitung fisik stok berkala di **Inventory → Stock Opname**: klik **Start Opname**, masukkan hasil hitung, lalu klik **Submit for approval** (atau cetak PDF / **Cancel opname** selama `IN_PROGRESS`).
   - Untuk penyesuaian stok berbasis alasan (*Damaged / Broken*, *Expired / Spoilage*, *Shrinkage / Loss*, *Internal Use*, *Marketing / Sample*, *Found / Surplus*), buka **Inventory → Stock Adjustments** (`/inventory/adjustments/create`), simpan atau ajukan langsung ke **Approval Inbox** (atau setujui pengajuan staf gudang di Approvals ≤ *Manager Limit* sebelum jurnal GL otomatis terposting).
   - Pantau stok di bawah titik reorder pada **Inventory → Replenishment** (`/inventory/replenishment`) dan buat **Draft PR** atau **Draft Transfer** dalam satu klik, serta tinjau valuasi vs GL `1130` & umur stok di **Inventory → Valuation & Aging** (`/inventory/reports`).
   - Untuk mengirim atau menerima stok antar-cabang (tidak tersedia di paket Trial), gunakan **Inventory → Branch Transfer** (`/inventory/transfers/create`).
   - Di **Dashboard** (`/dashboard`), gunakan **Set Monthly Sales Target** pada kartu target bulanan untuk menetapkan target penjualan cabang Anda dan klik **Customize** untuk mengatur widget serta Quick Access.
4. **HR Cabang (Jadwal, Absensi, & Cuti)**:
   - Di **HR & Payroll → Staff & Compensation** (`/hr/staff`), klik **Add Employee** untuk menambah profil operasional staf cabang. Nominal gaji, rekening bank, dan tunjangan staf otomatis disembunyikan untuk Branch Manager (*Branch Manager Privacy Mode*).
   - Di **HR & Payroll → Work Shifts** (`/hr/shifts`), susun jadwal shift mingguan staf cabang.
   - Di **HR & Payroll → Attendance** (`/hr/attendance`), catat absensi harian dan verifikasi lembur staf sebelum penggajian dijalankan.
   - Di **HR & Payroll → Leave Requests** (`/hr/leave`), tinjau pengajuan cuti staf lalu klik **Approve** atau **Reject**.
   - *Pengecualian Payroll*: menu **Payroll Runs** (`/hr/payroll`) terkunci bagi Branch Manager jika cabang sudah memiliki staf HR atau Accountant. Jika cabang belum memiliki keduanya, Anda mendapat akses darurat untuk membuat draf penggajian (*draft*), tetapi verifikasi dan pencairan tetap dikunci oleh Accountant/Owner.

### 4.3 Supervisor Point of Sale (POS)

Jika add-on **Point of Sale** aktif, buka menu **Point of Sale** (`/pos`) untuk mengelola perangkat, shift, dan rekonsiliasi kasir:

1. **Memasangkan Terminal POS Baru (`Devices & Handoff`, `/pos`)**:
   - Siapkan tablet/browser kasir pada layar pairing di aplikasi kasir (`web-pos`), atau isi formulir **Pair New POS Terminal** di tab **Devices & Handoff** dengan **Terminal Name**, **Device Fingerprint**, **ECDSA P-256 Public Key**, dan **Manager POS PIN** (6 digit), lalu klik **Pair New Device**.
   - Catat **EOEK** (*Emergency Offline Export Key*, 16 karakter) yang muncul untuk keperluan ekspor cadangan darurat jika perangkat offline lebih dari 7 hari. Gunakan tombol **Rotate EOEK** pada kartu terminal jika kunci perlu diganti.
   - Untuk membuka aplikasi kasir langsung dari ERP dengan sesi 60 detik, klik **Launch Cashier Terminal (PWA)**.
2. **Menutup Paksa Shift Kasir (**Force Close Shift**)**:
   - Jika kasir lupa menutup register atau berhalangan, buka kartu terminal di tab **Devices & Handoff** yang memiliki *Open Shift* aktif, lalu klik **Force Close Shift**.
   - Masukkan uang fisik terhitung (**Counted physical cash (Rp)**), pilih perlakuan selisih (**Post Variance to Expense / Overage** atau **Cashier Receivable (PP 36/2021)**), isi **Force-close notes**, lalu klik **Confirm Force Close**.
3. **Menjalankan *Cover Shift* (Menggantikan Kasir)**:
   - Masuk ke aplikasi kasir (`web-pos`), buka menu **Shift & Kas Laci** (`/pos/shift`), masukkan **Modal Awal Laci Kas (Rp)**, centang **Aktifkan Cover Shift Manajer (Maks. 12 Jam)**, tulis **Alasan Cover Shift**, lalu klik **Buka Register**.
   - *Aturan SoD Cover Shift*: *Cover Shift* otomatis berakhir setelah **12 jam**. Anda **tidak dapat** mengotorisasi **Void** untuk struk dari *Cover Shift* Anda sendiri, dan **tidak dapat** melakukan **Force Close Shift** atas *Cover Shift* Anda sendiri (harus diputus Owner jika ada selisih kas atau force close).
4. **Menangani Void, Retur, & Anomali Offline (`Anomalies & QRIS`, `/pos?tab=anomalies`)**:
   - **Same-Shift Void**: kasir membutuhkan **Manager POS PIN** 6 digit milik Anda langsung di terminal kasir (`web-pos`) saat membatalkan struk pada shift yang masih buka.
   - **Cross-Shift Refund**: retur untuk shift yang sudah ditutup diajukan di tab **Shifts, Receipts & Refunds** (**Request Refund**) atau dari `web-pos`, dan masuk ke antrean approval Tier 2 Owner.
   - **Audit Anomali**: di tab **Anomalies & QRIS**, periksa catatan anomali (seperti selisih harga/diskon offline, konflik QRIS dua arah, atau manipulasi jam perangkat). Isi catatan investigasi lalu pilih salah satu resolusi: **Accept as Promo / Price Expense**, **Deduct Salary / Cashier Receivable (PP 36/2021)**, **Refund Overpayment / Duplicate QRIS**, atau **Void / Correct Cash Entry**.
5. **Resolusi Sinkronisasi & Karantina (`Sync Resolution` & `Quarantine & Opname`)**:
   - Di tab **Sync Resolution** (`/pos?tab=sync`), selesaikan struk offline yang gagal validasi master data.
   - Di tab **Quarantine & Opname** (`/pos?tab=quarantine`), unggah berkas `.japra-pos-backup` dari kasir jika perangkat gagal sinkronisasi online, serta tinjau selisih *Stock Opname* yang bertabrakan dengan transaksi offline kasir.

### 4.4 Mereset Kredensial Staf Non-Email (Kasir & Warehouse Staff)

Kasir POS dan Warehouse Staff yang tidak memiliki email kerja masuk menggunakan **Staff ID** dan kata sandi atau **6-digit POS PIN**. Jika staf lupa kredensial:

1. Buka **HR & Payroll → Staff & Compensation** (`/hr/staff`).
2. Temukan baris staf non-email yang bersangkutan, lalu buka aksi reset kredensial pada baris tersebut untuk memunculkan modal **Reset Non-Email Staff Credentials**.
3. Isi **New Temporary Password (optional)** (minimal 8 karakter) dan/atau **New 6-Digit POS PIN (optional)** (PIN lemah seperti `123456` atau angka kembar otomatis ditolak).
4. Masukkan **6-digit Branch Manager POS PIN** Anda di kolom **Verify Branch Manager 6-Digit POS PIN**.
5. Klik **Reset & Revoke Sessions**. Semua sesi aktif staf langsung dicabut, Owner mendapat notifikasi keamanan otomatis, dan staf wajib mengganti kredensial saat masuk berikutnya.

### 4.5 Peran Deputy Approver & Mode "Acting as BM"

- **Deputy Approver (Delegasi dari Owner)**: Jika Owner menunjuk Anda sebagai *Deputy Approver* untuk periode tertentu (diatur Owner melalui **Workspace → Controls & SoD**), Anda mendapat akses melihat cabang lain dan tab **Needs my decision** di **Approvals** untuk memutus eskalasi Tier 2. Namun sistem tetap memberlakukan **Conflict of Interest Guard**: sebagai Deputy, Anda **dilarang** memutus dokumen yang Anda buat sendiri maupun dokumen yang berasal dari **cabang asal Anda sendiri** (*home branch*), tidak dapat memutus sub-batch penggajian *Executive/Owner* (atau *Payroll final* jika tidak dicentang Owner), dan tidak dapat memutus **AP Settlement** maupun **Customer Refund (`CUSTOMER_REFUND`)** kecuali Owner mencentang izin khusus **Bank Settlement**.
- **Acting as Branch Manager (Mode Owner)**: Ini adalah mode khusus milik **Owner** (pada profil *Light SoD*) ketika Owner turun langsung mengisi tugas Branch Manager pada suatu cabang yang tidak memiliki BM atau saat darurat. Anda sebagai Branch Manager tidak mengaktifkan mode ini sendiri.

---

## 5. Serah-terima dengan role lain

- **Sebelum Anda (hulu)**:
  - **Sales Staff**, **Purchasing Staff**, **Warehouse Staff**, dan **HR & Payroll** mengajukan transaksi (**PR**, **PO**, **Debit Note**, *Stock Opname*, *Stock Adjustment*, jadwal/lembur, pengajuan persetujuan) yang masuk ke **Approvals → Pending (Branch)** Anda.
  - **Kasir POS** menjalankan shift harian dan meminta **Manager POS PIN** Anda untuk void atau kalibrasi jam perangkat saat offline.
- **Sesudah Anda (hilir)**:
  - Transaksi yang melebihi *Manager Limit* (atau terkait *Cover Shift* dengan selisih) diteruskan ke **Owner / Co-Admin** (atau **Deputy Approver** lintas cabang) di Tier 2.
  - PO yang sudah disetujui dan GRN yang tercatat diteruskan ke **Accountant** untuk **3-Way Match** (pencocokan PO, GRN, dan tagihan pemasok) serta pembayaran.
  - Hasil hitung **Stock Opname** dan audit anomali POS menjadi dasar penyesuaian stok dan jurnal akuntansi oleh **Accountant**.

---

## 6. Kenapa saya tidak bisa…?

**Q: Kenapa saya tidak bisa menyetujui (Approve) PO atau dokumen yang saya buat sendiri?**
A: Sesuai aturan **SoD** (*Segregation of Duties*), pembuat dokumen (*Maker*) tidak boleh menyetujui dokumennya sendiri. Anda dapat memintakan persetujuan ke **Owner** (atau **Co-Admin** / **Deputy Approver** cabang lain).

**Q: Kenapa tombol Approve terkunci pada item di tab Escalated dengan pesan "Tier 2 Authority Required"?**
A: Nilai transaksi melebihi batas **Manager Limit** cabang (atau merupakan dokumen khusus Tier 2 seperti *Payroll final* dan pembukaan kembali periode akuntansi). Hanya **Owner**, **Co-Admin**, atau **Deputy Approver** lintas cabang yang dapat memutus item Tier 2.

**Q: Kenapa saya tidak bisa melihat gaji staf di HR & Payroll → Staff & Compensation, atau tidak melihat menu Payroll Runs?**
A: Nominal gaji, rekening bank, dan tunjangan disembunyikan oleh *Branch Manager Privacy Mode* karena pengelolaan gaji berada di **HR & Payroll** dan **Accountant**. Menu **Payroll Runs** juga disembunyikan selama cabang Anda sudah memiliki staf HR atau Accountant aktif.

**Q: Kenapa saya tidak bisa mengeluarkan Faktur Penjualan (Invoices), memverifikasi 3-Way Match, atau memposting jurnal Finance?**
A: Fungsi penagihan (**Sales → Invoices**), verifikasi piutang/utang (**AR/AP**), **3-Way Match**, pembayaran tagihan, dan kunci periode akuntansi hanya dimiliki oleh **Accountant** (dan Owner pada kondisi tertentu) untuk menjaga independensi pembukuan.

**Q: Kenapa saya tidak bisa Force Decommission perangkat POS yang hilang atau menghapus anggota/cabang?**
A: **Force Decommission** perangkat POS yang hilang serta seluruh menu **Workspace** (mengelola cabang, anggota, role, batas persetujuan, dan billing) dikunci eksklusif untuk **Owner (Tenant Admin)** dan **Co-Admin**.

**Q: Kenapa saat menjadi Deputy Approver saya tetap ditolak saat memutus eskalasi dari cabang saya sendiri?**
A: Sistem menerapkan *Deputy Conflict of Interest Guard*. Deputy hanya boleh memutus eskalasi Tier 2 dari **cabang lain** yang bukan *home branch*-nya dan bukan dokumen buatannya sendiri.

**Q: Kenapa tombol Force Close Shift atau Void di Cover Shift saya ditolak?**
A: Jika Anda membuka **Cover Shift** sebagai kasir sementara, Anda tidak diperbolehkan memutus **Force Close Shift** atau mengotorisasi **Same-Shift Void** pada transaksi *Cover Shift* Anda sendiri. Minta **Owner** untuk menyelesaikannya.

---

## 7. Tips & kesalahan umum

- **Atur Manager POS PIN segera setelah login pertama**: tanpa 6-digit POS PIN di `/profile/security`, Anda tidak bisa memasangkan terminal POS baru, memvalidasi void kasir, atau mereset kredensial staf non-email.
- **Jangan bagikan Manager POS PIN kepada kasir**: setiap otorisasi void atau kalibrasi jam tercatat dengan ID Anda di log audit keamanan.
- **Periksa batas *Bulk Approve***: hanya transaksi berisiko rendah hingga 10% dari *Manager Limit* yang lolos *Bulk Approve*; item dengan bendera anomali atau nilai lebih besar tetap harus ditinjau satu per satu.
- **Pantau tab `Sync Resolution` dan `Quarantine & Opname` di akhir hari**: pastikan tidak ada struk offline yang tertahan agar stok gudang dan laporan harian cabang tetap akurat.
- **Catat EOEK saat pairing perangkat**: simpan kode 16 karakter EOEK di tempat aman agar cabang tetap bisa mengekspor file `.japra-pos-backup` saat terjadi gangguan internet berkepanjangan.

---

← Kembali ke [Daftar Isi](README.md) · Lihat juga [Alur Lintas Role](alur-lintas-role.md)
