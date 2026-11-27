> **Bagian dari**: [PRD UI/UX – ERP/POS SaaS Multi-Cabang](./00-index-dan-changelog.md)  
> **Navigasi**: ← [22-spesifikasi-halaman-staf-sales.md](./22-spesifikasi-halaman-staf-sales.md) | [📋 Indeks Utama PRD](./00-index-dan-changelog.md) | [24-spesifikasi-halaman-staf-proyek.md](./24-spesifikasi-halaman-staf-proyek.md) →

# Bab 24 (Modul 23): Spesifikasi Halaman & Konsol Staf HR & Payroll (`app.japra.com`)

Dokumen ini menetapkan spesifikasi antarmuka administrasi karyawan, absensi, penjadwalan shift, cuti, serta penyusunan **Langkah 1 Draf Penggajian (*Payroll Draft*)** dengan isolasi privasi gaji eksekutif untuk **Staf HR & Payroll (*HR Staff*)** pada portal **`app.japra.com`**.

Rujukan silang:
- Siklus Penggajian 4 Langkah, BPJS, PPh 21, & PP 36/2021: [**`05-alur-inventory-purchasing-finance-payroll.md` §6.7**](./05-alur-inventory-purchasing-finance-payroll.md#67-finance-dan-payroll).
- Matriks SSOT SoD & Isolasi Gaji Pimpinan: [**`10-tabel-keputusan-sod.md`**](./10-tabel-keputusan-sod.md).
- Desain Visual Master: [**`new_japra.pen`**](../../assets/new_japra.pen) (kanonik `07-HR-Sidebar.html`).

---

## 1. Ruang Lingkup Peran & Batasan Privasi Gaji

Staf HR mengelola operasional SDM cabang dan menyusun draf penggajian staf reguler dalam batas satu cabang (`users.branch_id NOT NULL`, *idle timeout* 120 menit, wajib email kerja terverifikasi).

* **Akses yang Dimiliki**: `HR & Payroll` (`Staff`, `Attendance`, `Shifts`, `Leave`, `Payroll` Langkah 1) dan `Projects & Timesheets` (rekap jam kerja baca-saja pada unit Jasa/Agensi paket Business+).
* **Batasan SoD & Privasi Mutlak**:
  1. **Pembuat Draf Saja (`Step 1 Only`)**: Staf HR dilarang memverifikasi (`Step 2 Verify`), menyetujui akhir (`Step 3 Final Approval`), atau mencairkan dana gaji (`Step 4 Disburse`).
  2. **Isolasi Gaji Eksekutif & Diri Sendiri (*Auto-Split*)**: Sistem menyembunyikan total baris gaji milik **Staf HR sendiri**, **Akuntan**, **Manajer Cabang**, **Deputy**, dan **Tenant Admin**. Baris gaji pimpinan dipisahkan otomatis ke sub-batch `EXECUTIVE_OFFICER` dan `OWNER_PAYROLL` yang hanya terlihat oleh Tenant Admin / Co-Admin (`SecurityErrorCode: PAYROLL_SELF_ACTION_BLOCKED`).
  3. **Batas Administrasi Akun**: Staf HR mengelola data kepegawaian (NIK, NPWP terenkripsi, rekening bank, kontrak), namun pembuatan akun login/peran sistem tetap eksklusif Tenant Admin (`Workspace > Members`) dan reset kredensial lapangan tetap wewenang Manajer Cabang/TA.

---

## 2. Tata Letak Navigasi & Varian Sidebar (`07-HR-Sidebar.html`)

```text
app.japra.com (Sidebar Staf HR & Payroll — Single-Branch Scope, 280px)
├── Header Konteks: [Nama Cabang] • HR & PAYROLL • SINGLE-BRANCH SCOPE
├── OPERATIONS
│   ├── Dashboard            [Overview] (/dashboard)
│   └── HR & Payroll         [Staff, Attendance, Shifts, Leave, Payroll (Step 1 Draft)]
└── ADD-ON MODULES (Kondisional Unit & Paket)
    └── Projects             [Timesheets Summary (View Jam Kerja)] (Unit Jasa/Agensi, Business+)
```

### Matriks Varian Sidebar (10 Varian pada Gate 3 — `new_japra.pen`)
1. **`Variant 1: TRIAL`**: Menampilkan `Dashboard`, `HR & Payroll` lengkap, serta pratinjau `Timesheets Summary` untuk evaluasi 14 hari.
2. **`Variant 2: BASIC TIER`**: Menampilkan `Dashboard` dan `HR & Payroll` lengkap; `Projects & Timesheets` disembunyikan bersih.
3. **`Variant 3: BUSINESS TIER`**: Menampilkan `Dashboard` dan `HR & Payroll` lengkap pada unit Dagang sesuai kuota cabang.
4. **`Variant 4: ENTERPRISE TIER`**: Tata letak SDM skala korporat dengan rekap absensi dan batch payroll reguler multi-shift.
5. **`Variant 5: SUSPENDED`**: Kartu oranye suspensi; tombol tambah karyawan, simpan absensi, dan buat draf payroll dikunci (`SUBSCRIPTION_READ_ONLY_BRANCH`).
6. **`Variant 6: SERVICES UNIT`**: Menambahkan sub-item `Projects > Timesheets Summary (View Jam Kerja)` untuk menarik jam kerja proyek ke draf gaji.
7. **`Variant 7: MANUFACTURING PLANT`**: Menyesuaikan jadwal shift pabrik dan rekap lembur operator produksi pada unit Manufaktur.
8. **`Variant 8: RAIL (64px)`**: Mode rel ikon vertikal `64px`.
9. **`Variant 9: FLYOUT (240px)`**: Panel submenu melayang `240px` saat kursor menyentuh ikon pada mode rail.
10. **`Variant 10: MOBILE DRAWER (320px)`**: Laci navigasi responsif `320px` dengan menu profil pribadi (`Profile > Security`).

---

## 3. Spesifikasi Layar Operasional

### 3.1 Dashboard HR & Penggajian (`/dashboard`)
1. **Kalender Siklus Payroll**: Hitung mundur tanggal *cut-off* absensi dan jatuh tempo penyusunan draf gaji bulanan cabang.
2. **Anomali Absensi & Pengajuan Cuti**: Daftar keterlambatan/ketidakhadiran belum terkonfirmasi dan tiket cuti berstatus `Pending`.
3. **Klaim Selisih Kasir Aktif (`OPEN` / `PARTIALLY_SETTLED`)**: Ringkasan saldo klaim karyawan cabang yang siap dipotong otomatis pada siklus payroll berikutnya.
4. **Antrean Saya (`My Submissions`)**: Status batch payroll reguler yang sedang di tahap `VERIFIED` (Akuntan), `APPROVED_FOR_DISBURSEMENT` (TA), `DISBURSED`, atau `PARTIALLY_FAILED_DISBURSEMENT`.

### 3.2 Data Karyawan, Absensi, Shift, & Cuti (`/hr/staff`, `/hr/attendance`, `/hr/shifts`, `/hr/leave`)
* **Staff Directory (`/hr/staff`)**: Profil kepegawaian, status PTKP, NIK/NPWP (terhubung ke `tax_compliance_vault` untuk kepatuhan UU PDP/UU KUP), gaji pokok staf reguler (gaji pejabat disembunyikan), dan rekening bank penerima gaji (divalidasi sebelum XenPayouts).
* **Attendance & Shifts (`/hr/attendance`, `/hr/shifts`)**: Pencatatan absensi harian (impor mesin absensi CSV atau input manual), perhitungan jam lembur, dan penjadwalan shift mingguan cabang.
* **Leave Management (`/hr/leave`)**: Rekap kuota cuti tahunan dan administrasi izin sakit/cuti setelah persetujuan operasional atasan langsung.

### 3.3 Penyusunan Draf Penggajian — Langkah 1 (`/hr/payroll`)
Antarmuka wizard 3 langkah untuk membuat batch `REGULAR_STAFF` (`payroll_batches`):
1. **Pilih Periode (`period_year_month`)**: Menarik otomatis daftar staf reguler aktif cabang (mengecualikan akun HR sendiri dan jajaran pimpinan), rekap hari kerja, dan lembur.
2. **Input Komponen Gaji, Pajak, BPJS, & Klaim Kasir**:
   * **Penghasilan**: Gaji pokok, tunjangan tetap/tidak tetap, lembur, dan opsional `Tunjangan PPh 21 (Gross-Up)`.
   * **Potongan Karyawan**: Input manual `PPh 21 Karyawan`, `BPJS Kesehatan (1%)`, `JHT (2%)`, `JP (1%)`.
   * **Iuran Perusahaan (*Employer Contribution*)**: Input terpisah untuk `BPJS Kesehatan (4%)`, `JKK`, `JKM`, `JHT (3,7%)`, dan `JP (2%)` agar langsung membentuk beban perusahaan di jurnal tanpa memotong gaji bersih karyawan.
   * **Potongan Klaim Selisih Kasir (PP 36/2021)**: Sistem menarik saldo `employee_shortage_claims` berstatus `OPEN`/`PARTIALLY_SETTLED` dan **membatasi otomatis total potongan non-wajib $\le 50\%$ upah bruto bulanan**. Sisa klaim ditampilkan sebagai *Auto Carry-Forward* bulan berikutnya.
3. **Kirim untuk Verifikasi (`Submit to Accountant`)**:
   * Mengirim batch `DRAFT` ke Akuntan Cabang (Langkah 2 `Verify`).
   * Jika Staf HR juga merangkap Akuntan (`HR + Akuntan`), sistem otomatis melewatkan Langkah 2 dan mengeskalasikan batch langsung ke Tenant Admin (`SOD_NO_INDEPENDENT_CHECKER`).
   * Menyediakan aksi pengajuan **`Request Write-Off`** atas klaim piutang kasir macet (`WRITTEN_OFF`) ke antrean `Approvals > Needs my decision` Tenant Admin.
   * Setelah batch berstatus `DISBURSED`, Staf HR dapat mendistribusikan **Slip Gaji PDF** staf reguler melalui email/portal (bebas dari slip gaji eksekutif).

---

## 4. Matriks SoD & Kontrak Endpoint

| Kode Error / Endpoint | Skenario & Perilaku Sistem |
|---|---|
| `PAYROLL_SELF_ACTION_BLOCKED` (`403`) | Percobaan membaca, menyunting, atau memproses baris gaji akun HR sendiri, Akuntan, Manajer Cabang, Deputy, atau Tenant Admin. |
| `SOD_SELF_APPROVAL` (`403`) | Pembuat draf payroll mencoba mengeksekusi verifikasi Langkah 2 atau pencairan Langkah 4. |
| `SOD_NO_INDEPENDENT_CHECKER` (`ESCALATE`) | Cabang tanpa Akuntan independen (atau HR merangkap Akuntan) otomatis mengeskalasikan draf langsung ke Tenant Admin. |
| `PERIOD_LOCKED` (`403`) | Pembuatan draf payroll pada periode buku yang sudah dikunci ditolak server. |
| Endpoint Inti | `GET/POST/PATCH /api/hr/staff`, `GET/POST /api/hr/attendance`, `GET/POST /api/hr/shifts`, `GET/POST /api/hr/leave`, `POST /api/payroll/batches` (Step 1), `POST /api/payroll/batches/{id}/submit`, `POST /api/finance/shortage-claims/{id}/request-write-off`. |

