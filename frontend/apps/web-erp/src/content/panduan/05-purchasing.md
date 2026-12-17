# Purchasing Staff (Staf Pembelian)

## 1. Siapa Anda

Anda bertugas mengelola data pemasok (**Suppliers**), menyusun permintaan pembelian (**Requisitions / PR**) dan perbandingan penawaran (**RFQs & Quotes**), membuat pesanan pembelian (**PO** / *Purchase Order*), mengajukan nota debit/retur pembelian (**Debit Notes**), serta menyiapkan draf tagihan dari pemasok (**Supplier Bills**) agar siap dicocokkan oleh tim keuangan. Dalam aturan Pemisahan Tugas / **SoD** (*Segregation of Duties* — pembagian peran agar tidak ada satu orang yang memesan, menerima barang, sekaligus membayar), Anda fokus pada sisi perencanaan, pemesanan, dan administrasi tagihan/retur.

> [!NOTE]
> Pemilik bisnis (**Tenant Admin** / **Co-Admin**) dapat menyesuaikan izin setiap role di **Workspace → Roles & Permissions**. Panduan ini menjelaskan izin **bawaan (default)** untuk Purchasing Staff.

---

## 2. Cara masuk

1. Buka halaman login workspace (`app.japra.com/login`).
2. Pastikan tab aktif adalah **Email Sign-In** (Purchasing Staff masuk menggunakan email kerja, bukan Staff ID).
3. Masukkan **Work email** dan **Password** Anda, lalu klik **Sign In to Workspace** (atau gunakan tombol SSO bila diaktifkan perusahaan).
4. Jika 2FA/MFA aktif pada akun Anda, masukkan kode verifikasi 6 digit.
5. Anda akan masuk langsung ke **Dashboard** cabang Anda (`/dashboard`).

---

## 3. Menu yang Anda lihat

| Menu | Sub-menu | Untuk apa |
| --- | --- | --- |
| **My Submissions** | **Active**, **History** | Memantau status PR, PO, dan Debit Note yang sudah Anda ajukan untuk disetujui atasan (`/approvals?tab=my_submissions`). |
| **Dashboard** | — | Ringkasan operasional pembelian cabang (`/dashboard`). |
| **Purchasing** | **Requisitions** | Membuat Purchase Requisition (PR), mengajukan approval, lalu mengonversi PR disetujui menjadi RFQ atau draf PO (`/purchasing/requisitions`). |
| **Purchasing** | **RFQs & Quotes** | Membuat RFQ, mencatat & membandingkan penawaran beberapa vendor, lalu memilih pemenang (**Award & Create PO**) (`/purchasing/rfqs`). |
| **Purchasing** | **Purchase Orders** | Membuat PO baru, mengubah/membatalkan draf, mengajukan approval, mencetak PDF, dan mengirim PO ke supplier (`/purchasing/orders`). |
| **Purchasing** | **Supplier Bills** | Membuat draf tagihan supplier (lengkap dengan nomor invoice vendor dan Faktur Pajak) lalu mengirimnya ke antrean 3-way match Finance (`/purchasing/bills`). |
| **Purchasing** | **AP Payments** | Memantau riwayat pembayaran tagihan dan uang muka (**Supplier Deposit / DP PO**) yang dicatat Finance *(hanya lihat)* (`/purchasing/payments`). |
| **Purchasing** | **Debit Notes** | Membuat draf nota debit/retur pembelian terhadap tagihan/GRN supplier dan mengajukannya ke Approval Inbox (`/purchasing/debit-notes`). |
| **Purchasing** | **Suppliers** | Melihat, menambah, mengubah, menghapus, memulihkan data pemasok, serta memantau saldo kredit supplier **`1125`** (`/purchasing/suppliers`). |
| **Inventory** *(jika modul Inventory aktif)* | **Products** | Melihat daftar produk, SKU, dan sisa stok di cabang sebagai acuan sebelum membeli *(hanya lihat)* (`/inventory/products`). |
| **Inventory** *(jika modul Inventory aktif)* | **Replenishment** | Memantau stok di bawah batas reorder (*Critical* / *Low*) dan membuat **Draft PR** langsung dari item terpilih (`/inventory/replenishment`). |
| **Inventory** *(jika modul Inventory aktif)* | **Valuation & Aging** | Melihat valuasi persediaan dan laporan umur stok cabang *(hanya lihat)* (`/inventory/reports`). |
| **Inventory** | **Batch, Expiry & Bins** | Melihat informasi batch dan masa kedaluwarsa barang *(hanya lihat)* (`/inventory/warehouse`). |
| **Manufacturing** *(Add-on, non-Basic)* | — | Melihat Bill of Materials (BOM) dan Work Orders secara baca-saja untuk kebutuhan bahan baku (`/manufacturing`). |

> [!NOTE]
> Sub-menu **Purchasing → Goods Received** (GRN), **Inventory → Stock Movements**, **Stock Opname**, dan **Branch Transfer** sengaja tidak ditampilkan untuk Purchasing Staff demi menjaga pemisahan tugas (SoD). Pada **AP Payments** dan saldo kredit **`1125`**, Anda dapat memantau status pembayaran dan DP, tetapi pencairan pembayaran serta penerapan kredit dilakukan oleh **Branch Accountant** / **Approver**.

---

## 4. Alur kerja utama

### Mengelola Data Supplier (Pemasok)

1. Buka **Purchasing → Suppliers** (`/purchasing/suppliers`).
2. Untuk mendaftarkan pemasok baru, klik tombol **+ Supplier** (`/purchasing/suppliers/create`).
3. Lengkapi identitas supplier, kontak PIC, syarat pembayaran (misalnya `NET 30d`), nomor **NPWP**, serta **rekening bank penerima** (penting agar Branch Accountant bisa membayar tagihan nanti).
4. Simpan data supplier.
5. Dari tabel **Suppliers**, Anda dapat mengedit data, menghapus sementara ke tab **Deleted**, atau memulihkannya (*Restore*) jika diperlukan. Pada detail supplier (`/purchasing/suppliers/[id]`), Anda juga bisa memantau saldo **Supplier Overpayment & Credit Ledger (`1125`)** dari DP PO, kelebihan bayar, atau Debit Note.

---

### Membuat Purchase Requisition (PR) & Membandingkan Penawaran (RFQ)

Jika pembelian memerlukan persetujuan kebutuhan terlebih dahulu atau perbandingan harga antar pemasok:

1. **Dari Replenishment atau Purchase Requisition (PR):**
   - Buka **Inventory → Replenishment** (`/inventory/replenishment`) untuk melihat SKU yang stok proyeksinya berada di bawah batas reorder (memperhitungkan stok saat ini serta PO & transfer yang sedang masuk), centang item yang dibutuhkan, lalu klik **Draft PR** untuk langsung membuat draf PR; atau
   - Buka **Purchasing → Requisitions** (`/purchasing/requisitions`) lalu klik **+ Requisition** (`/purchasing/requisitions/create`).
   - Pilih cabang, isi kebutuhan item/estimasi biaya, lalu pilih **Save as Draft** atau **Save & Submit for Approval**.
   - Setelah PR berstatus `APPROVED`, buka detail PR (`/purchasing/requisitions/[id]`) untuk langsung mengonversinya menjadi RFQ (**Create RFQ**) atau langsung ke draf PO (**Convert to PO**).
2. **RFQs & Quotes (Permintaan Penawaran Harga):**
   - Buka **Purchasing → RFQs & Quotes** (`/purchasing/rfqs`) dan klik **+ RFQ** (`/purchasing/rfqs/create`), atau mulai dari PR yang sudah disetujui.
   - Tentukan daftar supplier yang diundang serta item yang diminta, lalu klik **Open RFQ** agar siap menerima penawaran (Anda juga dapat mencetak PDF RFQ).
   - Catat harga penawaran masing-masing vendor melalui **Record Quote**, bandingkan rincian harga dan terminnya di layar perbandingan, lalu klik **Award & Create PO** pada pemasok terpilih untuk membuat draf PO secara otomatis.

---

### Membuat Purchase Order (PO) & Mengirim untuk Approval

**PO** (*Purchase Order*) adalah dokumen pesanan resmi ke supplier yang harus disetujui sebelum barang boleh dikirim dan diterima gudang.

1. Buka **Purchasing → Purchase Orders** (`/purchasing/orders`), lalu klik **+ Purchase Order** (`/purchasing/orders/create`).
2. Pada bagian detail pesanan, pastikan **Branch** tujuan sudah benar, pilih **Supplier**, dan tentukan **Expected Delivery** (perkiraan tanggal pengiriman).
3. Pada bagian **Order Items**, tambahkan 1–100 SKU beserta satuan (**UoM** / *Unit of Measure*), jumlah (*qty*), harga satuan, dan tarif **PPN**.
4. Tambahkan **Notes & Delivery Instructions** bila ada instruksi khusus untuk supplier maupun tim gudang (misalnya instruksi menyertakan Faktur Pajak atau jam buka gudang).
5. Pilih salah satu tombol di panel **Purchase Order Summary**:
   - **Save as Draft**: menyimpan PO dengan status `DRAFT` (masih bisa Anda edit lewat **Edit Draft** atau batalkan lewat **Cancel Draft**).
   - **Save & Submit for Approval**: menyimpan sekaligus langsung mengirim PO ke **Approval Inbox** (status berubah menjadi `PENDING_APPROVAL`).
6. Jika Anda menyimpan sebagai `DRAFT`, Anda tetap bisa mengirimkannya nanti dari daftar PO atau detail PO (`/purchasing/orders/[id]`) dengan mengklik **Submit for Approval**.
7. Pantau progres persetujuannya di **My Submissions → Active** (`/approvals?tab=my_submissions`):
   - Nilai PO di bawah/sama dengan batas limit disetujui oleh **Branch Manager**.
   - Nilai PO di atas batas limit otomatis dieskalasi ke **Tenant Admin / Co-Admin**.
   - Jika diminta revisi (*Request Changes*), perbaiki PO lalu ajukan ulang (*Resubmit*).
8. Setelah PO berstatus `APPROVED`, buka menu aksi pada baris PO di `/purchasing/orders` untuk:
   - **Print / PDF**: mengunduh atau mencetak PDF resmi PO;
   - **Send Email** atau **Send WhatsApp**: mengirim PO resmi langsung ke supplier.

---

### Membuat Draft Supplier Bill (Tagihan Pemasok)

Setelah supplier mengirimkan invoice tagihan (umumnya bersamaan dengan atau setelah pengiriman barang), Anda mencatat draft tagihannya untuk diserahkan ke Akuntan.

1. Buka **Purchasing → Supplier Bills** (`/purchasing/bills`), lalu klik **+ Supplier Bill** (`/purchasing/bills/create`).
2. Pilih **Supplier** dan hubungkan ke **Linked PO** yang sesuai (atau buat tagihan non-PO jika memang pembelian langsung tanpa PO).
3. Masukkan **Vendor Invoice** (nomor faktur dari supplier), **Faktur Pajak** (jika ada), dan **Due Date** (tanggal jatuh tempo).
4. Periksa dan sesuaikan baris item, jumlah, harga satuan, dan tarif PPN pada rincian tagihan.
5. Di panel **Bill Summary**, pilih:
   - **Save as Draft**: menyimpan dengan status `DRAFT` bila data masih perlu dilengkapi.
   - **Save & Submit for 3-Way Match**: langsung mengirim tagihan ke antrean **Accounts Payable** milik **Branch Accountant** (status menjadi `PENDING_VERIFICATION`).
6. Jika sebelumnya disimpan sebagai `DRAFT`, Anda bisa mengeditnya lewat aksi edit, membatalkannya, atau klik **Submit for 3-Way Match** dari daftar **Supplier Bills**.

---

### Mengajukan Purchase Debit Note (Retur Pembelian / Koreksi Tagihan)

Gunakan **Debit Notes** bila ada pengembalian barang ke supplier atau koreksi pengurangan tagihan setelah barang diterima/ditagihkan.

1. Buka **Purchasing → Debit Notes** (`/purchasing/debit-notes`) lalu klik **+ Debit Note** (`/purchasing/debit-notes/create`).
2. Pilih **Supplier**, **Supplier Bill** atau **GRN** sumber (jika ada), serta jenis/alasan retur atau penyesuaian harga, lalu isi baris item yang diretur/dikoreksi.
3. Simpan sebagai `DRAFT` atau langsung klik **Submit for Approval** untuk mengirimnya ke **Approval Inbox** (**Branch Manager** / **Tenant Admin**).
4. Setelah `APPROVED`, serah-terima berlanjut sesuai SoD:
   - Jika retur melibatkan pengiriman fisik barang keluar gudang, **Warehouse Staff** (atau **Branch Manager**) mengklik **Dispatch Return** pada `/purchasing/debit-notes/[id]`.
   - Setelah itu (atau langsung untuk penyesuaian non-fisik), **Branch Accountant** mengklik **Post Adjustment** untuk mem-posting jurnal pengurangan utang AP atau menambah **Saldo Kredit Supplier (`1125`)**.

---

## 5. Serah-terima dengan role lain

- **Sebelum Anda:**
  - **Warehouse Staff** atau **Branch Manager** memantau stok menipis di **Inventory → Products** atau **Inventory → Replenishment** dan memberi tahu kebutuhan pengadaan barang (atau membuatkan draf PR).
- **Sesudah Anda:**
  - **Branch Manager** atau **Tenant Admin** menyetujui **PR**, **PO**, dan **Debit Note** Anda di **Approvals** (`/approvals`).
  - **Warehouse Staff** (atau **Branch Manager**) menerima barang fisik berdasarkan PO yang sudah `APPROVED` dengan membuat **GRN** di **Purchasing → Goods Received** (`/purchasing/grn`), serta mengirim fisik retur (**Dispatch Return**) pada **Debit Note** yang disetujui.
  - **Branch Accountant** mencocokkan PO, GRN, dan draft **Supplier Bill** Anda (**3-Way Match**), mem-posting penyesuaian **Debit Note** (**Post Adjustment**), mencatat **AP Payments** (multi-bill maupun DP PO) di `/purchasing/payments`, dan menerapkan **Supplier Credit (`1125`)** di `/purchasing/suppliers/[id]` atau `/purchasing/bills/[id]`.

---

## 6. Kenapa saya tidak bisa…?

- **Q: Kenapa menu "Goods Received" (GRN) tidak ada di sidebar saya, dan kenapa saya tidak bisa menerima barang?**
  - **A:** Demi aturan **SoD** (*Segregation of Duties*), pembuat PO dilarang mencatat penerimaan fisik barangnya sendiri (*anti-self-GRN*) untuk mencegah rekayasa jumlah stok masuk atau pesanan fiktif. Penerimaan barang (**GRN**) dikerjakan oleh **Warehouse Staff** atau **Branch Manager** (selama bukan pembuat PO tersebut).
- **Q: Kenapa saya tidak bisa memverifikasi 3-way match, membayar Supplier Bill, mencatat AP Payment, atau mengklik "Post Adjustment" pada Debit Note?**
  - **A:** Verifikasi kecocokan tagihan (**3-way match**), pengeluaran uang (**Pay AP** / **AP Payments**), penerapan kredit **`1125`**, dan posting jurnal penyesuaian **Debit Note** hanya boleh dilakukan oleh **Branch Accountant** (atau **Tenant Admin / Branch Manager** sesuai jalur SoD). Tugas Anda berhenti setelah mengirim draf tagihan lewat **Submit for 3-Way Match** atau mengajukan **Debit Note** ke Approval Inbox.
- **Q: Kenapa saya tidak bisa mengklik "Dispatch Return" pada Debit Note yang sudah disetujui?**
  - **A:** Sama seperti GRN, pengeluaran fisik barang retur dari gudang hanya boleh dicatat oleh **Warehouse Staff** atau **Branch Manager** untuk menjaga akurasi stok dan pemisahan tugas (SoD).
- **Q: Kenapa saya tidak bisa menyetujui PO yang saya buat sendiri?**
  - **A:** Sistem menerapkan aturan larangan *self-approval*. PO harus disetujui oleh **Branch Manager** (sesuai limit cabang) atau **Tenant Admin / Co-Admin**.
- **Q: Kenapa tombol "Send Email" dan "Send WhatsApp" tidak muncul pada PO saya?**
  - **A:** Kedua tombol tersebut hanya aktif setelah PO berstatus **APPROVED** (atau sudah mulai diterima sebagian/penuh). PO yang masih `DRAFT` atau `PENDING_APPROVAL` tidak boleh dikirim ke supplier sebagai dokumen resmi.
- **Q: Kenapa saya tidak bisa mencatat Stock Opname atau Stock Movements?**
  - **A:** Di modul **Inventory**, akses bawaan Purchasing Staff adalah melihat stok (**Products**) dan batch (**Batch, Expiry & Bins**) untuk keperluan referensi pembelian. Pergerakan barang fisik dikelola oleh **Warehouse Staff**.

---

## 7. Tips & kesalahan umum

- **Lengkapi rekening bank supplier sejak awal:** Mengisi rekening bank penerima (*beneficiary bank account*) pada data **Suppliers** akan memperlancar proses pembayaran AP oleh **Branch Accountant** tanpa bolak-balik konfirmasi.
- **Jangan kirim PO sebelum disetujui:** Selalu tunggu hingga status PO berubah menjadi `APPROVED` sebelum mengklik **Send Email** / **Send WhatsApp** ke supplier, karena **Warehouse Staff** hanya bisa membuat **GRN** terhadap PO yang sudah `APPROVED`.
- **Pastikan nomor Vendor Invoice dan Faktur Pajak tepat:** Salah ketik angka atau kuantitas pada **Supplier Bill** akan menyebabkan **3-Way Match** ditolak oleh sistem saat diperiksa Akuntan.
- **Perhatikan status langganan workspace:** Jika workspace berstatus **Suspended (Read-Only)** atau **Hard Suspended**, tombol pembuatan PO dan draft tagihan akan dinonaktifkan hingga Owner menyelesaikan pembayaran tagihan SaaS.

---

← Kembali ke [Daftar Isi](README.md) · Lihat juga [Alur Lintas Role](alur-lintas-role.md)
