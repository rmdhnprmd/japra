# Bab 14 (Modul 11): Spesifikasi Halaman Publik, Landing Page & Profil Perusahaan – JapraERP

> **Bagian dari**: [PRD UI/UX – ERP/POS SaaS Multi-Cabang](./00-index-dan-changelog.md) · Versi 1.0-rc28  
> **Navigasi**: ← [10-tabel-keputusan-sod.md](./10-tabel-keputusan-sod.md) | [📋 Indeks Utama PRD](./00-index-dan-changelog.md) | [12-spesifikasi-login-tenant-dan-super-admin.md](./12-spesifikasi-login-tenant-dan-super-admin.md) →

---

## 1. Tujuan Produk & Ruang Lingkup

Dokumen ini menetapkan arsitektur informasi, pesan produk, dan perilaku interaksi antarmuka untuk **Halaman Muka Publik (*Public Homepage*) dan Profil Perusahaan** PT Japra Solusi Teknologi pada domain `japra.com`.

Halaman publik melayani tiga fungsi bisnis utama:
1. **Etalase Kredibilitas Teknologi**: Menampilkan keunggulan buku besar *double-entry*, ketahanan aplikasi kasir offline hingga 72 jam, dan isolasi data multi-tenant (PostgreSQL RLS).
2. **Katalog Modul Terintegrasi**: Menguraikan kapabilitas operasional (POS, persediaan moving average PSAK 202, akuntansi, pengadaan, dan penggajian) bagi pengambil keputusan B2B.
3. **Pintu Masuk Terpadu**: Menyediakan gerbang masuk bagi pengguna aktif (`/login`), pendaftaran mandiri (`/signup`), dan penjadwalan demo korporat (`#cta`).

---

## 2. Arsitektur Informasi Halaman Publik

Halaman publik menerapkan narasi sekuensial satu halaman (*single-page storytelling*) dengan navigasi jangkar (*anchor navigation*):

```text
Halaman Publik (Root URL: /)
├── 1. Global Sticky Header (Logo, Navigasi Jangkar, Tombol Masuk & Jadwalkan Demo)
├── 2. Hero Section (Nilai Utama H1, Subheadline Bisnis, Tombol CTA, Hero Motion Visualizer)
├── 3. Capabilities Dial (8 Jaminan Inti Operasional)
├── 4. Problem vs Solution Explainer (Rekap Manual vs Satu Sistem Terpadu)
├── 5. Profil Perusahaan PT Japra Solusi Teknologi (Visi, Misi, Rekam Jejak)
├── 6. Core Modules Suite (6 Modul Utama & Metrik Bisnis)
├── 7. Enterprise System Architecture Visualizer (Bukti Keandalan: Kasir ↔ Keamanan ↔ Buku Besar)
├── 7a. Social Proof & Testimonials (Logo Klien & Kartu Testimoni Dampak Bisnis)
├── 8. Matriks Paket Langganan (Trial, Basic, Business, Enterprise, Custom)
├── 9. Lead Capture / Formulir Permohonan Demo (Ajakan Penjadwalan Demo)
└── 10. Global Footer (Identitas Hukum, Tautan Ekosistem, Tautan Legal, Hak Cipta)
```

---

## 3. Spesifikasi Rinci Bagian Antarmuka

Setiap sub-bagian di bawah memisahkan **Copy Marketing** (bahasa Inggris eksekutif, bernada tegas, berfokus pada hasil bisnis) dan **Perilaku & Batasan UI**. Istilah teknis mendalam hanya ditempatkan pada **§3.7 Arsitektur Sistem** dan *micro-badge* pendukung untuk menjaga kredibilitas di hadapan tim IT dan auditor.

### 3.1 Global Sticky Header (`LandingHeader`)

**Copy Marketing:**
- **Navigasi Tengah (Desktop)**:
  - *Solutions & Modules* (`#modules`)
  - *Architecture* (`#architecture`)
  - *About Us* (`#about`)
  - *Pricing* (`#pricing`)
- **Aksi Kanan**:
  - Tombol Sekunder: `Sign In to ERP` (label ringkas mobile: `Sign In`) $\to$ `/login`
  - Tombol Primer: `Schedule Demo` (label ringkas mobile: `Demo`) $\to$ `#cta`

**Perilaku & Batasan UI:**
- Header menempel di atas layar (*sticky top-0*) dengan efek *backdrop-blur*; header bersembunyi saat pengguna menggulir melewati Hero dan muncul kembali saat menggulir ke atas.
- Tombol sekunder bergaya *outline/ghost*; tombol primer menggunakan tombol aksen berpendar.
- **Sisi Kiri**: Logo Japra Technologies dengan lencana versi (`v1.0`); klik menggulirkan halaman ke posisi teratas (`#top`).
- **Tampilan Mobile**: Navigasi desktop beralih ke *hamburger menu drawer* dengan pengunci gulir layar (*scroll lock*).

### 3.2 Hero Section (`HeroSection` & `HeroMotionGraphic`)

**Copy Marketing:**
- **Pill Badge**: `"MULTI-BRANCH CLOUD ERP & POS"`
- **Judul Utama (H1)**:
  - **Frasa Rotasi (3 kalimat)**:
    1. *"One source of truth."*
    2. *"Every branch in sync."*
    3. *"Books always balanced."*
  - **Penutup Tetap**: *"Multi-branch operations without friction."*
- **Deskripsi Nilai (*Subheadline*)**: *"Replace nightly spreadsheet reconciliations with one unified platform. Cashiers serve customers instantly—even offline—while warehouse stock, accounting, and branch approvals run automatically."*
- **Catatan Performa (*Micro-note*)**: `"Sub-10ms cart response · 72-hour offline continuity"`
- **Kelompok Tombol CTA**:
  - Primer: `Book a Business Demo` $\to$ menggulirkan layar ke formulir permohonan demo (`#cta`).
  - Sekunder: `See How It Works` $\to$ menggulirkan layar ke diagram arsitektur (`#architecture`).
- **Hero Motion Visualizer (`HeroMotionGraphic`)**:
  - *Eyebrow*: `"One unified platform, ten company roles"`
  - *Meta*: `"10 Roles · 24 Control Rules · Illustrative data"`
  - **5 Alur Interaktif**:
    1. **POS $\to$ General Ledger**: Memotong stok cabang serta membukukan kas dan HPP secara langsung dari transaksi kasir (tetap berjalan hingga 72 jam offline).
    2. **Procurement & 3-Way Match**: Mencocokkan PO, penerimaan gudang (GRN), dan tagihan pemasok sebelum menyetujui pembayaran secara berjenjang.
    3. **HR & Payroll**: Menghitung penggajian, PPh 21, dan BPJS secara otomatis sambil merahasiakan nominal gaji dari Manajer Cabang.
    4. **Sales & Live P&L**: Mengunci stok seketika untuk mencegah overselling sekaligus memperbarui piutang dan laba rugi cabang secara langsung.
    5. **Projects & Audit Trail**: Mencatat jam proyek ke jejak audit permanen dengan akses dukungan baca-saja maksimal 60 menit.
  - **2 Callout Pendukung**:
    1. **Tiered Approvals & 24 Control Rules**: *"Ten operational roles share one workspace with strict authority boundaries. The staff member who creates, verifies, and approves a transaction is never the same person."*
    2. **Automated Bookkeeping & Live Reporting**: *"Every POS sale, supplier bill, stock movement, and payroll run posts balanced entries immediately, updates PSAK 202 inventory value, and refreshes executive reports in real time."*

**Perilaku & Batasan UI:**
- Target *Largest Contentful Paint* (LCP) $\le 1.8\text{ detik}$; judul H1 tampil langsung pada markup HTML SSR awal tanpa disembunyikan di balik `opacity: 0`.
- Seluruh nominal Rupiah dan nomor struk/dokumen pada visualizer diberi label sebagai data ilustratif; rotasi dan animasi *Hero* menghormati `prefers-reduced-motion`.

### 3.3 Capabilities Dial (`CapabilitiesDialSection`)

**Copy Marketing:**
- **Judul Section**: *"Eight guarantees. One foundation."*
- **Intro**: *"Every POS sale, warehouse transfer, and financial entry runs on the same system—no end-of-day reconciliation required."*
- **8 Kartu Jaminan** (*Judul Bisnis* — *Bukti Ringkas* · *Tag*):
  1. **Books always in balance** — `Debit = credit` · `Finance`
  2. **Instant POS checkout** — `Sub-10ms cart` · `POS`
  3. **72-hour offline continuity** — `Sell offline` · `Offline`
  4. **PSAK 202 cost accuracy** — `Moving-avg COGS` · `Inventory`
  5. **Isolated company data** — `Tenant isolation` · `Security`
  6. **Zero duplicate charges** — `Safe offline sync` · `Reliability`
  7. **24 fraud-prevention rules** — `SoD & audit log` · `Governance`
  8. **Live branch P&L reports** — `Live margin & cash` · `Analytics`
- **Penutup (*Closing CTA*)**:
  - *Teks*: *"Every guarantee runs inside one system—end late-night spreadsheet reconciliations."*
  - *Tautan CTA*: `See the difference` $\to$ `#explainer`

**Perilaku & Batasan UI:**
- Menggantikan pita berjalan datar dengan dial silinder 3D interaktif (`CapabilitiesDial`) pada jangkar `#capabilities`.
- Heading dan struktur dasar dirender di server; GSAP `ScrollTrigger` diinisialisasi saat *idle* dan menghormati `prefers-reduced-motion`.

### 3.4 Komparasi Masalah vs Solusi (`ExplainerSection`)

**Copy Marketing:**
- **Judul Section**: *"From scattered spreadsheets to one unified ledger."*
- **Intro**: *"Three classic multi-branch bottlenecks—and how JapraERP eliminates them."*

| Conventional friction (Before) | With JapraERP |
| :--- | :--- |
| **Disconnected Records**: Cashiers run standalone apps, leaving finance teams to re-key daily summaries into spreadsheets every night. | **Instant Sync**: When online, every sale deducts branch stock and posts revenue and COGS within milliseconds. |
| **Stock Discrepancies**: Branches sell out-of-stock items because warehouse updates lag behind store traffic. | **Real-Time Stock Lock**: Inventory locks the moment an order enters, tracks goods in transit, and reconciles offline deltas automatically. |
| **Weak Oversight**: One person can raise a purchase order, receive goods, and approve payment without cross-checks. | **Enforced Approvals**: Twenty-four separation-of-duties rules block conflicting actions across every branch. |

**Perilaku & Batasan UI:**
- Berada pada jangkar `#explainer`. Kolom kiri memakai border putus-putus (*Before*); kolom kanan memakai kartu kaca (*With JapraERP*) dengan ikon panah transisi di layar desktop.

### 3.5 Profil Perusahaan PT Japra Solusi Teknologi (`AboutSection`)

**Copy Marketing:**
- **Judul Section**: *"Building the operating system for multi-branch business."*
- **Intro**: *"PT Japra Solusi Teknologi (Japra Technologies) builds JapraERP—the unified ERP and POS platform for growing multi-branch networks."*
- **Visi (`Our vision`)**: *"To become the primary operating system for multi-branch retail, distribution, and manufacturing networks across Southeast Asia."*
- **Misi (`Our mission`)**:
  1. Deliver enterprise-grade operations software without the cost or burden of on-premise servers.
  2. Maintain financial transparency and tax compliance through verified double-entry bookkeeping.
  3. Protect every company's data privacy through full encryption and strict tenant isolation.
- **Rekam Jejak (`Track record` / *Milestones*)**:
  - `FOUNDATION`: Designed a unified system core connecting storefront checkout and double-entry accounting in one flow.
  - `ARCHITECTURE`: Engineered isolated cloud infrastructure paired with a 72-hour offline-resilient POS.
  - `PRODUCTION (v1.0+)`: Launched the integrated JapraERP & POS platform for multi-branch retail, distribution, and service networks.

**Perilaku & Batasan UI:**
- Berada pada jangkar `#about`. Identitas badan hukum `PT Japra Solusi Teknologi` dirender langsung pada HTML SSR awal; tiga *milestone* tampil sebagai garis waktu horizontal di desktop dan vertikal di mobile.

### 3.6 Modul Unggulan Suite JapraERP (`ModulesSection`)

**Copy Marketing:**
- **Judul Section**: *"Six modules. One unified ledger."*
- **Intro**: *"POS, warehouse, accounting, executive BI, HR, and security—all connected to the same books."*
- **Daftar Modul (`MOD_01`–`MOD_06`)**:
  1. **MOD_01 – Finance & Automated Ledger**: Post every sales invoice, supplier bill, and POS receipt straight into balanced double-entry journals. · *Badge*: `100% Debit = Credit`
  2. **MOD_02 – High-Speed POS Terminal**: Run checkout with barcode scanning, shift controls, and up to 72 hours of offline continuity. · *Badge*: `< 10 ms cart · ≤ 50 ms p95 local · 72h offline`
  3. **MOD_03 – Multi-Branch Warehouse & COGS**: Manage stock across warehouses, compute PSAK 202 moving-average COGS per branch, and enforce 3-way matching. · *Badge*: `PSAK 202 Compliant`
  4. **MOD_04 – Real-Time Executive Dashboard**: Track gross margin, cash flow, and receivables aging across every branch without waiting for month-end close. · *Badge*: `Live P&L Visibility`
  5. **MOD_05 – HR, Shifts & Access Control**: Manage shift attendance, scope permissions per branch, and lock every action in a permanent audit log. · *Badge*: `Role-Based Controls`
  6. **MOD_06 – Multi-Tenant Cloud Security**: Operate from one secure portal with branch-bound access and strict data isolation per company. · *Badge*: `Per-Company Isolation`

**Perilaku & Batasan UI:**
- Berada pada jangkar `#modules` dengan tata letak bento grid 6 kolom; `MOD_01` dan `MOD_04` mengambil porsi lebar lebih besar dengan pratinjau visual mini (*Ledger Readout* dan *BI Readout*).

### 3.7 Visualizer Arsitektur Sistem (`ArchitectureSection`)

Section ini menjadi **etalase kredibilitas teknis** bagi tim IT, CTO, dan auditor internal untuk memverifikasi fondasi di balik klaim bisnis di atas.

**Copy Marketing:**
- **Judul Section**: *"How JapraERP works, from checkout counter to boardroom."*
- **Intro**: *"Three layers—branch terminals, security gateway, and ledger core—turn front-line transactions into executive reporting."*
- **Diagram 3 Lapisan**:
  - **Layer 1 – Branch devices & terminals**: POS Cashier Tablet, Barcode Scanner, Manager Desktop.
  - **Layer 2 – Verification & security gateway**: Idempotency-Key Check, 24 SoD Rules Engine, Laravel API.
  - **Layer 3 – Database & ledger core**: PostgreSQL 16 Multi-Tenant RLS, Append-Only Ledger, Redis Cache.
- **4 Langkah Alur Data**:
  1. **Checkout happens at the branch**: Cashiers process carts in under 10 ms. When connectivity drops, terminals queue transactions locally in `IndexedDB` and keep operating for up to 72 hours.
  2. **Gateway verifies every transaction**: `Idempotency-Key` prevents duplicate charges during sync, and the engine validates authority against `24 SoD rules` before posting.
  3. **Ledger core records in real time**: The core writes immutable double-entry journals, deducts branch inventory atomically (`SELECT ... FOR UPDATE`), and updates PSAK 202 moving-average COGS.
  4. **Leadership sees results instantly**: Gross margin, cash flow, and receivables aging stream straight to executive dashboards—with no month-end spreadsheet close.

**Perilaku & Batasan UI:**
- Berada pada jangkar `#architecture`. Diagram arsitektur terkunci di layar (*Pin & Scrub* GSAP) saat digulir melewati 4 langkah; animasi scrub dinonaktifkan otomatis ketika `prefers-reduced-motion` aktif.

### 3.7.1 Bukti Sosial & Testimoni Klien (`SocialProofSection`)

**Copy Marketing:**
- **Judul Section**: *"Trusted by multi-branch operators."*
- **Intro**: *"See how retail, F&B, and distribution teams replace late-night spreadsheet reconciliations with one unified ledger."*
- **Panduan Kutipan Testimoni**: Setiap kartu memuat nama klien, peran/jabatan, nama perusahaan beserta skala cabang, dan kutipan singkat ($\le 220$ karakter) dalam bahasa Inggris eksekutif yang menyoroti dampak operasional nyata—seperti tutup buku lebih cepat, kasir tetap beroperasi saat sinyal putus, akurasi HPP, atau penutupan celah pengadaan (tanpa istilah teknis developer).

**Perilaku & Batasan UI:**
- Komponen terstruktur (*schema-locked* Opsi B CMS pada seksi `'social_proof'`).
- **Logo Mitra & Klien**: Disajikan dari bucket CDN R2 publik (`/public-assets/...`).
- **Kontras & Tata Letak**: Memenuhi WCAG 2.1 AA (`zinc-300`/`zinc-400` di atas panel kaca gelap) dengan dimensi kontainer terkunci agar $\text{CLS} \le 0.05$.
- **Perenderan Sisi Server**: Dirender sebagai React Server Component memakai `GET /api/public/site-config` dengan fallback konstanta build yang aman.

### 3.8 Matriks Paket Langganan (*Subscription Tier Matrix*)

**Copy Marketing Section:**
- **Judul Section**: *"Plans that scale with your branches."*
- **Intro**: *"Start with a 14-day free trial, then pay per active branch."*
- **Label Penagihan Kartu (`billingNote`)**:
  - Trial: `Free · 14 days`
  - Basic: `Per active branch`
  - Business: `Per active branch`
  - Enterprise: `Custom contract`
  - Custom: `Custom quote`
- **Catatan Bawah**: *"Billed per active branch on monthly or annual cycles. Every plan includes 72-hour offline POS and strict per-company data isolation."*

Penagihan mengacu pada [PRD 06 §6.8](./06-alur-admin-controls-dan-matriks-sod.md#68-tagihan-billing--pengaturan-settings); tarif dan diskon tahunan mengacu pada katalog `Plans & Pricing` di Konsol Super Admin ([PRD 15 §3](./15-spesifikasi-konsol-super-admin-platform.md)).

#### A. Ringkasan Parameter & Kuota

| Parameter | Trial (14 Days) | Basic (SMB) | Business (Multi-Branch) | Enterprise (Corporate) | Custom (Bespoke) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Unit & Branch Quota** | 1 Unit · 1 Branch | Max. 2 Units · 4 Branches | Max. 3 Units · 9 Branches | By Contract | Tailored to Scope |
| **Active POS Quota** | Max. 2 Devices | Max. 2 / Branch (+ add-on devices) | Max. 5 / Branch (+ add-on devices) | By Contract | Tailored to Scope |
| **Business Unit Types** | Any 1 unit type | Retail & Service | 4 Business Types | All unit types | All types + Custom Flows |
| **Core ERP Modules** | Full (all core modules) | Full (all core modules) | Full (all core modules) | Full (all core modules) | Full + workflow customization |
| **Add-on Modules** | All 6 add-ons active | POS Only | All 6 Standard Add-ons | All 6 Standard Add-ons | Add-ons + Custom Industry Modules |
| **Offline POS Mode** | Included (Up to 72 Hours) | Included (Up to 72 Hours) | Included (Up to 72 Hours) | Included (Up to 72 Hours) | Included (Up to 72 Hours) |
| **SoD & Approval Controls** | Full + Sandbox Role | Single Manager Threshold | Multi-tier & 24 SoD Matrix | Full + Compliance Audit | Custom Governance Matrix |
| **Audit Export & API** | CSV Export (API Preview) | No Audit Export | Fast CSV Export | CSV, XLSX, API, SSO | SIEM Audit Streaming, BYOK KMS |
| **Support & SLA** | Standard Ticket | Standard Ticket | Priority Support | **24/7 Priority Support** ($\le 1\text{h}$) | **Dedicated Account Manager** ($\le 15\text{m}$) |
| **CTA Button** | *Start Free Trial* | *Choose Basic* | *Choose Business* | *Contact Enterprise* | *Book Architecture Call* |

#### B. Daftar Fitur per Kartu Paket (*Pricing Card Checklist*)

1. **Trial (14 Days — No Credit Card)** — *Test every module risk-free for 14 days.*
   - 1 Business Unit & 1 Branch (choose any 1 of 4 business unit types).
   - Max. 2 physical cashiers + `SANDBOX-POS-01` virtual terminal.
   - All core modules and 6 add-ons active: 72-hour Offline POS, Manufacturing, Projects, CRM & Loyalty, Assets, and Sales Channels.
   - 8-role branch sandbox simulation.
   - Full SoD controls, custom roles, CSV audit export, and API/SSO preview.
   - Standard ticket support.

2. **Basic (SMB)** — *Fast checkout and clean books for growing retail or service outlets.*
   - Max. 2 Business Units (Retail and Service) and up to 4 Branches.
   - Max. 2 cashiers per branch (+ add-on seats available).
   - All core ERP modules: Automated Ledger, PSAK 202 Inventory, Sales, Purchasing, and HR & Payroll.
   - 72-hour Offline POS add-on (5 other add-ons locked).
   - 8 built-in roles with single-level Manager threshold approval.
   - Standard ticket support.

3. **Business (Multi-Branch · Most Popular)** — *Full control across up to 9 branches with multi-tier approvals.*
   - Max. 3 Business Units (Retail, Service, Manufacturing, Agency) and up to 9 Branches.
   - Max. 5 cashiers per branch (+ add-on seats available).
   - Core modules + all 6 Standard Add-ons: 72-hour Offline POS, Manufacturing BOM/WO, Projects & Timesheets, CRM & Loyalty, Assets & Maintenance, and Sales Channels.
   - 24 separation-of-duties (SoD) rules, multi-tier approvals, and custom roles.
   - Fast CSV audit export.
   - Priority Support.

4. **Enterprise (Corporate)** — *System integrations, full compliance audits, and 24/7 response guarantees.*
   - Contract-sized Business Units, Branches, and POS devices.
   - All modules across every business unit type.
   - REST API, Webhooks, and Enterprise SSO (SAML 2.0 / OIDC).
   - Scheduled CSV/XLSX exports and Compliance Audit.
   - **24/7 Priority Support** (SLA $\le 1\text{ hour}$).

5. **Custom (Bespoke)** — *Tailored architecture, industry modules, and custom governance.*
   - Tailored Business Units, Branches, and POS quotas.
   - All Enterprise features plus custom industry modules and workflows.
   - Bespoke approval governance matrix aligned to corporate structure.
   - SIEM/S3 Audit Streaming and **BYOK KMS** encryption.
   - **Dedicated Account Manager** (SLA $\le 15\text{ minutes}$).

**Perilaku & Batasan UI:**
- Berada pada jangkar `#pricing`; Tabel A (*Ringkasan Parameter & Kuota*) dapat dibuka-tutup melalui komponen pengungkapan terlipat (`PricingMatrixDisclosure`).
- **Perilaku CTA**: Tombol Enterprise dan Custom menggulirkan halaman secara halus (*smooth scroll*) ke formulir permohonan demo (`#cta`) dengan pilihan paket terisi otomatis (*pre-filled*). Tombol Trial (`/signup`), Basic (`/signup?plan=basic`), dan Business (`/signup?plan=business`) mengarahkan pengguna ke alur pendaftaran mandiri.

### 3.9 Formulir Permohonan Demo (`CtaSection`)

**Copy Marketing:**
- **Judul Section**: *"See every branch in one unified ledger."*
- **Deskripsi**: *"Tell us about your branch footprint and operational priorities. Our team will tailor a walkthrough to your workflows."*
- **Label Pilihan Paket (`plan_interest`)**: `General` (`general`), `Enterprise` (`enterprise`), `Custom` (`custom`).
- **Tombol Submit**: `Schedule Demo`

**Perilaku & Batasan UI:**
- Berada pada jangkar `#cta` dengan target waktu respons pengiriman formulir $< 2\text{ detik}$.
- **Kolom Input Formulir**: Full name, Company name, Email, WhatsApp / Phone, Branch count (`1`, `2–5`, `6–20`, `>20`), Primary need, dan Plan interest (`plan_interest`).
- **Keamanan & Validasi**: Dilindungi Cloudflare Turnstile / *honeypot* dan pembatasan laju (*rate limiting*) maksimal 3 pengiriman/jam per IP.
- **Penyimpanan Data**: Permohonan disimpan ke tabel `demo_requests` dan ditindaklanjuti tim internal melalui modul `Tenants > Demo Requests / Leads` di Konsol Super Admin Platform ([PRD 15](./15-spesifikasi-konsol-super-admin-platform.md)).

### 3.10 Global Footer (`LandingFooter`)

**Copy Marketing:**
- **Tagline Ringkas**: *"One control system for multi-branch growth across Indonesia."*

**Struktur & Tautan:**
- **Informasi Merek**: Logo resmi, keterangan badan hukum `PT Japra Solusi Teknologi` (`Japra Technologies`), dan alamat kantor operasional.
- **Tautan Ekosistem**: `Documentation` (`/docs`), `Changelog` (`/changelog`), `System Status` (`https://status.japra.com` — *Public Status Page* eksternal di luar codebase `web-erp`), dan `ERP Portal` (`/login`).
- **Tautan Legal**: `Privacy Policy (UU PDP)` (`/privacy`), `Terms of Service (SaaS SLA)` (`/terms`), dan `Security Statement` (`/security`).
- **Hak Cipta**: `© 2026 PT Japra Solusi Teknologi. All rights reserved.`

---

## 4. Standar Desain Visual, Smooth Scrolling & Animasi GSAP

### 4.1 Token Visual Dark Glassmorphism
Mengacu pada [PRD 08](./08-standar-ui-ux-dan-metrik.md), halaman publik menerapkan tema **Enterprise Dark Glassmorphism**:
- **Latar Belakang**: `#05060a` (Deep Slate) dengan gradien pendaran ambient indigo (`#6366f1`) dan emerald (`#10b981`).
- **Panel Permukaan**: `rgba(255, 255, 255, 0.03)` dengan border tipis `rgba(255, 255, 255, 0.08)` dan *backdrop-blur* 16px–24px.
- **Tipografi**: Font sans-serif Inter untuk teks umum dan font monospaced JetBrains Mono / Geist Mono untuk metrik teknis.
- **Kontras WCAG 2.1 AA**: Rasio kontras teks terhadap latar gelap minimal **4.5:1** (menggunakan teks berwarna `zinc-300` / `zinc-400`).

### 4.2 Mesin Smooth Scrolling (Lenis)
Halaman publik menggunakan pustaka **Lenis** (`lenis/react`) untuk transisi gulir yang halus:
- `lerp`: `0.08` – `0.1` (inersia responsif).
- `duration`: `1.2s` untuk navigasi jangkar menu.
- `smoothTouch`: `false` (mempertahankan gesture sentuh native 120Hz pada perangkat layar sentuh).
- **Integrasi Siklus Frame dengan GSAP Ticker**:
  ```typescript
  const lenis = new Lenis({ lerp: 0.09, smoothWheel: true });
  lenis.on("scroll", ScrollTrigger.update);
  gsap.ticker.add((time) => {
    lenis.raf(time * 1000);
  });
  gsap.ticker.lagSmoothing(0);
  ```

### 4.3 Spesifikasi Animasi GSAP & ScrollTrigger
Animasi diatur menggunakan **GSAP 3.x** dan hook `@gsap/react` `useGSAP`:
1. **Isolasi Lifecycle DOM**: Seluruh inisialisasi animasi wajib dibungkus hook `useGSAP(() => { ... }, { scope: containerRef })` guna memastikan pembersihan memori (*cleanup*) berjalan otomatis saat berpindah halaman.
2. **Pola Animasi Utama**:
   - *Hero Entrance*: Animasi berjenjang (*staggered*) untuk judul, deskripsi, dan tombol CTA.
   - *Interactive Pin & Scrub*: Diagram arsitektur terkunci di tengah layar saat digulirkan, sementara garis alur data bertransisi proporsional terhadap jarak gulir.
   - *Batch Reveal Modul*: Kartu modul muncul berurutan saat memasuki 85% area pandang.
   - *Parallax Ambient Glow*: Efek cahaya latar bergerak dengan kecepatan 0.3x–0.5x kecepatan gulir.
   - *Numeric Counter Sync*: Penghitung angka aktif saat elemen memasuki 80% area pandang.
3. **Optimasi Performa GPU**:
   - Animasi dibatasi hanya pada properti `transform` dan `opacity` guna mencegah *layout reflow*.
   - Mengaktifkan `will-change: transform` atau `force3D: true` pada elemen animasi kontinu.
   - Jika pengguna mengaktifkan mode hemat gerak (*prefers-reduced-motion*), sistem menonaktifkan animasi scrub dan menampilkan konten secara langsung.

---

## 5. Arsitektur Repositori Monorepo

Frontend membagi arsitektur ke dalam 2 target build mandiri:
1. **`frontend/apps/web-pos` (Aplikasi Kasir PWA Mandiri)**: Aplikasi kasir (`pos.japra.com`) dipisahkan sebagai aplikasi *Client-Only PWA* (`@serwist/next`). Pemisahan ini menjaga manifest Service Worker tetap ramping guna mendukung operasional offline 72 jam dan memenuhi target latensi Gate 5 ($p95 \le 2.0\text{ detik}$ *warm load*).
2. **`frontend/apps/web-erp` (Aplikasi Terintegrasi)**: Menggabungkan rute publik `(public)` (`japra.com`), ruang kerja ERP `(erp)` (`app.japra.com`), dan konsol platform `(super-admin)` (`admin.japra.com`) dalam satu Next.js App Router yang diatur oleh `middleware.ts` berbasis hostname dengan cookie sesi terisolasi per domain (`japra_erp_session` vs `japra_admin_session`).
3. **Paket Bersama (`frontend/packages/*`)**: Pustaka komponen `packages/ui`, kontrak tipe `packages/api-contract`, fungsi utilitas `packages/shared`, dan kamus dwibahasa `packages/i18n` dipakai bersama oleh kedua aplikasi.

---

## 6. Strategi Server-Side Rendering (SSR), SEO, & Caching

### 6.1 Pola React Server Components (RSC)
- **Bukan Client-Only SPA**: Halaman muka (`page.tsx`) tidak memuat direktif `"use client"`. Dokumen HTML awal dibentuk utuh di server (*Server-Side Rendered*).
- **Server Shell**: Komponen struktural (`AmbientBackground`, `HeroSection`, `AboutSection`, `ModulesSection`, `SocialProofSection`, `PricingSection`, `LandingFooter`) berjalan sebagai React Server Components. Teks narasi, judul semantik H1–H3, dan profil badan hukum terkirim langsung dalam markup awal respons server.
- **Client Islands**: Direktif `"use client"` diisolasi hanya pada daun komponen interaktif: drawer navigasi mobile, visualisasi interaktif Lenis/GSAP, dan formulir permohonan demo.

### 6.2 Manajemen Konten Terstruktur (Opsi B) & Revalidasi ISR
- **Konten Terstruktur**: Teks editorial profil perusahaan dikelola melalui modul **`Public Site & Company Profile`** di Konsol Super Admin Platform ([PRD 15 §4.4](./15-spesifikasi-konsol-super-admin-platform.md)) dan disimpan sebagai JSON tervalidasi pada tabel `public_site_contents`. Selektor CSS animasi GSAP/Lenis tetap dikunci di kode frontend untuk menjaga $\text{CLS} \le 0.05$.
- **Pengambilan Data Server & On-Demand ISR**: Halaman publik memuat konfigurasi situs melalui endpoint *stateless* **`GET /api/public/site-config`** di Server Component menggunakan tag revalidasi Next.js (`next: { tags: ['public-site'] }`).
- **Pembersihan Cache Seketika**: Penekanan tombol **`Publish & Revalidate Cache`** di konsol admin memicu revalidasi tag Next.js (`revalidateTag('public-site')`) dan pembersihan cache Cloudflare Edge CDN tanpa memerlukan kompilasi ulang kode.
- **Larangan Akses Basis Data Langsung**: Server Component Next.js dilarang mengakses basis data PostgreSQL secara langsung; seluruh data dinamis diambil melalui endpoint Laravel API.

### 6.3 Optimasi SEO & Metadata Server
- **Metadata API**: `page.tsx` mengekspor metadata server yang merender judul `<title>`, `<meta name="description">`, canonical URL, tag OpenGraph, dan Twitter Card langsung di tag `<head>` HTML.
- **Structured Data JSON-LD**: Markup respons menyertakan blok `<script type="application/ld+json">` untuk skema `Organization` (PT Japra Solusi Teknologi) dan `SoftwareApplication` (JapraERP).
- **Berkas Perayap**: Menyediakan `robots.ts` dan `sitemap.ts` untuk mengizinkan indeksasi rute publik `(public)` sekaligus mengecualikan subdomain privat `app.*` dan `admin.*` via header `X-Robots-Tag: noindex, nofollow`.

### 6.4 Integritas Hidrasi & Isolasi Cookie Sesi
- **Pencegahan Hydration Mismatch**: Konten kritis *above-the-fold* tampil terbaca pada HTML SSR awal tanpa disembunyikan permanen di balik kelas `opacity: 0`. Struktur DOM awal konsisten antara server dan klien.
- **Stateless SSR Tanpa Cookie Sesi**: Rute publik `(public)` dilarang membaca atau menulis cookie sesi ERP/Admin (`japra_erp_session`, `japra_admin_session`). Sifat *stateless* ini mencegah kerentanan racun cache (*CDN Cache Poisoning*) pada Cloudflare Edge CDN.

---

## 7. Kriteria Mutu & Pengujian Pra-Rilis

Sebelum rilis produksi, halaman publik wajib memenuhi kriteria penerimaan berikut:
1. **Skor Performa Lighthouse**: $\ge 90$ untuk Desktop dan $\ge 80$ untuk Emulasi Seluler 4G (dengan skor SEO $\ge 95$).
2. **Cumulative Layout Shift (CLS)**: $\le 0.05$ (bebas pergeseran elemen tata letak saat font atau visual dimuat).
3. **Pengiriman Formulir Demo**: Waktu respons penyimpanan data permohonan demo $< 2\text{ detik}$.
4. **Integritas Tautan**: Tidak ada tautan rusak (404) pada header, footer, maupun tombol jangkar.
5. **Verifikasi Markup SSR**: Permintaan HTTP mentah (`curl -s https://japra.com`) wajib mengembalikan dokumen HTML utuh berisi profil hukum perusahaan, daftar modul, dan tag OpenGraph tanpa eksekusi JavaScript di peramban, serta menghasilkan **0 React Hydration Mismatch** pada konsol.
6. **Isolasi Cookie**: Respons HTTP halaman publik tidak memuat header `Set-Cookie` sesi privat.

---

> 🔗 **Dokumen Terkait**:
> - [00-index-dan-changelog.md](./00-index-dan-changelog.md) · Indeks Utama & Riwayat Perubahan
> - [02-arsitektur-informasi-dan-navigasi.md](./02-arsitektur-informasi-dan-navigasi.md) · Matriks Paket & Arsitektur Navigasi
> - [08-standar-ui-ux-dan-metrik.md](./08-standar-ui-ux-dan-metrik.md) · Standar Desain Visual & Aksesibilitas WCAG 2.1 AA
> - [12-spesifikasi-login-tenant-dan-super-admin.md](./12-spesifikasi-login-tenant-dan-super-admin.md) · Spesifikasi Autentikasi Pengguna
> - [15-spesifikasi-konsol-super-admin-platform.md](./15-spesifikasi-konsol-super-admin-platform.md) · Konsol Super Admin & Manajemen Konten Opsi B
