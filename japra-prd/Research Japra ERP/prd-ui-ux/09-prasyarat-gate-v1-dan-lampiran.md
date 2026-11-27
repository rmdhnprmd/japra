> **Bagian dari**: [PRD UI/UX – ERP/POS SaaS Multi-Cabang](./00-index-dan-changelog.md)  
> **Navigasi**: ← [08-standar-ui-ux-dan-metrik.md](./08-standar-ui-ux-dan-metrik.md) | [📋 Indeks Utama PRD](./00-index-dan-changelog.md) | [10-tabel-keputusan-sod.md](./10-tabel-keputusan-sod.md) →

## 13. Prasyarat Gerbang Rilis (*Release Gates*) & Penutupan Isu Teknis

Bab ini menetapkan lima gerbang kendali mutu (*Gates*) menuju rilis v1.0, spesifikasi kriptografi dan siklus akun, arah produk atas 11 isu strategis (*Open Items*), serta log keputusan konsultan hingga rilis `v1.0-rc31`.

---

### 13.1 Gerbang Kendali Mutu Menuju Rilis v1.0

```mermaid
flowchart LR
    G1["Gate 1: Audit Hukum & Akuntansi"] --> G2["Gate 2: Simulasi Eskalasi"]
    G2 --> G3["Gate 3: Desain Visual Sidebar (LULUS)"]
    G3 --> G4["Gate 4: Design Tokens & WCAG 2.1 AA"]
    G4 --> G5["Gate 5: Audit Keamanan & Uji Beban k6"]
    G5 --> GA["v1.0 General Availability (GA)"]
```

#### Gate 1: Validasi Akuntan Eksternal & Penasihat Hukum (Wajib Sebelum Pembekuan Skema Basis Data)
Tim pengembang wajib memperoleh pengesahan formal atas butir-butir berikut:
1. **Kesesuaian Akuntansi & Perpajakan**:
   - Keselarasan pencatatan jurnal per cabang dengan kewajiban SPT Badan (PT/CV) dan penyajian laporan konsolidasi *read-only* bagi Tenant Admin.
   - Aturan penomoran faktur/struk resmi saat sinkronisasi kasir offline (`OFF-...`).
   - Perlakuan Faktur Pajak PPN atas transaksi kasir offline yang melampaui penutupan buku bulanan (*Accounting Period Lock*) sesuai regulasi DJP PER-03/PJ/2022 dan PMK 136/2023. Transaksi sebelum tanggal 15 bulan berikutnya menerbitkan e-Faktur pada Masa Pajak terkait; transaksi setelahnya dialokasikan ke Masa Pajak berjalan dengan penanda `TAX_RETROACTIVE_AMENDMENT_REQUIRED` dan draf SPT Pembetulan.
   - Perlakuan akun perantara antar-cabang (*Inter-branch Due To / Due From*) pada transfer stok dan penyelesaian selisih kiriman.
   - Perlakuan akuntansi atas kasus penerimaan fisik berlebih (*Over-received*).
   - Valuasi persediaan menggunakan metode **Moving Average per Cabang** sesuai **PSAK 202** (*Persediaan*) dan UU HPP, termasuk formula saldo stok nol atau negatif:
     - Jika saldo tetap negatif (`old_qty + in_qty < 0`), `new_avg_unit_cost` dipertahankan sama dengan `old_avg_unit_cost`.
     - Jika saldo kembali positif (`old_qty + in_qty >= 0`), ditetapkan `new_avg_unit_cost = in_cost`, dan selisih nilai atas defisit yang tertutup dijurnal ke akun Penyesuaian Selisih HPP (*COGS Variance*).
   - Skema jurnal reklasifikasi GL (`Debit: COGS`, `Credit: Inventory Shrinkage`) atas penjualan offline sebelum `line.counted_at` yang baru tersinkronisasi pasca-persetujuan opname fisik.
   - Batas maksimal pemotongan upah akibat selisih kas fisik $\le 50\%$ gaji bulanan sesuai **PP No. 36 Tahun 2021** Pasal 65.
   - Penjurnalan manual PPh 21 dan BPJS terhubung COA pada MVP v1.0 sebelum peluncuran kalkulator otomatis TER (PP 58/2023).
   - Tata kelola aksi *Executive Emergency Settlement* oleh Tenant Admin tunggal di panel persetujuan.
2. **Kepatuhan Perlindungan Data Pribadi (UU PDP)**:
   - Validasi teknik pseudonimisasi data pribadi (**keyed hash HMAC-SHA256** per tenant via Cloud KMS sebagai `pseudonym_id` internal, dan token acak `Redacted-[UUIDv7]` untuk tampilan publik/PDF).
   - Pemenuhan mandat retensi dokumen pembukuan 10 tahun (**UU KUP**) sebagai *legal obligation override* mutlak yang mengecualikan penghapusan fisik berkas PDF faktur fiskal di *Cold Storage*.
   - Isolasi data NIK/NPWP wajib pajak ke dalam tabel terenkripsi **`tax_compliance_vault`**.
   - Pencatatan status **pseudonimisasi (bukan anonimisasi)** pada *Record of Processing Activities* (RoPA) tenant.

#### Gate 2: Simulasi Volume Eskalasi Harian Tenant Admin (Wajib Sebelum Penguncian Aturan)
- Pengujian simulasi volume antrean keputusan ke Tenant Admin guna mencegah kejenuhan persetujuan (*approval fatigue*).
- **Target Kuantitatif**: Persentil $\text{p90 volume eskalasi harian} \le 15\text{ item/hari/tenant}$ (beban puncak $\le 25\text{ item/hari/tenant}$).

#### Gate 3: Penyelesaian Desain Visual Sidebar 10 Peran (STATUS: TERPENUHI PENUH / LULUS)
Seluruh 10 desain master sidebar telah lengkap 100% di berkas master [`assets/new_japra.pen`](../../assets/new_japra.pen) dengan nomenklatur kanonik:
- Super Admin Platform: 9 varian visual (`00-Super-Admin-Sidebar.html` & [PRD 15](./15-spesifikasi-konsol-super-admin-platform.md)).
- Tenant Admin: 13 varian visual (`01-Tenant-Admin-Sidebar.html` & [PRD 16](./16-spesifikasi-halaman-admin-tenant.md)).
- Manajer Cabang: 11 varian visual (`02-Branch-Manager-Sidebar.html` & [PRD 17](./17-spesifikasi-halaman-branch-manager.md)).
- Tujuh peran cabang: Akuntan (`03-Accountant-Sidebar.html`), Staf Gudang (`04-Warehouse-Sidebar.html`), Staf Purchasing (`05-Purchasing-Sidebar.html`), Staf Sales (`06-Sales-Sidebar.html`), HR (`07-HR-Sidebar.html`), Kasir POS (`08-Cashier-POS-Sidebar.html`), dan Staf Proyek (`09-Project-Management-Sidebar.html`).

#### Gate 4: Spesifikasi Token Desain & Audit Kepatuhan WCAG 2.1 AA (Wajib Sebelum Rilis GA)
- Dokumentasi token warna, tipografi, radius, dan spasi dari konfigurasi Tailwind CSS dan pustaka Radix UI/shadcn.
- Laporan kelulusan audit aksesibilitas bebas pelanggaran kritis (@axe-core, navigasi keyboard, dan pembaca layar).
- Hasil uji kegunaan bersama pengguna nyata: minimal 5 pengguna per peran utama ($n \ge 25$ partisipan), termasuk skenario persetujuan pada ponsel layar 360px–414px.

#### Gate 5: Audit Keamanan Zero-Trust & Verifikasi Kinerja Beban (Wajib Sebelum Rilis GA)
1. **Audit Keamanan Zero-Trust (NIST SP 800-207)**:
   - Kriptografi PIN offline: Web Crypto `PBKDF2-HMAC-SHA256` $\ge 600.000$ iterasi dengan kunci non-extractable `AES-GCM CryptoKey`.
   - Mekanisme *device-binding* token kasir via DPoP / *signed-nonce*.
   - Penerbitan *server-signed offline quota lease* untuk otorisasi pembatasan per shift kasir.
   - Penegakan Passkey WebAuthn/FIDO2 (TPM/Secure Enclave) pada perangkat tablet yang mendukung.
   - Penegakan 2FA/MFA Tenant Admin dan Super Admin, isolasi cookie *Host-Only*, serta batas sesi menganggur (*idle timeout*) 15 menit bagi Super Admin, Tenant Admin/Co-Admin, dan *Lock Screen* POS (120 menit bagi staf cabang back-office).
   - Sesi bantuan darurat (*Support Session*) berbatas waktu 60 menit dengan mode baca-saja (`SET LOCAL TRANSACTION READ ONLY`).
   - Audit keamanan isolasi multi-tenant PostgreSQL Row-Level Security (`FORCE ROW LEVEL SECURITY` pada koneksi role `app_runtime`).
2. **Verifikasi Kinerja Persentil**:
   - Memvalidasi target $\text{p95}$ melalui pengujian lab otomatis (*Lighthouse CI*) dan telemetri nyata (*RUM*) pada tablet acuan (Samsung Galaxy Tab A9, Helio G99, RAM 4 GB, Android 13).
   - Selisih hasil ukur lab dan lapangan tidak boleh melampaui 30%.
3. **Uji Beban & Throughput Grafana k6 (`/api/pos/sync`)**:
   - **Simulasi 200 Tablet Kasir Riil (Jitter 1–10 detik)**: Throughput transaksi bisnis $\ge 500\text{ Transaksi/Detik (TPS)}$ melalui penyerapan $20\text{--}50\text{ Batch HTTP RPS}$ (setiap batch membawa hingga 25 transaksi).
   - **Kapasitas Ingestion API**: Daya tahan penyerapan HTTP endpoint murni $\ge 500\text{ RPS}$.
   - **SLA Latensi**:
     - *Ingestion ACK*: Penulisan tahan-lama (*durable write*) ke `pos_sync_inbox` hingga respons HTTP `202 Accepted` mencapai $\text{p95} \le 500\text{ ms}$ dengan *error rate* 0%.
     - *Async Horizon Processing*: Pemrosesan batch oleh antrean worker Redis/Horizon hingga status `COMMITTED` mencapai $\text{p95} \le 5\text{ detik}$.
   - Konkurensi 100 approver simultan pada Approval Inbox berjalan tanpa *deadlock*.

---

### 13.2 Spesifikasi Teknis Pendamping

#### 13.2.1 Kriptografi & Batas Keamanan PIN Kasir POS Offline
- **Kunci Non-Extractable**: Sifat *non-extractable* `CryptoKey` melindungi kunci di memori peramban, bukan PIN 6 digit dari serangan salinan berkas lokal (*disk extraction*).
- **Mitigasi Berlapis**:
  1. Penerbitan kuota sewa transaksi offline bertanda tangan server (*server-signed offline quota lease*).
  2. Pengikatan otentikasi fisik WebAuthn/Passkey platform authenticator.
  3. Penguncian total (*hard lock*) setelah masa berlaku cache offline melampaui 7 hari kalender.
  4. Penandaan transaksi dengan kode `Revoked Manager PIN Used Offline` dan `Anomaly Flag` saat PIN yang telah dicabut digunakan secara offline.

#### 13.2.2 Perpindahan Cabang Pengguna & Deteksi Akun Ganda
- Eksekusi pemindahan cabang pengguna (*Move user to another branch*) memperbarui versi konteks (`context_version`).
- Sistem menolak perpindahan jika pengguna memiliki shift kasir aktif atau sesi *Cover Shift* yang belum ditutup.
- Draf transaksi yang ditinggalkan dialihkan otomatis ke Manajer Cabang asal atau Tenant Admin.
- Sistem menerapkan keunikan email aktif secara global (`1 Email = 1 Tenant`) melalui partial unique index `uq_users_email_active`, menolak duplikasi lintas tenant dengan HTTP `409 Conflict` (`EMAIL_ALREADY_REGISTERED_GLOBALLY`) dan pesan netral.

#### 13.2.3 Otomasi Penjadwalan Siklus Langganan
- Pekerja latar (*cron worker*) memproses peralihan status langganan secara otomatis:
  - **Paket Trial**: Hari ke-14 $\to$ *Suspended Read-only* (30 hari dengan pengingat H-15, H-7, H-3, H-1) $\to$ *Hard Suspended* (30 hari) $\to$ *Hard Purge*.
  - **Paket Berbayar**: Hari 1–7 (*Grace Period*) $\to$ Hari 8–67 (*Suspended Read-only* 60 hari dengan pengingat H-30, H-14, H-7, H-3, H-1) $\to$ *Hard Suspended* (90 hari) $\to$ Arsip Dingin *S3/R2 Glacier* (10 tahun).

---

### 13.3 Keputusan Produk Final (Penutupan 11 Isu Strategis)

Seluruh 11 butir isu strategis (*Open Items*) telah ditetapkan keputusannya secara definitif:

| No | Topik Isu Strategis | Status Keputusan | Ringkasan Kebijakan & Rujukan Teknis |
| :-: | :--- | :---: | :--- |
| **1** | **Valuasi HPP & Stok Negatif** | Dikunci (Tunduk Gate 1) | Menggunakan metode *Moving Average per Cabang* sesuai PSAK 202. Menjaga nilai HPP saat stok negatif dan mencatat selisih pemulihan ke akun variansi HPP ([PRD 05 §6.6](./05-alur-inventory-purchasing-finance-payroll.md)). |
| **2** | **Redaksi PII (UU PDP vs UU KUP)** | Dikunci (Tunduk Gate 1) | Menggunakan keyed hash HMAC-SHA256 (`pseudonym_id`) untuk relasi database, token `Redacted-[UUIDv7]` untuk antarmuka/ekspor, dan mengisolasi NIK/NPWP ke tabel terenkripsi `tax_compliance_vault` demi retensi pajak 10 tahun ([PRD 08 §7.6](./08-standar-ui-ux-dan-metrik.md)). |
| **3** | **Retensi & Purge Data Tenant** | Dikunci | Akun Trial non-upgrade di-*hard-purge* 30 hari pasca-*Hard Suspended*. Akun berbayar dipaketkan ke dalam berkas arsip terenkripsi setelah 90 hari pasca-*Hard Suspended* dan disimpan di *Cold Storage Glacier* 10 tahun ([PRD 08 §7.5](./08-standar-ui-ux-dan-metrik.md)). |
| **4** | **Penggajian Entitas PT/CV** | Dikunci | Kolom manual PPh 21 dan BPJS terhubung COA cabang pada MVP v1.0. Batas pemotongan piutang kasir $\le 50\%$ gaji bulanan ditegakkan otomatis sesuai PP 36/2021 ([PRD 05 §6.7](./05-alur-inventory-purchasing-finance-payroll.md)). |
| **5** | **Bahasa Antarmuka Kasir & Gudang** | Dikunci | Lokalisasi dini Bahasa Indonesia (`id.json`) diaktifkan sejak v1.0 pada aplikasi kasir POS dan layar operasional gudang ([PRD 01](./01-ringkasan-tujuan-dan-peran.md)). |
| **6** | **Penerimaan Parsial (PO vs Bill)** | Dikunci | Memisahkan status dokumen PO (`Partially Received → Fully Received`) dari status tagihan *Supplier Bill* (`Pending Verification 3-Way Match → Approved → Paid`) ([PRD 05 §6.6](./05-alur-inventory-purchasing-finance-payroll.md)). |
| **7** | **Mitigasi Hambatan Eskalasi** | Dikunci | Menampilkan banner rekomendasi penyesuaian limit persetujuan atau penunjukan Deputy jika eskalasi $> 15$ item/hari selama 3 hari kerja berturut-turut ([PRD 03 §6.2](./03-alur-onboarding-dashboard-dan-approval.md)). |
| **8** | **Login Non-Email Operator Lapangan** | Dikunci | Mendukung kombinasi `tenant_slug` + `username/Staff ID` + kata sandi untuk Kasir POS dan Staf Gudang tanpa mewajibkan email pribadi ([PRD 12](./12-spesifikasi-login-tenant-dan-super-admin.md)). |
| **9** | **Pengawasan Auditor Email Tenant** | Dikunci | Pada entitas dengan $\ge 2$ Tenant Admin, pendaftaran email auditor eksternal bersifat opsional karena Co-Admin bertindak sebagai pengawas internal ([PRD 06](./06-alur-admin-controls-dan-matriks-sod.md)). |
| **10**| **Masa Pendinginan Reset PIN TA** | Dikunci | Pemulihan PIN Tenant Admin langsung membuka persetujuan transaksi reguler, namun menerapkan *24-Hour High-Risk Cooling Period* untuk 5 aksi kritis ([PRD 16 §2.2](./16-spesifikasi-halaman-admin-tenant.md)). |
| **11**| **Arsip Pajak vs Pembersihan DB** | Dikunci | Digabungkan ke butir #3: pembersihan database operasional dilakukan setelah pembuatan arsip dingin terenkripsi 10 tahun. |

---

### 13.4 Lampiran Log Keputusan Produk & Harmonisasi (v1.0-rc22 s.d. v1.0-rc31)

Tabel berikut mencatat keputusan arsitektural utama yang disahkan dalam iterasi rilis:

| Versi Rilis | Topik Perubahan Arsitektur | Ringkasan Keputusan & Implementasi | Dokumen Terdampak |
| :---: | :--- | :--- | :--- |
| **v1.0-rc22** | Audit Konkurensi DB, POS, & Fallback 0-HR | Mengaktifkan koneksi khusus `pgsql_audit` (`app_audit_writer`), isolasi transaksi *TenantScope*, formula *Partial Negative Moving Average*, tampilan sekali-pakai EOEK, tabel granular `pos_quarantined_items`, fallback payroll 0-HR/0-Akuntan, batas potongan upah $\le 50\%$ PP 36/2021, dan kalender libur sistem. | PRD 01–07, 09, 10, 11–14, Tech 00–08 |
| **v1.0-rc23** | Konsol Super Admin & CMS Terstruktur | Memusatkan spesifikasi Super Admin ke PRD 15 (`admin.japra.com`), mengadopsi Opsi B CMS terstruktur (*schema-locked* JSON) melalui koneksi terisolasi `app_platform_cms` (`NOBYPASSRLS`), menyelaraskan 5 peran platform internal, dan mengesahkan kelulusan Gate 3. | PRD 00, 02, 08, 09, 11, 15, Tech 00, 02–04, 06 |
| **v1.0-rc24** | Konsol Operasional Manajer Cabang | Memusatkan spesifikasi Manajer Cabang ke PRD 17 (`app.japra.com`): isolasi *Single-Branch Scope*, PIN POS Offline PBKDF2 $\ge 600$k, hak reset kredensial staf non-email, 10 varian sidebar saat rilis awal, limit persetujuan Level 1 $\le$ Rp 10.000.000, *Bulk Approve* 5 kriteria, dan *Cover Shift* maks. 12 jam. | PRD 00–02, 04–07, 09, 10, 16, 17, Tech 00, 02 |
| **v1.0-rc25** | Harmonisasi Error Kontrak & Hak Akses | Mendaftarkan 3 kode ke `SecurityErrorCode` (`SSO_USER_NOT_PROVISIONED`, `BRANCH_CONTEXT_MISMATCH`, `COVER_SHIFT_EXPIRED`), mengunci endpoint `force-close-shift` tetap aktif saat *Hard Suspended*, menambahkan `reason_code` pada `pos_quarantined_items`, membatasi *Bulk Approve* Manajer $\le 10\%$ batas, dan mendokumentasikan skema `employee_shortage_claims`. | PRD 00, 02, 08–10, 12, 14–17, Tech 00, 02–04, 06 |
| **v1.0-rc26** | Spesifikasi Portal Tenant Admin & Guardrails | Memusatkan portal Tenant Admin ke PRD 16 (13 varian sidebar, 4 whitelist route saat *Hard Suspended*), menstandardisasi endpoint `GET /api/dashboard/summary`, mewajibkan persetujuan status `WRITTEN_OFF` piutang kasir oleh Tenant Admin, dan menetapkan batasan TTL idempotensi Redis (*Lock TTL 120s*, *Response Cache TTL 24h*). | PRD 00, 03–05, 09, 10, 16, Tech 00, 02, 05 |
| **v1.0-rc27** | Pengerasan RLS Multi-Tenant & Protokol Darurat | Memisahkan pre-auth login via role `app_auth_lookup` berizin sempit, mengaktifkan `FORCE ROW LEVEL SECURITY` pada tabel `users`, menetapkan protokol *Emergency Stock Relocation* dengan BAP fisik, kalibrasi jam darurat tablet (RTC 1970) via PIN Manajer + EOEK fisik, melengkapi 7 kode `SecurityErrorCode`, mengunci formula $\text{Hard Cap} = 5 \times \text{Batas Manajer}$, dan menerapkan Redis lock pada background sync. | PRD 00, 04–07, 09, 10, 13, 14, 17, Tech 02, 04, 05 |
| **v1.0-rc28** | Harmonisasi Lintas 31 Dokumen, SSOT, RLS Xendit, & Edge POS | Menetapkan `1 Email = 1 Tenant` (`uq_users_email_active`) + unik per-tenant `staff_id`/`username`, menghapus override Pre-Lock Guard & mengizinkan Akuntan mengunci periode langsung, menutup celah Deputy pada *Owner Payroll* via tantangan 256-bit `AWAITING_AUDITOR_SIGN_OFF` + verifikasi `Auditor Email` Profil Ringan & masa tenang rotasinya, menyempurnakan DDNS `activeInventoryUnitsCount` (requester Gudang/Manajer), memperluas edge UI `web-pos` (QRIS intent *append-only* `pos_orders`, suspens konflik terlambat, Idle Lock 15m, *Zero-Quota Fallback* vs >72h Lock, rekonsiliasi 3 larik UUID), merangkum 8 peran cabang + 5 add-on, mendokumentasikan Light CQRS + `ShouldDispatchAfterCommit` + 3 Test Harness + Terraform IaC + indeks pra-RLS webhook + *partial failure* XenPayouts + pengalihan tautan Gate 3 ke `new_japra.pen`. | PRD 00–19, CHANGELOG, Tech 00–09 |
| **v1.0-rc29** | Penutupan Celah P0 SQL/RLS, Konflik QRIS Dua Arah, & Harmonisasi Kontrak | Menambahkan policy `users_auth_lookup_select` bagi `app_auth_lookup` di bawah `FORCE ROW LEVEL SECURITY`, memperluas izin `UPDATE` + proteksi kolom `activity_logs` & tabel PII bagi `app_compliance_worker`, menetapkan iterasi per-tenant `app_migrator`, memperbaiki urutan `resolve_xendit_webhook_tenant()` + keunikan global `xendit_external_id`/`xendit_id`, menambahkan `checkout_snapshot` & penanganan Kasus B konflik QRIS (`aborted_qris_intent_id`), mendaftarkan `FLAG_MANUAL_CLOCK_CALIBRATED` ke `pos_order_anomaly_audits` & `SecurityAuditEventType`, menambahkan klausul hapus 1-klik `is_sample_data = true`, mewajibkan `Auditor Email VERIFIED` H+0 untuk 5 aksi berisiko tinggi Solo-Admin Ketat, memperkuat audit + *Force Change Password & PIN* reset staf oleh BM, serta menyelaraskan 14 inkonsistensi lintas dokumen (`override_policy.mode: NONE`, Deputy opt-in PRD 17, Asset Disposal SSOT, preset "Atur Nanti", tabel Dexie `offline_orders`, kanal Reverb POS, status `OPEN` klaim kasir, 9 role DB, `new_japra.pen`, `Capabilities Dial`, PSAK 201/109, `packages/api-contract`, dan penomoran sub-bab). | PRD 00–09, 11, 13–19, CHANGELOG, Tech 00–02, 04, 06, 07, 09 |
| **v1.0-rc30** | Penutupan Celah P1 Akuntansi Gate 1 & Pelengkapan 7 Dokumen P2 | Melengkapi jurnal detail *Branch Transfer* (3 opsi selisih kurang + *Over-Received* + *Moving Average* 0% markup + eliminasi konsolidasi *Due To/Due From*), iuran BPJS porsi perusahaan & PPh 21 *Gross-Up*, pelunasan tunai klaim kasir (`cash-settlement`), *Opening Balance* (`3999`) & impor migrasi, Multi-UoM & PB1/Service Charge, *Refund* lintas shift POS, tab `SPT Pembetulan` (`TAX_RETROACTIVE_AMENDMENT_REQUIRED`), prorata & PPN SaaS, *Transfer Ownership*, rute `Profile > Security`, 5 spesifikasi halaman peran tersisa (`PRD 20`–`24`), ERD & DDL tabel inti PostgreSQL 16+ (`Tech 10`), serta integrasi *Sales Channels* + katalog API inti + Observability/DR Drill (`Tech 11`). | PRD 00–02, 04–06, 09, 11, 16, 18–24, CHANGELOG, Tech 00, 10, 11 |
| **v1.0-rc31** | Pelengkapan DDL Gate 1 & Harmonisasi Inkonsistensi Lintas Dokumen | Melengkapi DDL tabel global/platform (`plans`, `platform_users`, `platform_personal_access_tokens`, `demo_requests`, `public_site_contents`, `platform_audit_logs`), tabel master pihak (`suppliers`, `customers`, `employees`) & FK header transaksi, 9 tabel detail baris transaksi + `personal_access_tokens` + `pos_refunds`, `channel_sku_mappings` & `sales_channel_orders`, serta menyelaraskan format `OFF-{BRANCH}-{DEVICE}-{SEQ}`, kebijakan `ON DELETE` opsional, `branch_sell_price_override`, `uq_coa_tenant_code`, varian sidebar `PRD 20`–`24` vs `new_japra.pen`, dan indeks 39 dokumen (`GATE-1-SIGNOFF-BRIEF.md`). | PRD 00, 05, 09, 11, 18, 20–24, CHANGELOG, Tech 00, 03, 04, 07, 10, 11, GATE-1-SIGNOFF-BRIEF |

---

> 🔗 **Dokumen Terkait**:
> - [00-index-dan-changelog.md](./00-index-dan-changelog.md) · Indeks Utama & Riwayat Perubahan
> - [05-alur-inventory-purchasing-finance-payroll.md](./05-alur-inventory-purchasing-finance-payroll.md) · Alur Valuasi HPP & Formula Opname
> - [07-rbac-kontrak-backend-dan-rule-sod.md](./07-rbac-kontrak-backend-dan-rule-sod.md) · Kontrak API & Kode Respons Keamanan
> - [08-standar-ui-ux-dan-metrik.md](./08-standar-ui-ux-dan-metrik.md) · Standar Desain, WCAG 2.1 AA, & Retensi Data
> - [10-tabel-keputusan-sod.md](./10-tabel-keputusan-sod.md) · Matriks Tunggal Pemisahan Tugas (SoD)
> - [assets/new_japra.pen](../../assets/new_japra.pen) · Berkas Visual Master 10 Peran Sidebar
