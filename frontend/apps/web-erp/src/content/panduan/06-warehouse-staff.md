# Warehouse Staff (Staf Gudang)

## 1. Siapa Anda

Anda bertanggung jawab atas seluruh pergerakan fisik barang dan pengelolaan aset operasional di gudang cabang: menerima barang dari pemasok (**GRN**), mengelola katalog produk beserta konversi satuan (**Multi-UoM**), mengirim pesanan penjualan (**Delivery Order**), melakukan hitung fisik stok (**Stock Opname**), transfer antar cabang, pengelolaan batch/rak/kedaluwarsa, serta pencatatan & pemeliharaan aset fisik.

> [!NOTE]
> Pemilik bisnis (**Tenant Admin** / **Co-Admin**) dapat menyesuaikan izin setiap role di **Workspace → Roles & Permissions**. Panduan ini menjelaskan izin **bawaan (default)** untuk Warehouse Staff.

---

## 2. Cara masuk

Warehouse Staff tidak wajib memiliki email pribadi — Anda masuk menggunakan **Staff ID** yang diterbitkan oleh Branch Manager atau Owner.

1. Buka halaman login workspace (`app.japra.com/login`).
2. Pilih tab **Staff ID** di bagian atas formulir login.
3. Isi kolom berikut:
   - **Workspace Code / Tenant Slug**: kode workspace perusahaan Anda (contoh: `kopi-nusantara`).
   - **Username / Staff ID**: kode staf gudang Anda (contoh: `WHS-01`).
   - **Credential**: pilih metode masuk yang diberikan kepada Anda — **Password** (minimal 8 karakter alfanumerik) atau **6-Digit POS PIN** (6 angka).
4. Klik **Sign In to Workspace**.
5. Jika lupa kredensial atau baru pertama kali masuk, klik bantuan **Temp PIN via Admin** di layar login — Anda dapat meminta **Branch Manager** (lewat **HR & Payroll → Staff**) atau **Tenant Admin** (lewat **Workspace → Members**) menerbitkan kredensial sementara sekali pakai.
6. Setelah masuk, Anda diarahkan ke **Dashboard** cabang Anda (`/dashboard`).

---

## 3. Menu yang Anda lihat

Sebagian besar menu gudang hanya muncul apabila cabang Anda mengaktifkan modul **Inventory**.

| Menu | Sub-menu | Untuk apa |
| --- | --- | --- |
| **My Submissions** | **Active**, **History** | Memantau pengajuan Anda yang memerlukan persetujuan atasan (seperti hasil **Stock Opname**, **Stock Adjustments**, tiket perbaikan berbiaya, atau pengajuan pelepasan aset) (`/approvals?tab=my_submissions`). |
| **Dashboard** | — | Ringkasan operasional gudang dan antrean pengiriman cabang (`/dashboard`). |
| **Purchasing** | **Goods Received** | Mencatat penerimaan barang fisik (**GRN**) dari PO yang sudah disetujui *(muncul jika modul Inventory aktif)* (`/purchasing/grn`). |
| **Purchasing** | **Debit Notes** | Mengirim fisik barang retur pembelian (**Dispatch Return**) atas **Debit Note** yang sudah disetujui (`/purchasing/debit-notes`). |
| **Inventory** *(jika modul Inventory aktif)* | **Products** | Mengelola katalog produk (detail, edit, arsip/pulihkan), kategori, ekspor CSV, dan konversi **Multi-UoM** (*Unit of Measure* / satuan bertingkat) (`/inventory/products`). |
| **Inventory** | **Stock Movements** | Melihat buku mutasi stok (**Stock Ledger Movements**), membuat & mencetak **Delivery Order (DO)**, memperbarui nomor resi/kurir, ekspor CSV, serta menerima fisik retur penjualan (`/inventory/movements`). |
| **Inventory** | **Stock Opname** | Membuka sesi hitung fisik stok, mencatat qty riil per SKU, cetak/unduh PDF, ekspor CSV, dan mengajukan penyesuaian ke approval (`/inventory/opnames`). |
| **Inventory** | **Stock Adjustments** | Membuat pengajuan penyesuaian/penghapusan stok berbasis alasan (*Damaged*, *Expired*, *Shrinkage*, *Internal Use*, *Sample*, *Found*), cetak/unduh PDF, ekspor CSV, dan kirim ke Approval Inbox (`/inventory/adjustments`). |
| **Inventory** | **Replenishment** | Memantau stok di bawah reorder point (termasuk PO/transfer masuk), ekspor CSV, serta membuat **Draft PR** atau **Draft Transfer** dalam satu klik (`/inventory/replenishment`). |
| **Inventory** | **Valuation & Aging** | Melihat valuasi rata-rata bergerak (*Moving Average*) vs GL **`1130`** dan laporan umur stok/dead-stock beserta ekspor CSV/PDF (`/inventory/reports`). |
| **Inventory** | **Branch Transfer** | Membuat, mengirim (*Dispatch*), mencetak PDF, dan menerima (*Receive*) perpindahan stok antar cabang *(disembunyikan pada paket Trial atau jika fitur transfer tidak aktif)* (`/inventory/transfers`). |
| **Inventory** | **Batch, Expiry & Bins** | Mengelola nomor batch/lot, lokasi rak/bin (`/inventory/warehouse/create`), peringatan kedaluwarsa, ekspor CSV, dan alokasi **FEFO/FIFO** (`/inventory/warehouse`). |
| **Manufacturing** *(Add-on, non-Basic)* | — | Melihat resep produksi (BOM) dan Work Orders secara baca-saja (`/manufacturing`). |
| **Asset & Maintenance** *(Add-on, non-Basic)* | — | Mendaftarkan aset fisik, memindai/mencetak tag QR, membuat jadwal & tiket servis, serta mengajukan pelepasan aset (`/assets`). |

---

## 4. Alur kerja utama

### Mencatat Penerimaan Barang — Goods Received Note (GRN)

**GRN** (*Goods Received Note*) adalah bukti penerimaan fisik barang dari supplier yang otomatis menambah stok gudang dan mem-posting jurnal akuntansi persediaan.

1. Buka **Purchasing → Goods Received** (`/purchasing/grn`).
2. Klik **+ Record GRN** (`/purchasing/grn/create`).
3. Pilih **Purchase Order** yang berstatus `APPROVED` (atau `PARTIALLY_RECEIVED`), lalu masukkan nomor surat jalan supplier pada kolom **Delivery Note**.
4. Pada setiap baris produk, periksa barang yang datang dan isi:
   - **Accepted Good Qty**: jumlah barang layak jual/pakai (menambah stok gudang);
   - **Damaged / RTV Qty**: jumlah barang rusak/ditolak.
   - Sistem menjaga agar jumlah diterima tidak melebihi sisa pesanan PO (*Over-Received protection*).
5. Periksa ringkasan di panel **Receiving Summary**, lalu klik **Post GRN & Update Stock**.
   - **Aturan SoD (Anti-Self-GRN):** Pembuat PO tidak diperbolehkan mencatat GRN atas PO yang dibuatnya sendiri.
6. Jika terdapat kesalahan pencatatan penerimaan yang harus dibatalkan, buka daftar GRN dan gunakan aksi **Reverse** untuk membalik stok dan jurnal secara audit-aman.

---

### Mengirim Retur Pembelian — Purchase Debit Note (`Dispatch Return`)

Jika **Purchasing Staff** membuat **Debit Note** retur barang ke supplier dan sudah disetujui di **Approval Inbox**:

1. Buka **Purchasing → Debit Notes** (`/purchasing/debit-notes`) dan pilih dokumen Debit Note yang siap dikirim.
2. Periksa daftar SKU dan kuantitas yang dikembalikan, lalu klik **Dispatch Return** pada `/purchasing/debit-notes/[id]`.
3. Sistem mengeluarkan stok fisik dari gudang cabang dan meneruskan dokumen ke **Branch Accountant** untuk mem-posting penyesuaian utang AP / kredit **`1125`** (**Post Adjustment**).

---

### Mengelola Produk & Konversi Multi-UoM

**Multi-UoM** (*Multi-Unit of Measure*) memungkinkan satu produk dibeli dalam satuan besar (misal Karton/Box) dan dijual/disimpan dalam satuan terkecil (misal Pcs).

1. Buka **Inventory → Products** (`/inventory/products`).
2. Klik **Manage Categories** untuk menambah/mengubah kategori produk, klik **Export CSV** untuk mengunduh katalog stok, atau klik **Create Product** (`/inventory/products/create`) untuk menambah SKU baru.
3. Isi identitas produk, SKU, **Base UoM** (satuan dasar terkecil, misal `Pcs`), serta harga.
4. Pada bagian **Multi-UoM Conversions**, klik **Add UoM** untuk menambahkan satuan alternatif (contoh: **UoM Name** = `Box`, **Qty in Pcs** = `12`).
5. Simpan produk. Klik baris produk untuk membuka detail lengkap (`/inventory/products/[id]`) berisi stok per cabang dan histori mutasi, atau gunakan menu aksi pada tabel **Products** untuk mengedit, mengarsipkan (**Archive Product**), maupun memulihkan produk terarsip (**Restore**).

---

### Memantau Stock Movements, Mengirim Delivery Order (DO) & Menerima Retur

1. Buka **Inventory → Stock Movements** (`/inventory/movements`). Halaman ini memiliki dua tab utama:
   - **Stock Ledger Movements**: buku mutasi stok keluar-masuk cabang (bisa difilter berdasarkan cabang, produk, dan jenis mutasi).
   - **Outbound Delivery Orders & Returns**: pengelolaan pengiriman barang ke pelanggan dan penerimaan barang retur.
2. **Mengirim Delivery Order (DO):**
   - **DO** (*Delivery Order*) adalah surat jalan pengeluaran barang fisik berdasarkan **Sales Order (SO)** yang sudah terkonfirmasi.
   - Pindah ke tab **Outbound Delivery Orders & Returns**, lalu klik **Dispatch Delivery Order** (`/inventory/movements/delivery-orders/create`).
   - Pilih **Sales Order** yang siap dikirim, pilih mode penanganan stok kurang (**OOS Handling**), lalu isi informasi **Courier** dan **Tracking No.** (opsional, bisa dilengkapi nanti).
   - Masukkan jumlah barang yang dikirim per baris SKU (bisa parsial atau penuh).
   - Klik **Dispatch Delivery Order**. Stok cabang dan HPP (*COGS* / *Moving Average*) otomatis berkurang saat DO diposting. Anda bisa langsung mengklik **Print Delivery Order** (format A4 atau Dot Matrix), mengunduh **Download PDF**, membuka halaman detail `/inventory/movements/delivery-orders/[id]`, atau menambahkan/memperbarui kurir dan resi nanti lewat aksi **Add Tracking / Update Tracking** (tersedia juga **Export CSV** pada daftar DO dan mutasi stok).
   - **Aturan SoD (Anti-Self-Dispatch):** Pembuat Sales Order tidak dapat mem-posting Delivery Order untuk SO miliknya sendiri.
3. **Menerima Fisik Retur Penjualan:**
   - Jika ada pengajuan **Credit Note** retur yang sudah disetujui, daftarnya muncul di kartu **Pending Return Receipts** pada tab **Outbound Delivery Orders & Returns**.
   - Setelah barang fisik retur tiba dan diperiksa kondisinya, klik tombol konfirmasi penerimaan pada baris tersebut agar stok gudang dan jurnal persediaan dipulihkan.

---

### Melakukan Stock Opname (Hitung Fisik Stok)

**Stock Opname** adalah pencocokan jumlah stok fisik di rak dengan stok tercatat di sistem.

1. Buka **Inventory → Stock Opname** (`/inventory/opnames`).
2. Klik **Start Opname** untuk membuka sesi baru; pilih preset cakupan atau isi **Session Notes** (misal nama rak/lorong), lalu klik **Start Session**.
3. Pada sesi berstatus `IN_PROGRESS`, klik **Count SKUs** (atau buka detail `/inventory/opnames/[id]`) untuk membuka layar hitung stok.
4. Pilih setiap SKU, masukkan jumlah fisik sebenarnya (**Counted Qty**), dan simpan catatan baris bila ada selisih. Saat mencatat, sistem merekam *snapshot* stok sistem tepat pada waktu tersebut.
5. Setelah semua SKU dihitung, klik **Submit for approval** (dari halaman detail maupun menu aksi di tabel). Selama masih `IN_PROGRESS`, Anda juga dapat mencetak/mengunduh PDF (**Print / PDF**, **Download PDF**), mengekspor CSV, atau membatalkan sesi (**Cancel opname**).
6. Sesi berubah menjadi menunggu persetujuan dan diteruskan ke **Approval Inbox** (**Branch Manager** atau **Tenant Admin**) sebelum jurnal penyesuaian selisih stok diposting.

---

### Mengajukan Stock Adjustments (Penyesuaian Stok Berbasis Alasan)

Gunakan **Stock Adjustments** untuk mencatat penyesuaian stok di luar Stock Opname (barang rusak, kedaluwarsa, penyusutan, pemakaian internal, sampel pemasaran, atau temuan stok berlebih).

1. Buka **Inventory → Stock Adjustments** (`/inventory/adjustments`), lalu klik **+ Adjustment** (`/inventory/adjustments/create`).
2. Pilih **Reason Code** sesuai kebutuhan:
   - Pengurangan (*Write-Off −*): **Damaged / Broken**, **Expired / Spoilage**, **Shrinkage / Loss**, **Internal Use**, atau **Marketing / Sample**.
   - Penambahan (*Inbound +*): **Found / Surplus**.
3. Masukkan tanggal penyesuaian dan daftar SKU beserta kuantitas penyesuaian (untuk pengurangan, sistem menjaga agar tidak melebihi stok on-hand).
4. Pilih **Save Draft Adjustment** (`DRAFT`, masih bisa diedit/dibatalkan di detail `/inventory/adjustments/[id]`) atau aktifkan **Submit directly for approval** dan klik **Save & Submit Adjustment** untuk langsung mengirim ke **Approval Inbox**.
5. Anda dapat mencetak atau mengunduh PDF (**Print / PDF**, **Download PDF**) serta **Export CSV**. Begitu disetujui **Branch Manager** atau **Tenant Admin**, stok cabang dan jurnal GL (`5103` / `6102` terhadap `1130 Inventory`) langsung terposting otomatis.

---

### Memantau Replenishment, Valuation & Aging

1. **Replenishment Workbench (`/inventory/replenishment`):**
   - Pantau SKU yang stok proyeksinya berada di bawah *Min Reorder Level* (memperhitungkan stok on-hand + PO & transfer yang sedang masuk) melalui tab **Needs Reorder**, **Critical**, **Low**, **Incoming Covered**, dan **All Monitored**.
   - Centang satu atau beberapa SKU (bisa sesuaikan qty order), lalu klik **Draft Transfer** untuk membuat draf transfer dari cabang yang kelebihan stok (jika fitur transfer aktif), atau klik **Draft PR** untuk langsung membuat draf Purchase Requisition (jika role Anda memiliki izin), atau **Export CSV**.
2. **Valuation & Stock Aging (`/inventory/reports`):**
   - Tab **Valuation & GL Reconciliation** menampilkan valuasi stok *Moving Average* per tanggal (*As-of Date*) dan kesesuaiannya terhadap saldo GL COA **`1130`** (dilengkapi **Export CSV** dan **Export PDF**).
   - Tab **Stock Aging / Dead Stock** mengelompokkan umur stok (termasuk barang yang belum pernah keluar / di atas 90 hari) beserta **Export CSV**.

---

### Mengelola Branch Transfer (Transfer Antar Cabang)

> [!NOTE]
> Menu **Inventory → Branch Transfer** hanya tersedia pada paket berbayar (**Basic** ke atas) dan jika workspace mengaktifkan fitur transfer antar cabang. Menu ini disembunyikan pada masa **Trial**.

1. Buka **Inventory → Branch Transfer** (`/inventory/transfers`).
2. **Membuat & Mengirim Transfer (Cabang Asal):**
   - Klik **Create Transfer** (`/inventory/transfers/create`), pilih cabang tujuan dan SKU beserta jumlah yang akan dikirim, lalu simpan (status `DRAFT`).
   - Saat barang siap berangkat dari gudang asal, klik **Dispatch Transfer** (status berubah menjadi `IN_TRANSIT`). Anda juga dapat membuka detail `/inventory/transfers/[id]`, mencetak/mengunduh PDF, serta **Export CSV**.
3. **Menerima Transfer (Cabang Tujuan):**
   - Buka **Branch Transfer** di cabang tujuan, temukan transfer berstatus `IN_TRANSIT`, lalu klik **Receive**.
   - Masukkan **Received Qty** per baris barang. Jika jumlah diterima berbeda (kurang atau lebih), pilih resolusi yang sesuai (*shortage/over-receive resolution*), lalu konfirmasi.
   - **Aturan SoD:** Staf yang mengklik **Dispatch** tidak dapat mengklik **Receive** pada nomor transfer yang sama.

---

### Mengelola Batch, Expiry & Bins (Rak Gudang)

1. Buka **Inventory → Batch, Expiry & Bins** (`/inventory/warehouse`). Untuk menambah batch baru atau rak baru lewat form khusus, gunakan tombol buat yang membuka `/inventory/warehouse/create` (**Receive Lot / Batch** & **Create Bin / Rack Location**). Pada halaman utama tersedia 3 tab (lengkap dengan **Export CSV**):
   - **Batches & Lots**: mencatat batch/lot baru beserta tanggal kedaluwarsa, memindahkan batch antar lokasi bin lewat dropdown kolom **Branch / Bin**, atau mengubah status batch ke **Quarantine** / **Active**.
   - **Bins & Racks**: membuat kode rak/bin baru (zona, lorong, rak, tingkat, kapasitas) dan mengaktifkan/menonaktifkan bin.
   - **Expiry & FEFO/FIFO**: memantau produk yang mendekati kedaluwarsa (`Expiring ≤ 30d` atau sudah `Expired`) dan mengatur alokasi keluar berdasarkan **FEFO** (*First Expired, First Out* — barang paling cepat kedaluwarsa keluar lebih dulu) atau **FIFO** (*First In, First Out* — barang masuk lebih dulu keluar lebih dulu).

---

### Mengelola Aset & Maintenance *(jika Add-on Asset & Maintenance aktif)*

1. Buka **Asset & Maintenance** (`/assets`).
2. **Mendaftarkan & Melacak Aset (Tab Asset Register):**
   - Klik **Register Asset** untuk mencatat aset fisik baru (mesin, peralatan gudang, kendaraan) beserta lokasi dan nilai perolehan, lalu aktifkan aset.
   - Gunakan kotak **Scan Asset Tag / Code** + klik **Scan Tag** untuk mencari aset cepat, atau klik **Tag** pada baris aset untuk menampilkan kode QR label aset.
3. **Jadwal & Tiket Perawatan (Tab Maintenance & Service):**
   - Buat jadwal perawatan rutin atau klik **New Service Ticket** untuk melaporkan kerusakan.
   - Jika tiket perbaikan memiliki estimasi biaya (`Est. Cost > 0`), klik **Submit Approval** agar disetujui **Branch Manager** atau **Tenant Admin** sebelum biaya servis diposting. Setelah selesai dikerjakan, catat penyelesaian tiket (*Complete*).
4. **Mengajukan Pelepasan Aset (Tab Asset Disposal):**
   - Dari detail aset, ajukan permintaan pelepasan/penghapusan aset (*Request Disposal*). Pengajuan masuk sebagai `DRAFT` untuk diverifikasi Nilai Buku Bersihnya oleh **Branch Accountant** dan disetujui atasan.

---

## 5. Serah-terima dengan role lain

- **Sebelum Anda:**
  - **Purchasing Staff** membuat dan mendapatkan persetujuan **PO** (`APPROVED`) → Anda mencatat **GRN** saat barang datang; serta mengajukan **Debit Note** retur pembelian (`APPROVED`) → Anda mencatat **Dispatch Return**.
  - **Sales Staff** membuat **Sales Order (SO)** terkonfirmasi → Anda membuat dan mengirim **Delivery Order (DO)** serta menerima fisik retur dari **Credit Note**.
- **Sesudah Anda:**
  - **Branch Accountant** menggunakan data **GRN** Anda untuk melakukan **3-Way Match** dengan PO dan **Supplier Bill**, mem-posting penyesuaian **Debit Note** (**Post Adjustment**), merekonsiliasi konflik opname dengan transaksi POS offline, serta memverifikasi penyusutan dan Nilai Buku Bersih (NBV) pelepasan aset yang Anda kelola.
  - **Branch Manager** / **Tenant Admin** menyetujui hasil **Stock Opname**, **Stock Adjustments**, tiket servis berbiaya, dan pelepasan aset di **Approvals** (`/approvals`), serta **Purchasing Staff** menindaklanjuti **Draft PR** dari **Replenishment**.

---

## 6. Kenapa saya tidak bisa…?

- **Q: Kenapa saya tidak bisa melihat harga/membuat Purchase Order (PO) atau melihat Supplier Bills?**
  - **A:** Pembuatan PO dan administrasi tagihan vendor adalah wewenang **Purchasing Staff**. Untuk mencegah kecurangan (SoD), staf gudang yang memegang kontrol fisik stok tidak boleh membuat PO atau memilih supplier.
- **Q: Kenapa saya tidak bisa mencatat GRN untuk sebuah PO tertentu?**
  - **A:** Ada dua kemungkinan: (1) PO tersebut belum berstatus `APPROVED` (masih `DRAFT` atau `PENDING_APPROVAL`), atau (2) Anda (atau role Anda) tercatat sebagai pembuat PO tersebut — sistem memblokirnya dengan aturan *anti-self-GRN*.
- **Q: Kenapa saya tidak bisa menyetujui hasil Stock Opname atau Stock Adjustment saya sendiri?**
  - **A:** Penyesuaian stok (*stock opname* & *stock adjustment*) langsung memengaruhi nilai aset persediaan (`1130`) dan beban di buku besar keuangan. Karena itu, pengajuan **Stock Opname** maupun **Stock Adjustment** wajib diperiksa dan disetujui oleh **Branch Manager** atau **Tenant Admin** di **Approval Inbox**.
- **Q: Kenapa saya tidak bisa memverifikasi penyusutan aset ("Depreciation Schedule") atau menyetujui pelepasan aset?**
  - **A:** Anda bertugas mengelola fisik aset dan perawatan di lapangan. Verifikasi penyusutan bulanan dan Nilai Buku Bersih (**Verify NBV**) merupakan wewenang **Branch Accountant**, sedangkan persetujuan akhir dilakukan oleh **Branch Manager** atau **Tenant Admin**.
- **Q: Kenapa saya tidak bisa mengklik "Receive" pada Branch Transfer yang sedang `IN_TRANSIT`?**
  - **A:** Sistem mencegah orang yang mengirim (**Dispatch**) menerima pengiriman itu sendiri, dan penerimaan hanya bisa dilakukan oleh staf di cabang tujuan (**Destination Branch**).
- **Q: Kenapa menu "Branch Transfer" tidak muncul di sidebar saya?**
  - **A:** Fitur **Branch Transfer** otomatis disembunyikan apabila workspace masih berada pada masa **Trial** atau tidak memiliki cabang tujuan/izin transfer aktif.
- **Q: Kenapa ada konflik antara Stock Opname dan penjualan POS offline yang tidak bisa saya tutup?**
  - **A:** Rekonsiliasi bentrok antara transaksi POS offline dan sesi opname (**Offline Sales vs. Stock Opname Conflicts** di `/pos?tab=quarantine`) merupakan kewenangan **Branch Accountant** atau **Branch Manager**.

---

## 7. Tips & kesalahan umum

- **Jangan lupa isi Delivery Note saat mencatat GRN:** Nomor surat jalan mempermudah **Branch Accountant** dan auditor melacak bukti fisik penerimaan jika terjadi selisih pada 3-way match.
- **Pisahkan barang bagus dan rusak di GRN:** Jangan gabungkan barang rusak ke kolom **Accepted Good Qty** — masukkan ke **Damaged / RTV Qty** agar stok layak jual tetap akurat.
- **Gunakan konversi Multi-UoM dengan teliti:** Pastikan **Base UoM** adalah satuan terkecil yang benar (misal `Pcs` atau `Gram`) sebelum membuat konversi `Box`/`Karton`, karena valuasi stok dihitung pada satuan dasar.
- **Periksa status langganan workspace:** Pada status **Suspended (Read-Only)** atau **Hard Suspended**, Anda tidak dapat mem-posting GRN, DO, Opname, atau Transfer hingga Owner mengaktifkan kembali langganan.

---

← Kembali ke [Daftar Isi](README.md) · Lihat juga [Alur Lintas Role](alur-lintas-role.md)
