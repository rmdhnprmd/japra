> **Bagian dari**: [PRD UI/UX – ERP/POS SaaS Multi-Cabang](./00-index-dan-changelog.md)  
> **Navigasi**: ← [13-spesifikasi-signup-dan-wizard-onboarding.md](./13-spesifikasi-signup-dan-wizard-onboarding.md) | [📋 Indeks Utama PRD](./00-index-dan-changelog.md) | [15-spesifikasi-konsol-super-admin-platform.md](./15-spesifikasi-konsol-super-admin-platform.md) →

# Bab 15.3 (Modul 14): Spesifikasi Registrasi Pengguna & Manajemen Peran

Dokumen ini menetapkan tata cara **Tenant Admin** mengelola definisi peran di `Workspace > Roles & Permissions`, mendaftarkan anggota tim dan menetapkan peran di `Workspace > Members`, mengevaluasi peringatan kombinasi peran (*Role Combination Warnings*), serta menegakkan pengaman (*Pre-Check Guard*) saat perpindahan cabang atau penonaktifan staf.

---

## 1. Pemisahan Wewenang: Dua Menu Eksklusif Tenant Admin

Pengelolaan tim kerja dan hak akses lintas cabang merupakan hak **100% eksklusif Tenant Admin**. Kedua menu ini berada di dalam grup sidebar **`Workspace`** dan disembunyikan dari seluruh peran operasional cabang:
1. **`Workspace > Roles & Permissions` (`/workspace/roles`)**: Mengatur definisi izin peran, penanda tugas SoD, dan duplikasi peran kustom.
2. **`Workspace > Members` (`/workspace/members`)**: Mendaftarkan akun anggota, mengikat penugasan cabang (`1 Akun = 1 Cabang`), menetapkan peran, serta mengelola penunjukan *Deputy Approver*.

---

## 2. Arsitektur Peran & Penanda Tugas SoD

Sistem mengikat setiap izin fungsional dengan **Penanda Tugas (*Task Markers*)** untuk menjamin keutuhan evaluasi *Segregation of Duties* (SoD).

### 2.1 Delapan Peran Cabang Bawaan (*Built-in Roles* — Terkunci)

Delapan peran operasional cabang bersifat imutabel (tidak dapat diubah atau dihapus):
1. **`Branch Manager` (Manajer Cabang)**: Menyetujui transaksi operasional internal cabang ($\le$ Batas Manajer), mengotorisasi void/diskon POS dengan **PIN POS 6 digit**, memegang hak *Cover Shift* kasir, dan bertindak sebagai fallback draf penggajian khusus staf non-manajer jika cabang tanpa HR dan Akuntan.
2. **`Accountant` (Akuntan)**: Mengelola buku besar keuangan cabang, memverifikasi pencocokan *3-way match* tagihan AP, memverifikasi pelunasan piutang (*Verify AR*), memeriksa hitungan penggajian, merekonsiliasi transaksi kasir yang dikarantina, dan meninjau transaksi penjualan offline saat *Stock Opname*.
3. **`Purchasing Staff` (Staf Purchasing)**: Membuat *Purchase Order* (PO), mengelola draf tagihan pemasok (*Supplier Bills*), dan data master pemasok. Dilarang mengakses penerimaan barang (*Goods Received*).
4. **`Warehouse Staff` (Staf Gudang)**: Menerima barang fisik (*Goods Received / GRN*), memproses pengeluaran fisik (*Delivery Order*) dari pesanan penjualan, mencatat penerimaan retur fisik (*Credit Note*), menghitung fisik saat *Stock Opname*, serta memproses transfer cabang.
5. **`HR Staff` (HR)**: Mengelola absensi, jam kerja, cuti karyawan cabang, dan menyusun draf siklus penggajian (*Draft Payroll*).
6. **`Sales Staff` (Staf Sales)**: Membuat penawaran harga (*Quotations*), pesanan penjualan (*Sales Orders*), pengajuan retur (*Credit Notes*), serta mengelola pesanan marketplace di *Sales Channels*. Dilarang menerbitkan faktur komersial langsung.
7. **`Cashier` (Kasir)**: Mengoperasikan terminal aplikasi kasir POS (buka shift, transaksi, dan tutup shift). Tidak memiliki akses ke dashboard back-office ERP.
8. **`Project Management Staff` (Staf Manajemen Proyek)**: Mengelola proyek, tahapan (*milestones*), dan catatan jam kerja (*timesheets*) pada unit bisnis Jasa atau Agensi (aktif pada paket **Trial, Business, Enterprise, dan Custom**; terkunci pada *Basic*).

---

### 2.2 Sembilan Penanda Tugas Kanonik (*Task Markers*)

Setiap baris izin pada halaman `Roles & Permissions` membawa penanda tugas berikut:
* **`Create`**: Pembuat draf transaksi atau dokumen awal.
* **`Receive`**: Penerima fisik barang di gudang.
* **`Verify`**: Pemeriksa independen (*3-way match*, verifikasi pelunasan AR, dan komponen gaji).
* **`Approve`**: Penyetuju otorisasi transaksi atau anggaran.
* **`Pay`**: Pengeksekusi mutasi pencairan kas/bank.
* **`Reconcile`**: Perekonsiliasi mutasi rekening bank dan karantina POS.
* **`View`**: Pengawas baca-saja (*read-only*).
* **`Configure`**: Pengatur parameter dan konfigurasi sistem.
* **`Export`**: Pengunduh berkas laporan (CSV, Excel, PDF). Melekat secara default pada Akuntan dan Manajer Cabang, serta dapat diberikan ke staf lain via toggle izin ekspor.

---

### 2.3 Pembuatan Peran Kustom (*Duplicate Built-in Role*)

* Fitur peran kustom tersedia pada paket **Trial, Business, Enterprise, dan Custom** (terkunci pada paket *Basic*).
* Sistem **melarang pembuatan peran kustom dari nol (*not from scratch*)** guna menjaga integritas penanda tugas SoD.
* Tenant Admin menduplikasi salah satu dari 8 peran bawaan (misal: duplikasi *Staf Gudang* menjadi *"Staf Gudang Senior"*), lalu menyesuaikan izin fungsional di dalamnya.
* Izin tingkat tenant (seperti Billing, Manajemen Peran, dan Persetujuan Final Gaji) dilarang diberikan kepada peran cabang.

---

## 3. Alur 5 Langkah Pendaftaran Anggota di `Workspace > Members`

```mermaid
flowchart TD
    M1["1. Penugasan Cabang (1 Akun = 1 Cabang)"] --> M2["2. Pilih Peran (Bawaan / Kustom)"]
    M2 --> M3{"3. Evaluasi Mesin Aturan SoD"}
    
    M3 -->|"Ketat: Manajer + Kasir"| Block["DIBLOKIR: Manajer Akses POS via Cover Shift"]
    M3 -->|"Bentrokan Tugas (Maker = Checker)"| Warn["Peringatan Kuning: Rincian Transaksi yang Akan Terkunci"]
    M3 -->|"Aman / 1 Peran Tunggal"| Clean["Status Hijau: Tanpa Konflik SoD"]
    
    Warn --> M4["4. Metode Kredensial (Email vs Direct Staff ID)"]
    Clean --> M4
    M4 --> M5["5. Simpan & Catat Audit Log"]
```

### Langkah 1: Penugasan Cabang (`1 Akun = 1 Cabang`) & Keunikan Email Global
Tenant Admin memilih Unit Bisnis dan **tepat 1 Cabang Aktif**. Alamat email aktif wajib unik secara global di seluruh platform (`1 Email = 1 Tenant` via `uq_users_email_active`). Undangan atau pendaftaran dengan email yang sudah terpakai di tenant mana pun ditolak dengan **`409 Conflict` (`EMAIL_ALREADY_REGISTERED_GLOBALLY`)** dan pesan netral agar tidak membocorkan nama tenant lain. Pemindahan cabang wajib melalui alur resmi *Move User*.

### Langkah 2: Pemilihan Peran & Izin Ekspor
* Sistem menampilkan daftar peran yang relevan dengan modul aktif di cabang terpilih.
* **Dukungan Multi-Peran**: Tenant Admin dapat mencentang lebih dari satu peran untuk satu staf (misal: perangkapan *Purchasing + Gudang* pada cabang UMKM). Tampilan antarmuka staf merupakan gabungan rapi tanpa menu ganda.
* **Izin Ekspor Laporan (*Grant Export Permission*)**: Checkbox khusus untuk memberikan hak unduh laporan CSV/PDF kepada staf non-manajerial pada seluruh paket langganan.

### Langkah 3: Evaluasi Mesin Aturan SoD & Matriks Peringatan

| Kombinasi Peran | Penegakan Profil Ketat (PT/CV) | Penegakan Profil Ringan (UMKM) | Dampak Operasional & Penjelasan Sistem |
|---|---|---|---|
| **Manajer Cabang + Kasir** | **DIBLOKIR MUTLAK** | Diizinkan dengan peringatan | Pada Profil Ketat, Manajer dilarang merangkap Kasir permanen. Akses kasir wajib menggunakan *Cover Shift* darurat (maksimal 12 jam). |
| **Purchasing + Gudang** | Peringatan Kuning | Peringatan Kuning | Pengguna dilarang menerima barang fisik (*GRN*) atas PO yang dibuatnya sendiri (`rule_code: SOD_SELF_APPROVAL`). |
| **Akuntan + Purchasing** | Peringatan Kuning | Peringatan Kuning | Pengguna dilarang memeriksa *3-way match* atau membayar tagihan atas draf yang dibuatnya sendiri. Transaksi dialihkan ke pemeriksa independen. |
| **HR + Akuntan** | Peringatan Kuning | Peringatan Kuning | Langkah 2 Verifikasi Penggajian dilewati otomatis dan langsung dieskalasikan ke Tenant Admin jika pengguna ini yang menyusun draf gaji. |
| **Sales + Akuntan** | Peringatan Kuning | Peringatan Kuning | Pengguna dilarang memverifikasi pelunasan piutang (*Verify AR*) atas SO atau faktur buatannya sendiri. |
| **Sales + Gudang** | Peringatan Kuning | Peringatan Kuning | Pengguna dilarang memproses surat jalan (*Delivery Order*) atau menerima retur fisik atas pesanan penjualannya sendiri. |
| **Manajer + (Akuntan / Purchasing / Gudang / HR)** | Peringatan Kuning | Peringatan Kuning | Draf transaksi operasional buatan manajer tidak dapat disetujui sendiri dan otomatis naik ke Tenant Admin. Baris gaji manajer tetap dipisahkan otomatis ke sub-batch *Executive Payroll*. |

### Langkah 4: Pemilihan Metode Kredensial

1. **Peran Manajerial & Back-Office (Wajib Email)**:
   * Berlaku bagi Manajer Cabang, Akuntan, HR, Sales, Purchasing, dan Proyek.
   * Sistem mengirimkan tautan aktivasi akun berdurasi 72 jam. Kata sandi minimal **8 karakter alfanumerik** (kombinasi huruf dan angka) untuk seluruh peran cabang, sedangkan Admin/Co-Admin minimal **10 karakter** (huruf besar, huruf kecil, angka, dan simbol).
   * **Aktivasi Wajib Manajer Cabang**: Menetapkan kata sandi login ($\ge 8$ karakter alfanumerik) dan menyetel **PIN POS Manajer 6 digit** (menolak kombinasi lemah) untuk pairing perangkat dan verifikasi void offline.
   * **Aktivasi Kasir via Email**: Wajib menyetel kata sandi ($\ge 8$ karakter alfanumerik) dan **PIN Kasir POS 6 digit** terpisah untuk membuka layar laci kasir offline.
2. **Khusus Peran Kasir & Staf Gudang (Pilihan Direct Staff ID)**:
   * Jika staf tidak memiliki email, Tenant Admin memilih opsi *Direct Staff ID*.
   * Mengisi `Staff ID / Username` (unik per tenant via indeks `uq_users_tenant_staff_id` & `uq_users_tenant_username`), kata sandi awal (minimal **8 karakter alfanumerik**), dan **PIN Kasir 6 digit** (khusus kasir).
   * Sistem menyediakan lembar kredensial yang dapat langsung dicetak (*Print Credential Slip*). Manajer Cabang dapat mereset kredensial staf cabangnya melalui modul HR.

### Langkah 5: Konfirmasi & Pencatatan Audit
Klik tombol *"Save & Invite Member"* mencatat pembuatan akun dan penugasan peran secara permanen ke dalam tabel audit `activity_logs`.

---

## 4. Penugasan Khusus Tingkat Tenant

1. **Akun Co-Tenant Admin**:
   * Tenant Admin dapat mengundang admin kedua.
   * Setiap Co-Admin wajib memiliki email unik dan 2FA aktif, serta bertindak sebagai verifikator pengawas (*Secondary Oversight*) internal.
2. **Penunjukan Deputy Approver Sementara**:
   * Tenant Admin dapat menunjuk pejabat tepercaya (misal: Manajer Cabang senior) selama masa cuti atau dinas luar.
   * Mengisi parameter `Start Date` dan `End Date` (hak akses aktif dan dicabut secara otomatis sesuai tanggal).
   * **Privasi Gaji & Pemblokiran Pencairan Kas**:
     * Deputy hanya mengakses antrean `Approvals > Needs my decision` dan `History`.
     * Menu `Payroll final` terkunci secara default, kecuali diaktifkan secara eksplisit.
     * Deputy diblokir mutlak dari melihat gajinya sendiri, sub-batch *Executive Payroll*, dan sub-batch *Owner Payroll*.
     * Tombol eksekusi mutasi kasir/bank nyata pada *Executive Emergency Settlement* **terkunci otomatis** bagi Deputy, kecuali Tenant Admin mencentang izin opt-in khusus: *"Grant Bank Settlement & Payroll Disbursement Authority"* (tetap **dilarang mutlak** untuk sub-batch *Executive Payroll* maupun *Owner Payroll*).
3. **Tenant Admin Merangkap Manajer Cabang (Khusus Profil Ringan)**:
   Pemilik usaha dapat mengaktifkan opsi *"Assign myself as Branch Manager"* pada maksimal 1 cabang aktif, menampilkan lencana *"Acting as Branch Manager"* di antarmuka.

---

## 5. Pengaman Perubahan Peran & Penonaktifan (*Pre-Check Guard*)

Sistem menjalankan evaluasi penjaga sebelum memproses perubahan akun di `Workspace > Members`:

| Aksi Administratif | Syarat Pemblokiran (*Pre-Check Guard*) | Mitigasi Otomatis & Dampak Sistem |
|---|---|---|
| **1. Move User to Another Branch** | Ditolak jika staf masih memiliki **sesi kasir terbuka** atau **Cover Shift aktif** di cabang asal. | • Shift dapat ditutup paksa via *Force Close Shift* oleh Manajer atau Tenant Admin.<br>• Dokumen draf dan pending dialihkan ke Manajer asal atau Tenant Admin.<br>• Nilai `users.context_version` dinaikkan, sesi aktif langsung diputus dengan error `409 BRANCH_CONTEXT_CHANGED`. |
| **2. Remove Role / Ubah Peran** | Ditolak jika peran yang dicabut memiliki sesi shift terbuka atau Cover Shift aktif. | • Peningkatan akun *Staff ID* non-email ke peran manajerial wajib melampirkan email kerja valid.<br>• Transaksi aktif dievaluasi ulang oleh worker sistem (*In-Flight Re-evaluation*). |
| **3. Deactivate Member** | Ditolak jika memiliki shift aktif atau **tanggungan klaim selisih kas yang belum tuntas (`OPEN` / `PARTIALLY_SETTLED`)**. | • Klaim diselesaikan via potongan gaji terakhir, pembayaran tunai, atau pemutihan piutang (*Write-Off*) dengan persetujuan Tenant Admin.<br>• Akun tidak pernah di-hard-delete demi menjaga integritas data audit (*Foreign Key* aman). |
| **4. Reset Staff Credentials** | Manajer Cabang wajib menyelesaikan autentikasi bertingkat (*Step-Up Auth*). | • Memasukkan PIN POS Manajer 6 digit sebelum memproses reset.<br>• PIN lama dicabut seketika pada seluruh terminal cabang, dicatat dengan kode `STAFF_CREDENTIAL_RESET_BY_BM`, mengirim **notifikasi alert instan ke Tenant Admin**, dan mewajibkan staf mengganti kata sandi serta PIN POS 6 digit pada login/shift pertamanya (*Force Change Password & PIN*). |
