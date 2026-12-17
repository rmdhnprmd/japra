# FAQ: Kenapa Saya Tidak Bisa…?

Halaman ini mengumpulkan pertanyaan yang paling sering muncul saat mencoba JapraERP — terutama ketika tombol terkunci, menu tidak terlihat, atau muncul pesan blokir. Sebagian besar hal tersebut memang disengaja untuk keamanan data dan pemisahan tugas (**SoD**).

---

## 1. Menu & Tampilan

### Q: Kenapa menu *Invoices* dan *Receipts* tidak muncul di akun Sales Staff saya?
**A:** Disengaja. Sesuai pemisahan tugas, **Sales Staff** membuat **Quotations** dan **Sales Orders**, sedangkan penerbitan **Sales Invoice**, pencatatan **Receipts / DP**, **Apply Credit**, pengajuan **Customer Refund**, dan verifikasi piutang dilakukan oleh **Branch Accountant** (atau **Branch Manager**). Minta tim Finance/Accountant di cabang Anda untuk memproses tagihan dan penerimaan pembayaran.

### Q: Kenapa menu *Goods Received* (GRN) tidak ada di akun Purchasing Staff?
**A:** Disengaja. Orang yang memesan barang ke supplier (**Purchasing**) tidak boleh sekaligus mencatat penerimaan fisik barang. Yang mencatat **Goods Received** adalah **Warehouse Staff** (atau Branch Manager jika cabang belum punya staf gudang terpisah).

### Q: Kenapa menu *Branch Transfer* tidak muncul di menu *Inventory*?
**A:** Ada dua kemungkinan:
1. Workspace masih berada di paket **Trial** — fitur transfer antarcabang memang disembunyikan selama masa Trial.
2. Role Anda bukan **Tenant Admin**, **Co-Admin**, **Branch Manager**, atau **Warehouse Staff**.

### Q: Kenapa menu *Inventory* dan *Goods Received* tidak muncul sama sekali di workspace saya?
**A:** Cek tipe **Business Unit** cabang Anda di **Workspace → Units & Branches**. Jika unit usaha bertipe jasa (**Services** atau **Agency**) yang tidak mengelola stok fisik, menu Inventory dan GRN otomatis disembunyikan agar tampilan lebih bersih.

### Q: Kenapa menu *Manufacturing*, *Projects*, *CRM*, *Assets*, atau *Sales Channels* tidak muncul?
**A:** Itu adalah **modul add-on**:
- Modul hanya muncul jika **diaktifkan** untuk cabang tersebut oleh Owner/Co-Admin.
- Pada paket **Basic**, add-on selain **Point of Sale** memang terkunci (Owner melihat label **Upgrade** menuju halaman Billing).

### Q: Kenapa saya melihat lencana *View Only* di sidebar (khusus Owner / Co-Admin)?
**A:** Pada profil SoD **Strict**, Owner dan Co-Admin berfungsi sebagai pengawas dan pemberi persetujuan akhir, bukan pembuat transaksi harian di cabang. Karena itu muncul penanda *View Only* pada menu operasional. Jika memang perlu bertindak sebagai pelaksana cabang sementara (atau jika Anda mencoba di masa **Trial**), ikuti aturan di [01-owner-tenant-admin.md](01-owner-tenant-admin.md).

### Q: Bagaimana cara melihat laporan Valuasi Persediaan, Stock Aging, serta Cash Flow & ekspor CSV/PDF?
**A:**
- Untuk stok & akuntansi persediaan: buka **Inventory → Valuation & Aging** (`/inventory/reports`) guna melihat rekonsiliasi *Moving Average* terhadap GL COA **`1130`** (*Export CSV* & *Export PDF*) dan tab **Stock Aging / Dead Stock** (*Export CSV*).
- Untuk laporan keuangan lengkap: buka **Finance → Financial Reports** (`/finance/reports`) yang menyediakan tab **Trial Balance**, **Profit & Loss**, **Balance Sheet**, dan **Cash Flow** lengkap dengan tombol **Export CSV** dan **Export PDF**.

---

## 2. Persetujuan (Approvals) & Pemisahan Tugas (SoD)

### Q: Kenapa saya tidak bisa menyetujui (Approve) dokumen yang saya buat sendiri?
**A:** Sistem memblokir **Self-Approval** (`Anda tidak bisa menyetujui, memverifikasi, menerima, atau membayar transaksi yang Anda buat sendiri`). Kirim dokumen tersebut agar diputuskan oleh **Branch Manager** cabang atau **Owner / Co-Admin**.

### Q: Kenapa hasil *Stock Opname* maupun *Stock Adjustment* tidak langsung mengubah saldo stok tanpa approval?
**A:** Baik **Stock Opname** maupun **Stock Adjustment** (`DAMAGED`, `EXPIRED`, `SHRINKAGE`, `INTERNAL_USE`, `SAMPLE`, `FOUND`) memengaruhi saldo stok sekaligus jurnal aset persediaan **`1130`** dan akun beban/penyesuaian di GL. Karena itu, pengajuannya dikunci harus lewat **Approval Inbox** (**Branch Manager** atau **Owner / Co-Admin**) sebelum stok dan jurnal diposting.

### Q: Saya Branch Manager, kenapa dokumen ini tidak bisa saya setujui dan malah naik ke Owner?
**A:** Biasanya karena salah satu dari tiga hal berikut:
1. **Anda sendiri pembuat dokumennya** — sistem otomatis mengeskalasikan ke Owner.
2. **Nominal transaksi melebihi `Manager Limit`** yang diatur Owner di **Workspace → Controls & SoD**.
3. **Di cabang Anda tidak ada Branch Manager lain** yang independen untuk memeriksa dokumen Anda.

### Q: Kenapa transaksi yang sudah disubmit tidak bisa diedit lagi?
**A:** Setelah dokumen dikirim untuk persetujuan (**Submitted**), isinya dikunci agar dokumen yang disetujui pemeriksa persis sama dengan yang Anda kirim. Jika perlu perbaikan:
- Minta approver klik **Request Changes** dan tulis catatannya, lalu Anda perbaiki dan klik **Resubmit**; atau
- Jika masih **Draft**, Anda bisa mengedit atau membatalkannya langsung.

### Q: Saya ditunjuk sebagai *Deputy Approver*, kenapa saya tidak bisa menyetujui transaksi ini?
**A:** Deputy dibatasi aturan **Conflict of Interest (COI)**:
- Anda tidak bisa menyetujui transaksi yang Anda buat sendiri atau transaksi yang berasal dari **cabang asal (home branch)** Anda sendiri.
- Secara default, **Payroll Final** dan eksekusi **Bank Settlement** dikunci untuk Deputy kecuali diizinkan khusus oleh Owner — bahkan jika diizinkan, sub-batch **Executive** dan **Owner Payroll** tetap hanya boleh diputuskan Owner/Co-Admin.

### Q: Kenapa Owner tunggal butuh *Auditor Email* untuk menyetujui transaksi tertentu?
**A:** Jika perusahaan hanya punya satu Admin (belum ada Co-Admin) dan Owner terpaksa melakukan **Single-Owner Override**, sistem mewajibkan **Secondary Oversight / Auditor Email** yang sudah **terverifikasi** terlebih dahulu agar setiap override tetap terpantau oleh pihak pengawas kedua.

### Q: Pelanggan transfer penuh sesuai invoice, tetapi sudah ada Credit Note yang memotong tagihan — kenapa diminta konfirmasi / kemana selisihnya?
**A:** Sistem memblokir penerimaan melebihi sisa piutang secara diam-diam agar salah ketik tidak langsung terposting. Jika transfer memang berlebih, aktifkan konfirmasi **Allow Overpayment**: tagihan `1120` dilunasi tepat sesuai sisa AR, dan selisihnya otomatis masuk ke **2115 Customer Credit Liability (Saldo Kredit Pelanggan)**. Saldo ini bisa dipotongkan oleh **Accountant** ke invoice berikutnya (**Apply Customer Credit** secara FIFO) atau dikembalikan ke rekening pelanggan (**Request Customer Refund**).

### Q: Kenapa pengajuan *Customer Refund* (`RFD-...`) tidak bisa di-*Bulk Approve* (atau ditolak saat Deputy biasa mencoba approve)?
**A:** Karena **Customer Refund** mengeluarkan uang nyata dari akun **Cash/Bank** (`2115` → Bank). Demi keamanan kas, item ini wajib ditinjau satu per satu (dikecualikan dari *Bulk Approve*), dan **Deputy Approver** hanya bisa menyetujuinya bila Owner memberi izin khusus **Bank Settlement**.

### Q: Bagaimana cara mencatat Uang Muka / DP (*Customer Deposit*) sebelum invoice terbit, atau 1 transfer gabungan untuk banyak invoice?
**A:** Masuk sebagai **Branch Accountant** (yang memiliki izin `sales.verify_ar`), buka **Sales → Receipts → Record Receipt / Deposit** (`/sales/receipts/create`):
- Untuk beberapa invoice sekaligus: pilih pelanggan, masukkan total transfer, lalu bagikan ke invoice-invoice terbuka (atau pakai **Auto-Allocate FIFO**).
- Untuk DP sebelum invoice terbit: pilih mode **Customer Deposit (DP)** (dapat ditautkan ke **Sales Order** aktif) agar dana langsung menambah **Customer Credit Balance (`2115`)**.

### Q: Bagaimana cara membayar beberapa Supplier Bill sekaligus, mencatat DP ke supplier, dan memakai saldo kredit `1125`?
**A:** Masuk sebagai **Branch Accountant** (atau approver berwenang), buka **Purchasing → AP Payments → Record AP Payment / Supplier Deposit** (`/purchasing/payments/create`):
- Untuk melunasi banyak tagihan sekaligus: pilih **Supplier**, akun **Cash/Bank**, lalu alokasikan transfer ke tagihan-tagihan terbuka (atau klik **Auto-Allocate FIFO**).
- Untuk uang muka ke supplier sebelum tagihan terbit: pilih mode **Supplier Deposit (DP)** (bisa ditautkan ke **PO** aktif) agar dana masuk ke **Supplier Credit Receivable (`1125`)**.
- Untuk memotongkan saldo `1125` (dari DP, overpayment, maupun Debit Note) ke tagihan AP terbuka, klik **Apply Credit to Bill** di `/purchasing/suppliers/[id]` atau **Apply Credit** di `/purchasing/bills/[id]`.

### Q: Kenapa Purchasing Staff tidak bisa mengklik *Dispatch Return* atau *Post Adjustment* pada Purchase Debit Note?
**A:** Sesuai aturan **SoD**, pembuat/pengaju Debit Note (**Purchasing Staff**) hanya membuat dan mengirim dokumen ke Approval Inbox. Pengeluaran stok fisik retur (**Dispatch Return**) harus dilakukan oleh **Warehouse Staff** (atau Branch Manager), sedangkan posting jurnal penyesuaian AP/kredit `1125` (**Post Adjustment**) dilakukan oleh **Branch Accountant**.

---

## 3. Keamanan, PIN & Pembukaan Periode Akuntansi

### Q: Kenapa saya gagal membuka kembali periode akuntansi (*Period Reopen*) atau tindakan berisiko tinggi lainnya?
**A:** Tindakan berisiko tinggi (seperti **Accounting Period Reopen**) melewati beberapa lapis pengaman sekaligus:
1. Hanya bisa dilakukan **Owner / Co-Admin** dengan **2FA (TOTP)** aktif (atur di `/profile/security`).
2. Membutuhkan **Online PIN** yang valid.
3. Tidak sedang dalam masa **24-hour PIN reset cooling period** (jeda keamanan 24 jam setelah reset PIN).
4. Jika hanya ada satu Admin aktif, **Auditor Email** harus sudah diisi dan berstatus **VERIFIED**.

### Q: Kenapa ada jeda 24 jam setelah reset PIN?
**A:** Itu fitur keamanan (**PIN Cooling Period**). Setiap kali PIN di-reset, aksi berisiko tinggi ditahan selama 24 jam untuk mencegah penyalahgunaan jika akun sempat diambil alih.

---

## 4. Login, Cabang & Kasir POS

### Q: Staf gudang atau kasir tidak punya email kantor, bagaimana cara login?
**A:** Role **Warehouse Staff** dan **POS Cashier** dirancang bisa login tanpa email menggunakan **Tenant Slug**, **Staff ID**, dan **Password** atau **POS PIN** (untuk kasir). Penjelasan lengkapnya ada di [00-mulai-di-sini.md](00-mulai-di-sini.md).

### Q: Kenapa saya tidak bisa melihat data cabang lain?
**A:** Role tingkat cabang (Branch Manager, Accountant, Sales, Purchasing, Gudang, HR, Project, Kasir) hanya memiliki akses ke **cabang tempatnya ditugaskan**. Membuka URL dokumen cabang lain akan ditolak sistem. Akses lintas cabang hanya dimiliki **Owner**, **Co-Admin**, dan **Deputy** sesuai ruang lingkup tugasnya.

### Q: Kasir tidak bisa melakukan Void / Refund di POS?
**A:** Pembatalan atau pengembalian dana transaksi POS membutuhkan **Manager PIN (6 digit)** milik Branch Manager cabang tersebut.

### Q: Kenapa semua tombol Tambah/Edit/Approve tiba-tiba mati dan hanya bisa lihat data?
**A:** Periksa kartu status di sidebar kiri bawah:
- **Payment overdue / Grace Period:** tagihan melewati jatuh tempo; Owner perlu segera melunasi di **Workspace → Billing** sebelum masuk mode Read-Only.
- **Subscription suspended (Read-Only):** masa tenggang habis; semua perubahan data dan persetujuan dimatikan, hanya bisa melihat dan mengekspor laporan.
- **Account hard-suspended:** akses operasional dihentikan sementara; hanya Owner yang bisa masuk ke menu pemulihan (**Billing**, **Units & Branches**, **POS Backup & Quarantine**, **Account Security**).

---

← Kembali ke [Daftar Isi](README.md) · Lihat juga [Alur Lintas Role](alur-lintas-role.md)
