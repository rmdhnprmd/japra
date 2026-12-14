# Project Staff (Staf Proyek)

## 1. Siapa Anda

Anda bertanggung jawab atas eksekusi operasional proyek klien di cabang: membuat dan memperbarui proyek, menetapkan anggota tim proyek, menyusun *milestone* (termin pekerjaan), mengunggah bukti serah-terima (*deliverable*), mengajukan permintaan penagihan *milestone*, serta mencatat dan mengirimkan *timesheet* jam kerja *billable* (dapat ditagih ke klien) maupun *non-billable*.

Panduan ini menjelaskan izin bawaan (*default*) untuk role **Project Staff**. Owner (*Tenant Admin*) atau Co-Admin dapat menyesuaikan izin role Anda melalui pengaturan workspace.

## 2. Cara masuk

- Buka aplikasi web ERP (`web-erp`) di halaman `/login`.
- Masuk menggunakan tab **Email Sign-In** dengan email kerja dan kata sandi Anda (sertakan kode 2FA 6 digit bila organisasi mewajibkannya).
- Anda tidak login menggunakan tab **Staff ID** dan tidak menggunakan aplikasi kasir (`web-pos`).

## 3. Menu yang Anda lihat

Menu **Projects & Timesheets** adalah modul *add-on* yang tidak tersedia di paket **Basic**, dan hanya muncul di sidebar apabila workspace mengaktifkan modul tersebut untuk cabang Anda.

| Menu | Sub-menu | Untuk apa |
| :--- | :--- | :--- |
| **My Submissions** | **Active** (`/approvals?tab=my_submissions`) | Memantau status pengajuan Anda (seperti permintaan penagihan *milestone* atau *timesheet* yang menunggu persetujuan). |
| **My Submissions** | **History** (`/approvals?tab=history`) | Melihat riwayat pengajuan yang pernah Anda kirimkan. |
| **Dashboard** (`/dashboard`) | — | Ringkasan operasional proyek Anda. |
| **Projects & Timesheets** *(Add-on, paket Business+)* | **Projects** (`/projects`) | Mengelola daftar proyek, anggota tim, *milestone*, unggah *deliverable*, pengajuan penagihan, dan melihat antrean penagihan (**Billing & Invoice Queue**). |
| **Projects & Timesheets** *(Add-on, paket Business+)* | **Timesheets** (`/projects/timesheets`) | Mengisi lembar kerja harian/mingguan (*Timesheet Entry*), memantau status review, dan melihat ringkasan jam kerja yang sudah disetujui (*Timesheets Summary (Read-Only)*). |

> [!NOTE]
> Jika modul **Projects & Timesheets** belum aktif atau paket workspace tidak mencakupnya, membuka `/projects` akan menampilkan pemberitahuan bahwa modul terkunci. Jika workspace berstatus **Subscription suspended** (*Read-Only*), Anda hanya bisa melihat data tanpa membuat proyek, mengunggah *deliverable*, atau mengirimkan *timesheet*.

## 4. Alur kerja utama

### A. Membuat Proyek & Menetapkan Anggota Tim

Buka **Projects & Timesheets → Projects** (`/projects`).

1. Klik **+ New Project** untuk membuka formulir **New Client Project**.
2. Isi **Project Name**, **Project Code** (opsional; otomatis `PRJ-YYYYMM-XXXX`), pilih cabang (jika berlaku), pilih **Client / Customer** dan **Sales Order Reference** (jika terhubung dengan pesanan penjualan), lalu isi **Contract Reference**, **Budget Hours**, **Contract Value (IDR)**, **Default Hourly Rate (IDR)**, **Start Date**, **Target Due Date**, dan **Scope & Notes**.
3. Klik **Create Project**. Proyek baru berstatus `PROJECT_ACTIVE`.
4. Klik proyek pada tabel untuk membuka detailnya. Di bagian **Assigned Team**, pilih anggota pada **Assign User**, isi **Role** (misalnya `CONSULTANT` atau `PROJECT_MEMBER`), opsional **Rate (IDR)** jika ingin menimpa tarif default proyek, lalu klik **Assign**.
5. Bila seluruh pekerjaan proyek telah tuntas, proyek dapat ditutup melalui tombol **Close Project** (status menjadi `CLOSED`).

### B. Mengelola Milestone & Mengunggah Deliverable

Pada panel **Milestones & Billing Termins** di detail proyek (`/projects`):

1. Untuk membuat termin baru, isi **Milestone Title**, **Billing Amount (IDR)**, dan **Due Date**, lalu klik **+ Add Milestone**.
2. Saat hasil kerja termin selesai, klik **Upload Deliverable** (atau **Replace Proof** jika mengganti bukti sebelumnya) pada kartu *milestone* terkait.
3. Di modal **Attach Deliverable Proof**:
   - Unggah file bukti (`PDF`, `PNG`, `JPG`, `DOCX`, atau `ZIP`, maksimal 5 MB) melalui **Choose deliverable file...**, atau isi **Or Document Reference Name** (misalnya `BAST-Milestone-01-Signed.pdf`).
   - Isi **Completion Progress (%)** dan **Handover Notes**, lalu klik **Upload Proof**.
   - Status *milestone* berubah menjadi `DELIVERABLE_UPLOADED`.
4. Setelah bukti *deliverable* terlampir, tombol **Request Billing** akan aktif. Klik **Request Billing** untuk mengirim permintaan penagihan ke **Approval Inbox** (status menjadi `BILLING_REQUESTED`).
5. **Branch Manager** atau **Owner / Co-Admin** meninjau permintaan tersebut (`Approve Billing`, `Revision`, atau `Reject`). Setelah berstatus `APPROVED`, termin muncul di antrean **Billing & Invoice Queue** untuk diterbitkan faktur oleh **Accountant**.

### C. Mencatat & Mengirimkan Timesheet Billable

Buka **Projects & Timesheets → Timesheets** (`/projects/timesheets`), atau klik **Open Project Timesheets** dari halaman detail proyek.

1. Pastikan Anda berada di tab **Timesheet Entry** pada kartu **New Weekly / Daily Timesheet**.
2. Pilih **Project** (hanya proyek yang tidak berstatus `CLOSED`), lalu tentukan **Period Start** dan **Period End**.
3. Isi baris aktivitas kerja:
   - **Work Date**: tanggal pengerjaan.
   - **Milestone**: pilih termin terkait atau `General`.
   - **Task Title**: judul tugas yang dikerjakan.
   - **Hours**: durasi jam kerja (kelipatan `0.25`, antara `0.25` sampai `24`).
   - Centang **Billable** jika jam kerja dapat ditagihkan ke klien, atau biarkan tidak tercentang (**Non-Billable**) untuk pekerjaan internal.
   - **Mandatory Activity Notes**: wajib diisi penjelasan konkret hasil/output pekerjaan pada blok waktu tersebut.
4. Klik **+ Add Entry Row** bila perlu menambah baris, dan isi **Period Summary Notes (optional)** jika diperlukan.
5. Pilih tindakan di kanan bawah:
   - **Save Draft**: menyimpan sebagai `DRAFT` agar masih bisa diedit atau dilengkapi sebelum dikirim.
   - **Submit Timesheet**: langsung menyimpan dan mengirimkan *timesheet* untuk persetujuan atasan (status menjadi `SUBMITTED`).
6. Untuk *timesheet* milik Anda di daftar yang masih berstatus `DRAFT` atau `REJECTED`, Anda dapat mengklik **Edit** (mengubah baris lalu menyimpan kembali ke `DRAFT`), lalu mengklik **Submit** untuk mengajukan ulang.
7. *Peringatan perubahan belum disimpan*: jika Anda berpindah tab atau keluar sebelum menyimpan, sistem akan memunculkan konfirmasi **Discard unsaved timesheet edits?** agar data tidak hilang.
8. Anda juga dapat memantau rekap jam kerja yang sudah berstatus `APPROVED` atau `BILLED` di tab **Timesheets Summary (Read-Only)**.

## 5. Serah-terima dengan role lain

- **Sebelum Anda**:
  - **Owner / Co-Admin** mengaktifkan modul **Projects & Timesheets** untuk cabang dan menambahkan anggota tim.
  - **Sales Staff** dapat membuat pelanggan dan **Sales Order** yang kemudian ditautkan ke proyek Anda.
- **Sesudah Anda**:
  - **Branch Manager / Owner / Co-Admin** memeriksa dan menyetujui *timesheet* Anda (tab **Manager Review** di `/projects/timesheets`) serta menyetujui permintaan penagihan *milestone* (**Approve Billing** di `/projects` atau **Approvals**).
  - **Accountant** menerbitkan faktur komersial (**Issue Invoice**) atas *milestone* yang sudah `APPROVED` melalui tab **Billing & Invoice Queue**, dan menggunakan **Timesheets Summary (Read-Only)** untuk pemantauan keuangan.
  - **HR & Payroll** dapat melihat **Timesheets Summary (Read-Only)** sebagai referensi jam kerja proyek yang sudah disetujui.

## 6. Kenapa saya tidak bisa…?

- **Q:** Kenapa tombol **Issue Invoice** tidak muncul pada *milestone* yang sudah berstatus `APPROVED`?
  - **A:** Sesuai aturan pemisahan tugas (**SoD** = *Segregation of Duties*), pelaksana proyek (**Project Staff**) tidak boleh menerbitkan faktur penjualan (*Sales Invoice*) atau mencatat piutang (**AR**). Tombol **Issue Invoice** hanya tersedia bagi **Accountant** (atau **Owner / Co-Admin** yang memiliki izin membuat faktur).
- **Q:** Kenapa saya tidak bisa menyetujui **Request Billing** atau **Timesheet** yang saya ajukan sendiri?
  - **A:** JapraERP memblokir persetujuan diri sendiri (*self-approval*). Pada kartu *milestone* tombol **Approve Billing** akan nonaktif, dan di *timesheet* tampil status **Self-Approval Blocked**. Persetujuan harus diberikan oleh **Branch Manager** atau **Owner / Co-Admin** yang bukan pengaju.
- **Q:** Kenapa tombol **Request Billing** tidak muncul pada *milestone*?
  - **A:** Anda wajib mengunggah bukti serah-terima (**Upload Deliverable**) terlebih dahulu sebelum tombol **Request Billing** diaktifkan oleh sistem.
- **Q:** Kenapa menu **Projects & Timesheets** tidak ada di sidebar saya?
  - **A:** Modul ini adalah *add-on* yang tidak tersedia di paket **Basic** dan hanya muncul jika diaktifkan di cabang Anda. Hubungi **Owner / Co-Admin** untuk aktivasi modul.
- **Q:** Kenapa saya tidak bisa membuka menu Sales, Purchasing, Finance, atau HR & Payroll?
  - **A:** Izin default **Project Staff** dibatasi khusus untuk pengelolaan proyek dan *timesheet*, sehingga modul komersial, keuangan, dan SDM tidak ditampilkan demi pemisahan tugas.

## 7. Tips & kesalahan umum

- Periksa dengan cermat status **Billable** vs **Non-Billable** di setiap baris *timesheet* sebelum menekan **Submit Timesheet**, karena hal ini memengaruhi perhitungan nilai jam kerja *billable* proyek.
- Tulis **Mandatory Activity Notes** secara jelas dan spesifik (menyebutkan output pekerjaan) agar **Branch Manager** tidak meminta revisi atau menolak *timesheet*.
- Segera unggah bukti *deliverable* (misalnya BAST yang ditandatangani klien) setelah termin rampung agar proses **Request Billing** dan penagihan oleh **Accountant** tidak tertunda.
- Jangan lupa menekan **Save Draft** sebelum berpindah halaman agar entri *timesheet* yang sedang diisi tidak terbuang.

---
← Kembali ke [Daftar Isi](README.md) · Lihat juga [Alur Lintas Role](alur-lintas-role.md)
