> **Bagian dari**: [PRD UI/UX – ERP/POS SaaS Multi-Cabang](./00-index-dan-changelog.md)  
> **Navigasi**: ← [02-arsitektur-informasi-dan-navigasi.md](./02-arsitektur-informasi-dan-navigasi.md) | [📋 Indeks Utama PRD](./00-index-dan-changelog.md) | [04-alur-pos-dan-offline-mode.md](./04-alur-pos-dan-offline-mode.md) →

## 6. Alur Utama dan Layar

### 6.1 Onboarding Tenant (Wizard)

Sistem memandu pengguna baru melalui wizard pendaftaran:
* **Profil Standar (7 Langkah)**: (1) Akun & Badan Usaha → (2) Unit Bisnis & Jenis Usaha → (3) Cabang Pertama → (4) Modul & Peran Otomatis → (5) Konfirmasi Batas Manajer & SLA → (6) Undang Pengguna → (7) Ringkasan & Selesai.
* **Profil Ringan 1-Approver (6 Langkah)**: Sistem melewati Langkah 5 otomatis untuk mempercepat proses setup UMKM.

```mermaid
flowchart LR
    S1["1. Akun & Legalitas"] --> S2["2. Unit Bisnis"]
    S2 --> S3["3. Cabang Pertama"]
    S3 --> S4["4. Modul & Peran"]
    S4 -->|Profil Standar| S5["5. Batas Manajer & SLA"]
    S4 -->|Profil Ringan 1-Approver| S6["6. Undang Pengguna"]
    S5 --> S6
    S6 --> S7["7. Ringkasan & Selesai"]
```

#### Aturan Kunci Wizard Onboarding

1. **Kredensial PIN Online Tenant Admin & *24-Hour Cooling Period***:
   * Tenant Admin menetapkan PIN numerik minimal **6 digit** pada Langkah 1.
   * Sistem mengunci PIN otomatis setelah **5 kali percobaan gagal berturut-turut**.
   * Buka kunci (*reset*) mewajibkan tautan verifikasi email, kata sandi akun, dan notifikasi keamanan instan ke `Secondary Oversight / Auditor Email`.
   * **Masa Tenang (*24-Hour High-Risk Cooling Period*)**: Selama 24 jam pasca-reset PIN (`PIN_RESET_COOLING_PERIOD_ACTIVE`), sistem memblokir 5 aksi sensitif:
     1. Pelonggaran `Hard cap` atau aturan persetujuan (`Approval Rules`).
     2. Persetujuan pembukaan kembali periode akuntansi (`Reopen Closed Period`).
     3. Eksekusi penonaktifan paksa (`Force Decommission Lost POS Device`) dan pembersihan batch karantina (`Write-off & Purge Quarantined Batches`).
     4. Penurunan profil SoD entitas CV (`Ketat → Ringan`).
     5. Perubahan atau penggantian alamat pengawas independen (`Auditor Email`) yang telah terverifikasi.

2. **Batas Manajer & *Hard Cap* Bawaan**:
   * Sistem menyediakan tiga preset (*Konservatif*, *Sedang*, *Longgar*) atau opsi *"Atur Nanti"* (menerapkan preset **Sedang**: Batas Manajer `Rp 10.000.000` & Hard Cap `Rp 50.000.000` sementara dengan banner pengingat di Dashboard, selaras [PRD 13 Step 5](./13-spesifikasi-signup-dan-wizard-onboarding.md#step-5-batas-manajer--sla-persetujuan-onboardingstep-5)).
   * Pada profil Ringan 1-approver, sistem menetapkan nilai default: **Batas Manajer** `Rp 10.000.000` dan **`Hard Cap`** `5 × Batas Manajer` (`Rp 50.000.000`).
   * Fitur `Single-owner override` aktif pada cabang yang dikelola langsung oleh Tenant Admin dan terbuka penuh setelah mendaftarkan `Secondary Oversight / Auditor Email`.

3. **Penetapan Profil SoD Default**:
   * **PT**: Terkunci pada profil **Ketat** (selama Trial 14 hari, 1 cabang diizinkan berjalan dalam mode sandbox sebelum wajib memiliki Manajer/Checker terpisah).
   * **CV**: Default **Ketat**. Penurunan ke **Ringan** di `Settings > Company` mewajibkan: 2FA/MFA aktif (`MFA_SETUP_REQUIRED`), PIN Online 6 digit TA, lolos masa tenang 24 jam, alasan tertulis permanen di audit log, dan notifikasi instan ke Auditor Email.
   * **UMKM (Perorangan)**: Default **Ringan**. Pengguna dapat meningkatkan profil ke Ketat kapan saja.

4. **Transisi Unit Bisnis saat Upgrade Paket**:
   * Paket *Basic* membatasi pilihan unit pada Dagang/Retail dan Jasa. Paket *Business* mendukung hingga 3 unit dari 4 jenis.
   * Jika tenant beralih dari Trial Manufaktur/Agensi ke paket Basic, wizard menyediakan langkah atomik: `"Create new Trading/Services unit & archive current Manufacturing/Agency unit"`.
   * Sistem membuat unit Dagang/Jasa baru, mengarsipkan unit lama (`Archived Unit`), dan mengikat ulang seluruh pengguna aktif ke Cabang #1 unit baru dalam satu transaksi basis data atomik.

5. **Masa Trial & Siklus Penangguhan**:
   * **Trial 14 Hari**: Berjalan tanpa kartu kredit. Sistem mengirim pengingat pada **H-7, H-3, dan H-1**. Seluruh data tersimpan utuh saat upgrade.
   * **Suspended (Read-only)**: Berlaku 30 hari jika tenant tidak memilih paket berbayar di hari ke-14. Sistem mengirim pengingat pada **H-15, H-7, H-3, dan H-1**.
   * **Hard Suspended**: Aktif setelah 30 hari masa read-only berakhir tanpa pembayaran. Sistem memblokir seluruh akses operasional staf cabang dan membatasi Tenant Admin pada 4 rute pemulihan (Billing, Units/Branches, Data Export, Account Security).

---

### 6.2 Dashboard

Sistem membedakan tampilan antarmuka berdasarkan peran pengguna:
* **Tenant Admin**:
  * *Executive Overview*: Menampilkan ringkasan penjualan konsolidasi, posisi kas, antrean eskalasi, dan peringatan SoD aktif.
  * *Executive Analytics (Tab Analytics)*: Menampilkan tren penjualan 30/90 hari lintas cabang, peringkat 10 cabang teratas berdasarkan pendapatan, rasio margin kotor per unit, dan *heatmap* kepatuhan SLA persetujuan cabang.
* **Manajer Cabang**:
  * *Branch Overview*: Menampilkan operasional cabang harian, antrean persetujuan, stok kritis, dan selisih kas shift terakhir.
  * *Analytics & Reports*: Menampilkan tren penjualan produk lokal dan laporan operasional tanpa akses ke data gaji (*zero payroll leakage*).
* **Peran Operasional Lain**: Menampilkan daftar tugas hari ini dan tautan langsung ke modul terkait.
* **Kasir POS**: Tidak memiliki dashboard; sistem langsung mengarahkan login kasir ke antarmuka POS (`/pos/register`).

#### Peringatan Kombinasi Peran (*Role Combination Warnings*)
Mesin aturan mendeteksi bentrokan fungsi (`Create` vs `Verify / Approve / Pay / Receive`) saat seorang pengguna memegang multi-peran:
* Kombinasi berisiko: HR+Akuntan, Akuntan+Purchasing, Purchasing+Gudang, Sales+Gudang, Manajer+Kasir, HR+Manajer, Sales+Akuntan, Manajer+Akuntan, Manajer+Purchasing, Manajer+Gudang, Gudang+Akuntan.
* Pada profil Ringan, peringatan muncul sekali saat penetapan peran dan dicatat dalam rekap berkala.
* Pada profil Ketat, perangkapan Manajer+Kasir dilarang kecuali melalui mekanisme darurat *Cover Shift*.

#### Telemetri Eskalasi & Rekomendasi Pintar (Gate 2)
Sistem memantau volume eskalasi harian per tenant dengan kriteria kelulusan:
* Target beban normal: $p90 \le 15\text{ item/hari/tenant}$.
* Beban puncak: $\le 25\text{ item/hari/tenant}$.
* Mitigasi: Jika eskalasi ke Tenant Admin melampaui 15 item/hari selama 3 hari kerja berturut-turut, sistem menampilkan spanduk saran: *"High escalation volume detected. Consider adjusting Manager Limit or appointing a Deputy Approver to streamline approvals."*

#### Matriks Spesifikasi KPI & Widget Dashboard

Setiap widget wajib memenuhi standar kinerja: $p95 \le 2,0\text{ detik warm load}$ dan $p95 \le 3,5\text{ detik cold load}$. Agregasi historis dan analitik lintas cabang wajib membaca dari *cached materialized aggregates* pada Read-Replica.

| Peran | KPI Utama | Tipe Widget | Sumber Data & Formula | Interval Refresh |
|---|---|---|---|---|
| **Tenant Admin** *(Overview)* | **Penjualan Lintas Cabang** | Metric Card + Sparkline 30 Hari | $\sum(\text{sales\_invoices} + \text{pos\_orders} + \text{channel\_orders} - \text{refunds} - \text{credit\_notes})$. Filter: status bukan Draft/Voided/Cancelled, pos_orders Committed, credit_notes Approved. Bruto & Netto Pajak. | 15 Menit / Manual |
| | **Antrean Eskalasi** | Counter Badge Darurat (Merah jika overdue) | $\text{COUNT}(\text{approval\_items})$ pending pada antrean Tenant Admin. | Real-time / Polling 60d |
| | **Kas & Bank Cabang** | Compact Table | $\sum(\text{cash\_bank\_accounts.balance})$ per cabang aktif. | 30 Menit / Manual |
| | **Peringatan SoD Aktif** | Warning List Card | Deteksi multi-peran berisiko + log `SINGLE_OWNER_OVERRIDE` 7 hari terakhir. | On-load / Saat Ubah Peran |
| | **Cabang Lewat SLA** | Counter Badge Oranye | $\text{COUNT}(\text{DISTINCT branch\_id})$ dengan item approval berstatus Overdue. | 15 Menit |
| **Tenant Admin** *(Analytics)* | **Tren & Top 10 Cabang** | Bar/Line Chart 30/90 Hari | Agregasi omzet lintas cabang & pemeringkatan pendapatan cabang teratas. | Harian (Tengah Malam) |
| | **Margin & Heatmap SLA** | Card Rasio + Heatmap Matriks | Rasio $(\text{Revenue} - \text{COGS}) / \text{Revenue}$ per unit & rasio on-time vs overdue per cabang. | Harian (Tengah Malam) |
| **Manajer Cabang** *(Overview)* | **Penjualan Cabang Hari Ini** | Metric Card + Jam Berjalan | Penjualan cabang aktif hari ini (mengikuti *Branch Timezone*). | 5 Menit / Manual |
| | **Antrean Approval Cabang** | Counter Badge + Tautan Cepat | $\text{COUNT}(\text{approval\_items})$ pending cabang. Dibaca dari PostgreSQL Primary. | Real-time / Polling 60d |
| | **Stok Kritis** | Critical Stock List | Item dengan $\text{current\_stock} \le \text{min\_reorder\_level}$ pada cabang. | 30 Menit / Saat Mutasi |
| | **Selisih Kas Shift Terakhir**| Cash Variance Card | $\text{pos\_shifts.closing\_cash\_variance}$ dari shift terakhir yang ditutup. | Setiap Shift Ditutup |
| | **Timesheet & Prospek** | Combined Counter Card | $\text{COUNT}(\text{pending timesheets}) + \text{COUNT}(\text{pending SO})$. | 15 Menit |
| **Manajer Cabang** *(Reports)* | **Laporan Operasional Cabang**| Read-Only Data Table | Penjualan, mutasi stok, arus kas cabang. Data gaji disaring keluar 100%. | On-demand (Filter Tab) |
| **Akuntan** | **Tugas Keuangan & Pajak** | Task List + Shortcut | AP Aging ($+7\text{ hari}$), AR Aging, mutasi bank belum rekonsiliasi. | 15 Menit |
| **Staf Purchasing**| **Pengadaan Terbuka** | Task List + Shortcut | PO menunggu barang (`pending_receipt`) dan draf PO aktif cabang. | 15 Menit |
| **Staf Gudang** | **Pergerakan Barang Hari Ini** | Task List + Shortcut | GRN masuk, transfer barang masuk (*In-transit*), pengiriman (*DO* keluar), retur fisik. | 10 Menit |
| **HR** | **Siklus Penggajian & Absensi**| Calendar + Task List | Pengingat jatuh tempo payroll cabang, log absensi, dan cuti karyawan. | 1 Jam |
| **Staf Sales** | **Pipeline Penjualan** | Pipeline Summary Card | Quotation mendekati kedaluwarsa ($\le 3\text{ hari}$) dan SO menunggu konfirmasi. | 15 Menit |
| **Kasir** | **Langsung Antarmuka POS** | Layar PWA POS | Tidak ada dashboard. Langsung membuka register kasir & modal buka shift. | Instant Redirect |

---

### 6.3 Approval Inbox

Pusat persetujuan dokumen operasional untuk Manajer Cabang dan Tenant Admin.
* **Submenu Tenant Admin**:
  * `Needs my decision`: Menampilkan seluruh item eskalasi lintas cabang (mengabaikan pemilih konteks cabang di sidebar agar tidak ada item terlewat).
  * `Payroll final`: Persetujuan akhir batch penggajian.
  * `History`: Riwayat persetujuan (mendukung filter per cabang).
* **Submenu Manajer Cabang**: `Pending`, `Escalated` (item cabang yang naik ke TA), dan `History`.
* **Tab Maker (`My Submissions`)**: Tersedia di setiap modul dan Approval Inbox bagi pembuat transaksi (Purchasing, Sales, Gudang, HR, Akuntan) untuk melacak status dokumen (`Pending`, `Approved`, `Request changes`, `Rejected`), membaca catatan revisi, dan mengajukan ulang (*resubmit*).

#### Aturan Otorisasi & Alur Kerja Persetujuan

```mermaid
sequenceDiagram
    autonumber
    participant Maker as Pembuat Transaksi
    participant BM as Manajer Cabang
    participant TA as Tenant Admin
    participant Audit as Activity Log & Email

    Maker->>BM: Ajukan Transaksi (Draft -> Pending)
    alt Nominal <= Batas Manajer & Lolos SoD
        BM->>BM: Setujui (Approve)
    else Nominal > Batas Manajer / Maker = Manajer
        BM-->>TA: Otomatis Eskalasi (Needs my decision)
        TA->>Audit: Verifikasi Kredensial / PIN TA
        TA->>TA: Eksekusi Putusan (Approve / Reject)
    else Revisi Dokumen (Request Changes)
        BM-->>Maker: Kembalikan untuk Revisi
        Maker->>BM: Ajukan Ulang (Resubmit ke-1: SLA Reset)
        BM-->>Maker: Kembalikan untuk Revisi ke-2
        Maker->>TA: Ajukan Ulang (Resubmit ke-2: Auto-Escalate ke TA)
    end
```

1. **Sub-Form Eksekusi Pencairan Kas & Penyelesaian Finansial di Panel Samping**:
   * Untuk menjaga menu `Finance` dan `Sales Channels` milik Tenant Admin tetap murni *View-Only*, setiap eksekusi pembayaran AP (Jalur 2/4), pencairan Payroll, verifikasi piutang (Verify AR), dan settlement marketplace pada panel samping `Approvals` menampilkan sub-form wajib:
     1. Akun Kas/Bank Cabang (*Branch Cash / Bank Account*).
     2. Tanggal Pembayaran / Penyelesaian.
     3. Nomor Referensi / Transfer Bank.
     4. Berkas Bukti Transfer atau Laporan Payout.
   * Saat Tenant Admin menekan persetujuan, sistem otomatis memposting jurnal transaksi ke buku besar cabang terkait. Aksi ini merupakan *Executive Emergency Settlement* dengan pencatatan audit permanen dan notifikasi instan ke Auditor Email.
   * Tombol eksekusi kas/bank ini **terkunci otomatis bagi Deputy Approver** kecuali Tenant Admin mengaktifkan opsi eksplisit: `"Grant Bank Settlement & Payroll Disbursement Authority"` (tetap memblokir penuh pencairan sub-batch *Executive* dan *Owner Payroll*).

2. **Aturan Resubmit & Eskalasi Otomatis Batas Revisi**:
   * Opsi keputusan: `Approve`, `Reject` (wajib alasan), dan `Request changes`.
   * Saat pembuat mengajukan ulang (*resubmit*), hitungan mundur SLA langkah direset, namun **umur kumulatif dokumen** tetap dihitung sejak pengajuan pertama.
   * **Batas Maksimal Pengajuan Ulang**: Pada pengajuan ulang ke-2 (setelah 2 kali *Request changes*), sistem otomatis mengeskalasikan dokumen ke Tenant Admin (`rule_code: APPROVAL_RESUBMIT_LIMIT_ESCALATED`).

3. **Perilaku Tombol saat Status Langganan Suspended**:
   * Saat langganan tenant berstatus *Suspended (Read-only)*, sistem menonaktifkan tombol `Approve`, sedangkan aksi `Reject` dan `Request changes` tetap terbuka untuk pembersihan antrean.
   * **Pesan Tombol Bagi Tenant Admin**: `"Subscription suspended. Pay now to approve."` (`SUBSCRIPTION_READ_ONLY_TA`) atau `"Trial period has ended. Choose a plan to continue."` (`SUBSCRIPTION_TRIAL_ENDED`).
   * **Pesan Tombol Bagi Manajer Cabang & Deputy**: `"Workspace is in read-only mode. Contact your Tenant Admin to approve."` (`SUBSCRIPTION_READ_ONLY_BRANCH`).
   * **Pembekuan SLA**: Seluruh timer SLA dan eskalasi otomatis **dibekukan penuh** selama masa suspensi dan berlanjut secara proporsional setelah langganan aktif kembali.

4. **Penanganan Konflik Bersamaan (*Concurrent State*) & *Bulk Approve***:
   * **Konflik Status Stale**: Jika dokumen telah diproses oleh approver lain atau tereskalasi oleh worker saat panel detail terbuka, server menolak klik aksi dengan HTTP `409 Conflict` (`rule_code: APPROVAL_STATE_CONFLICT`) dan menampilkan pesan: `"Already [Approved / Rejected / Escalated] by [Nama/System] at [Waktu]"`.
   * **Kriteria Bulk Approve**: Persetujuan massal dibatasi hanya untuk transaksi berisiko rendah yang memenuhi 5 kriteria deterministik:
     1. Nominal transaksi $\le 10\%$ dari Batas Manajer cabang terkait.
     2. Bukan item penggajian (*Payroll final*).
     3. Bukan pengajuan pembukaan periode buku (*Period Reopen*).
     4. Bebas dari penanda anomali (*Anomaly Flag*).
     5. Tidak membutuhkan otorisasi *Single-owner override*.
   * Jika sebagian item gagal diproses, sistem menampilkan ringkasan hasil: `"X approved, Y skipped (view details)"` dan mempertahankan pilihan pada item yang dilewati.

5. **Perhitungan SLA & Pengingat Keterlambatan**:
   * Seluruh SLA dihitung dalam satuan **Hari Kerja (*Business Days*)** berdasarkan kalender kerja tenant (memperhitungkan jam kerja harian, hari libur nasional, dan cuti bersama).
   * **Zona Waktu Acuan**:
     * Langkah persetujuan tingkat cabang menggunakan **zona waktu cabang terkait (*Branch Timezone*)**.
     * Langkah persetujuan eskalasi tingkat Tenant Admin menggunakan **zona waktu kantor pusat (*Tenant Default Timezone*)**.
   * Jika batas SLA Tenant Admin terlewati (default: 1 hari kerja), sistem mengirimkan pengingat pada **$+1\text{ hari kerja}$** dan **$+2\text{ hari kerja}$** ke Tenant Admin, Deputy, serta Auditor Email. Sistem menandai dokumen sebagai **Overdue** tanpa eksekusi persetujuan otomatis (*no auto-approve*).

6. **Evaluasi Ulang Antrean Aktif (*In-Flight Re-Evaluation*) & Penanganan Item Yatim**:
   * Sistem mengevaluasi aturan SoD saat pengajuan dokumen (*submit routing*) dan memvalidasi ulang secara atomik saat tombol persetujuan diklik (*execution check*).
   * Jika ambang batas Approval Rules diperketat saat dokumen masih pending sehingga nominal melewati Batas Manajer baru, sistem otomatis mengeskalasikan dokumen ke Tenant Admin (`rule_code: MANAGER_LIMIT_EXCEEDED` atau `HARD_CAP_EXCEEDED`).
   * Jika satu-satunya Manajer Cabang atau Akuntan verifikator dinonaktifkan atau dipindahkan:
     * Transaksi pending otomatis dialihkan ke approver independen lain di cabang terkait. Jika tidak ada approver cabang tersisa, sistem mengeskalasikannya ke Tenant Admin (`rule_code: SOD_NO_INDEPENDENT_CHECKER`).
     * Sesi *Stock Opname* berstatus In Progress otomatis dialihkan ke staf gudang lain atau Manajer Cabang tanpa menghapus baris hitungan berstempel waktu `counted_at`.
     * Pengiriman *Branch Transfer* berstatus In Transit dialihkan wewenang penerimaannya ke Manajer Cabang Tujuan atau ke Tenant Admin dengan bukti catatan fisik penerimaan.

---

### 6.4 Pola Antarmuka untuk Penegakan SoD

1. **Pencegahan Tindakan Mandiri (*Anti-Self-Action*)**:
   * Tombol `Approve`, `Pay`, `Receive`, dan `Verify` pada dokumen buatan sendiri dinonaktifkan otomatis dengan pesan: *"You created this transaction, so you cannot approve/verify/pay/receive it."*
2. **Eskalasi Tanpa Pemeriksa Independen**:
   * Jika cabang tidak memiliki verifikator kedua yang sah, sistem mengubah status dokumen menjadi *"Escalated to the next eligible approver"* (atau eskalasi ke Tenant Admin) dan mencatat rincian alasan di timeline.
3. **Timeline Interaktif & Jejak Audit Vertikal**:
   * Setiap dokumen menyajikan riwayat vertikal lengkap: pembuat (`Created by`), penyetujui (`Approved by`), penerbit faktur (`Invoiced by`), hingga penyelesai mutasi bank (`Verified & Reconciled by`), lengkap dengan stempel waktu dan catatan keputusan.

---

### 6.4.1 Alur Penjualan B2B (Quotation → Sales Order → Invoice → Payment)

Alur transaksi penjualan B2B dan pesanan non-POS mengintegrasikan peran Staf Sales, Manajer Cabang, Akuntan, dan Staf Gudang:

```mermaid
flowchart TD
    Q["1. Quotation (Draft -> Sent -> Accepted)"] --> SO["2. Sales Order (Draft -> Pending Approval)"]
    SO -->|Approve <= Batas Manajer| Conf["3. SO Confirmed (Committed Stock Alokasi)"]
    SO -->|> Batas Manajer / Maker = BM| EscSO["Eskalasi ke Tenant Admin"]
    EscSO --> Conf
    Conf --> DO["4. Delivery Order (Staf Gudang Dispatch Fisik)"]
    Conf --> Inv["5. Sales Invoice (Terbit Otomatis / Manual Akuntan)"]
    DO --> Retur["Penerimaan Retur Fisik (Credit Note)"]
    Inv --> Pay["6. Pembayaran & Verify AR (Akuntan Reconcile)"]
```

#### Siklus Status Dokumen Penjualan

* **Sales Quotation**:
  1. `Draft`: Disiapkan oleh Staf Sales atau Manajer Cabang.
  2. `Sent`: Dokumen resmi dikirim ke pelanggan via email/PDF.
  3. `Accepted`: Pelanggan menyetujui penawaran. Tombol satu-klik `"Convert to Sales Order"` aktif.
  4. `Rejected`: Pelanggan menolak penawaran (wajib alasan penolakan).
  5. `Expired`: Masa berlaku terlewati tanpa respons. Menyuplai metrik dashboard: $\text{COUNT}(\text{quotations.expiring\_soon})$.
* **Sales Order (SO)**:
  1. `Draft` → `Pending approval` (jika memerlukan kredit tempo, diskon khusus, atau credit note).
  2. `Approved` / `Rejected` oleh Manajer Cabang atau Tenant Admin.
  3. `Confirmed`: Pesanan disepakati dan dikunci. Sistem mengalokasikan persediaan terpesan (*committed stock*) agar tidak terjual ganda di POS. Pembuat dapat menekan aksi konfirmasi dengan penanda audit *"Self-confirm"*.
  4. `Processing / Partially Delivered`: Staf Gudang memproses pengeluaran fisik barang (*Delivery Order*) via menu `Inventory > Stock Movements` (tab *Outbound Deliveries & Returns*).
  5. `Invoiced`: Faktur penjualan diterbitkan otomatis oleh sistem atau manual oleh Akuntan. Piutang usaha (AR) resmi dibukukan.
  6. `Partially paid` → `Paid`: Pelanggan membayar uang muka atau lunas. Akuntan memverifikasi pelunasan (`Verify AR`) dan mencocokkan mutasi kas/bank.
  7. `Cancelled`: Pesanan dibatalkan sebelum pengiriman/invoicing. Sistem mengembalikan *committed stock* ke *available stock*.

#### Matriks Peran & Penegakan SoD Penjualan

1. **Pembuat (`Create`)**: Staf Sales membuat Quotation dan SO. Pada cabang tanpa sales, Manajer Cabang dapat membuat dokumen. Sistem memicu faktur otomatis saat SO Confirmed, atau Akuntan membuatnya manual. Credit Note dibuat oleh Staf Sales (atau Manajer Cabang, namun wajib eskalasi persetujuan ke TA karena Manajer adalah pembuat). Akuntan tidak membuat Credit Note; Akuntan mencatat jurnal penyesuaian AR setelah Credit Note berstatus Approved.
2. **Pengeluaran Fisik & Retur Gudang (`Dispatch DO` / `Receive Return`)**:
   * Staf Gudang mengeksekusi pengeluaran fisik (*Delivery Order*) dan menerima retur fisik (*Credit Note*) via menu `Inventory > Stock Movements`.
   * Pengguna dengan multi-peran `Staf Sales + Staf Gudang` **dilarang mengeksekusi Delivery Order atau retur atas SO/Credit Note buatannya sendiri** (`rule_code: SOD_SELF_APPROVAL`).
   * **Benturan Stok Fisik vs Sinkronisasi POS Offline**: Jika stok rak habis akibat penjualan offline yang baru tersinkronisasi (`branch_product_stocks.qty < delivery_qty`), antarmuka memblokir pengeluaran penuh dengan status *Out-of-Stock Conflict*, menampilkan modal pilihan: (1) `Partial Delivery` (mengeluarkan stok riil dan mencatat sisa sebagai *Backorder*), atau (2) `Hold Order` untuk pengadaan/transfer darurat.
3. **Penyetuju (`Approve`)**: Manajer Cabang menyetujui Quotation/SO kredit tempo, diskon khusus, dan Credit Note selama nominal $\le$ Batas Manajer. Di atas batas itu, persetujuan dieskalasi ke Tenant Admin.
4. **Verifikator Pelunasan Piutang (`Verify AR`)**:
   * Pada faktur otomatis dari SO atau dibuat oleh sales, **1 Akuntan cabang adalah verifikator sah tanpa perlu eskalasi** (*Maker $\ne$ Verifier*).
   * Jika faktur dibuat manual oleh Akuntan, verifikasi pelunasan dialihkan ke Akuntan kedua, atau ke Manajer Cabang (selama Manajer tidak menyetujui SO pada Profil Ketat).
   * Pada Profil Ketat, Manajer Cabang yang menyetujui SO dilarang merangkap `Verify AR`. Jika tidak ada Akuntan independen di cabang, verifikasi AR wajib dieskalasi ke Tenant Admin (`rule_code: SOD_NO_INDEPENDENT_CHECKER`).
   * Pada Profil Ringan, Manajer diizinkan melakukan `Verify AR` dengan penanda audit `"Owner approved"` selama nominal $\le$ Batas Manajer.
5. **Perekonsiliasi Kas/Bank (`Reconcile`)**: Akuntan mencocokkan pembayaran pelanggan dengan rekening koran bank di `Finance > Cash & Bank`.

#### Pengecualian: Pesanan Marketplace (*Sales Channels*)
Pesanan dari add-on `Sales Channels` (Tokopedia, Shopee, TikTok Shop) tidak melalui alur Quotation/SO:
* Staf Sales mengelola pesanan saluran (*Channels & Channel Orders*).
* Akuntan memverifikasi pencairan dana (*Verify Settlement*) dan merekonsiliasi mutasi kas/bank (*Reconcile*).
* Pesanan marketplace **tidak membutuhkan persetujuan Manajer Cabang** karena pelanggan telah membayar di platform marketplace. Approval Rules opsional dapat dikonfigurasi untuk transaksi bernilai sangat besar.
