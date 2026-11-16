> **Bagian dari**: [PRD UI/UX – ERP/POS SaaS Multi-Cabang](./00-index-dan-changelog.md)  
> **Navigasi**: ← [09-prasyarat-gate-v1-dan-lampiran.md](./09-prasyarat-gate-v1-dan-lampiran.md) | [📋 Indeks Utama PRD](./00-index-dan-changelog.md) | [11-spesifikasi-halaman-publik-dan-company-profile.md](./11-spesifikasi-halaman-publik-dan-company-profile.md) →

# Lampiran B – Sumber Tunggal Tabel Keputusan SoD

Dokumen ini merupakan **sumber kebenaran tunggal (*Single Source of Truth*)** untuk seluruh matriks wewenang, alur pembuat-pemeriksa (*maker-checker*), penanganan kondisi ketiadaan peran (*fallback*), dan jalur eskalasi sistem. Seluruh modul operasional merujuk langsung ke tabel keputusan terpadu ini.

---

## B.1 Prinsip Dasar & Taksonomi Wewenang

1. **Prinsip Anti-Tindakan Sendiri (*Anti-Self-Action*)**:  
   Pengguna dilarang memverifikasi, menyetujui, mencairkan, atau menerima transaksi yang dibuatnya sendiri (`rule_code: SOD_SELF_APPROVAL`).
2. **Prinsip Anti-Rantai Sendiri (*Anti-Self-Sequence*)**:  
   * Pembuat dokumen (`Create`) dilarang merangkap tahap hilir apa pun (`Verify`, `Receive`, `Approve`, `Pay`, `Reconcile`) atas dokumen buatannya sendiri.
   * Penyetuju cabang (termasuk yang merangkap *Deputy Approver*) yang telah memproses suatu tahap di tingkat cabang dilarang menyetujui ulang dokumen yang sama saat dieskalasi ke Tenant Admin (`DEPUTY_CONFLICT_OF_INTEREST`).
   * Manajer Cabang yang menyetujui Sales Order dilarang merangkap verifikasi pelunasan AR atas faktur dari SO tersebut pada Profil Ketat (`SOD_NO_INDEPENDENT_CHECKER`).
3. **Aturan Satu Akun Satu Cabang**:  
   Setiap pengguna terikat pada tepat satu cabang. Staf dari Cabang B dilarang menyetujui atau mengeluarkan persediaan milik Cabang A.
4. **Perbandingan Profil Kepatuhan**:
   * **Profil Ketat (PT / CV)**:  
     Mewajibkan pemisahan tegas antara pembuat (*Maker*) dan penyetuju (*Approver*). Pembuatan transaksi cabang oleh Tenant Admin diblokir (`STRICT_TA_CREATE_BLOCKED`) kecuali pada protokol relokasi darurat cabang kosong ber-BAP resmi. Fitur *Single-owner override* dinonaktifkan. Penggajian Tenant Admin solo-admin mewajibkan tantangan kriptografis 256-bit via `Secondary Oversight / Auditor Email` (`AWAITING_AUDITOR_SIGN_OFF` $\to$ `APPROVED_FOR_DISBURSEMENT`, atau `AUDITOR_EMAIL_REQUIRED` jika belum terverifikasi).
   * **Profil Ringan (UMKM / Usaha Perorangan)**:  
     Mengakomodasi keterbatasan jumlah staf lapangan. Transaksi tanpa pemeriksa kedua diloloskan dengan penanda audit **`Owner approved`** jika nominal $\le$ Batas Manajer, atau melalui fitur **`Single-owner override`** (wajib verifikasi PIN dan alasan tertulis) jika Batas Manajer $<$ nominal $\le$ Plafon Keras (*Hard Cap*).

---

## B.2 Matriks Keputusan SoD Lintas-Profil & Kondisi Peran

| Profil SoD | Modul & Skenario Transaksi | Kondisi Peran di Cabang | Pembuat (`Create`) | Verifikator (`Verify` / `Receive`) | Penyetuju (`Approve`) | Pembayar / Eksekutor (`Pay` / `Reconcile`) | Jalur Eskalasi & Penanda Audit |
|:---:|---|---|---|---|---|---|---|
| **Ketat & Ringan** | **Purchase Order (PO)** – Standar | Purchasing + Manajer aktif | Staf Purchasing | Staf Gudang (Penerimaan Fisik GRN) | Manajer Cabang ($\le$ Batas Manajer) | — | Nominal $>$ Batas Manajer $\rightarrow$ Eskalasi ke Tenant Admin. |
| **Ketat & Ringan** | **PO – Tanpa Purchasing** | Hanya Manajer aktif | Manajer Cabang | Staf Gudang | Tenant Admin (karena Manajer pembuat PO) | — | Pembuat PO adalah Manajer $\rightarrow$ Approval naik ke TA (`SOD_SELF_APPROVAL`). |
| **Ketat & Ringan** | **Goods Received (GRN) – Tanpa Gudang** | Manajer + Purchasing aktif | Staf Purchasing | Manajer Cabang (`Receive`) | Manajer Cabang (PO) | — | Manajer bukan pembuat PO $\rightarrow$ sah menerima barang fisik. |
| **Ketat & Ringan** | **GRN – Tanpa Gudang & Manajer** | Hanya Purchasing aktif | Staf Purchasing | Tenant Admin via antrean persetujuan | Tenant Admin | — | Pembuat PO dilarang `Receive` $\rightarrow$ aksi dialihkan ke TA dengan bukti fisik. |
| **Ketat** | **AP: Supplier Bill (Jalur 1)** – Standar | Purchasing + Akuntan + Manajer | Staf Purchasing | Akuntan (*3-way match*) | Manajer Cabang ($\le$ Batas Manajer) | Akuntan (`Finance > Cash & Bank`) | Nominal $>$ Batas Manajer $\rightarrow$ Eskalasi ke Tenant Admin. |
| **Ketat** | **AP: Supplier Bill (Jalur 2)** – Manual | $\ge 2$ Akuntan + Manajer | Akuntan A | Manajer Cabang | Tenant Admin via Approvals | Akuntan B (Independen) | Pembuat dilarang Verify & Pay. Persetujuan dialihkan ke TA. |
| **Ketat** | **AP: Supplier Bill (Jalur 2)** – Manual | 1 Akuntan + Manajer | Akuntan | Manajer Cabang | Tenant Admin via Approvals | Tenant Admin via Approvals | Cabang tanpa Akuntan kedua $\rightarrow$ Approval dan Pay dieksekusi TA. |
| **Ringan** | **AP: Supplier Bill (Jalur 2)** – Manual | 1 Akuntan + Manajer | Akuntan | Manajer Cabang | Manajer Cabang ($\le$ Batas Manajer) | Manajer Cabang (`Owner approved`) | Nominal $\le$ Batas Manajer: Manajer mengeksekusi Pay dengan penanda `Owner approved`. |
| **Ketat** | **AP: Supplier Bill (Jalur 3)** – Tanpa Akuntan | Purchasing + Manajer | Staf Purchasing | Manajer Cabang (*3-way match*) | Tenant Admin via Approvals | Manajer Cabang ($\le$ Batas Manajer, bukan maker); Tenant Admin ($>$ Batas Manajer) | Persetujuan dialihkan ke TA agar Manajer tidak merangkap penuh alur; bayar $>$ Limit wajib oleh TA. |
| **Ringan** | **AP: Supplier Bill (Jalur 3)** – Tanpa Akuntan | Purchasing + Manajer | Staf Purchasing | Manajer Cabang (*3-way match*) | Manajer Cabang ($\le$ Batas Manajer) | Manajer Cabang ($\le$ Batas Manajer) | Diloloskan dengan penanda `Owner approved`. Nominal $>$ Limit $\rightarrow$ TA. |
| **Ketat** | **AP: Supplier Bill (Jalur 4)** – Solo | Hanya Manajer aktif | Manajer Cabang | Tenant Admin via Approvals | Tenant Admin via Approvals | Tenant Admin via Approvals | Seluruh tahap hilir (`Verify + Approve + Pay`) dialihkan ke Tenant Admin. |
| **Ringan** | **AP: Supplier Bill (Jalur 4)** – Solo | TA Merangkap Manajer Cabang | Tenant Admin | — (Langsung ke approval) | Tenant Admin ($\le$ Limit: `Owner approved`; $>$ Limit: `Single-owner override`) | Tenant Admin via Kas & Bank | Alur pemilik tunggal dengan pembatasan Hard Cap dan jejak audit. |
| **Ketat** | **Sales Order & Piutang (AR)** – Standar | Sales + Gudang + Akuntan + BM | Staf Sales | Staf Gudang (DO); Akuntan (Verify AR) | Manajer Cabang ($\le$ Batas Manajer) | Akuntan (Rekonsiliasi Bank) | Akuntan memverifikasi AR. Nominal $>$ Limit $\rightarrow$ Tenant Admin. |
| **Ketat** | **Sales Order & AR – Manajer Approve SO** | Tanpa Akuntan (Hanya BM) | Staf Sales | Dilarang Manajer; Eskalasi ke TA | Manajer Cabang (`Approve SO`) | Tenant Admin via Approvals | Manajer yang menyetujui SO dilarang memverifikasi AR $\rightarrow$ Eskalasi ke TA. |
| **Ringan** | **Sales Order & AR – Manajer Approve SO** | Tanpa Akuntan (Hanya BM) | Staf Sales | Manajer Cabang (Diizinkan) | Manajer Cabang (`Approve SO`) | Manajer Cabang | Diizinkan dengan penanda audit `Owner approved` ($\le$ Batas Manajer). |
| **Ketat & Ringan** | **Credit Note (Retur Penjualan)** | Staf Sales + Gudang aktif | Staf Sales | Staf Gudang (Penerimaan Retur Fisik) | Manajer Cabang ($\le$ Batas Manajer) | Akuntan (Jurnal Penyesuaian AR) | Staf perangkap Sales+Gudang dilarang menerima fisik retur buatannya sendiri. |
| **Ketat & Ringan** | **Stock Opname Fisik** | Staf Gudang aktif | Staf Gudang (`counted_at` per baris) | — | Manajer Cabang ($\le$ Batas Manajer) | Sistem (Posting penyesuaian otomatis) | Formula variansi persediaan mengevaluasi pergerakan sebelum `line.counted_at`. |
| **Ketat & Ringan** | **Stock Opname – Tanpa Gudang** | Tanpa Staf Gudang | Manajer Cabang | — | Tenant Admin via Approvals | Sistem | Pembuat opname adalah Manajer $\rightarrow$ Persetujuan naik ke Tenant Admin. |
| **Ketat & Ringan** | **Opname: Penjualan Offline Konkuren** | Transaksi POS sela opname | Kasir (Transaksi Offline) | Akuntan / Manajer Independen | Akuntan / Manajer (`ADJUSTMENT_POSTED` vs `ACCEPTED_AS_IS`) | Sistem | Menahan `Pre-Lock Period Guard` selama item berstatus `PENDING_REVIEW`. |
| **Ketat & Ringan** | **Branch Transfer** – Standar | Gudang Asal & Tujuan lengkap | Staf Gudang Asal | Staf Gudang Tujuan (`Receive`) | Manajer Asal (`Approve & Dispatch`) | Tenant Admin (Bila selisih) | Stok berpindah ke status `In transit`. Pembuat dilarang menerima barang. |
| **Ketat & Ringan** | **Branch Transfer – Asal Tanpa Gudang** | Tanpa Gudang Asal | Manajer Asal (`Create`) | Staf Gudang Tujuan (`Receive`) | Tenant Admin via Approvals | Tenant Admin (Bila selisih) | Persetujuan pengeluaran dialihkan ke TA agar Manajer Asal tidak dispatch sepihak. |
| **Ketat & Ringan** | **Branch Transfer – Relokasi Cabang Kosong**| 0 Gudang & 0 Manajer Asal | Tenant Admin (Surat Tugas BAP) | Staf Gudang Tujuan / Tim Audit | Tenant Admin via Approvals | Staf Gudang / Manajer Tujuan | Melepas kebuntuan cabang nonaktif tanpa melanggar prinsip kehati-hatian SoD. |
| **Ketat & Ringan** | **Transfer Antar-Unit Bisnis (Inter-Unit)** | $\ge 2$ unit inventori (Business+) | Staf Gudang / Manajer Cabang Unit Pemohon (`Requisition`) | Staf Gudang Unit Penerima (`Receive GRN`) | Manajer Cabang Unit Pengirim (`Dispatch Note`) | Sistem (Jurnal eliminasi *Due To / Due From*) | Transfer antar-unit bisnis (isolasi baris `origin_branch_id` / `destination_branch_id`) dengan jurnal clearing otomatis. |
| **Ketat & Ringan** | **Branch Transfer – Kasus Over-Received** | Fisik diterima $>$ dikirim | Staf Gudang Tujuan | Manajer Cabang Tujuan | Tenant Admin via Approvals (`Accept Excess & Adjust Origin` / `Reject Excess & Return/Quarantine`) | Tenant Admin | Sistem menghentikan posting otomatis; TA memilih menerima kelebihan & menyesuaikan stok asal atau menolak/karantina. |
| **Ketat & Ringan** | **Branch Transfer – Transit $> 7$ Hari** | Barang dalam perjalanan | Sistem monitor | Notifikasi di hari ke-3 & ke-7 | Tenant Admin (Eskalasi darurat) | — | Pengiriman tertahan $> 7\text{ hari kerja}$ otomatis dieskalasi ke Tenant Admin. |
| **Ketat & Ringan** | **POS: Void, Refund & Force Close Shift** | Kasir + Manajer aktif | Kasir (atau Manajer saat Cover) | — | Manajer Cabang (Otorisasi PIN). Force Close Shift pada kasir gantung. | Kasir / Manajer (Laci kas) | Transaksi di luar kuota offline atau saat Cover Shift Manajer naik ke TA. |
| **Ketat & Ringan** | **POS: Resolusi Struk Gagal (Sync Inbox)** | Batch gagal di `pos_sync_inbox` | Kasir (Transaksi Fisik) | Manajer Cabang (Resolution Center) | Manajer Cabang (`RETRY`, `EDIT`, atau `DISCARD`) | Sistem (Antrean batch baru) | Jika struk terjadi saat Cover Shift Manajer $\rightarrow$ Resolusi dialihkan ke TA. |
| **Ketat & Ringan** | **POS: Batch Karantina ($> 30\text{ Hari}$ / Hilang)** | Batch di karantina | Kasir / Tablet POS | Akuntan / Tenant Admin | Akuntan ($\le$ Limit); Tenant Admin ($>$ Limit, cabang 0 Akuntan, atau `PURGED_LOST_DEVICE`) | Akuntan / Tenant Admin | Batch karantina $\le$ Limit diproses Akuntan; nilai $>$ Limit, cabang tanpa Akuntan (`SOD_NO_INDEPENDENT_CHECKER`), atau pelepasan kunci tutup buku dieksekusi Tenant Admin. |
| **Ketat & Ringan** | **Payroll (Penggajian 4 Langkah)** | HR + Akuntan aktif | Staf HR (Langkah 1: Draft) | Akuntan (Langkah 2: Verify) | Tenant Admin / Co-Admin (Langkah 3: Approve) | Akuntan (Langkah 4: Disburse staf reguler); TA (Eksekutif) | Sub-batch gaji Eksekutif dan Pemilik wajib difinalisasi & dicairkan langsung oleh TA. |
| **Ketat** | **Payroll – Gaji Pemilik (Solo-Admin)** | Tenant Admin terdaftar gaji | Staf HR / Akuntan | Akuntan (Verify) | Co-Admin B; jika Solo-Admin masuk `AWAITING_AUDITOR_SIGN_OFF` $\to$ konfirmasi `POST` Auditor Email (`APPROVED_FOR_DISBURSEMENT`) | Tenant Admin / Co-Admin (setelah `secondary_oversight_token` valid; blokir `AUDITOR_SIGN_OFF_REQUIRED` jika belum) | Dilarang mutlak untuk Deputy. Tanpa Co-Admin B, pencairan dikunci hingga tantangan kriptografis 256-bit Auditor Email disahkan. |
| **Ringan** | **Payroll – Gaji Pemilik (Solo-Admin)** | Tenant Admin terdaftar gaji | Staf HR / Akuntan (atau Fallback TA) | Akuntan (bila tersedia) | Tenant Admin via PIN 6 digit + `Auditor Email` status `VERIFIED` (blokir `AUDITOR_EMAIL_REQUIRED` bila belum aktif) | Tenant Admin / Akuntan (`Owner self-payroll approved`) | Eksekusi mandiri mengirim notifikasi instan ke `Auditor Email`; dilarang mutlak untuk Deputy. |
| **Ketat & Ringan** | **Pemutihan Piutang Kasir (`WRITTEN_OFF`)** | Piutang selisih kas tak tertagih | Staf HR / Akuntan Cabang | — | Tenant Admin via Approvals | Sistem (Jurnal GL Beban Piutang Tak Tertagih) | Wajib disetujui Tenant Admin; Manajer Cabang dilarang memutihkan piutang stafnya. |
| **Ketat & Ringan** | **Manual Journal Entry (Ada Akuntan)** | Ada Akuntan aktif | Akuntan | — | Manajer Cabang ($\le$ Batas Manajer); TA ($>$ Limit) | Sistem (Buku besar *append-only*) | Jurnal manual di atas Batas Manajer dieskalasi ke Tenant Admin. |
| **Ketat & Ringan** | **Accounting Period Lock (Ada Akuntan)** | Ada Akuntan aktif | Akuntan eksekusi `Lock` langsung | — | Eksekusi langsung oleh Akuntan setelah 3 Pre-Lock Guard lulus (0-override) | Sistem (Kunci periode buku) | `PRE_LOCK_POS_OPEN_SHIFT`, `PRE_LOCK_UNSYNCED_OFFLINE_TX`, `PRE_LOCK_PENDING_ANOMALIES` memblokir tanpa *override*. |
| **Ketat & Ringan** | **Manual Journal – Tanpa Akuntan** | Tanpa Akuntan aktif | Manajer Cabang | — | Ketat: Tenant Admin · Ringan: Manajer ($\le$ Limit: `Owner approved`) | Sistem (Buku besar append-only) | Pada Profil Ketat, Manajer dilarang menyetujui jurnal buatannya sendiri. |
| **Ketat & Ringan** | **Accounting Period Lock – Tanpa Akuntan** | Tanpa Akuntan aktif | Manajer Cabang ajukan Lock | — | SELALU Tenant Admin via antrean persetujuan | Sistem (Kunci periode buku) | Manajer Cabang tidak dapat mengesahkan Period Lock sendirian tanpa izin TA. |
| **Ketat & Ringan** | **Reopen Closed Period (Buka Buku 1 & 2)** | Periode terkunci | Akuntan / Manajer ajukan | — | Tenant Admin (Approval + PIN Online) | Sistem (Jendela buka 48 jam) | Membuka jendela 48 jam; notifikasi instan dikirim ke Auditor Email. |
| **Ketat & Ringan** | **Reopen Closed Period (Buka Buku ke-3+)** | Pengajuan ke-3+ periode sama | Akuntan / Manajer ajukan | Tim Support Platform (Clearance) | Tenant Admin (Pasca-clearance platform) | Sistem (Jendela buka 48 jam) | SLA Support 2 hari kerja. Jika ditolak, status terkunci: `REOPEN_REJECTED_BY_COMPLIANCE`. |
| **Ketat & Ringan** | **Rekonsiliasi Bank – Penyesuaian Selisih** | Ada Akuntan aktif | Akuntan (`Reconcile`) | — | Manajer Cabang ($\le$ Batas Manajer); TA ($>$ Limit) | Sistem | Selisih mutasi bank $>$ Batas Manajer dialihkan ke Tenant Admin. |
| **Ketat & Ringan** | **Proyek & Timesheet (Unit Jasa)** | Staf Proyek + Akuntan | Staf Proyek (Timesheet); Akuntan | Manajer (Timesheet); Akuntan (AR) | Manajer Cabang (Milestone & Billing) | Akuntan (Invoice & Piutang) | Akuntan pembuat invoice dilarang memverifikasi pelunasan AR miliknya sendiri. |
| **Ketat & Ringan** | **Manufaktur (BOM & Work Order)** | Gudang / Manajer Pabrik | Staf Gudang / Manajer | Staf Gudang (Penerimaan Barang Jadi) | Manajer Cabang (Revisi BOM $\le$ Limit) | Sistem | Revisi BOM $>$ Batas Manajer dialihkan ke antrean persetujuan Tenant Admin. |
| **Ketat & Ringan** | **Aset Tetap & Pemeliharaan** | Staf Gudang + Akuntan | Staf Gudang (Pengajuan Disposal) | Akuntan (Verifikasi Penyusutan) | Manajer Cabang ($\le$ Limit); TA ($>$ Limit) | — | Penghapusan aset di atas Batas Manajer dialihkan ke Tenant Admin. |
| **Ketat & Ringan** | **Pesanan Marketplace (Channels)** | Staf Sales + Akuntan | Staf Sales (Pesanan Masuk) | Akuntan (Verifikasi Pencairan) | — (Pembeli telah bayar lunas) | Akuntan (Rekonsiliasi Bank) | Cabang tanpa Akuntan dialihkan ke TA (`SOD_NO_INDEPENDENT_CHECKER`). |
| **Ketat & Ringan** | **CRM, Loyalitas & Voucher Diskon** | Modul CRM aktif + aturan poin | Staf Sales (Leads/Promo); Kasir (*Redeem*) | Akuntan (Rekonsiliasi liabilitas poin) | Manajer Cabang ($\le$ Limit koreksi/aturan); TA ($>$ Limit) | Kasir POS (*Redeem* di kasir sesuai aturan) | Koreksi poin manual $>$ Batas Manajer atau tanpa pemeriksa independen dialihkan ke Tenant Admin (`SOD_NO_INDEPENDENT_CHECKER`). |

---

## B.3 Ringkasan 24 Kode Aturan Kanonik SoD

Seluruh penolakan atau eskalasi wewenang pada tabel di atas dipetakan ke 24 kode aturan kanonik berikut:

| # | Kode Aturan (`rule_code`) | Kategori | Ringkasan Penjelasan & Aksi Sistem |
|:---:|---|:---:|---|
| 1 | **`SOD_SELF_APPROVAL`** | `BLOCK` | Pembuat transaksi mencoba menyetujui atau membayar dokumen buatannya sendiri. |
| 2 | **`SOD_NO_INDEPENDENT_CHECKER`** | `ESCALATE` | Cabang tidak memiliki pemeriksa independen yang memenuhi syarat wewenang SoD. |
| 3 | **`APPROVAL_RESUBMIT_LIMIT_ESCALATED`** | `ESCALATE` | Dokumen telah ditolak atau diminta revisi 2 kali; otomatis eskalasi ke Tenant Admin. |
| 4 | **`STRICT_TA_CREATE_BLOCKED`** | `BLOCK` | Tenant Admin dilarang membuat transaksi cabang pada Profil Ketat produksi. |
| 5 | **`MANAGER_LIMIT_EXCEEDED`** | `ESCALATE` | Nominal transaksi melampaui batas otorisasi Manajer Cabang. |
| 6 | **`HARD_CAP_EXCEEDED`** | `BLOCK` | Nominal transaksi melampaui plafon keras; wajib persetujuan pemeriksa kedua. |
| 7 | **`DEPUTY_CONFLICT_OF_INTEREST`** | `BLOCK` | Deputy mencoba menyetujui transaksi miliknya sendiri atau eskalasi dari cabangnya. |
| 8 | **`SUBSCRIPTION_READ_ONLY_TA`** | `BLOCK` | Status langganan ditangguhkan; Tenant Admin diarahkan ke menu pembayaran tagihan. |
| 9 | **`SUBSCRIPTION_READ_ONLY_BRANCH`** | `BLOCK` | Status langganan ditangguhkan; antarmuka operasional staf cabang beralih ke mode baca. |
| 10 | **`SUBSCRIPTION_TRIAL_ENDED`** | `BLOCK` | Masa evaluasi 14 hari berakhir; tenant wajib memilih paket langganan aktif. |
| 11 | **`SUBSCRIPTION_HARD_SUSPENDED`** | `BLOCK` | Akun terkunci penuh; akses dibatasi hanya pada empat rute pemulihan akun. |
| 12 | **`MODULE_NOT_IN_PLAN`** | `BLOCK` | Modul berada di luar paket aktif; menu disembunyikan dari staf cabang. |
| 13 | **`AUDITOR_EMAIL_REQUIRED`** | `BLOCK` | Persetujuan di atas batas dibekukan karena ketiadaan registrasi email auditor. |
| 14 | **`APPROVAL_STATE_CONFLICT`** | `BLOCK` | Konflik konkurensi (HTTP 409); dokumen telah diubah atau disetujui pengguna lain. |
| 15 | **`BRANCH_CONTEXT_CHANGED`** | `CONTEXT` | Versi konteks sesi naik akibat mutasi peran atau cabang; wajib muat ulang workspace. |
| 16 | **`PERIOD_LOCKED`** | `BLOCK` | Transaksi ditolak karena periode buku akuntansi cabang telah dikunci (*Period Lock*). |
| 17 | **`POS_OFFLINE_QUOTA_EXCEEDED`** | `BLOCK` | Batas void atau diskon offline melampaui kuota shift; memerlukan koneksi online. |
| 18 | **`POS_DEVICE_DECOMMISSIONED`** | `BLOCK` | Perangkat kasir dinonaktifkan paksa; payload sinkronisasi dialihkan ke karantina. |
| 19 | **`SUPPORT_SESSION_READ_ONLY`** | `BLOCK` | Transaksi mutasi diblokir selama sesi pendampingan (*Impersonate*) Super Admin. |
| 20 | **`REVOKED_MANAGER_PIN_USED_OFFLINE`** | `EVENT` | Transaksi offline diotorisasi memakai PIN Manajer yang telah dicabut; eskalasi ke TA. |
| 21 | **`SINGLE_OWNER_OVERRIDE`** | `EVENT` | Transaksi disetujui mandiri oleh pemilik (Profil Ringan) dengan audit log dan alert. |
| 22 | **`SINGLE_OWNER_OVERRIDE_AUDITOR_MISSING`** | `BLOCK` | Fitur override mandiri diblokir karena email auditor belum terdaftar aktif. |
| 23 | **`ANOMALY_FLAG_NEEDS_AUDIT`** | `EVENT` | Selisih harga atau pajak terdeteksi saat sinkronisasi offline; diteruskan ke audit. |
| 24 | **`POS_SYNC_DUPLICATE_BATCH`** | `EVENT` | Pengiriman ulang batch sinkronisasi POS; server mengembalikan respons committed tanpa duplikasi. |
