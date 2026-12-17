# Panduan Workflow per Role — JapraERP

Selamat datang di panduan penggunaan **JapraERP**. Panduan ini disusun untuk **calon pengguna (masa coba/trial)** dan **pengguna aktif** yang ingin memahami cara kerja tiap role, langkah menjalankan tugas harian, serta alasan kenapa tombol atau menu tertentu sengaja dikunci oleh sistem.

---

## Baru pertama kali mencoba JapraERP?

Jika Anda pemilik usaha yang baru membuat workspace, mulai dari sini terlebih dahulu:
- **[00 — Mulai di Sini (Setup Awal, Undangan Tim & Cara Login)](00-mulai-di-sini.md)**

---

## Saya role apa?

Pilih panduan sesuai peran Anda di perusahaan:

| Role di Aplikasi | Cocok Untuk | Aplikasi | Panduan |
| --- | --- | --- | --- |
| **Tenant Admin (Owner)** | Pemilik perusahaan & pengelola utama workspace | `web-erp` | [01 — Owner / Tenant Admin](01-owner-tenant-admin.md) |
| **Co-Admin** | Mitra / admin kedua yang berbagi kendali penuh dengan Owner | `web-erp` | [02 — Co-Admin](02-co-admin.md) |
| **Branch Manager** | Kepala cabang, pemberi persetujuan Level 1, & pengawas POS | `web-erp` | [03 — Branch Manager](03-branch-manager.md) |
| **Branch Accountant** | Staf akuntansi, faktur penjualan, penerimaan/DP piutang (AR), verifikasi 3-way match, AP payment/kredit `1125`, & bank | `web-erp` | [04 — Branch Accountant](04-accountant.md) |
| **Purchasing Staff** | Staf pengadaan barang (PR, RFQ, PO, Debit Note), draf tagihan, & pengelola data supplier | `web-erp` | [05 — Purchasing Staff](05-purchasing.md) |
| **Warehouse Staff** | Staf gudang, penerima barang (GRN), stok opname, & surat jalan | `web-erp` | [06 — Warehouse Staff](06-warehouse-staff.md) |
| **HR & Payroll** | Staf SDM, jadwal shift, absensi, cuti, & penyusun draf gaji | `web-erp` | [07 — HR & Payroll](07-hr-payroll.md) |
| **Sales Staff** | Tim penjualan, quotation, sales order, CRM, & marketplace | `web-erp` | [08 — Sales Staff](08-sales-staff.md) |
| **Project Staff** | Tim proyek, milestone, deliverable, & timesheet | `web-erp` | [09 — Project Staff](09-project-staff.md) |
| **POS Cashier** | Kasir toko di meja kasir (termasuk mode offline) | `web-pos` | [10 — Kasir POS](10-kasir-pos.md) |

> [!TIP] Tidak tahu role Anda?
> Cek lencana role di bagian bawah sidebar kiri `web-erp`. Jika Anda hanya bisa membuka layar kasir (`web-pos`), akun Anda berperan sebagai **POS Cashier**.

---

## Ringkasan Akses Role vs Modul (Bawaan / Default)

Tabel ini menunjukkan gambaran singkat modul yang bisa diakses tiap role secara **default** (Owner dapat menyesuaikan izin role di **Workspace → Roles & Permissions**):

| Modul | Owner / Co-Admin | Branch Manager | Accountant | Purchasing | Warehouse | HR & Payroll | Sales | Project | Kasir POS |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Approvals** | Final / L2 | Cabang / L1 | *My Submissions* | *My Submissions* | *My Submissions* | *My Submissions* | *My Submissions* | *My Submissions* | — |
| **Dashboard** | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — |
| **Sales (Quotation, SO, Credit Note)** | Lihat | ✓ | Lihat + Invoice + Receipt/AR | — | — | — | ✓ (tanpa Invoice/Receipt) | — | — |
| **Purchasing (PR, RFQ, PO, Bill, Debit Note, AP Payment)** | Lihat | ✓ (+ GRN) | Verifikasi, Post DN & Bayar AP | ✓ (tanpa GRN/Bayar) | GRN & Retur DN | — | — | — | — |
| **Inventory** | Lihat | ✓ | Lihat + Rekonsiliasi & Valuasi | Lihat stok + Replenishment | ✓ | — | Lihat stok & Valuasi | — | — |
| **Finance** | Lihat | Lihat | ✓ | — | — | — | — | — | — |
| **HR & Payroll** | Lihat + Final & Cairkan | Staf, Shift, Cuti | Verifikasi Payroll | — | — | ✓ (Draft Payroll) | — | — | — |
| **Point of Sale** | Laporan + Quarantine | Supervisor & PIN Void | Laporan + Quarantine | — | — | — | — | — | ✓ (`web-pos`) |
| **Add-on: Manufacturing** | Lihat | ✓ | Lihat | Lihat | Lihat | — | — | — | — |
| **Add-on: Projects & Timesheets** | Lihat | ✓ | Lihat | — | — | Lihat | — | ✓ | — |
| **Add-on: CRM & Loyalty** | Lihat | ✓ | — | — | — | — | ✓ | — | Lihat |
| **Add-on: Asset & Maintenance** | Lihat | ✓ | Verifikasi Depresiasi | — | ✓ | — | — | — | — |
| **Add-on: Sales Channels** | Lihat | ✓ | Settlement | — | — | — | ✓ | — | — |
| **Workspace & Billing** | ✓ | — | — | — | — | — | — | — | — |

---

## Panduan Lintas Role & Bantuan Cepat

- **[Alur Lintas Role (Siapa Menyerahkan ke Siapa)](alur-lintas-role.md)** — Diagram proses Pembelian, Penjualan, Payroll, dan POS dari awal hingga selesai.
- **[FAQ: Kenapa Saya Tidak Bisa…? ](faq-kenapa-tidak-bisa.md)** — Jawaban cepat saat tombol terkunci, menu hilang, atau muncul pesan pemisahan tugas (SoD).
