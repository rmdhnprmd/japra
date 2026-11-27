> **Bagian dari**: [PRD UI/UX – ERP/POS SaaS Multi-Cabang](./00-index-dan-changelog.md)  
> **Navigasi**: ← [23-spesifikasi-halaman-hr-payroll.md](./23-spesifikasi-halaman-hr-payroll.md) | [📋 Indeks Utama PRD](./00-index-dan-changelog.md)

# Bab 25 (Modul 24): Spesifikasi Halaman & Konsol Staf Manajemen Proyek (`app.japra.com`)

Dokumen ini menetapkan spesifikasi antarmuka pengelolaan proyek klien, pelacakan *milestone*, pencatatan jam kerja (*timesheets*), dan pengajuan draf penagihan proyek untuk **Staf Manajemen Proyek (*Project Management Staff*)** pada portal **`app.japra.com`**.

Rujukan silang:
- State Machine & SoD `Projects & Timesheets`: [**`05-alur-inventory-purchasing-finance-payroll.md` §6.7.1**](./05-alur-inventory-purchasing-finance-payroll.md#671-spesifikasi-alur-kerja-state-machine--sod-5-modul-add-on-standar).
- Ketersediaan Paket & DDNS: [**`02-arsitektur-informasi-dan-navigasi.md` §5.4**](./02-arsitektur-informasi-dan-navigasi.md#54-paket-langganan-kuota-dan-urutan-navigasi).
- Desain Visual Master: [**`new_japra.pen`**](../../assets/new_japra.pen) (kanonik `09-Project-Management-Sidebar.html`).

---

## 1. Ruang Lingkup Peran & Syarat Aktivasi Paket

Staf Manajemen Proyek mengeksekusi proyek klien dan mencatat jam kerja *billable* pada unit bisnis **Jasa** dan **Agensi** dalam cakupan satu cabang (`users.branch_id NOT NULL`, *idle timeout* 120 menit, wajib email kerja terverifikasi).

* **Ketersediaan Paket**: Aktif pada paket **Trial, Business, Enterprise, dan Custom**. Pada paket **Basic**, modul `Projects & Timesheets` terkunci (`Locked Module`) sehingga peran ini **dinonaktifkan otomatis** saat *downgrade* ke Basic ([PRD 06 §6.8](./06-alur-admin-controls-dan-matriks-sod.md)).
* **Batasan SoD Mutlak**:
  1. **Tanpa Akses Penerbitan Faktur & Verifikasi AR**: Staf Proyek hanya mengajukan draf termin penagihan (`MILESTONE_BILLED`). Penerbitan faktur komersial (`INVOICED`) dan verifikasi pembayaran (`Verify AR`) wajib dilakukan oleh **Akuntan Cabang** setelah persetujuan Manajer Cabang.
  2. **Tanpa Akses Persetujuan Jam Kerja Sendiri**: *Timesheet* yang dikirim oleh Staf Proyek wajib disetujui Manajer Cabang (`SOD_SELF_APPROVAL` bila mencoba menyetujui sendiri).
  3. **Tanpa Akses Modul Komersial/Finansial/Admin**: Menu `Sales`, `Purchasing`, `Inventory`, `Finance`, `HR`, `Workspace`, dan `System` disembunyikan penuh.

---

## 2. Tata Letak Navigasi & Varian Sidebar (`09-Project-Management-Sidebar.html`)

```text
app.japra.com (Sidebar Staf Manajemen Proyek — Single-Branch Scope, 280px)
├── Header Konteks: [Nama Cabang] • PROJECT STAFF • SINGLE-BRANCH SCOPE
├── OPERATIONS
│   └── Dashboard            [Overview] (/dashboard)
└── ADD-ON MODULES
    └── Projects & Timesheets
        ├── Projects         [Daftar Proyek, Milestones, Deliverables] (/projects)
        └── Timesheets       [Input Jam Billable/Non-Billable & Rekap] (/projects/timesheets)
```

### Matriks Varian Sidebar (10 Varian pada Gate 3 — `new_japra.pen`)
1. **`Variant 1: TRIAL`**: Menampilkan `Dashboard` dan `Projects & Timesheets` (`Projects`, `Timesheets`) dengan kartu kuning Trial 14 hari.
2. **`Variant 2: BASIC TIER` (*Locked Guard*)**: Modul `Projects & Timesheets` 100% disembunyikan (*HIDDEN*). Akun peran tunggal wajib dialihkan sebelum *downgrade*; akses URL langsung memicu halaman penolakan `MODULE_NOT_IN_PLAN` (atau modal `409 BRANCH_CONTEXT_CHANGED` bila peran dicabut saat sesi aktif).
3. **`Variant 3: BUSINESS TIER`**: Membuka `Dashboard` dan `Projects & Timesheets` penuh untuk unit Jasa/Agensi.
4. **`Variant 4: ENTERPRISE / CUSTOM`**: Portofolio manajemen proyek dan *deliverables* klien untuk skala kontrak korporat.
5. **`Variant 5: SUSPENDED`**: Kartu oranye suspensi; tombol tambah proyek, input timesheet, dan ajukan billing dikunci (`SUBSCRIPTION_READ_ONLY_BRANCH`).
6. **`Variant 6: SERVICES UNIT`**: Menekankan pencatatan jam layanan profesional dan penagihan termin jasa.
7. **`Variant 7: CREATIVE AGENCY`**: Menyesuaikan alur *deliverables*, revisi milestone klien, dan penagihan proyek agensi.
8. **`Variant 8: RAIL (64px)`**: Mode rel ikon vertikal `64px`.
9. **`Variant 9: FLYOUT (240px)`**: Panel submenu melayang `240px` saat kursor menyentuh ikon pada mode rail.
10. **`Variant 10: MOBILE DRAWER (320px)`**: Laci navigasi responsif `320px` dengan menu profil pribadi (`Profile > Security`).

---

## 3. Spesifikasi Layar Operasional

### 3.1 Dashboard Proyek (`/dashboard`)
1. **Proyek Aktif & Tenggat Milestone**: Daftar proyek berstatus `PROJECT_ACTIVE` beserta persentase progres *milestone* dan tenggat jatuh tempo terdekat ($\le 7\text{ hari}$).
2. **Ringkasan Jam Kerja Mingguan**: Total jam *billable* vs *non-billable* minggu berjalan dan status persetujuan timesheet.
3. **Antrean Saya (`My Submissions`)**: Status pengajuan *timesheet* dan draf penagihan proyek (`MILESTONE_BILLED`) yang menunggu persetujuan Manajer Cabang atau penerbitan invoice oleh Akuntan.

### 3.2 Manajemen Proyek & Milestone (`/projects`)
* **Daftar & Detail Proyek**: Menampilkan klien, nomor kontrak/SO referensi, anggaran jam kerja, daftar anggota tim, dan tahapan *milestone*.
* **Siklus Status Proyek**: `PROJECT_ACTIVE` → `TIMESHEET_SUBMITTED` → `MILESTONE_BILLED` → `INVOICED` → `CLOSED`.
* **Pengajuan Draf Penagihan (*Request Milestone Billing*)**: Setelah *deliverables* terunggah (PDF/dokumen bukti serah terima ke R2) dan jam *billable* terkait disetujui Manajer Cabang, Staf Proyek mengajukan draf penagihan proyek. Manajer Cabang menyetujui penagihan ($\le$ Limit; $>$ Limit naik ke Tenant Admin), lalu **Akuntan** menerbitkan `Sales Invoice` dan memverifikasi pelunasan AR.

### 3.3 Pencatatan Jam Kerja (`Projects > Timesheets` — `/projects/timesheets`)
* **Tampilan Grid Mingguan & Harian**: Input durasi per proyek/tugas, penanda `Billable` vs `Non-Billable`, dan catatan aktivitas wajib.
* **Unsaved Changes Guard**: Memperingatkan pengguna bila berpindah halaman sebelum menyimpan perubahan draf jam kerja.
* **Alur Persetujuan**: Tombol **`Submit Timesheet`** mengunci baris jam kerja untuk ditinjau Manajer Cabang. Jam kerja yang disetujui otomatis tampil baca-saja pada modul HR (`Timesheets Summary`) dan modul Akuntan (`Milestone & Timesheet Billing`).

---

## 4. Matriks SoD & Kontrak Endpoint

| Kode Error / Endpoint | Skenario & Perilaku Sistem |
|---|---|
| `MODULE_NOT_IN_PLAN` (`403`) | Upaya mengakses `/projects/*` pada paket Basic (atau saat modul dinonaktifkan pada cabang). |
| `SOD_SELF_APPROVAL` (`403`) | Pembuat timesheet/draf penagihan mencoba menyetujui jam kerja atau menerbitkan faktur proyek sendiri. |
| `PERIOD_LOCKED` (`403`) | Pengajuan jam kerja atau penagihan proyek bertanggal mundur ke periode buku terkunci ditolak mutlak. |
| `BRANCH_CONTEXT_MISMATCH` (`403`) | Upaya mengakses proyek milik cabang lain di luar `users.branch_id`. |
| Endpoint Inti | `GET/POST/PATCH /api/projects`, `POST /api/projects/{id}/milestones/{mId}/request-billing`, `GET/POST/PATCH /api/projects/timesheets`, `POST /api/projects/timesheets/{id}/submit`. |

