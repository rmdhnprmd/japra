# Sales Staff (Staf Penjualan)

## 1. Siapa Anda

Anda menangani proses penjualan harian dari sisi komersial: mengelola data pelanggan B2B, membuat penawaran harga (*Quotation*), menyusun dan mengajukan pesanan penjualan (**SO** = *Sales Order*), mengajukan draf nota kredit (*Credit Note*), mengecek ketersediaan stok barang, serta (jika modul add-on aktif) mengelola loyalitas & promo di **CRM & Loyalty** dan memantau pesanan marketplace di **Sales Channels**.

Panduan ini menjelaskan izin bawaan (*default*) untuk role **Sales Staff**. Owner (*Tenant Admin*) atau Co-Admin dapat mengubah izin role Anda di pengaturan workspace.

## 2. Cara masuk

- Buka aplikasi web ERP (`web-erp`) di halaman `/login`.
- Masuk menggunakan tab **Email Sign-In** dengan email kerja dan kata sandi Anda (sertakan kode 2FA 6 digit jika diwajibkan oleh organisasi).
- Anda tidak masuk lewat tab **Staff ID** (khusus Kasir POS dan Warehouse Staff tanpa email) dan tidak menggunakan aplikasi kasir (`web-pos`).

## 3. Menu yang Anda lihat

Menu di bilah sisi (*sidebar*) tampil dinamis sesuai izin default Anda dan modul yang aktif pada cabang.

| Menu | Sub-menu | Untuk apa |
| :--- | :--- | :--- |
| **My Submissions** | **Active** (`/approvals?tab=my_submissions`) | Melacak pengajuan Anda yang sedang menunggu persetujuan (SO kredit/diskon khusus, proposal batas kredit, Credit Note). |
| **My Submissions** | **History** (`/approvals?tab=history`) | Melihat riwayat keputusan persetujuan atas pengajuan Anda. |
| **Dashboard** (`/dashboard`) | — | Ringkasan performa dan aktivitas penjualan cabang. |
| **Sales** | **Quotations** (`/sales/quotations`) | Membuat, mengirim, membatalkan draf, dan mengkonversi penawaran harga menjadi Sales Order. |
| **Sales** | **Sales Orders** (`/sales/orders`) | Membuat, mengedit draf, membatalkan draf, dan mengajukan pesanan penjualan. *(Menu **Invoices** & **Receipts** sengaja disembunyikan — lihat bagian 6).* |
| **Sales** | **Credit Notes** (`/sales/credit-notes`) | Membuat dan mengajukan draf nota kredit atas faktur penjualan untuk retur barang atau penyesuaian harga. |
| **Sales** | **Customers** (`/sales/customers`) | Mengelola data pelanggan B2B, melihat **Customer Credit Balance (`2115`)** (baca-saja), dan mengajukan usulan perubahan batas kredit (*Propose limit*). |
| **Inventory** *(jika modul aktif)* | **Products** (`/inventory/products`) | Akses lihat saja (*view-only*) katalog produk, satuan (UoM), dan stok tersedia. Hanya muncul pada unit bisnis berinventaris (Retail/Manufacturing). |
| **Inventory** *(jika modul aktif)* | **Valuation & Aging** (`/inventory/reports`) | Akses lihat saja (*view-only*) nilai persediaan dan umur stok cabang. |
| **Inventory** *(jika modul aktif)* | **Batch, Expiry & Bins** (`/inventory/warehouse`) | Akses lihat saja (*view-only*) informasi batch, tanggal kedaluwarsa, dan lokasi rak barang. |
| **CRM & Loyalty** *(Add-on, paket Business+)* | `/crm` | Mengelola akun poin loyalitas, tier member, voucher promo, dan log aktivitas/follow-up pelanggan. Hanya muncul jika add-on **CRM** aktif dan paket bukan Basic. |
| **Sales Channels** *(Add-on, paket Business+)* | `/sales-channels` | Memantau toko marketplace (Shopee, Tokopedia, TikTok Shop), mengatur *safety buffer* stok, dan menangani antrean pesanan bermasalah pada pemetaan SKU. Hanya muncul jika add-on **Sales Channels** aktif dan paket bukan Basic. |

## 4. Alur kerja utama

### A. Menyiapkan Tanda Tangan Digital (Digital Signature)

Role **Sales Staff** diwajibkan memiliki tanda tangan digital untuk dokumen penawaran dan pesanan penjualan.

1. Saat Anda membuka halaman pembuatan Quotation (`/sales/quotations/create`), Sales Order (`/sales/orders/create`), atau Credit Note (`/sales/credit-notes/create`), periksa panel ringkasan di sebelah kanan. Jika tanda tangan belum diatur, muncul kotak **Digital signature not set** dengan tautan **Set Up Signature in Settings →**.
2. Klik tautan tersebut untuk membuka `/profile/security?tab=signature` (tab **Digital Signature**).
3. Unggah gambar tanda tangan atau gambar langsung pada kanvas yang tersedia, lalu simpan.
4. Setelah tersimpan, tanda tangan Anda otomatis tersemat (*Auto-Attached*) ke setiap **Quotation**, **Sales Order**, dan **Credit Note** yang Anda buat atau kirim, serta tampil di kartu **Signatures & Dispatch** pada halaman detail dokumen.

### B. Mengelola Pelanggan & Batas Kredit

Buka **Sales → Customers** (`/sales/customers`).

1. Klik tombol tambah pelanggan (`/sales/customers/create`) untuk membuat profil pelanggan B2B baru (kode, nama, PIC, lokasi, kontak, NPWP, dan syarat pembayaran).
2. Pada daftar pelanggan, buka menu aksi (`⋮`) di baris pelanggan untuk:
   - **Open details**: membuka halaman detail dan riwayat transaksi pelanggan.
   - **Edit customer**: memperbarui data profil pelanggan.
   - **Propose limit**: mengajukan perubahan batas kredit pelanggan. Perubahan tidak langsung berlaku — usulan dikirim ke **Approval Inbox** untuk disetujui atasan.
   - **Delete customer**: menghapus lunak (*soft delete*) pelanggan yang tidak memiliki dokumen aktif. Pelanggan yang terhapus dapat dipulihkan dari tab *Deleted* melalui **Restore customer**.

### C. Membuat, Mengirim, & Mengkonversi Quotation

Buka **Sales → Quotations** (`/sales/quotations`).

1. Klik tombol buat Quotation baru (`/sales/quotations/create`).
2. Pilih cabang (jika akses Anda *All Branches*), pilih **Customer**, tentukan tanggal **Valid Until**, tambahkan item SKU beserta kuantitas, UoM, harga satuan, diskon, dan PPN, lalu isi **Quotation Terms** bila perlu.
3. Pada panel kanan (**Quotation Summary**):
   - Klik **Save as Draft** untuk menyimpan sebagai `DRAFT`.
   - Atau klik **Save & Mark as Sent** untuk menyimpan sekaligus menandainya berstatus `SENT`.
4. Di halaman detail atau menu aksi (`⋮`) pada daftar:
   - Pada status `DRAFT`: Anda bisa memilih **Edit Draft**, **Mark Sent**, **Send Email**, **Send WhatsApp**, **Print / PDF**, atau **Cancel Draft** (mengubah status menjadi `CANCELLED` secara permanen sehingga tidak bisa diedit atau dikonversi).
   - Pada status `SENT`: Anda bisa memilih **Mark Accepted** (`ACCEPTED`).
   - Pada status `DRAFT`, `SENT`, atau `ACCEPTED`: klik **Convert to SO** untuk langsung membuat draf **Sales Order** dari penawaran tersebut.

### D. Membuat, Mengajukan, & Membatalkan Draf Sales Order

Buka **Sales → Sales Orders** (`/sales/orders`).

1. Buka form pembuatan SO (`/sales/orders/create`) atau konversi dari Quotation.
2. Pilih **Customer**, atur **Payment Terms** (`CASH` atau `CREDIT`), isi item SKU, serta centang opsi diskon khusus bila berlaku.
3. Pada panel kanan (**Sales Order Summary**):
   - **Save as Draft**: menyimpan SO berstatus `DRAFT` tanpa mengunci (*reserve*) stok cabang.
   - **Save & Confirm Order** *(untuk pesanan `CASH` tanpa diskon khusus)*: pesanan langsung terkonfirmasi dan mengunci stok di cabang.
   - **Save & Submit for Approval** *(untuk pesanan `CREDIT` atau memiliki diskon khusus)*: pesanan masuk ke **Approval Inbox** (`PENDING_APPROVAL`) untuk diputuskan Branch Manager / Owner.
4. Jika pengajuan ditahan karena batas kredit pelanggan terlampaui, gunakan tombol **Escalate Credit Override** untuk mengirim permintaan eskalasi persetujuan kredit ke level yang berwenang.
5. Untuk membatalkan SO yang masih berstatus `DRAFT`, buka menu aksi (`⋮`) atau halaman detail lalu pilih **Cancel Draft** (status berubah menjadi `CANCELLED` sebelum terjadi reservasi stok).

### E. Membuat & Membatalkan Draf Credit Note

Buka **Sales → Credit Notes** (`/sales/credit-notes`).

1. Buka form `/sales/credit-notes/create`.
2. Pilih **Sales Invoice** sumber yang masih memiliki sisa saldo kredit (*Creditable Balance*), isi **Credit Reason**, lalu masukkan item retur / penyesuaian harga beserta keterangan kondisi barang (*Physical Goods Return* atau *Price Adjustment*).
3. Pilih **Save as Draft** (`DRAFT`) atau **Save & Submit for Approval** (`PENDING_APPROVAL`).
4. Selama masih `DRAFT`, Anda dapat memilih **Edit Draft**, **Submit for Approval**, atau **Cancel Draft** (membatalkan draf sekaligus melepaskan kembali saldo kredit pada faktur sumber).
5. Setelah disetujui di **Approval Inbox** (`APPROVED`), retur barang fisik diterima oleh **Warehouse Staff** dan pembalikan jurnal piutang (**AR** = *Accounts Receivable*) diposting oleh **Accountant**. Jika Credit Note diterbitkan atas faktur yang sudah terlanjur dibayar (sebagian/lunas), selisih lebihnya otomatis tersimpan sebagai **Customer Credit Balance (`2115`)** agar dapat dipakai Accountant ke faktur berikutnya atau direfund ke pelanggan.

### F. Mengelola CRM & Loyalty (Add-on)

Buka **CRM & Loyalty** (`/crm`) jika modul ini aktif di cabang Anda.

1. **Loyalty Accounts**: kelola saldo poin pelanggan melalui formulir **Earn / Redeem / Adjust Points** (pilih `Earn`, `Redeem`, `Adjust (+)`, atau `Adjust (-)` lalu klik **Post Points**), serta pantau daftar akun dan *Recent Points Ledger*.
2. **Tiers**: buat tingkatan keanggotaan melalui **Create Loyalty Tier** → **Add Tier** (kode tier, nama, minimum belanja/poin, *earn rate*, nilai poin, dan diskon member).
3. **Vouchers**: buat kode promo lewat **Create Voucher / Promo Rule** → **Create Voucher** (persentase atau nominal tetap, minimum order, batas diskon maksimum, dan tier minimum), lalu uji coba perhitungan diskon melalui kartu **Simulate Checkout** → **Validate**.
4. **Activities**: catat interaksi dan jadwal tindak lanjut pelanggan pada kartu **Log Customer Activity & Follow-up** (pilih channel `WhatsApp`, `Phone Call`, `Email`, `Meeting`, `Follow-up`, atau `Retention Note`, isi **Subject**, **Outcome**, **Next Follow-up**, lalu klik **Log Activity**).

> [!NOTE] Perlu konfirmasi: Di dalam kode UI `/crm`, tersedia empat tab (**Loyalty Accounts**, **Tiers**, **Vouchers**, dan **Activities**), dan belum ada tab atau modul pipeline *Leads* (prospek pra-pelanggan) yang terpisah. Apakah "CRM leads" yang dimaksud merujuk ke tab **Activities** di `/crm`, atau ada rencana modul *Leads* tersendiri?

### G. Mengelola & Memantau Sales Channels (Add-on)

Buka **Sales Channels** (`/sales-channels`) jika modul ini aktif di cabang Anda.

1. **Menghubungkan & Mengatur Toko:** klik **Connect Store** di kanan atas untuk menautkan toko marketplace (Shopee, Tokopedia, TikTok Shop) ke cabang terkait, atau gunakan **Edit**, **Disconnect / Reconnect**, dan tombol `−` / `+` pada kolom **Safety Buffer** di tabel **Connected Marketplace Stores** untuk mengatur cadangan stok pengaman toko.
2. **Pemetaan SKU (*SKU Mappings*):** klik **Map SKU** (atau **Remap** pada baris yang sudah ada) untuk menghubungkan SKU eksternal marketplace ke produk internal JapraERP.
3. **Antrean Pesanan & Hold:** periksa **Marketplace Orders & Settlement Queue**; jika ada pesanan berstatus `UNMAPPED_SKU_HOLD`, lengkapi pemetaan SKU terlebih dahulu lalu klik **Re-check Mapping** agar pesanan dapat diproses lebih lanjut.

## 5. Serah-terima dengan role lain

- **Sebelum Anda**:
  - **Warehouse Staff / Branch Manager** menyiapkan katalog produk dan stok di **Inventory**.
  - **Owner / Branch Manager** menyetujui batas kredit pelanggan jika ada pengajuan **Propose limit**.
- **Sesudah Anda**:
  - **Branch Manager / Owner** menyetujui Sales Order (`CREDIT` atau diskon khusus), usulan limit kredit pelanggan, dan Credit Note melalui **Approvals**.
  - **Warehouse Staff** memproses pengiriman barang (*Dispatch DO*) dari Sales Order yang sudah terkonfirmasi serta menerima fisik barang retur dari Credit Note yang disetujui.
  - **Accountant** menerbitkan faktur penjualan (**Sales → Invoices & AR**), memverifikasi pelunasan piutang (AR), memposting jurnal pembalikan Credit Note (`Post AR Reversal GL`), dan merekonsiliasi *settlement* **Sales Channels**.

## 6. Kenapa saya tidak bisa…?

- **Q:** Kenapa menu **Invoices** dan **Receipts** tidak muncul di bawah menu **Sales**?
  - **A:** Ini sengaja dikunci oleh aturan **SoD (Pemisahan Tugas)**. Dalam JapraERP, pihak yang membuat penawaran dan pesanan penjualan (**Sales Staff**) tidak boleh sekaligus menerbitkan faktur komersial (*Invoice*), mencatat penerimaan/DP (**Receipts**), menerapkan saldo kredit (**Apply Credit**), mengajukan refund pelanggan (**Customer Refund**), maupun memverifikasi pelunasan piutang (**AR**). Pemisahan ini mencegah pembuatan faktur fiktif dan manipulasi piutang/kas. Menu **Invoices** & **Receipts** diproses oleh **Accountant** (atau **Owner / Co-Admin** / **Branch Manager** sesuai aturan cabang). Anda tetap dapat melihat saldo kredit pelanggan secara baca-saja (*read-only*) di halaman **Sales → Customers**.
- **Q:** Kenapa saya tidak bisa menyetujui Sales Order kredit, diskon khusus, batas kredit pelanggan, atau Credit Note yang saya buat?
  - **A:** Sesuai aturan anti-*self-approval*, pembuat dokumen tidak dapat menyetujui pengajuannya sendiri. Pantau statusnya di **My Submissions** sementara **Branch Manager** atau **Owner / Co-Admin** memprosesnya.
- **Q:** Kenapa tombol **Dispatch DO** tidak tersedia di detail Sales Order?
  - **A:** Pengeluaran stok fisik (*Delivery Order*) merupakan wewenang **Warehouse Staff** (atau **Branch Manager**) agar catatan pengiriman barang terpisah dari tim penjualan.
- **Q:** Kenapa di menu **Inventory** saya tidak melihat **Stock Movements**, **Stock Opname**, atau **Branch Transfer**?
  - **A:** Izin default **Sales Staff** hanya mencakup akses lihat katalog (**Products**) dan posisi bin/batch (**Batch, Expiry & Bins**) untuk mendukung penjualan. Mutasi stok dikelola oleh **Warehouse Staff** dan **Branch Manager**.
- **Q:** Kenapa menu **CRM & Loyalty** atau **Sales Channels** tidak tampil di sidebar saya?
  - **A:** Keduanya adalah **Add-on Modules** yang tidak tersedia pada paket **Basic**, dan hanya tampil bila workspace menggunakan paket yang mendukung serta mengaktifkannya di cabang Anda.
- **Q:** Kenapa tombol **Edit Draft** dan **Cancel Draft** hilang setelah dokumen saya submit?
  - **A:** Penyuntingan dan pembatalan draf hanya berlaku saat dokumen masih berstatus `DRAFT`. Dokumen yang sudah berjalan hanya dapat ditindaklanjuti melalui alur persetujuan atau pembuatan **Credit Note** (untuk faktur yang sudah terbit).

## 7. Tips & kesalahan umum

- Selalu siapkan **Digital Signature** di `/profile/security?tab=signature` sebelum mulai membuat Quotation atau Sales Order.
- Cek stok di **Inventory → Products** terlebih dahulu sebelum menekan **Save & Confirm Order** atau **Save & Submit for Approval** agar reservasi stok tidak gagal.
- Ajukan **Propose limit** lebih awal pada pelanggan B2B yang rutin mengambil order kredit besar, sehingga transaksi tidak tertahan saat submit SO.
- Gunakan **Cancel Draft** jika ada draf Quotation, SO, atau Credit Note yang batal dipakai agar daftar kerja tetap bersih dan sisa saldo kredit faktur sumber (pada Credit Note) kembali terbuka.

---
← Kembali ke [Daftar Isi](README.md) · Lihat juga [Alur Lintas Role](alur-lintas-role.md)
