# Mulai di Sini — Panduan Awal Owner

Panduan ini membantu Anda menyiapkan workspace JapraERP dari nol: mulai dari mendaftar Trial, mengisi wizard onboarding, mengatur cabang dan tim, hingga mengamankan akun dan memahami cara login tiap peran.

---

## 1. Daftar Trial & Onboarding (14 Hari)

### Langkah pendaftaran (`/signup`)
1. Buka halaman `/signup`.
2. Isi **Full name**, **Work email**, **WhatsApp or phone** (`+62`), dan **Password**.
   - Berlaku aturan **1 Email = 1 Tenant**: satu alamat email hanya bisa terdaftar untuk satu workspace JapraERP.
   - Password Owner wajib minimal **10 karakter** dan memuat huruf besar, huruf kecil, angka, dan simbol.
3. Centang persetujuan pemrosesan data (UU PDP), lalu klik **Start 14-Day Free Trial**.
4. Sistem otomatis membuat workspace Trial (14 hari, tanpa kartu kredit) dan mengarahkan Anda ke wizard `/onboarding`.

### Langkah wizard onboarding (`/onboarding`)
Wizard terdiri dari **7 langkah** (atau **6 langkah** jika UMKM memilih mode cepat). Jika Anda keluar di tengah jalan, login berikutnya otomatis melanjutkan dari langkah terakhir yang tersimpan.

1. **Step 1 — Company profile & security PIN**
   - Pilih tipe badan usaha yang menentukan profil **SoD** (*Segregation of Duties* — pemisahan tugas untuk mencegah kecurangan):
     - **UMKM (Sole Proprietor)**: default `LIGHT` SoD. Tersedia centang **I approve branch transactions myself (1-Approver Fast Setup)** yang menyetel limit default Rp 10 juta / hard cap Rp 50 juta dan melewati Step 5.
     - **CV (CV Partnership)**: default `STRICT` SoD.
     - **PT (PT Corporation)**: terkunci permanen pada `STRICT` SoD.
   - Isi **Legal company name**, **Brand name**, dan **Workspace slug** (`japra.com/<slug>` — dipakai staf untuk login tanpa email).
   - Pilih **Default timezone** (`WIB`, `WITA`, atau `WIT`) dan buat **Admin Online PIN** (6–8 digit angka untuk otorisasi aksi sensitif).
   - Opsional: isi **Tax ID (NPWP)** dan **Auditor email** (harus berbeda dari email Owner).
   - Klik **Save & Continue**.

2. **Step 2 — First business unit**
   - Isi **Business unit name** dan pilih salah satu model operasi: **Retail & Trading**, **Professional Services**, **Manufacturing**, atau **Agency & Projects** (keempatnya terbuka selama masa Trial).
   - Klik **Save & Continue**.

3. **Step 3 — First branch & timezone**
   - Isi **Branch name**, **Branch code** (mis. `BR-001`), dan **Branch timezone**; opsional isi **Street address** dan **Phone number**.
   - Centang **Load trial sample data** bila ingin produk, pelanggan, transaksi **POS** (*Point of Sale*), dan jurnal contoh otomatis terisi. Anda bisa menghapus semua data contoh dalam satu klik lewat tombol **Clear Trial Sample Data** di `/dashboard` selama Trial.
   - Klik **Save & Continue**.

4. **Step 4 — Modules & branch roles**
   - Tinjau daftar **Core modules** yang aktif otomatis dan **Active branch roles**.
   - Klik kartu pada bagian **Add-on modules** untuk mengaktifkan atau menonaktifkan modul tambahan (seperti **Cashier POS**, **Customer CRM**, **Sales Channels**, **Asset Maintenance**, **BOM & Work Orders**, atau **Projects & Timesheets** sesuai tipe unit bisnis).
   - Klik **Save & Continue**.

5. **Step 5 — Approval limits & SLAs** *(dilewati otomatis bila Anda mencentang 1-Approver Fast Setup)*
   - Pilih preset batas persetujuan (**Conservative**: Rp 5 juta / Rp 25 juta, **Moderate**: Rp 10 juta / Rp 50 juta [direkomendasikan], **Flexible**: Rp 25 juta / Rp 125 juta, atau **Decide Later**: mulai dengan Rp 10 juta / Rp 50 juta).
   - Rumus baku: **Hard Cap = 5 × Manager Limit**. Transaksi di atas *Hard Cap* membutuhkan 2FA + Online PIN.
   - Atur **Branch Manager SLA** dan **Admin Escalation SLA** (1–5 hari kerja) untuk 5 jenis transaksi: *Purchase Orders*, *Supplier Bills*, *B2B Credit Sales*, *POS Voids*, dan *Stock Adjustments*.
   - Klik **Save & Continue**.

6. **Step 6 — Invite your first team member**
   - Undang satu anggota pertama sekarang (pilih metode **Work Email** atau **Staff ID + 6-Digit PIN** khusus Kasir/Staf Gudang), lalu klik **Send Invite & Continue**.
   - Jika masih mencoba sendiri, klik **Skip & Invite Later**.

7. **Step 7 — Review & launch workspace**
   - Periksa ringkasan pengaturan, lalu klik **Launch Workspace** untuk membuka `/dashboard`.

> [!NOTE] Perlu konfirmasi: Di Step 6 dan Step 7 terdapat keterangan ajakan mencoba "Sandbox Role Preview" dari top bar, namun pada komponen top bar/dashboard yang tersedia saat ini belum terlihat pengalih pratinjau role tersebut; yang tersedia untuk uji kasir selama Trial adalah tombol **Provision SANDBOX-POS-01** di `/pos?tab=devices`.

---

## 2. Mengatur Units & Branches (`/workspace/units`)

Buka **Workspace → Units & Branches** (`/workspace/units`) untuk mengelola struktur organisasi dan identitas merek:

- **Company Profile & Main Logo**: ubah **Company Display Name** dan unggah logo (PNG, JPG, atau WEBP, maks. 2 MB) untuk dokumen dan struk POS, lalu klik **Save Changes**. Untuk mengoreksi nama badan hukum, klik **Edit Legal Name** (memerlukan **Online PIN**).
- **Add Business Unit**: isi **Business Unit Name** dan pilih **Business Unit Type** (`Retail`, `Services`, `Manufacturing`, atau `Agency`), lalu klik **Save Business Unit**. Pada paket `Basic`, hanya tipe `Retail` dan `Services` yang tersedia.
- **Add New Branch**: pilih **Business Unit**, isi **Branch Code** (unik), **Branch Name**, **Timezone**, **Tax Scheme** (`PPN` atau skema pajak cabang), opsional alamat dan telepon, serta centang **Active Add-on Modules** yang diinginkan untuk cabang tersebut (sesuai batas paket), lalu klik **Save Branch**.
- **Edit / Arsip Cabang**: klik **Edit** pada baris cabang untuk memperbarui identitas, alamat pengiriman dokumen **PO** (*Purchase Order* — Pesanan Pembelian) dan **SO** (*Sales Order* — Pesanan Penjualan), zona waktu, pajak, maupun menyalakan/mematikan **Active Add-on Modules** cabang (**Edit Branch Details**). Klik **Archive** untuk menonaktifkan cabang (diblokir jika cabang masih menjadi satu-satunya cabang aktif atau masih ada shift POS berstatus `OPEN`).

Kuota unit bisnis dan cabang mengikuti paket langganan:

| Paket | Maks. Business Unit | Maks. Cabang Aktif | Maks. Perangkat POS / Cabang |
| :--- | :--- | :--- | :--- |
| **Trial** | 1 | 1 | 2 (+ `SANDBOX-POS-01`) |
| **Basic** | 2 | 4 | 2 |
| **Business** | 3 | 9 | 5 |
| **Enterprise / Custom** | Sesuai kontrak (tanpa batas baku) | Sesuai kontrak (tanpa batas baku) | Sesuai kontrak |

---

## 3. Mengundang Anggota Tim (`/workspace/members`)

Buka **Workspace → Members** (`/workspace/members`), lalu klik **Add Member** untuk membuka formulir 5 langkah (**Register Member (5 Steps)**):

1. **Identitas & Penempatan Cabang**: isi **1. Full Name**, pilih **1. Branch Assignment (1 Account = 1 Branch)**, dan opsional **1. Phone / WhatsApp**.
   - Aturan **1 Account = 1 Branch**: semua peran operasional cabang wajib terikat ke tepat satu cabang aktif. Hanya **Co-Admin** yang beroperasi lintas cabang (*All Branches (HQ)*).
2. **Pilih Role**: pada **2. Select Roles (Built-in / Custom)**, pilih satu atau beberapa peran. Centang **Grant Export Permission** bila anggota boleh mengekspor laporan CSV/PDF cabang.
3. **Cek Konflik SoD**: sistem otomatis memeriksa kombinasi role. Jika kombinasi melanggar profil SoD workspace (mis. menggabungkan `Branch Manager` dan `POS Cashier` pada profil `STRICT`), tombol simpan akan diblokir.
4. **Pilih Metode Kredensial (`4. Credential Method`)**:
   - **Work Email**: wajib bagi **Co-Admin**, **Branch Manager**, **Branch Accountant**, **Purchasing Staff**, **HR & Payroll**, **Sales Staff**, **Project Staff**, serta akun yang menerima notifikasi persetujuan. Berlaku **1 Email = 1 Tenant**. Password awal minimal 8 karakter alfanumerik (khusus **Co-Admin**: minimal 10 karakter dengan huruf besar, huruf kecil, angka, dan simbol).
   - **Direct Staff ID (Cashier & Warehouse Staff Only)**: tersedia **hanya** untuk **POS Cashier** dan **Warehouse Staff** agar tidak perlu email pribadi/kerja. Isi **Staff ID** (unik per workspace, mis. `KSR-01`), **Initial Password** (min. 8 karakter alfanumerik), dan **6-Digit POS PIN** (bila role membutuhkan PIN kasir).
5. **Simpan**: klik **5. Save & Invite Member**. Untuk akun *Staff ID*, sistem menampilkan slip kredensial sementara agar Anda bisa memberikannya kepada staf terkait.

### Menunjuk Deputy Approver (Delegasi Sementara)
Di halaman yang sama, buka tab **Deputy Approver** untuk mendelegasikan wewenang persetujuan sementara kepada staf cabang tepercaya (selain sesama admin dan selain kasir POS murni) dengan memasukkan rentang waktu delegasi, opsi izin khusus (*Payroll Final* / *Bank Settlement*), dan **Online PIN** Anda.

---

## 4. Menetapkan & Menyesuaikan Role (`/workspace/roles`)

- Sepuluh role bawaan (2 admin workspace + 8 role cabang) bersifat **Built-in (Immutable)** — tidak dapat diubah langsung agar pemisahan tugas (SoD) tetap aman.
- Untuk menyesuaikan izin, buka **Workspace → Roles & Permissions** (`/workspace/roles`) lalu klik **Duplicate to Custom Role**. Pilih role cabang sumber, beri nama baru, dan atur centang izinnya sambil tetap mempertahankan seluruh **9 Task Markers** SoD (`Create`, `Receive`, `Verify`, `Approve`, `Pay`, `Reconcile`, `View`, `Configure`, `Export`).
- Fitur membuat *Custom Role* aktif di paket **Trial**, **Business**, dan **Enterprise / Custom** (terkunci di paket **Basic**).
- Untuk mengganti role anggota, kembali ke **Workspace → Members**, buka menu aksi baris (`...`) pada anggota terkait, lalu klik **Edit Roles**.

---

## 5. Mengatur Controls, SoD & Batas Persetujuan (`/workspace/controls`)

Buka **Workspace → Controls & SoD** (`/workspace/controls`):

- **Secondary Oversight / Auditor Email**: daftarkan email auditor eksternal yang berbeda dari email admin, lalu masukkan kode verifikasi hingga status menjadi `VERIFIED`. Alamat ini menerima peringatan prioritas tinggi untuk perubahan sensitif. Mengganti email auditor yang sudah terverifikasi memberlakukan masa tunggu keamanan **72 jam** (*72-Hour Delay*).
- **SoD Profile & Single-Owner Override**:
  - Entitas **PT** terkunci pada profil **STRICT**.
  - Entitas **CV** dapat diturunkan ke **LIGHT** hanya dengan 2FA aktif, `Auditor Email` terverifikasi, `Online PIN`, dan alasan tertulis.
  - Pada profil **LIGHT**, Anda dapat mengaktifkan **Single-Owner Override** agar Owner bisa menyetujui pengajuannya sendiri hingga batas **Hard Cap** (tetap membutuhkan `Auditor Email` terverifikasi, 2FA aktif, `Online PIN`, dan catatan keputusan minimal 10 karakter).
- **Approval Rules (Manager Limit, Hard Cap & Business-Day SLA)**: ubah batas nominal **Manager Limit**, **Hard Cap**, **Branch SLA**, dan **TA SLA** pada 5 jenis transaksi:
  - **Memperketat limit** (*Tightening*): langsung berlaku **tanpa PIN** dan otomatis mengeskalasi pengajuan pending yang melewati batas baru ke Tenant Admin.
  - **Melonggarkan limit atau SLA** (*Loosening*): wajib memiliki 2FA aktif, `Auditor Email` terverifikasi, tidak dalam masa cooling PIN 24 jam, dan memasukkan **Online PIN**.

---

## 6. Mengaktifkan Modul Add-on

JapraERP menyediakan 6 modul add-on yang hanya muncul di sidebar apabila aktif di cabang dan diizinkan oleh paket langganan:

1. **Point of Sale** *(tersedia mulai paket Trial & Basic)*
2. **Manufacturing** *(Business+ / Trial)*
3. **Projects & Timesheets** *(Business+ / Trial)*
4. **CRM & Loyalty** *(Business+ / Trial)*
5. **Asset & Maintenance** *(Business+ / Trial)*
6. **Sales Channels** *(Business+ / Trial)*

Modul add-on dipilih pada **Step 4** wizard `/onboarding`, dan setelah onboarding Anda juga tetap bisa menyalakan atau mematikannya per cabang melalui bagian **Active Add-on Modules** di formulir **Add New Branch** maupun modal **Edit Branch Details** (`/workspace/units`) sesuai batas paket langganan. Cabang baru otomatis mendapatkan preset add-on bawaan dari tipe unit bisnisnya hingga Anda ubah manual.

---

## 7. Login & Keamanan Akun (`/profile/security`)

Klik kartu profil Anda di pojok kiri bawah sidebar, lalu pilih **Settings** (`/profile/security`). Halaman ini memiliki tab **Account Profile** (ubah nama tampilan, foto profil, serta **Email & Phone Number** untuk memperbarui email kerja dan nomor telepon/WhatsApp PIC dokumen), **Navigation** (atur hingga **4 shortcut Quick Navigation** yang sinkron di sidebar desktop dan bilah bawah seluler), **Password & 2FA**, **POS & Online PINs**, dan **Digital Signature** (khusus role yang memerlukan tanda tangan dokumen).

### Kustomisasi Dashboard (`/dashboard`)
Setiap pengguna ERP dapat mengklik tombol **Customize** di kanan atas `/dashboard` untuk menyembunyikan/menampilkan atau mengubah ukuran kartu widget bento serta mengatur pintasan **Quick Access** sesuai tugas hariannya. Owner dan Branch Manager juga dapat menetapkan target penjualan bulanan cabang melalui kartu target bulanan (**Set Monthly Sales Target**).

### Mengaktifkan 2FA (TOTP)
1. Buka tab **Password & 2FA**.
2. Pada kartu **Two-Factor Authentication (2FA TOTP)**, klik **Start 2FA Setup**.
3. Pindai kode QR dengan aplikasi autentikator (Google Authenticator, Authy, atau 1Password), atau salin **Manual Secret Key**.
4. Simpan **10 Recovery Codes** di tempat aman sebagai cadangan jika perangkat hilang.
5. Masukkan kode 6 digit dari aplikasi autentikator lalu klik **Verify & Enable**.

> **Penting:** Bagi **Tenant Admin** dan **Co-Admin**, 2FA wajib aktif di paket berbayar saat login dan wajib aktif untuk 7 aksi sensitif (termasuk melonggarkan *Hard Cap*, membuka periode akuntansi yang terkunci, rotasi *Auditor Email*, dan aktivasi paket berbayar). Selama masa **Trial**, Anda masih dapat menundanya sementara saat login.

### Mengelola Online PIN (Khusus Tenant Admin & Co-Admin)
Buka tab **POS & Online PINs** → kartu **Tenant Admin Online PIN (6–8 Digits)**:
- Gunakan tab **Change (No Cooling)** jika Anda masih mengingat PIN lama — perubahan langsung aktif tanpa masa tunggu.
- Gunakan tab **Reset PIN (24h Cooling)** dengan password akun jika lupa PIN lama. Aksi ini memicu **24-Hour High-Risk Cooling Period** di level workspace (memblokir sementara aksi berisiko tinggi selama 24 jam) dan mengirim peringatan ke *Auditor Email*.

---

## 8. Cara Login untuk Tiap Jenis Pengguna (`web-erp` vs `web-pos`)

| Role | Aplikasi | Cara Login | Keterangan Tambahan |
| :--- | :--- | :--- | :--- |
| **Owner (Tenant Admin)**, **Co-Admin**, **Branch Manager**, **Accountant**, **Purchasing**, **HR & Payroll**, **Sales Staff**, **Project Staff** | **Web ERP** (`/login`) | Tab **Email Sign-In**: isi **Work email** + **Password** (+ kode 2FA TOTP bila aktif), klik **Sign In to Workspace** | Manajer & Admin juga dapat masuk ke **Web POS** (`/login`, tab **Email Manajer / Admin**) untuk memasangkan perangkat kasir (*device pairing*), otorisasi supervisi, atau buka/tutup shift darurat. |
| **Warehouse Staff** (Staf Gudang) | **Web ERP** (`/login`) | Tab **Staff ID**: isi **Workspace Code / Tenant Slug**, **Username / Staff ID**, dan **Password** (atau tab **Email Sign-In** jika didaftarkan dengan email) | Tetap masuk ke dashboard dan modul gudang Web ERP; tidak perlu akun email pribadi. |
| **POS Cashier** (Kasir POS) | **Web POS** (`/login`) | Tab **Staff ID Kasir**: isi **Slug Workspace**, **Staff ID Kasir**, pilih **PIN POS (6 digit)** atau **Kata Sandi Akun**, lalu klik **Masuk sebagai Kasir** | Dapat juga login di Web ERP tab **Staff ID** lalu otomatis dialihkan ke `/pos/register` via tiket sekali pakai. Perangkat kasir harus sudah dipasangkan oleh Manajer/Admin (atau gunakan `SANDBOX-POS-01` saat Trial). Jika internet putus pada perangkat yang sudah login, pergantian kasir tetap berjalan lewat panel **Ganti Kasir Offline** dengan PIN 6-digit lokal. |

> [!NOTE] Perlu konfirmasi: Pada halaman `/login` Web ERP (`Email Sign-In`) tampil tombol **Enterprise SSO** (`Google`, `Entra ID`, `Okta`), namun pengaturan koneksi penyedia SSO tingkat tenant belum ditemukan di menu `/workspace/*` maupun `/profile/security`.

---

## 9. Memahami Status Langganan Workspace

Status langganan memengaruhi hak akses seluruh pengguna dan langsung menampilkan kartu pengingat di sidebar:

| Status | Keterangan & Dampak Akses | Durasi / Transisi |
| :--- | :--- | :--- |
| **Trial** (`TRIAL`) | Akses uji coba penuh selama 14 hari (maks. 1 unit, 1 cabang; seluruh 4 model bisnis & 6 add-on terbuka). | Berakhir setelah 14 hari → otomatis pindah ke **Read-Only**. |
| **Active** (`ACTIVE`) | Langganan aktif normal sesuai kuota paket (`Basic`, `Business`, `Enterprise`, atau `Custom`). | Berjalan selama pembayaran lancar. |
| **Grace Period** (`GRACE_PERIOD`) | Tagihan melewati jatuh tempo. Sidebar menampilkan kartu **Payment overdue / Grace Period** dengan tombol **Pay now**. Operasional harian masih berjalan normal. | Bertahan **7 hari** sebelum otomatis turun ke **Read-Only**. |
| **Read-Only** (`SUSPENDED_READ_ONLY`) | Sidebar menampilkan kartu **Subscription suspended**. Seluruh akun hanya bisa melihat data dan mengekspor laporan; pengajuan baru dan persetujuan dikunci. Pengecualian tetap dibuka untuk aksi pembersihan antrean (*Reject* / *Request Changes*), penutupan shift POS yang masih terbuka, impor backup POS, serta akses halaman Billing dan Security. | Bertahan **30 hari** (asal Trial) atau **60 hari** (asal paket berbayar) sebelum berubah ke **Hard Suspended**. |
| **Hard Suspended** (`HARD_SUSPENDED`) | Seluruh peran cabang diblokir saat login maupun akses data. Hanya **Tenant Admin** dan **Co-Admin** yang bisa masuk ke rute pemulihan (**RECOVERY ROUTES**: **Billing & Restore**, **Units & Branches**, **POS Backup & Quarantine**, **Account Security**). Setelah pembayaran diselesaikan, seluruh cabang aktif kembali otomatis tanpa kehilangan data. | Setelah masuk status ini, penghapusan data dijadwalkan **+30 hari** (Trial) atau **+90 hari** dengan arsip *cold storage* (berbayar). |

> [!NOTE] Perlu konfirmasi: Di halaman `/workspace/billing`, bagian pembayaran otomatis **Xendit Checkout & Proration** saat ini berstatus `Coming Soon` (belum ada tombol checkout mandiri langsung di halaman tersebut).

---

← Kembali ke [Daftar Isi](README.md) · Lihat juga [Alur Lintas Role](alur-lintas-role.md)
