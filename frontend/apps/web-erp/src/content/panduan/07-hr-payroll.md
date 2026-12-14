# HR & Payroll (Staf SDM & Penggajian)

## 1. Siapa Anda

Anda adalah pengelola sumber daya manusia dan penyusun penggajian bulanan di cabang. Tugas utama Anda mencakup mengelola profil staf cabang, mencatat dan memverifikasi absensi serta lembur, menyusun jadwal shift kerja, memproses pengajuan cuti, serta menyiapkan draf gaji bulanan (*payroll run draft*).

Panduan ini menjelaskan izin bawaan (*default*) untuk role **HR & Payroll**. Owner (*Tenant Admin*) atau Co-Admin dapat menyesuaikan izin role Anda melalui pengaturan peran di workspace.

## 2. Cara masuk

- Buka aplikasi web ERP (`web-erp`) pada halaman `/login`.
- Gunakan tab **Email Sign-In**, lalu masukkan email kerja dan kata sandi Anda.
- Jika organisasi mewajibkan verifikasi dua langkah (2FA), masukkan kode 6 digit dari aplikasi autentikator Anda.
- Role **HR & Payroll** tidak menggunakan tab **Staff ID** (tab ini khusus untuk Kasir POS dan Warehouse Staff tanpa email) dan tidak menggunakan aplikasi kasir (`web-pos`).

## 3. Menu yang Anda lihat

Menu di bilah sisi (*sidebar*) muncul secara dinamis sesuai izin role dan modul yang aktif di cabang Anda.

| Menu | Sub-menu | Untuk apa |
| :--- | :--- | :--- |
| **My Submissions** | **Active** (`/approvals?tab=my_submissions`) | Memantau pengajuan Anda yang sedang menunggu keputusan pihak lain. |
| **My Submissions** | **History** (`/approvals?tab=history`) | Melihat riwayat pengajuan yang pernah Anda kirim. |
| **Dashboard** (`/dashboard`) | — | Ringkasan operasional cabang sesuai role Anda. |
| **HR & Payroll** | **Staff & Compensation** (`/hr/staff`) | Mengelola data karyawan, gaji pokok & rekening staf reguler, status PTKP, serta brankas pajak terenkripsi (NIK/NPWP). |
| **HR & Payroll** | **Attendance** (`/hr/attendance`) | Mencatat absensi harian, jam lembur, dan memverifikasi catatan absensi. |
| **HR & Payroll** | **Work Shifts** (`/hr/shifts`) | Menjadwalkan shift kerja staf cabang. |
| **HR & Payroll** | **Leave Requests** (`/hr/leave`) | Mengajukan cuti staf dan menyetujui/menolak pengajuan cuti staf lain. |
| **HR & Payroll** | **Payroll Runs** (`/hr/payroll`) | Menyusun draf penggajian bulanan (*payroll run draft*) dan mengirimkannya (*Submit Batch*) untuk diverifikasi. |
| **Projects & Timesheets** *(Add-on, paket Business+)* | **Projects** (`/projects`) | Akses lihat saja (*read-only*) daftar proyek di cabang. Hanya muncul jika modul add-on **Projects & Timesheets** aktif dan paket workspace bukan Basic. |
| **Projects & Timesheets** *(Add-on, paket Business+)* | **Timesheets** (`/projects/timesheets`) | Akses lihat saja (*read-only*) pada tab **Timesheets Summary (Read-Only)** untuk meninjau rekap jam kerja proyek yang sudah disetujui sebelum menghitung penggajian/lembur. |

> [!NOTE]
> Jika status langganan workspace masuk masa **Grace Period**, Anda tetap bisa bekerja normal dengan pengingat tagihan di sidebar. Namun jika status menjadi **Subscription suspended** (*Read-Only*) atau **Account hard-suspended**, seluruh tombol tambah, ubah, dan kirim draf dinonaktifkan.

## 4. Alur kerja utama

### A. Mengelola Data Staf & Kompensasi

Buka **HR & Payroll → Staff & Compensation** (`/hr/staff`).

1. Untuk mendaftarkan karyawan baru, klik **Add Employee**.
2. Isi profil dasar: **Employee Code** (boleh dikosongkan agar dibuat otomatis dengan format `EMP-...`), **Full Name**, **Job Title**, **Department**, **Employment Type** (`Permanent`, `Contract`, `Probation`, atau `Part-Time`), **Annual Leave Quota (Days)**, **Contact Email**, dan **Phone / WhatsApp**.
3. Pada bagian **Compensation, Bank, & Encrypted Tax Vault**, isi **Monthly Base Salary (IDR)**, **PTKP Status**, **Bank Code**, **Bank Account Number**, **Account Holder Name**, serta **New NIK** dan **New NPWP** (disimpan terenkripsi).
4. Untuk memperbarui data karyawan yang sudah ada, klik menu aksi (`⋮`) di baris karyawan lalu pilih **Edit**.
5. Karena aturan privasi dan pemisahan tugas (**SoD** = *Segregation of Duties* / pemisahan tugas), Anda tidak dapat melihat atau mengubah gaji milik Anda sendiri, gaji **Executive Officer** (Branch Manager, Accountant, HR & Payroll lain, Deputy aktif, atau karyawan bertanda eksekutif), maupun gaji **Owner / Co-Admin** (ditampilkan sebagai `Redacted (Self / Executive)`).

### B. Mencatat & Memverifikasi Absensi

Buka **HR & Payroll → Attendance** (`/hr/attendance`).

1. Di panel **Record Attendance**, pilih **Employee**, **Date**, **Status** (`Present`, `Late`, `Half Day`, `Sick`, `Leave`, atau `Absent`), dan isi **Overtime (Hours)** jika ada jam lembur.
2. Klik **Record** untuk menyimpan. Catatan baru masuk ke tabel dengan status `Pending Verification`.
3. Untuk memverifikasi absensi milik staf lain yang dicatat oleh atasan/rekan lain, klik **Verify** pada baris berstatus `Pending Verification`. Catatan yang Anda rekam sendiri tidak bisa Anda verifikasi sendiri (aturan anti-*self-approval* / SoD).

### C. Mengatur Jadwal Shift Kerja

Buka **HR & Payroll → Work Shifts** (`/hr/shifts`).

1. Di panel **Assign Employee Shift**, pilih **Employee** dan **Date**.
2. Isi **Shift Name** (misalnya `Morning Shift`), jam **Start**, dan jam **End**.
3. Klik **Assign** untuk menyimpan jadwal shift ke tabel cabang.

### D. Mengelola Pengajuan Cuti

Buka **HR & Payroll → Leave Requests** (`/hr/leave`).

1. Untuk mengajukan cuti bagi karyawan cabang, isi panel **Submit Leave Request**: pilih **Employee** (tampak sisa kuota cuti tahunan), pilih **Leave Type** (`Annual`, `Sick`, `Unpaid`, `Maternity`, atau `Emergency`), isi **Start Date**, **End Date**, dan **Reason**, lalu klik **Submit**. Pengajuan tercatat dengan status `PENDING`.
2. Untuk memproses pengajuan berstatus `PENDING` milik staf lain (yang bukan pengajuan milik Anda sendiri dan bukan Anda yang mengajukannya), klik **Approve** atau **Reject**.
3. Jika tipe cuti adalah `Annual` dan disetujui (`APPROVED`), sisa kuota cuti tahunan karyawan otomatis berkurang sesuai jumlah hari cuti.

### E. Menyusun Payroll Run Draft & Memicu Alur Persetujuan

Buka **HR & Payroll → Payroll Runs** (`/hr/payroll`).

1. Di kartu **Run Monthly Payroll (Auto-Split Regular, Executive, & Owner)**:
   - Pilih **Payroll Period (YYYY-MM)**.
   - Pilih **Default PPh 21 Mode**: `NET (Deducted from Employee)` atau `GROSS_UP (Employer-Borne Tax Allowance)`.
   - Tentukan opsi centang:
     - **Auto-calculate BPJS Kesehatan & Ketenagakerjaan (Employee + Employer)** untuk menghitung BPJS otomatis.
     - **Auto-deduct employee shortage claims (PP 36/2021 cap ≤ 50% gross)** untuk memotong otomatis klaim selisih kasir dengan batas maksimal 50% gaji kotor sesuai PP 36/2021.
     - **Include Owner / Director sub-batch (OWNER_PAYROLL)** jika sub-batch Owner/Direktur ingin ikut dibuat dalam periode yang sama.
   - Isi **Run Notes** bila perlu, lalu klik **Create Payroll Draft**.
2. Sistem otomatis memecah satu *payroll run* menjadi hingga tiga *sub-batch* terpisah dalam status `DRAFT`:
   - **REGULAR_STAFF** (`PAY-REG-...`): staf reguler cabang. Sub-batch ini yang tampil di daftar **Payroll Runs** Anda untuk diperiksa rinciannya (selama tidak memuat gaji Anda sendiri).
   - **EXECUTIVE_OFFICER** (`PAY-EXEC-...`): Branch Manager, Accountant, HR & Payroll, Deputy aktif, atau karyawan yang ditandai eksekutif oleh Owner.
   - **OWNER_PAYROLL** (`PAY-OWN-...`): Owner (*Tenant Admin*) atau Co-Admin.
   - *Catatan privasi*: Setelah *draft* terbentuk, role non-admin hanya melihat sub-batch **REGULAR_STAFF** di daftar; sub-batch **EXECUTIVE_OFFICER** dan **OWNER_PAYROLL** otomatis disembunyikan dan hanya bisa dilihat serta diproses oleh **Owner / Co-Admin**.
3. Periksa total gaji kotor, PPh 21, BPJS, potongan klaim kasir, dan gaji bersih pada kartu sub-batch **REGULAR_STAFF**, lalu klik **Submit Batch**.
4. Setelah Anda menekan **Submit Batch**, alur berlanjut ke role lain:
   - **Tahap 1 — Verifikasi (Accountant)**: Jika cabang memiliki **Branch Accountant** independen, status berubah menjadi `SUBMITTED`. Accountant memeriksa angka dan menekan **Accountant Verify → Approval**, sehingga status menjadi `VERIFIED` dan masuk ke **Approvals → Payroll final**. *(Jika di cabang belum ada Accountant independen, sistem otomatis mengeskalasi batch langsung ke kotak persetujuan Owner dengan penanda SoD).*
   - **Tahap 2 — Approval Final (Owner / Co-Admin)**: Owner atau Co-Admin membuka **Approvals → Payroll final** untuk menyetujui batch menjadi `APPROVED_FOR_DISBURSEMENT` (atau menolak menjadi `REJECTED` agar bisa Anda perbaiki dan submit ulang). Untuk sub-batch `OWNER_PAYROLL` saat hanya ada 1 Owner aktif, mode SoD *Strict* mewajibkan tanda tangan *256-bit Secondary Oversight / External Auditor* (`AWAITING_AUDITOR_SIGN_OFF`), sedangkan mode *Light* memakai 6-digit Online PIN Owner dan notifikasi email auditor.
   - **Tahap 3 — Pencairan & Jurnal GL (Accountant / Owner)**: Setelah berstatus `APPROVED_FOR_DISBURSEMENT`, **Branch Accountant** (untuk `REGULAR_STAFF`) atau **Owner / Co-Admin** menekan **Disburse Payroll & Post GL**, memilih akun kas/bank dan kanal pembayaran (`XenPayouts Batch` atau `Manual Bank Transfer`), sehingga gaji dibayarkan dan jurnal Buku Besar (**GL** = *General Ledger*) otomatis terbentuk. Jika ada transfer gagal di `XenPayouts Batch`, status menjadi `PARTIALLY_FAILED_DISBURSEMENT` dan dapat dicoba ulang lewat **Retry Failed Payouts**.

## 5. Serah-terima dengan role lain

- **Sebelum Anda**:
  - **Owner / Co-Admin** menambahkan anggota workspace dan menetapkan role serta cabang Anda.
  - **Branch Manager** dapat ikut mencatat absensi harian, menyusun shift, atau mengajukan cuti staf di cabang yang sama.
  - **Project Staff** mengisi dan mengajukan *timesheet* proyek; setelah disetujui, rekap jamnya dapat Anda tinjau pada **Timesheets Summary (Read-Only)**.
- **Sesudah Anda**:
  - **Accountant** memverifikasi *sub-batch* `REGULAR_STAFF` (`Accountant Verify → Approval`) lalu mencairkan gaji yang sudah disetujui (`Disburse Payroll & Post GL`).
  - **Owner / Co-Admin** memproses dan menyetujui `REGULAR_STAFF` di **Approvals → Payroll final**, serta menangani penuh sub-batch `EXECUTIVE_OFFICER` dan `OWNER_PAYROLL`.

## 6. Kenapa saya tidak bisa…?

- **Q:** Kenapa saya tidak bisa melihat gaji Branch Manager, Accountant, HR lain, Owner, atau gaji saya sendiri?
  - **A:** JapraERP memberlakukan isolasi privasi kompensasi dan SoD. Hanya **Owner / Co-Admin** yang dapat melihat dan mengelola gaji tingkat eksekutif/owner maupun sub-batch `EXECUTIVE_OFFICER` dan `OWNER_PAYROLL`.
- **Q:** Kenapa tombol **Accountant Verify → Approval** dan **Disburse Payroll & Post GL** tidak muncul di halaman **Payroll Runs**?
  - **A:** Sesuai prinsip SoD, penyusun draf gaji (**HR & Payroll**) tidak boleh sekaligus memverifikasi atau mencairkan dana gaji. Verifikasi reguler dilakukan oleh **Accountant**, persetujuan akhir oleh **Owner / Co-Admin**, dan pencairan oleh **Accountant** (untuk *Regular Staff*) atau **Owner / Co-Admin**.
- **Q:** Kenapa saya tidak bisa menyetujui pengajuan cuti milik saya sendiri atau memverifikasi absensi yang saya input sendiri?
  - **A:** Sistem menolak persetujuan diri sendiri (*self-approval guard*). Minta **Branch Manager** atau rekan **HR & Payroll** lain untuk memverifikasi absensi atau memutuskan cuti tersebut.
- **Q:** Kenapa tombol **Reset Credentials** tidak muncul di menu aksi pada **Staff & Compensation**?
  - **A:** Fitur reset kata sandi / 6-digit POS PIN untuk staf non-email (Kasir POS & Warehouse Staff) hanya dapat dijalankan oleh **Branch Manager** cabang tersebut (menggunakan 6-digit POS PIN) atau **Owner / Co-Admin** (menggunakan Online PIN).
- **Q:** Kenapa menu **Projects & Timesheets** tidak ada di sidebar saya?
  - **A:** **Projects & Timesheets** adalah modul add-on yang hanya muncul jika workspace menggunakan paket di atas Basic dan mengaktifkannya untuk cabang Anda.

## 7. Tips & kesalahan umum

- Lengkapi **Monthly Base Salary (IDR)**, **PTKP Status**, **Bank Code**, **Bank Account Number**, serta **NIK/NPWP** karyawan sebelum menekan **Create Payroll Draft** agar perhitungan PPh 21, BPJS, dan transfer bank tidak gagal.
- Pastikan seluruh catatan absensi lembur sudah diverifikasi oleh pihak independen sebelum Anda menyusun draf penggajian akhir bulan.
- Jika cabang belum memiliki **Branch Accountant**, koordinasikan dengan **Owner** setelah Anda menekan **Submit Batch**, karena sistem akan langsung mengeskalasi batch ke **Approval Inbox** Owner.
- Jika pengajuan gaji ditolak (`REJECTED`) oleh Owner, perbaiki data staf terkait lalu klik kembali **Submit Batch** pada kartu batch tersebut.

---
← Kembali ke [Daftar Isi](README.md) · Lihat juga [Alur Lintas Role](alur-lintas-role.md)
