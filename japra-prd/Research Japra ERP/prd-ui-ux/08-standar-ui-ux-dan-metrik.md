> **Bagian dari**: [PRD UI/UX – ERP/POS SaaS Multi-Cabang](./00-index-dan-changelog.md)  
> **Navigasi**: ← [07-rbac-kontrak-backend-dan-rule-sod.md](./07-rbac-kontrak-backend-dan-rule-sod.md) | [📋 Indeks Utama PRD](./00-index-dan-changelog.md) | [09-prasyarat-gate-v1-dan-lampiran.md](./09-prasyarat-gate-v1-dan-lampiran.md) →

## 7. Status Sistem, Penanganan Sesi, & Pola Antarmuka Umum

### 7.1 Pola Status Komponen Antarmuka
- **Empty State**: Menampilkan teks penjelasan ringkas dan satu tombol tindakan awal yang disarankan.
- **Loading State**: Menyajikan animasi kerangka (*skeleton shimmer*) untuk daftar data dan kartu, serta indikator putar (*spinner*) pada tombol aksi.
- **Error State**: Menjelaskan akar masalah dan langkah perbaikan konkret tanpa menampilkan pesan kesalahan teknis mentah (*raw stack trace*).

### 7.2 Perlindungan Rute, Akses Ditolak, & Pembaruan Hak Akses Real-Time
1. **Akses Ditolak (*Route Guard*)**:
   - Tautan langsung (*deep-link*) menuju modul di luar paket langganan menampilkan halaman penolakan: **`"This module is not included in your current plan. Contact your Tenant Admin to upgrade."`** (`rule_code: MODULE_NOT_IN_PLAN`).
   - Tautan menuju modul yang tidak diaktifkan pada cabang menampilkan pesan: **`"This module is not active in your branch."`**
2. **Pembaruan Konteks Pengguna (*Session Guard*)**:
   - Jika hak akses, penugasan cabang, atau masa penunjukan *Deputy Approver* berubah saat sesi aktif (server merespons `409 Conflict` dengan `rule_code: BRANCH_CONTEXT_CHANGED`), antarmuka memunculkan dialog modal pemblokir: **`"Your role or branch assignment has been updated"`**.
   - Tombol tunggal **`"Reload workspace"`** memuat ulang sesi dan mengarahkan pengguna ke halaman utama peran barunya.

### 7.3 Pengaman Perubahan Input & Idempotensi Aksi
1. **Pencegahan Kehilangan Data (*Unsaved Changes Guard*)**:
   - Formulir kompleks (*Stock Opname*, *Goods Received*, *Purchase Order*, *Journal Entries*, dan *Payroll*) memantau status modifikasi (*dirty state*).
   - Upaya perpindahan rute atau penutupan tab memicu dialog konfirmasi: `"You have unsaved changes"`, disertai mekanisme penyimpanan draf otomatis.
2. **Idempotensi Tombol Aksi**:
   - Tombol mutasi transaksi dan persetujuan (`Approve`, `Reject`, `Verify`, `Pay`, `Close Register`, `Submit`) langsung beralih ke status *disabled + loading* pada ketukan pertama.
   - Frontend menyertakan header `Idempotency-Key` (UUIDv7) untuk mencegah pengiriman ganda (*double-submit*).
   - Pada endpoint sinkronisasi POS offline (`POST /api/pos/sync`), header `Idempotency-Key` mengamankan transport batch HTTP, sedangkan payload membawa `client_generated_uuid` unik untuk tiap transaksi.

### 7.4 Saluran Notifikasi Sistem
Sistem mengirimkan notifikasi operasional melalui tiga saluran utama:
1. **In-App Notification**: Notifikasi langsung pada lonceng navigasi aplikasi.
2. **Email Transaksional**: Wajib aktif untuk persetujuan baru, eskalasi dokumen, peringatan SLA, dan status penagihan. Tenant Admin tidak dapat mematikan notifikasi eskalasi dan tagihan.
3. **Web Push Notification**: Pengingat tugas mendesak pada peramban web desktop dan tablet.

---

### 7.5 Siklus Penurunan Status Langganan & Kebijakan Retensi Data

Paket berbayar yang mengalami keterlambatan pembayaran melewati 3 tahapan penanganan bertahap:

```mermaid
flowchart LR
    A["Jatuh Tempo Pembayaran"] --> B["1. Grace Period (Hari 1–7)"]
    B --> C["2. Suspended Read-only (Hari 8–67)"]
    C --> D["3. Hard Suspended (Setelah Hari ke-67)"]
    D --> E["Tiered Purge / Cold Storage"]
```

#### Tahapan Penurunan Status Langganan
1. **Hari 1–7: Masa Tenggang (*Grace Period* — 7 Hari Kalender)**:
   - Sistem mengirimkan email pengingat pada hari ke-1, ke-3, dan ke-6.
   - Seluruh fungsi ERP dan transaksi POS beroperasi penuh.
   - Sidebar Tenant Admin menampilkan kartu status kuning: `"Payment overdue. [X] days left."` dengan tombol `"Pay now"`.
2. **Hari 8–67: Penangguhan Baca-Saja (*Suspended Read-only* — 60 Hari Kalender)**:
   - Sistem memblokir pembuatan transaksi baru dan penjualan POS baru.
   - Pengguna tetap dapat mengeksekusi tutup register (*Close Register*), mengarsipkan cabang untuk penyesuaian kuota, dan menyinkronkan transaksi kasir offline yang terjadi sebelum perangkat mendeteksi suspensi.
   - Pengguna tetap berhak membaca seluruh data dan mengekspor laporan.
   - Peringatan dikirimkan pada H-30, H-14, H-7, H-3, dan H-1 sebelum status beralih ke *Hard Suspended*.
   - Sidebar Tenant Admin menampilkan kartu status oranye: `"Subscription suspended. View and export only."`. Tombol mutasi di area konten dikunci (`+ Locked`).
3. **Setelah Hari ke-67: Pemblokiran Total (*Hard Suspended*)**:
   - Sistem memutus seluruh sesi aktif peran cabang (`403 SUBSCRIPTION_HARD_SUSPENDED`) dan menolak login baru staf cabang.
   - Sidebar Tenant Admin menampilkan kartu merah tua: `"Account hard-suspended. Billing, branch archiving, & data export only."`.
   - Tenant Admin hanya dapat membuka 4 area rute pemulihan:
     1. **`Billing`** (`/workspace/billing`): Melunasi tagihan dan memilih paket pemulihan.
     2. **`Units & Branches`** (`/workspace/units-branches`): Menjalankan pengarsipan unit/cabang, *Force Close Shift*, *Force Decommission Lost POS Device*, dan penyelamatan berkas darurat (`/api/pos/import-backup`).
     3. **`Settings > Data & Export`** (`/settings/data-export`): Mengunduh ekspor berkas data tenant.
     4. **`Settings > Account Security`** (`/settings/security`): Mengelola 2FA/MFA dan otorisasi sesi bantuan (*Support Session*).

#### Kebijakan Retensi & Pembersihan Data (*Tiered Purge*)
- **Akun Trial Non-Upgrade**: Basis data dibersihkan penuh (*hard-purged*) pada **30 hari setelah berstatus Hard Suspended** (total 74 hari sejak pendaftaran). Peringatan terkirim pada H-7 dan H-1.
- **Akun Berbayar**: Setelah **90 hari berstatus Hard Suspended**, sistem memaketkan data tenant ke dalam **Arsip Ekspor Final Terenkripsi**. Tautan unduhan dikirim ke Tenant Admin, dan berkas diarsipkan di penyimpanan dingin (*S3/R2 Glacier Cold Storage*) selama sisa masa retensi fiskal 10 tahun sebelum data aktif dihapus dari kluster PostgreSQL produksi.

---

### 7.6 Kepatuhan Privasi Data (UU PDP) & Retensi Pembukuan (UU KUP)

Sistem menyelaraskan hak subjek data (*Right to Erasure* UU PDP) dengan kewajiban penyimpanan pembukuan 10 tahun (UU KUP) melalui teknik **Pseudonimisasi Terseleksi (*Selective PII Redaction*)**:

1. **Konsistensi Relasi Data Internal (`pseudonym_id`)**:
   - Sistem mengubah nama, email, nomor ponsel, dan alamat fisik profil menjadi keyed hash `HMAC-SHA256(secret_per_tenant, PII_value)` yang disimpan di kolom `pseudonym_id`. Kunci rahasia dikelola pada *Key Management Service* (KMS).
   - Struktur relasi antar-tabel dan integritas *Foreign Key* tetap utuh tanpa mengekspos data pribadi mentah.
2. **Penyajian Data Eksternal, Ekspor, & Dokumen Cetak**:
   - Antarmuka pengguna, berkas ekspor, dan cetakan dokumen mengganti nilai pribadi dengan token acak unik per rekaman: `Redacted-[UUIDv7]`.
3. **Pembersihan Metadata & Penyimpanan Lokal**:
   - Data pribadi dihapus permanen dari seluruh kolom `JSONB` (`activity_logs`, `audit_metadata`, `pos_orders.snapshot`) dan penyimpanan lokal perangkat (`IndexedDB`). Sesi dan kredensial pengguna dicabut seketika.
4. **Isolasi Dokumen Perpajakan (`tax_compliance_vault`)**:
   - Sesuai Pasal 16 & 43 UU PDP juncto UU KUP, data identitas wajib pajak (NIK/NPWP) pada faktur pajak penjualan dan slip bukti potong gaji diisolasi ke dalam tabel arsip terenkripsi **`tax_compliance_vault`**.
   - Akses tabel ini dikunci khusus untuk audit pemeriksaan pajak resmi selama masa retensi 10 tahun.
   - Status pseudonimisasi didokumentasikan resmi pada *Record of Processing Activities* (RoPA) tenant.

---

## 8. Tata Letak Responsif & Adaptasi Platform

Antarmuka beradaptasi pada tiga kelompok perangkat fisik:
- **Desktop (Layar Lebar $\ge 1024$px)**: Tata letak penuh dengan sidebar desktop 280px (atau rail 64px) dan tabel data multi-kolom.
- **Tablet (Lebar 768px – 1023px)**: Dioptimalkan untuk alur kasir POS dan penerimaan barang gudang (*Goods Received*). Area sentuh tombol minimal 44x44px.
- **Ponsel Pintar (Lebar $\le 767$px)**: Dioptimalkan untuk kotak masuk persetujuan (*Approval Inbox*), pemantauan dashboard, dan notifikasi. Sidebar berubah menjadi menu geser samping (*drawer mobile* 320px). Tabel data horizontal bertransformasi menjadi susunan kartu vertikal (*card list*).

---

## 9. Standar Aksesibilitas WCAG 2.1 AA & Verifikasi Kinerja

### 9.1 Aksesibilitas WCAG 2.1 AA
- **Rasio Kontras**: Memenuhi batas kontras minimal **4.5:1** untuk teks standar dan **3.0:1** untuk komponen antarmuka aktif serta teks berukuran besar.
- **Navigasi Keyboard Penuh**: Seluruh tombol interaktif, menu, dan formulir dapat dioperasikan menggunakan tombol `Tab`, `Enter`, `Space`, dan `Escape`. Indikator fokus visual tampak tegas.
- **Pembeda Non-Warna**: Setiap indikator status wajib menyertakan ikon atau teks penjelas selain kode warna.
- **Audit Otomatis & Manual**: Evaluasi sebelum rilis wajib bebas dari temuan pelanggaran kritis pada pengujian otomatis `@axe-core` dan uji navigasi pembaca layar (*screen reader*).

### 9.2 Batas Ambang Kinerja Persentil (Gate 5)

| Antarmuka Pengguna | Kondisi Pemuatan | Target Latensi (Persentil 95) | Lingkungan Jaringan |
| :--- | :--- | :---: | :---: |
| **Aplikasi Kasir POS** | *Warm / Cached Load* (Service Worker aktif) | **$\text{p95} \le 2.0\text{ detik}$** | Lokal Tablet |
| **Aplikasi Kasir POS** | *Cold Load* (Inisialisasi Pertama) | **$\text{p95} \le 3.5\text{ detik}$** | Lokal Tablet |
| **Approval Inbox** | *Warm / Cached Load* | **$\text{p95} \le 2.0\text{ detik}$** | Seluler 4G |
| **Approval Inbox** | *Cold Load* (Inisialisasi Pertama) | **$\text{p95} \le 3.0\text{ detik}$** | Seluler 4G |

### 9.3 Metodologi Verifikasi Kinerja Dua Sumber
Pengujian sebelum rilis v1.0 GA menggabungkan dua instrumen pengukuran:
1. **Lighthouse CI (Pengujian Lab)**: Audit otomatis pada pipeline CI/CD untuk mendeteksi regresi metrik *Core Web Vitals* (FCP, LCP, CLS).
2. **Real User Monitoring / RUM (Pengujian Lapangan)**: Telemetri kinerja nyata pada lingkungan *staging* menggunakan instrumen pemantau performa.
3. **Profil Perangkat Acuan**: Pengujian POS mengacu pada spesifikasi fisik **Samsung Galaxy Tab A9** (prosesor MediaTek Helio G99 / setara, RAM 4 GB, Android 13, Google Chrome / WebView stabil).
4. **Toleransi Selisih Hasil Uji**: Selisih metrik persentil antara pengujian lab (*Lighthouse CI*) dan data lapangan (*RUM*) tidak boleh melampaui **30%**. Selisih $> 30\%$ mewajibkan analisis akar masalah terhadap pemblokiran *main-thread*, ukuran DOM, atau komputasi basis data lokal Dexie.js sebelum status kelulusan Gate 5 diberikan.

---

## 10. Penerapan Sistem Desain (*Design System*)

Sistem antarmuka dibangun di atas komponen Tailwind CSS dan repositori desain standar:
- Menggunakan token warna, tipografi, dan spasi yang seragam di seluruh modul.
- Komponen antarmuka baru wajib terdokumentasi dan diintegrasikan ke repositori desain bersama:
  - *Approval Timeline*: Penelusuran riwayat langkah persetujuan dokumen.
  - *SoD Warning Banner*: Peringatan dini potensi benturan pemisahan tugas.
  - *Context Bar*: Penanda konteks aktif (tenant, unit usaha, cabang, zona waktu, peran).
  - *Escalation Badge*: Penanda dokumen yang dialihkan akibat batas waktu SLA.
  - *Support Session Banner*: Penanda sesi bantuan kendali jarak jauh Super Admin.
  - *Subscription Status Card*: Penanda masa aktif dan status langganan penyewa.

---

## 11. Luaran Desain (*Deliverables*) & Penyelesaian Gate 3

Luaran desain antarmuka mencakup:
1. **Master Sidebar 10 Peran**: Seluruh desain 10 peran pada berkas master [`assets/new_japra.pen`](../../assets/new_japra.pen) dengan nomenklatur kanonik `00-Super-Admin-Sidebar.html` s.d. `09-Project-Management-Sidebar.html` telah selesai penuh (**Gate 3 resmi terpenuhi 100%**).
2. **Wireframe Alur Kerja**: Mencakup alur registrasi onboarding, dashboard operasional per peran, Approval Inbox, POS kasir, Goods Received, Purchase Order, dan penggajian.
3. **Mockup Presisi Tinggi (*High-Fidelity*)**: Layar prioritas MVP berdimensi responsif.
4. **Dokumentasi Komponen**: Spesifikasi teknis komponen UI baru.
5. **Prototipe Interaktif**: Simulasi alur persetujuan bertingkat dan penegakan SoD.
6. **Uji Kegunaan Lapangan**: Pengujian langsung bersama minimal 5 partisipan per peran utama (total $n \ge 25$ pengguna).

---

## 12. Metrik Keberhasilan Kuantitatif

### 12.1 Target Evaluasi Uji Kegunaan Pra-Rilis ($n \ge 25$ Partisipan Nyata)
- **Skor Kegunaan (*System Usability Scale*)**: Rata-rata **$\text{SUS} \ge 75$**.
- **Tingkat Penyelesaian Mandiri (*Unassisted Task Completion*)**: Minimal **80% per peran** dan **$\ge 85\%$ gabungan lintas peran** berhasil menuntaskan skenario kerja inti tanpa bantuan fasilitator, dengan **0 kegagalan fatal yang merusak data nominal uang atau stok**.
- **Kepatuhan Aksesibilitas**: **0 temuan pelanggaran kritis WCAG 2.1 AA** pada audit otomatis `@axe-core` dan uji keyboard.

### 12.2 Target Telemetri 90 Hari Pertama Produksi
- **Waktu Onboarding hingga Transaksi Pertama**: Persentil $\text{p90} \le 30\text{ menit}$ (median $\text{p50} \le 15\text{ menit}$).
- **Latensi Persetujuan per Langkah**: $\text{p50} \le 0.5\text{ hari kerja}$, $\text{p90} \le 0.8\text{ hari kerja}$, dan $\text{p95} \le 1.0\text{ hari kerja}$.
- **Pelanggaran SLA per Langkah**: $\le 5\%$ dari total langkah approval bulanan per tenant.
- **Siklus Lengkap Persetujuan (*End-to-End Approval Cycle Time*)**: Termasuk eskalasi 2 tingkat: $\text{p90} \le 1.5\text{ hari kerja}$ dan $\text{p95} \le 2.0\text{ hari kerja}$.
- **Kecepatan & Akurasi Kasir POS**: Mampu memproses **$\ge 3$ transaksi tunai per menit** per kasir dengan tingkat pembatalan se-shift (*same-shift void*) **$< 2\%$**.
- **Tingkat Tiket Bantuan Hak Akses / SoD**: **$< 5\%$** dari total tenant aktif bulanan.

---

> 🔗 **Dokumen Terkait**:
> - [00-index-dan-changelog.md](./00-index-dan-changelog.md) · Indeks Utama & Riwayat Revisi
> - [02-arsitektur-informasi-dan-navigasi.md](./02-arsitektur-informasi-dan-navigasi.md) · Arsitektur Navigasi & DDNS
> - [07-rbac-kontrak-backend-dan-rule-sod.md](./07-rbac-kontrak-backend-dan-rule-sod.md) · Matriks Hak Akses & Kontrak Backend
> - [09-prasyarat-gate-v1-dan-lampiran.md](./09-prasyarat-gate-v1-dan-lampiran.md) · Prasyarat Kelulusan Gate 1–5
> - [assets/new_japra.pen](../../assets/new_japra.pen) · Berkas Visual Master 10 Peran Sidebar
