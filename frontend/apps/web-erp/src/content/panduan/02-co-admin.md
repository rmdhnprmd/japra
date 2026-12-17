# Co-Admin (Wakil Admin Workspace)

## Siapa Anda

Anda adalah wakil administrator workspace (**Co-Tenant Admin**) yang ditunjuk oleh Owner atau sesama admin melalui **Workspace → Members**. Role bawaan dapat dikustom oleh Owner (untuk role cabang), dan panduan ini menjelaskan izin **DEFAULT** dari role **Co-Admin**. Secara bawaan, matriks izin Co-Admin di sistem **sama persis** dengan **Tenant Admin (Owner)**: Anda beroperasi lintas semua cabang (*All Branches (HQ)*), melihat seluruh modul operasional, memutuskan persetujuan Tier 2 & final payroll, serta mengelola unit, cabang, anggota, role, kontrol SoD, billing, dan log audit. Perbedaan utamanya ada pada perlindungan akun **Owner (Tenant Admin utama)** — Co-Admin tidak dapat mengubah email, kontak, atau role milik Owner.

---

## Cara masuk

- **Aplikasi utama:** masuk lewat **Web ERP** (`/login`, tab **Email Sign-In**) menggunakan **Work email** dan **Password** (kebijakan password admin: minimal 10 karakter dengan huruf besar, huruf kecil, angka, dan simbol).
- **Keamanan:** wajib mengaktifkan **2FA (TOTP)** pada paket berbayar (selama Trial masih dapat ditunda sementara saat login). Anda juga memiliki **Online PIN** pribadi (6–8 digit) yang diatur di `/profile/security` untuk mengotorisasi aksi sensitif.
- **Aplikasi kasir:** untuk memasangkan perangkat kasir baru atau menangani supervisi/shift darurat di outlet, Anda dapat masuk ke **Web POS** (`/login`, tab **Email Manajer / Admin**).

---

## Menu yang Anda lihat

Tampilan menu sidebar **Co-Admin** identik dengan **Tenant Admin (Owner)**: terdiri dari kelompok **OPERATIONS**, **ADD-ON MODULES** (muncul jika diaktifkan pada cabang dan diizinkan oleh paket), dan **WORKSPACE**, lengkap dengan pemilih cakupan cabang (*Workspace Scope*) di atas serta **Settings** (`/profile/security`) dan **Sign Out** di kiri bawah. Pada profil `STRICT` di luar masa Trial, menu **OPERATIONS** dan **ADD-ON MODULES** menampilkan lencana **View Only** untuk menjaga pemisahan tugas (**SoD** — *Segregation of Duties*).

| Kelompok | Menu | Sub-menu | Untuk apa |
| :--- | :--- | :--- | :--- |
| **OPERATIONS** | **Approvals** | `Needs my decision`, `Payroll final`, `History` | Meninjau dan memutuskan eskalasi cabang Tier 2, persetujuan final payroll (termasuk *Owner Payroll*), serta riwayat persetujuan (`/approvals`). |
| **OPERATIONS** | **Dashboard** | — | Memantau ringkasan performa seluruh cabang, target penjualan bulanan (**Set Monthly Sales Target**), kas & bank, piutang (**AR**) vs utang (**AP**), peringatan SoD, dan kustomisasi widget (**Customize**) (`/dashboard`). |
| **OPERATIONS** | **Sales** | `Quotations`, `Sales Orders`, `Invoices`, `Receipts`, `Credit Notes`, `Customers` | Memantau penawaran, **SO** (*Sales Order*), faktur penjualan, bukti terima/DP (**Receipts**), nota kredit, dan saldo kredit pelanggan. |
| **OPERATIONS** | **Purchasing** | `Requisitions`, `RFQs & Quotes`, `Purchase Orders`, `Goods Received`, `Supplier Bills`, `AP Payments`, `Debit Notes`, `Suppliers` | Memantau **PR**, **RFQ**, **PO** (*Purchase Order*), **GRN** (khusus unit berinventori), tagihan pemasok, pembayaran AP/DP (`AP Payments`), **Debit Note**, dan saldo kredit pemasok **`1125`**. |
| **OPERATIONS** | **Inventory** *(hanya unit berinventori)* | `Products`, `Stock Movements`, `Stock Opname`, `Stock Adjustments`, `Replenishment`, `Valuation & Aging`, `Branch Transfer`, `Batch, Expiry & Bins` | Memantau katalog produk, pergerakan stok, **Stock Opname**, **Stock Adjustments**, **Replenishment**, **Valuation & Aging** (rekonsiliasi GL `1130` & aging), transfer cabang (tersembunyi saat Trial atau bila syarat tidak terpenuhi), dan manajemen batch/kedaluwarsa. |
| **OPERATIONS** | **Finance** | `Accounts Payable`, `Cash & Bank`, `Journal Entries`, `Chart of Accounts`, `Accounting Periods`, `Financial Reports`, `Multi-Currency & Consolidation` | Memantau utang usaha, kas & bank, jurnal, COA, periode akuntansi, laporan keuangan (termasuk **Cash Flow** & ekspor CSV/PDF), dan multi-mata uang. |
| **OPERATIONS** | **HR & Payroll** | `Staff & Compensation`, `Attendance`, `Work Shifts`, `Leave Requests`, `Payroll Runs` | Memantau staf, absensi, shift, cuti, dan menjalankan pencairan (`Disburse`) payroll yang sudah disetujui. |
| **ADD-ON MODULES** *(sesuai cabang & paket)* | **Point of Sale**, **Manufacturing**, **Projects & Timesheets**, **CRM & Loyalty**, **Asset & Maintenance**, **Sales Channels** | Sesuai modul masing-masing | Memantau **Z-Report** (laporan tutup shift kasir) & batch karantina POS, produksi, proyek/timesheet, CRM, aset tetap, dan saluran penjualan. |
| **WORKSPACE** | **Units & Branches** | — | Mengelola unit bisnis, cabang, dan branding perusahaan (`/workspace/units`). |
| **WORKSPACE** | **Members** | `Team Members`, `Deputy Approver` | Mengundang anggota cabang/Co-Admin lain, mengatur role staf, memindahkan cabang, menonaktifkan staf, dan menunjuk delegasi sementara (`/workspace/members`). |
| **WORKSPACE** | **Roles & Permissions** | — | Melihat role bawaan dan mengelola *Custom Role* cabang (`/workspace/roles`). |
| **WORKSPACE** | **Controls & SoD** | — | Mengatur *Auditor Email*, aturan batas nominal & SLA persetujuan, dan profil SoD (`/workspace/controls`). |
| **WORKSPACE** | **Billing** | — | Memantau status langganan, kuota cabang/unit/POS, dan pemulihan akun (`/workspace/billing`). |
| **WORKSPACE** | **Activity Log** | — | Meninjau log audit permanen dan ekspor CSV pada paket yang mendukung (`/workspace/activity-log`). |

> **Mode Darurat (`Hard Suspended`):** jika workspace berstatus **Hard Suspended**, Anda tetap dapat login dan melihat menu **RECOVERY ROUTES** (`Billing & Restore`, `Units & Branches`, `POS Backup & Quarantine`, `Account Security`) untuk membantu memulihkan akses organisasi.

---

## Alur kerja utama

### Mengawal persetujuan Tier 2 & Owner Payroll
1. Buka **Approvals** (`/approvals`), lalu periksa tab **Needs my decision** dan **Payroll final**.
2. Jika Owner mengajukan atau tercantum dalam sub-batch **Owner Payroll**, kebijakan Multi-Admin mewajibkan Anda (sebagai Co-Admin) untuk menjadi penyetuju independen agar tidak terjadi *self-approval* oleh Owner.
3. Buka detail item, periksa nominal, rincian transaksi, dan batas **SLA** (*Service Level Agreement*).
4. Isi **Decision Notes** (wajib jika menolak atau meminta revisi), masukkan **Online PIN** pribadi Anda bila diminta (mis. pada *Period Reopen*), lalu klik **Approve**, **Request Changes**, atau **Reject**.
   - Untuk eskalasi **AR Verification** (`AR_VERIFICATION`), tinjau sisa tagihan terbuka dan Credit Note; aktifkan konfirmasi **Allow Overpayment** bila nominal transfer melebihi sisa AR (surplus masuk `2115`).
   - Untuk **Customer Refund** (`CUSTOMER_REFUND`), item dikecualikan dari *Bulk Approve* (wajib review satuan) dan Deputy hanya bisa memutuskan jika diberi izin **Bank Settlement**.

### Mengelola tim cabang, mutasi, dan Deputy Approver
1. Buka **Workspace → Members** (`/workspace/members`) dan klik **Add Member** untuk menambahkan staf cabang via **Work Email** atau **Direct Staff ID** (khusus Kasir & Staf Gudang).
2. Untuk memindahkan cabang staf operasional, klik menu aksi baris (`...`) → **Move**, pastikan tidak ada shift POS terbuka, pilih **Destination Branch**, dan masukkan **Online PIN** pribadi Anda.
3. Untuk menonaktifkan staf cabang, klik **Deactivate** pada menu aksi baris (sistem memeriksa tidak ada shift POS terbuka maupun saldo *shortage claim* yang belum lunas).
4. Di tab **Deputy Approver**, Anda dapat menunjuk pejabat cabang tepercaya sebagai pengganti persetujuan sementara dengan memasukkan **Online PIN** Anda.

### Mengelola cabang, custom role, kontrol, dan audit
- **Units & Branches** (`/workspace/units`): menambah atau mengedit unit bisnis dan cabang sesuai kuota langganan (termasuk mengatur **Active Add-on Modules** per cabang) serta memperbarui profil merek perusahaan.
- **Roles & Permissions** (`/workspace/roles`): membuat *Custom Role* dari role cabang bawaan (paket Trial, Business, Enterprise) dan menyesuaikan izinnya tanpa merusak 9 Task Marker SoD.
- **Controls & SoD** (`/workspace/controls`): memperketat limit persetujuan langsung, atau melonggarkan limit/SLA dengan syarat **2FA** pribadi aktif, **Auditor Email** workspace `VERIFIED`, tidak sedang dalam cooling period 24 jam, dan **Online PIN** Anda.
- **Activity Log** (`/workspace/activity-log`): menelusuri jejak audit dan mengekspor CSV (pada paket Trial, Business, dan Enterprise).
- **Dashboard & Settings**: atur target bulanan cabang via **Set Monthly Sales Target**, sesuaikan widget via **Customize** (`/dashboard`), atau ubah email/telepon pribadi dan shortcut **Quick Navigation** Anda di `/profile/security`.

### Mencairkan payroll & memantau status langganan
- Buka **HR & Payroll → Payroll Runs** (`/hr/payroll`) untuk mencairkan (`Disburse`) batch penggajian yang telah disetujui final.
- Buka **Workspace → Billing** (`/workspace/billing`) secara berkala untuk memantau sisa kuota cabang/unit/POS serta memastikan status tidak jatuh ke **Grace Period** atau **Read-Only**.

---

## Serah-terima dengan role lain

- **Sebelum Anda:**
  - **Tenant Admin (Owner)** mengundang Anda sebagai Co-Admin, atau mengajukan **Owner Payroll** yang membutuhkan persetujuan independen dari Anda.
  - **Branch Manager** mengeskalasi pengajuan transaksi cabang yang melampaui *Manager Limit* atau melewati batas SLA.
  - **HR & Payroll** & **Branch Accountant** menyiapkan dan memverifikasi batch payroll sebelum masuk tahap **Payroll final**, serta **Branch Accountant** mengajukan eskalasi **AR Verification** dan **Customer Refund** ke Approval Inbox.
- **Sesudah Anda:**
  - **Purchasing Staff**, **Sales Staff**, **Warehouse Staff**, dan **Branch Accountant** menindaklanjuti dokumen operasional yang telah Anda setujui (termasuk proses **3-way match**, **AP Payments / kredit `1125`**, serta **Dispatch Return / Post Adjustment** pada **Debit Note**).
  - Seluruh keputusan dan perubahan konfigurasi yang Anda lakukan tercatat otomatis di **Activity Log** untuk tinjauan **Owner** dan auditor eksternal.

---

## Kenapa saya tidak bisa…?

- **Q:** Kenapa di halaman **Members**, saya tidak bisa mengubah email, nomor telepon, atau role milik **Owner (Tenant Admin utama)**?
  **A:** Sistem melindungi akun **Primary Tenant Admin (`TENANT_ADMIN`)** agar tidak dapat dimodifikasi oleh Co-Admin. Hanya Owner sendiri yang berwenang mengubah email dan detail kontaknya, sedangkan role Primary Tenant Admin bersifat terkunci di tabel anggota.

- **Q:** Kenapa saya tidak bisa mengubah role akun saya sendiri atau memindahkan/menonaktifkan sesama admin di **Members**?
  **A:** Untuk mencegah penguncian akses admin secara tidak sengaja, sistem menonaktifkan tombol **Edit Roles** pada baris akun Anda sendiri, serta menyembunyikan tombol **Move** dan **Deactivate** untuk akun berstatus `Tenant Admin` dan `Co-Admin` (karena admin tidak terikat cabang dan memiliki tanggung jawab lintas organisasi).

- **Q:** Kenapa saat pertama kali menjadi Co-Admin saya gagal menggeser limit persetujuan, memindahkan staf, atau menyetujui **Period Reopen**?
  **A:** Aksi-aksi tersebut memakai **Online PIN** dan status **2FA** milik akun Anda sendiri, bukan milik Owner. Buka pojok kiri bawah sidebar → **Settings** (`/profile/security`), aktifkan **2FA (TOTP)** di tab **Password & 2FA**, lalu atur **Tenant Admin Online PIN** pribadi Anda di tab **POS & Online PINs**.

- **Q:** Kenapa menu **OPERATIONS** saya bertanda **View Only** sehingga saya tidak bisa membuat PO atau Jurnal?
  **A:** Pada profil SoD **STRICT** di luar masa Trial, seluruh akun level admin (`Tenant Admin` dan `Co-Admin`) dikunci sebagai *View Only* di modul operasional agar fungsi pembuat dan penyetuju tetap terpisah. Tugas pembuatan transaksi dijalankan oleh staf cabang atau **Branch Manager**.

- **Q:** Kenapa saya tidak bisa menunjuk sesama Co-Admin atau Kasir POS murni sebagai **Deputy Approver**?
  **A:** Delegasi **Deputy Approver** hanya berlaku untuk pejabat/staf cabang operasional (seperti Branch Manager atau staf back-office cabang). Admin tingkat tenant (`Tenant Admin` / `Co-Admin`) dan kasir POS murni dikecualikan oleh sistem.

---

## Tips & kesalahan umum

- **Segera lengkapi 2FA dan Online PIN pribadi setelah login pertama:** tanpa keduanya, Anda akan tertahan saat perlu menyetujui *Period Reopen*, melonggarkan *Approval Rules*, memindahkan cabang staf, atau menunjuk Deputy.
- **Waspadai 24-Hour High-Risk Cooling Period:** mereset `Online PIN` (baik dilakukan oleh Anda maupun oleh Owner) akan memicu masa tunggu **24 jam** di tingkat workspace yang memblokir sementara seluruh aksi berisiko tinggi. Selalu gunakan tab **Change (No Cooling)** jika Anda masih ingat PIN lama.
- **Koordinasi antrean dengan Owner:** karena tab **Needs my decision** Anda dan Owner menampilkan eskalasi yang sama, pastikan pembagian area tinjauan jelas agar tidak terjadi bentrok versi (*conflict*) saat memproses pengajuan yang sama secara bersamaan.

---

← Kembali ke [Daftar Isi](README.md) · Lihat juga [Alur Lintas Role](alur-lintas-role.md)
