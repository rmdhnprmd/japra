# Kasir POS (POS Cashier)

## 1. Siapa Anda

Anda adalah petugas kasir garis depan yang melayani penjualan harian langsung di aplikasi **web-pos** (aplikasi PWA kasir yang terisolasi dari panel ERP kantor). Tugas utama Anda mencakup membuka dan menutup shift kasir (*Z-Report* = laporan penutupan shift kasir), memproses transaksi penjualan tunai maupun non-tunai, menahan nota sementara, serta melakukan sinkronisasi data saat perangkat bekerja dalam mode offline.

> [!NOTE]
> Hak akses di panduan ini adalah setelan **bawaan (default)**. Owner (*Tenant Admin*) atau Co-Admin dapat mengubah izin role Anda di menu **Workspace → Roles & Permissions** pada aplikasi ERP. Kasir murni tidak memiliki akses ke sidebar maupun halaman back-office `web-erp`.

---

## 2. Cara masuk

Kasir masuk langsung melalui aplikasi kasir `web-pos` (`/login`), **bukan** lewat email di `web-erp`. Anda tidak memerlukan alamat email kerja karena menggunakan **Staff ID** dan **PIN POS 6 digit** (atau kata sandi akun).

1. Buka aplikasi **web-pos** pada tablet/komputer kasir yang sudah diikat (*paired*) ke cabang Anda.
2. Pada halaman login, pastikan tab **Staff ID Kasir** aktif.
3. Isi **Slug Workspace** (contoh: `kopinusantara`), **Staff ID Kasir** (contoh: `KSR-01`), lalu pilih **Metode Kredensial**:
   - **PIN POS (6 digit)** *(bawaan untuk kasir)*, atau
   - **Kata Sandi Akun**.
4. Klik **Masuk sebagai Kasir**.
5. **Jika muncul peringatan perangkat belum diikat**: perangkat kasir baru wajib diikat satu kali ke cabang oleh Branch Manager atau Owner. Minta Branch Manager/Owner Anda memilih tab **Email Manajer / Admin** di layar yang sama (atau klik tautan menuju **Launch Cashier Terminal (PWA)** dari menu **Point of Sale** di `web-erp`), masuk dengan akun mereka, lalu mengisi **Nama Terminal** dan **PIN POS Manajer Cabang (6 digit)** (atau *Online PIN Tenant Admin* 6–8 digit) dan menekan **Ikat Perangkat Sekarang**.
   - Jika workspace masih dalam masa **Trial**, tersedia tombol **Buka SANDBOX-POS-01 (Mode Uji Coba)** untuk mencoba terminal uji coba.
   - Setelah pairing berhasil, layar menampilkan kode **EOEK** (*Emergency Offline Export Key*, 16 karakter). Minta Manajer mencatatnya sebagai kunci darurat cadangan offline.
6. **Ganti Kasir saat offline & Layar Terkunci**:
   - Jika layar terkunci karena diam terlalu lama (*Idle Lock*), masukkan **PIN 6 digit** Anda lalu tekan **Buka Kunci**.
   - Untuk berganti petugas kasir tanpa internet, klik **Ganti Kasir** dan pilih **Ganti Kasir (Mode Offline)** menggunakan daftar staf cabang yang *verifier* PIN-nya sudah tersimpan di perangkat (syarat: pernah tersinkronisasi saat online).

---

## 3. Menu yang Anda lihat

Aplikasi `web-pos` memiliki navigasi khusus kasir (sidebar/drawer kiri dan bilah atas):

| Menu | Sub-menu / Rute | Untuk apa |
| --- | --- | --- |
| **Kasir** *(pintasan `F2`)* | `/pos/register` | Layar utama transaksi: memilih atau memindai produk, multi-tab pesanan, catatan item, diskon nota, pilih pelanggan CRM, dan proses bayar |
| **Nota Tertahan** | `/pos/held-bills` | Melihat, melanjutkan, atau menghapus transaksi pelanggan yang ditahan sementara |
| **Riwayat Struk & Retur** | `/pos/orders` | Mencetak ulang struk thermal, mengajukan **Void Struk** (shift aktif, butuh PIN Manajer), dan mengajukan **Ajukan Retur** (lintas shift, online) |
| **Shift & Kas Laci** | `/pos/shift` | Membuka shift dengan modal awal, mencatat **Kas Masuk** / **Kas Keluar**, mencetak **X-Report** (ringkasan shift berjalan), dan menutup register (*Blind Cash Count*) |
| **Antrean Sync & Cadangan** | `/pos/sync-queue` | Memantau struk dan shift yang menunggu sinkronisasi, memicu **Sinkronkan Antrean**, melihat sisa kuota offline (72 jam / 8 shift), dan mengunduh file `.japra-pos-backup` |

Di bagian atas layar terdapat indikator status koneksi: **Online · Tersinkron**, **Menyinkronkan**, atau **Offline**, serta tombol **Kunci Layar** dan **Ganti Kasir**.

---

## 4. Alur kerja utama

### 4.1 Membuka Shift Kasir (Modal Awal)

Anda **tidak dapat** menyelesaikan pembayaran di layar Kasir sebelum ada shift berstatus **SHIFT AKTIF**.

1. Buka menu **Shift & Kas Laci** (`/pos/shift`), atau klik tombol **Buka Shift** pada banner peringatan di layar Kasir.
2. Hitung uang kembalian awal di laci kas, lalu masukkan nominal bulat pada kolom **Modal Awal Laci Kas (Rp)**.
3. Klik **Buka Register**.
4. Sistem otomatis mengarahkan Anda ke layar **Kasir** (`/pos/register`) dengan status shift aktif.

### 4.2 Melayani Transaksi & Metode Pembayaran

1. Di layar **Kasir** (`/pos/register`), cari produk dengan kolom pencarian / pemindai barcode (tekan `F2` untuk langsung fokus ke kolom cari) atau filter melalui bar kategori.
2. Klik produk atau tombol **+ Tambah** untuk memasukkan ke keranjang. Di panel keranjang sebelah kanan:
   - Pilih tipe pesanan: **Langsung**, **Dine-in**, **Takeaway**, atau **Delivery**, serta isi **No. Meja / Antrean (opsional)**.
   - Ubah jumlah, pilih satuan (*UoM*) jika produk mendukung multi-satuan, atau tambah catatan item (*Catatan*).
   - *(Opsional)* Isi **Diskon Nota (Rp)**. Saat offline, diskon dibatasi maksimal **10% per transaksi** dan total **Rp 300.000 per shift**.
   - *(Opsional)* Gunakan tombol **Tahan** (`F4`) untuk menyimpan nota ke **Nota Tertahan** atau **+ Pesanan Baru** untuk melayani pelanggan lain di tab terpisah.
3. Klik **Proses Bayar** (`F9`) untuk membuka modal **Pembayaran Kasir** dan pilih metode pembayaran:
   - **Tunai (`CASH`)**: masukkan nominal pada **Uang Diterima** (atau klik tombol **Uang Pas**), cek nilai **Kembalian**, lalu klik **Selesaikan Pembayaran**.
   - **QRIS Dinamis (`QRIS`)**: hanya tersedia saat **Online**. Klik **Tampilkan Kode QRIS**, lalu biarkan pelanggan memindai kode QR sebelum batas waktu **03:00** habis. Jika koneksi terputus saat menunggu konfirmasi, gunakan **Cek Status QRIS** terlebih dahulu atau **Batalkan QRIS & Bayar Tunai** bila pelanggan beralih ke tunai.
   - **Kartu Debit (`DEBIT_CARD`)**: proses kartu pelanggan melalui mesin EDC fisik cabang, lalu konfirmasi pembayaran di kasir.
   - **Transfer Bank (`TRANSFER`)**: pastikan bukti transfer ke rekening cabang telah diterima, lalu konfirmasi pembayaran.

> [!NOTE] Perlu konfirmasi: Pada tipe kontrak data dan backend API terdapat metode `EWALLET` dan `SPLIT` (bayar gabungan), namun pada antarmuka `web-pos` saat ini pilihan tombol yang tampil di modal pembayaran baru **Tunai (`CASH`)**, **QRIS Dinamis (`QRIS`)**, **Kartu Debit (`DEBIT_CARD`)**, dan **Transfer Bank (`TRANSFER`)**. Pastikan kepada tim produk apakah `EWALLET` dan `SPLIT` memang belum dibuka di UI kasir.

4. Setelah transaksi selesai, struk thermal siap dicetak melalui tombol cetak ulang di layar sukses maupun dari **Riwayat Struk & Retur**.

### 4.3 Menggunakan CRM & Poin Loyalitas (Jika Aktif)

Jika workspace Anda mengaktifkan modul **CRM & Loyalty** (paket Business ke atas) dan terminal dalam kondisi **Online**:

1. Pada panel keranjang di `/pos/register`, klik kolom pencarian pelanggan (**Cari pelanggan CRM atau nomor ponsel**).
2. Ketik minimal 2 karakter (nama, nomor ponsel, atau kode pelanggan), lalu pilih pelanggan dari daftar.
3. Nama pelanggan beserta saldo poinnya (misal `120 poin`) akan tertaut pada nota sebelum Anda menekan **Proses Bayar**.
4. Saat offline, pencarian pelanggan CRM dinonaktifkan sementara (*Pencarian poin CRM memerlukan internet*) dan transaksi dicatat sebagai **Tamu Umum**.

> [!NOTE] Perlu konfirmasi: Di layar checkout `web-pos`, kasir dapat menautkan pelanggan CRM dan melihat saldo poinnya, tetapi belum tersedia tombol penukaran (*redeem*) poin atau input kode voucher secara langsung di modal pembayaran kasir. Konfirmasikan apakah penukaran poin/voucher hanya dikelola dari modul CRM di `web-erp`.

### 4.4 Void Struk (Same-Shift Void) & Ajukan Retur (Cross-Shift Refund)

1. **Void Struk (Shift Masih Aktif)**:
   - Buka **Riwayat Struk & Retur** (`/pos/orders`), pastikan berada di tab **Shift Aktif (Void)**, lalu cari nomor struk dan klik **Void Struk**.
   - Minta **Branch Manager** memasukkan **PIN POS Manajer Cabang (6 digit)** secara langsung dan isi **Alasan Pembatalan** (minimal 3 karakter), lalu klik **Konfirmasi Void**.
   - Jika terminal sedang **Offline**, verifikasi PIN dilakukan secara lokal (*PBKDF2*) dan dibatasi kuota maksimal **3 struk** atau total **Rp 200.000 per shift**.
2. **Ajukan Retur (Shift Sudah Ditutup / Lintas Shift)**:
   - Buka tab **Riwayat Struk & Retur** (`/pos/orders`), pindah ke **Riwayat Shift & Retur** (wajib **Online**), lalu klik **Ajukan Retur** pada struk yang sudah tersinkron.
   - Tentukan kondisi tiap barang (**Layak Jual (Stok Tersedia)** atau **Rusak / Masuk Karantina**), pilih **Metode Pengembalian Dana** (**Tunai dari Laci Kas**, **Refund Otomatis Xendit**, atau **Transfer Bank Manual**), isi alasan minimal 5 karakter, lalu klik **Kirim ke Persetujuan Admin** (diputus oleh Owner di `web-erp`).

### 4.5 Bekerja dalam Mode Offline & Sinkronisasi

1. Saat koneksi internet terputus, indikator berubah menjadi **Offline**. Anda tetap dapat membuka shift, mencatat penjualan (`CASH`, `DEBIT_CARD`, `TRANSFER`), menahan nota, dan melakukan void (sesuai kuota offline). Semua data disimpan aman di penyimpanan lokal (*IndexedDB*).
2. **Batas kuota offline (*lease* 72 jam)**: perangkat boleh beroperasi offline hingga **72 jam** sejak sinkronisasi terakhir atau maksimal **8 shift offline tertutup**. Peringatan muncul saat kuota mendekati batas. Jika melewati **168 jam (7 hari)** offline tanpa sinkronisasi, terminal terkunci otomatis (*hard lock*) untuk mencegah selisih stok dan akuntansi.
3. **Kalibrasi Jam Perangkat**: jika jam perangkat terdeteksi mundur lebih dari 5 menit atau melenceng jauh dari waktu server, muncul layar **Jam Perangkat Tidak Valid**. Hubungkan ke internet atau minta Branch Manager memasukkan **PIN POS Manajer Cabang (6 digit)** dan **16 karakter EOEK** lalu klik **Kalibrasi Jam & Buka Kunci**.
4. **Sinkronisasi & Cadangan Darurat**:
   - Saat internet kembali, antrean tersinkron otomatis. Anda juga bisa membuka **Antrean Sync & Cadangan** (`/pos/sync-queue`) dan menekan **Sinkronkan Antrean**.
   - Jika internet padam berkepanjangan dan perangkat terkunci, di halaman yang sama masukkan **16 karakter kunci EOEK perangkat** (dari Manajer) lalu klik **Unduh Berkas Cadangan** untuk mengunduh file terenkripsi `.japra-pos-backup` dan serahkan ke Branch Manager/Admin untuk diimpor ke `web-erp`.

### 4.6 Mutasi Kas Laci, Tutup Shift (*Blind Cash Count*), & Z-Report

1. **Kas Masuk / Kas Keluar** (opsional selama shift berjalan): di **Shift & Kas Laci** (`/pos/shift`) bagian **Mutasi Kas Laci Operasional**, pilih **Kas Masuk** (misal tambah uang receh) atau **Kas Keluar** (misal beli kantong plastik), isi **Nominal (Rp)** dan **Keterangan**, lalu klik **Catat Mutasi**.
2. **Mencetak X-Report (Ringkasan Shift Berjalan)**: di kartu atas halaman **Shift & Kas Laci**, klik **Cetak Ringkasan Shift** untuk mencetak ringkasan sementara sebelum shift ditutup.
3. **Menutup Shift (*Blind Cash Count* / Hitung Buta)**:
   - Di bagian **Tutup Register (Hitung Fisik Buta)**, hitung seluruh uang tunai fisik di laci **tanpa melihat saldo sistem** (agar penghitungan objektif).
   - Masukkan hasilnya di **Total Uang Fisik di Laci (Rp)**.
   - Pilih **Perlakuan Selisih Kas** jika nanti ditemukan selisih: **Beban Selisih / Pendapatan Lainnya** atau **Piutang Kekurangan Kasir (PP 36/2021)**.
   - Tambahkan **Catatan Penutupan Shift (Opsional)**, lalu klik **Tutup Register & Buat Z-Report**.
   - Status shift tertutup dan **Z-Report** tercatat di server (jika offline, Z-Report masuk antrean sinkronisasi dan dihitung final saat sinkronisasi). Laporan lengkap hasil tutup shift (*Expected*, *Actual*, dan *Variance*) dapat dilihat oleh Branch Manager/Accountant di `web-erp` pada **Point of Sale → Closing & Z-Reports** (`/pos?tab=orders`).

> [!NOTE] Perlu konfirmasi: Pada `web-pos` saat ini, tombol **Cetak Ringkasan Shift** (X-Report) tersedia selama shift berstatus aktif, dan setelah menekan **Tutup Register & Buat Z-Report**, layar langsung kembali ke form buka shift dengan notifikasi *"Register ditutup dan ringkasan Z-Report siap dicetak"* (tanpa panel cetak Z-Report terpisah setelah shift tertutup). Pastikan apakah cetakan Z-Report pasca-tutup shift memang dilihat/dicetak dari `web-erp` (`/pos?tab=orders`).

---

## 5. Serah-terima dengan role lain

- **Sebelum Anda (hulu)**:
  - **Branch Manager / Owner** mengikat perangkat POS, menerbitkan EOEK, mengatur katalog produk/harga di ERP, serta membuat akun **Staff ID** dan **PIN POS** Anda.
- **Sesudah Anda (hilir)**:
  - **Branch Manager** memberikan otorisasi **Manager POS PIN** untuk void/kalibrasi jam, menutup paksa shift jika Anda berhalangan, serta menyelesaikan gagal sinkronisasi dan impor `.japra-pos-backup`.
  - **Owner** menyetujui atau menolak pengajuan **Retur Lintas Shift** (*Cross-Shift Refund*).
  - **Accountant** memeriksa **Z-Report**, selisih kas (*variance*), jurnal penjualan otomatis, serta merekonsiliasi batch karantina atau *Stock Opname* yang bertabrakan dengan transaksi offline.

---

## 6. Kenapa saya tidak bisa…?

**Q: Kenapa saya tidak bisa login di `web-erp` atau tidak melihat menu Sales, Purchasing, dan Inventory?**
A: Akun **Kasir POS** murni dirancang khusus untuk antarmuka lokal `web-pos` tanpa sidebar ERP agar layar kasir tetap ringan, cepat, dan aman sesuai pemisahan tugas (**SoD**).

**Q: Kenapa tombol Proses Bayar tidak bisa diklik atau muncul peringatan "Shift Kasir Belum Dibuka"?**
A: Anda harus membuka shift terlebih dahulu di **Shift & Kas Laci** (`/pos/shift`) dengan memasukkan **Modal Awal Laci Kas (Rp)** sebelum menerima pembayaran apa pun.

**Q: Kenapa tombol QRIS Dinamis nonaktif atau tidak bisa menampilkan kode QR?**
A: Pembayaran **QRIS Dinamis** wajib terhubung ke server secara real-time (**Online**). Saat terminal **Offline**, layani pelanggan dengan **Tunai**, **Kartu Debit** (EDC), atau **Transfer Bank**.

**Q: Kenapa fitur pencarian pelanggan CRM tidak bisa diketik dan hanya muncul "Tamu Umum"?**
A: Pencarian pelanggan dan saldo poin CRM memerlukan koneksi internet (**Online**) serta modul add-on **CRM & Loyalty** yang aktif di paket Business ke atas.

**Q: Kenapa saat offline saya tidak bisa memberi diskon lebih dari 10% atau tidak bisa melakukan Void lagi?**
A: Untuk mencegah penyalahgunaan saat offline, sistem membatasi **Diskon Offline** maksimal **10% per transaksi** (maks **Rp 300.000 per shift**) dan **Void Offline** maksimal **3 struk** atau **Rp 200.000 per shift**. Tunggu hingga online untuk transaksi di atas batas tersebut.

**Q: Kenapa saya tidak bisa melakukan Void Struk untuk transaksi kemarin atau shift yang sudah ditutup?**
A: **Void Struk** hanya berlaku pada shift yang masih berstatus **SHIFT AKTIF**. Untuk transaksi dari shift yang sudah ditutup, gunakan tombol **Ajukan Retur** (wajib online) agar ditinjau dan disetujui oleh Owner.

**Q: Kenapa tidak ada tombol "Aktifkan Cover Shift Manajer" di halaman Shift & Kas Laci saya?**
A: Opsi *Cover Shift* (maksimal 12 jam) hanya muncul jika yang masuk ke terminal POS adalah akun **Branch Manager** atau **Owner**, bukan akun Kasir biasa.

---

## 7. Tips & kesalahan umum

- **Jangan ubah jam perangkat**: mengubah tanggal/jam tablet mundur lebih dari 5 menit akan memicu penguncian kalibrasi jam dan membutuhkan PIN Manajer + EOEK untuk membukanya.
- **Selalu sinkronkan sebelum kuota 72 jam / 8 shift habis**: pantau kartu status di **Antrean Sync & Cadangan** (`/pos/sync-queue`) agar terminal tidak terkunci otomatis setelah 7 hari offline.
- **Jangan asal membatalkan QRIS saat internet putus**: tekan **Cek Status QRIS** lebih dulu sebelum mengklik **Batalkan QRIS & Bayar Tunai**, supaya pelanggan tidak terdebit dua kali.
- **Hitung uang laci dengan teliti saat tutup shift**: fitur *Blind Cash Count* sengaja menyembunyikan angka sistem saat Anda mengisi kas fisik. Selisih kurang yang dibebankan ke **Piutang Kekurangan Kasir (PP 36/2021)** akan tercatat sebagai klaim potongan gaji staf.
- **Segera lapor ke Branch Manager jika lupa PIN**: Branch Manager dapat mereset PIN POS 6 digit Anda dari `web-erp`, dan Anda wajib mengganti PIN baru saat masuk berikutnya.

---

← Kembali ke [Daftar Isi](README.md) · Lihat juga [Alur Lintas Role](alur-lintas-role.md)
