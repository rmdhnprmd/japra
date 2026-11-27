# Gate 1 Sign-Off Brief: Validasi Akuntansi, Perpajakan, & Hukum (UU PDP / UU KUP)

> **Baseline Spesifikasi**: `v1.0-rc31`  
> **Rujukan Utama**: [PRD 09 §13.1](./prd-ui-ux/09-prasyarat-gate-v1-dan-lampiran.md) | [PRD 05](./prd-ui-ux/05-alur-inventory-purchasing-finance-payroll.md) | [PRD 08](./prd-ui-ux/08-standar-ui-ux-dan-metrik.md) | [Tech 04](./tech-stack/04-backend-database-orm.md) | [Tech 10](./tech-stack/10-skema-database-inti-dan-erd.md)  
> **Status**: Menunggu Pengesahan Formal sebelum Pembekuan Skema Basis Data (*Database Schema Freeze*)

---

## 1. Tujuan Dokumen

Tim pengembang JapraERP meminta pengesahan formal dari **Akuntan Eksternal / Konsultan Pajak** dan **Penasihat Hukum** atas 14 keputusan arsitektur inti. Pengesahan ini menutup **Gate 1** dan menjadi prasyarat wajib sebelum tim membekukan migrasi basis data produksi `v1.0`.

---

## 2. Bagian A — Validasi Akuntansi & Perpajakan (10 Butir)

Setiap butir di bawah merujuk pada rancangan jurnal, formula valuasi, dan kontrol buku besar di [PRD 05](./prd-ui-ux/05-alur-inventory-purchasing-finance-payroll.md) serta [Tech 10](./tech-stack/10-skema-database-inti-dan-erd.md).

| No | Topik Validasi | Rancangan Sistem JapraERP (`v1.0-rc31`) | Rujukan Regulasi / PSAK | Status Review |
| :-: | :--- | :--- | :--- | :---: |
| **A1** | **Pembukuan per Cabang & Konsolidasi SPT Badan** | Setiap transaksi cabang menjurnal ke `journal_entries` dengan `branch_id` wajib dan `DEFERRABLE` balance trigger (`Debit = Credit`). Laporan konsolidasi Tenant Admin bersifat *read-only* dan otomatis mengeliminasi akun dengan flag `is_interbranch_clearing = true` (`Due To / Due From`). | PSAK 201, SPT Badan (PT/CV) | `[ ] Setuju` `[ ] Revisi` |
| **A2** | **Penomoran Struk & Faktur Offline** | Transaksi kasir offline menghasilkan nomor sementara berawalan `OFF-{BRANCH}-{DEVICE}-{SEQ}` beserta `client_generated_uuid` (UUIDv7). Saat sinkronisasi, server mempertahankan jejak `OFF-...` sekaligus menautkan nomor seri faktur fiskal per cabang. | UU KUP, DJP | `[ ] Setuju` `[ ] Revisi` |
| **A3** | **e-Faktur PPN Transaksi Offline Lintas Tutup Buku** | Jika transaksi kasir offline tersinkronisasi setelah *Accounting Period Lock*: **(a)** sebelum tanggal 15 bulan berikutnya, sistem menerbitkan e-Faktur pada Masa Pajak asli; **(b)** setelah tanggal 15 bulan berikutnya, sistem mengalokasikan jurnal ke Masa Pajak berjalan, menandai `TAX_RETROACTIVE_AMENDMENT_REQUIRED`, dan mengarahkan Akuntan ke tab **SPT Pembetulan** untuk unggah bukti BPE DJP (`AMENDMENT_FILED`). | PER-03/PJ/2022, PMK 136/2023 | `[ ] Setuju` `[ ] Revisi` |
| **A4** | **Transfer Stok Antar-Cabang & Penyelesaian Selisih** | Pengiriman memakai valuasi **Moving Average** dengan markup **0%** melalui akun perantara `Due To / Due From Branch` (`is_interbranch_clearing = true`). Jika qty terima kurang dari kirim (*shortage*), sistem menyediakan 3 opsi penjurnalan final yang disetujui: **(1)** klaim kurir/pihak ketiga (`Piutang Klaim`), **(2)** beban susut cabang asal, atau **(3)** beban susut cabang tujuan, disertai lampiran BAP. | PSAK 202, PSAK 201 | `[ ] Setuju` `[ ] Revisi` |
| **A5** | **Penerimaan Fisik Berlebih (*Over-Received*)** | Pada GRN pembelian atau transfer antar-cabang yang menerima qty melebihi dokumen sumber, sistem memblokir kelebihan masuk tanpa otorisasi dan mewajibkan pembuatan dokumen penyesuaian / persetujuan berjenjang (atau pengembalian barang) agar buku besar persediaan tetap sinkron dengan *3-Way Match*. | PSAK 202 | `[ ] Setuju` `[ ] Revisi` |
| **A6** | **Valuasi Persediaan Moving Average & Saldo Negatif** | Sistem menghitung `avg_unit_cost` (`NUMERIC(19,4)`) per cabang per SKU. Saat stok menjadi negatif (akibat penjualan offline sebelum GRN tersinkronisasi): **(a)** bila `old_qty + in_qty < 0`, sistem mempertahankan `old_avg_unit_cost`; **(b)** bila `old_qty + in_qty >= 0`, sistem menetapkan `new_avg_unit_cost = in_cost` dan menjurnal selisih penutupan defisit ke akun **COGS Variance**. | PSAK 202, UU HPP | `[ ] Setuju` `[ ] Revisi` |
| **A7** | **Reklasifikasi GL Penjualan Offline Pasca-Opname** | Jika struk POS offline dengan `transaction_timestamp < line.counted_at` baru tersinkronisasi setelah opname fisik disetujui, sistem tidak mengurangi stok dua kali, melainkan menerbitkan antrean `opname_concurrent_offline_reviews` dan membukukan jurnal reklasifikasi `Debit: COGS / Credit: Inventory Shrinkage`. | PSAK 202 | `[ ] Setuju` `[ ] Revisi` |
| **A8** | **Pemotongan Upah atas Selisih Kas Fisik Kasir** | Selisih kas kurang (*cash shortage*) yang dibebankan ke kasir dicatat pada `employee_shortage_claims`. Pemotongan melalui modul penggajian dibatasi keras **$\le 50\%$ dari gaji bulanan** per periode; sisanya otomatis digulirkan (*carry-forward*) ke bulan berikutnya. Kasir juga dapat melunasi langsung secara tunai via fitur `cash-settlement`. | PP No. 36 Tahun 2021 Pasal 65 | `[ ] Setuju` `[ ] Revisi` |
| **A9** | **Penggajian MVP v1.0 (PPh 21 & BPJS)** | Sebelum kalkulator otomatis TER dirilis pada fase lanjutan, MVP v1.0 menyediakan kolom input manual PPh 21 (mendukung *Net* dan *Gross-Up*) serta iuran BPJS Kesehatan & Ketenagakerjaan (porsi karyawan dan porsi pemberi kerja sebagai beban perusahaan) yang terhubung ke COA cabang. | PP 58/2023, UU HPP, UU BPJS | `[ ] Setuju` `[ ] Revisi` |
| **A10** | **Tata Kelola *Executive Emergency Settlement* & *Owner Payroll*** | Pada tenant Solo-Admin Profil Ketat, pencairan gaji pemilik (`OWNER_PAYROLL`) dan 5 aksi berisiko tinggi wajib mengaktifkan `Auditor Email VERIFIED` sejak H+0. Pencairan `OWNER_PAYROLL` terkunci pada status `AWAITING_AUDITOR_SIGN_OFF` hingga Auditor Eksternal mengonfirmasi tautan tantangan kriptografis 256-bit sekali pakai (`APPROVED_FOR_DISBURSEMENT`). | Kontrol Internal & Tata Kelola Entitas | `[ ] Setuju` `[ ] Revisi` |

> **Catatan Tambahan untuk Konfirmasi Akuntan**:
> - Biaya MDR dan biaya transfer Xendit dijurnal sebagai beban operasional jasa pembayaran/bank sesuai **PSAK 201 & PSAK 109** ([Tech 09](./tech-stack/09-integrasi-payment-gateway-xendit.md)).
> - Migrasi saldo awal tenant menggunakan akun penyeimbang **`3999 Opening Balance Equity`** sebelum periode pertama dikunci ([PRD 05](./prd-ui-ux/05-alur-inventory-purchasing-finance-payroll.md) & [PRD 18](./prd-ui-ux/18-spesifikasi-halaman-akuntan.md)).

---

## 3. Bagian B — Validasi Hukum, UU PDP, & UU KUP (4 Butir)

Setiap butir di bawah merujuk pada [PRD 08 §7.5–7.6](./prd-ui-ux/08-standar-ui-ux-dan-metrik.md) dan [Tech 04 §2 & §6](./tech-stack/04-backend-database-orm.md).

| No | Topik Validasi | Rancangan Sistem JapraERP (`v1.0-rc31`) | Rujukan Regulasi | Status Review |
| :-: | :--- | :--- | :--- | :---: |
| **B1** | **Mekanisme Pseudonimisasi *Right to Erasure*** | Permintaan penghapusan data pribadi dijalankan oleh peran terisolasi `app_compliance_worker` (`app.allow_pii_redaction = 'true'`). Data PII pada `users`, `employees`, `customers`, `suppliers`, serta payload JSONB pada `activity_logs` dan `payout_batch_items` diganti dengan `pseudonym_id` (*keyed hash* **HMAC-SHA256** per tenant via Cloud KMS) untuk integritas relasi internal dan token acak **`Redacted-[UUIDv7]`** untuk tampilan antarmuka/ekspor. Kolom finansial dan audit inti tetap terkunci oleh trigger `enforce_immutable_audit_tables()`. | UU No. 27 Tahun 2022 (UU PDP) | `[ ] Setuju` `[ ] Revisi` |
| **B2** | **Mandat Retensi Pembukuan 10 Tahun vs Penghapusan Data** | Dokumen pembukuan dan faktur fiskal (PDF) milik tenant berbayar dipaketkan ke arsip terenkripsi di *Cold Storage* (S3/R2 Glacier) selama **10 tahun** setelah status *Hard Suspended* (90 hari). Mandat ini ditetapkan sebagai *legal obligation override* yang mengecualikan penghapusan fisik bukti pembukuan pajak. Akun Trial tanpa transaksi fiskal resmi di-*hard-purge* penuh 30 hari setelah *Hard Suspended*. | UU KUP Pasal 28 ayat (11) vs UU PDP Pasal 43–44 | `[ ] Setuju` `[ ] Revisi` |
| **B3** | **Isolasi Data NIK/NPWP (`tax_compliance_vault`)** | NIK dan NPWP wajib pajak dipisahkan dari tabel operasional ke tabel terenkripsi **`tax_compliance_vault`** (*envelope encryption* AES-256-GCM + Cloud KMS KEK) dengan kolom `retention_until` minimal +10 tahun dan referensi `pseudonym_id`. | UU PDP, UU KUP | `[ ] Setuju` `[ ] Revisi` |
| **B4** | **Klasifikasi RoPA & Pemulihan Pemilik Tunggal** | Sistem mencatat proses redaksi sebagai **pseudonimisasi (bukan anonimisasi)** dalam *Record of Processing Activities* (RoPA) tenant karena kunci HMAC disimpan terpisah di KMS. Pemulihan akun pemilik tunggal yang kehilangan akses 2FA/PIN mewajibkan verifikasi manual **4 dokumen hukum** (KTP, NIB, SIUP/izin usaha, Akta Pendirian/Perubahan) oleh tim kepatuhan platform. | UU PDP, Tata Kelola Kepatuhan | `[ ] Setuju` `[ ] Revisi` |

---

## 4. Bagian C — Lembar Pengesahan Formal (*Sign-Off*)

### 4.1 Pengesahan Akuntan Eksternal / Konsultan Pajak
- **Nama & Gelar / Nomor Izin**: `....................................................`
- **Kantor Akuntan / Konsultan**: `....................................................`
- **Keputusan**: `[ ] Disetujui Penuh`  `[ ] Disetujui dengan Catatan`  `[ ] Perlu Revisi`
- **Catatan / Syarat Khusus**:
  > *(Isi bila ada penyesuaian akun COA, perlakuan faktur pajak, atau formula valuasi)*
- **Tanggal & Tanda Tangan**: `.................................`

### 4.2 Pengesahan Penasihat Hukum (UU PDP & Kepatuhan Korporasi)
- **Nama & Gelar / Nomor Izin**: `....................................................`
- **Kantor Hukum / Legal Counsel**: `....................................................`
- **Keputusan**: `[ ] Disetujui Penuh`  `[ ] Disetujui dengan Catatan`  `[ ] Perlu Revisi`
- **Catatan / Syarat Khusus**:
  > *(Isi bila ada klausul DPA, syarat RoPA, atau penyesuaian retensi arsip)*
- **Tanggal & Tanda Tangan**: `.................................`

---

## 5. Daftar Lampiran Teknis Terkait

1. [PRD 05 — Inventory, Purchasing, Finance & Payroll](./prd-ui-ux/05-alur-inventory-purchasing-finance-payroll.md)
2. [PRD 08 — Standar UI/UX, Retensi Data & UU PDP](./prd-ui-ux/08-standar-ui-ux-dan-metrik.md)
3. [PRD 09 — Prasyarat Release Gates v1.0](./prd-ui-ux/09-prasyarat-gate-v1-dan-lampiran.md)
4. [Tech 04 — Backend, PostgreSQL RLS (9 Role) & Trigger Imutabilitas](./tech-stack/04-backend-database-orm.md)
5. [Tech 09 — Integrasi Payment Gateway Xendit & Jurnal MDR](./tech-stack/09-integrasi-payment-gateway-xendit.md)
6. [Tech 10 — ERD & DDL Basis Data Inti](./tech-stack/10-skema-database-inti-dan-erd.md)
