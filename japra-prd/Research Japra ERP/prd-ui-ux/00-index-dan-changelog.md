# PRD UI/UX – ERP/POS SaaS Multi-Cabang

**Versi 1.0-rc31** · Status Prasyarat: Gate 3 Terpenuhi; Seluruh 39 Dokumen (Indeks + 24 Modul PRD + Changelog + 12 Modul Tech Stack + Gate 1 Sign-Off Brief) Lengkap, Konsisten, & Siap Pengesahan Gate 1 (Gate 1, 2, 4, 5 Menunggu Validasi Akhir).  
Dokumen ini mengatur arsitektur antarmuka dan pengalaman pengguna (*UI/UX*) untuk sistem ERP/POS SaaS multi-cabang. Sistem mempertahankan seluruh gaya visual, *design system*, komponen, dan tata letak yang sudah ada.

---

### Prasyarat (*Gate*) Menuju Rilis v1.0 (Final)

Urutan dan penomoran gerbang rilis ini merujuk langsung ke **Bab 13.1** ([`09-prasyarat-gate-v1-dan-lampiran.md`](./09-prasyarat-gate-v1-dan-lampiran.md#131-gerbang-kendali-mutu-menuju-rilis-v10)):

1. **Gate 1 – Validasi Akuntan Eksternal & Penasihat Hukum (§13.1 Gate 1)** *(Wajib sebelum pembekuan skema DB dan pemodelan jurnal)*:  
   Memvalidasi kesesuaian pembukuan cabang, akun perantara *Inter-branch Due To / Due From* pada *Branch Transfer*, penanganan *over-received*, jurnal reklasifikasi GL (`Debit: COGS`, `Credit: Stock Adjustment Variance`) untuk penjualan POS offline sebelum `line.counted_at`, penyelesaian selisih kas shift, PPN transaksi offline lintas masa buku (PKP), penomoran struk offline, otorisasi *Executive Emergency Settlement*, kepatuhan potong upah kasir terhadap PP 36/2021 ($\le 50\%$), input manual PPh 21 (PP 58/2023), serta retensi arsip pajak 10 tahun (UU KUP) vs redaksi data pribadi (UU PDP).
2. **Gate 2 – Simulasi Volume Eskalasi Harian (§13.1 Gate 2)** *(Wajib sebelum aturan v1.0 dikunci)*:  
   Menguji volume eskalasi otomatis ke Tenant Admin guna mencegah kejenuhan persetujuan (*approval fatigue*). Target kuantitatif: $p90 \le 15$ item/hari/tenant dan beban puncak $\le 25$ item/hari/tenant.
3. **Gate 3 – Penyelesaian Desain Sidebar Seluruh Peran (§13.1 Gate 3) — [TERPENUHI]**:  
   Memastikan ketersediaan kerangka visual sidebar untuk 10 peran sistem. Seluruh desain master 10 peran telah selesai 100% pada [`assets/new_japra.pen`](../../assets/new_japra.pen) dengan nomenklatur kanonik (`00-Super-Admin-Sidebar.html` [9 varian] hingga `09-Project-Management-Sidebar.html`).
4. **Gate 4 – Spesifikasi Token Desain & Audit Aksesibilitas WCAG 2.1 AA (§13.1 Gate 4)** *(Wajib sebelum rilis GA)*:  
   Mendokumentasikan token *Design System* dari Tailwind CSS (`globals.css` & `tailwind.config.ts`) dan pustaka Radix UI/shadcn. Melampirkan laporan kelulusan audit kontras WCAG 2.1 AA (navigasi keyboard, pembaca layar, urutan fokus) serta uji kegunaan pada 5 peran lapangan ($n \ge 25$).
5. **Gate 5 – Review Keamanan & Verifikasi Kinerja Persentil (§13.1 Gate 5)** *(Wajib sebelum rilis GA)*:  
   - **Keamanan**: Review formal kriptografi PIN offline PBKDF2 $\ge$ 600.000 iterasi, WebAuthn/TPM hardware-binding, token POS DPoP/signed-nonce, alokasi kuota offline multi-shift bertanda tangan server, 2FA/MFA Tenant Admin & Super Admin, sesi support 60 menit `SET LOCAL TRANSACTION READ ONLY` via *dedicated audit writer* `pgsql_audit`, dan pengujian PostgreSQL RLS `FORCE ROW LEVEL SECURITY`.
   - **Kinerja**: Verifikasi metrik Lighthouse CI & RUM pada profil tablet acuan (Samsung Galaxy Tab A9, RAM 4 GB, Android 13).
   - **Beban k6**: Uji endpoint `/api/pos/sync` (simulasi 200 tablet ber-jitter, kapasitas ingestion $\ge 500\text{ RPS}$, ACK 202 $p95 \le 500\text{ ms}$, komit asinkron $p95 \le 5\text{ detik}$) dan antrean *Approval Inbox* dengan 100 penyetuju serentak tanpa penurunan SLA.

---

### Status Rilis Terkini

> [!NOTE]
> Riwayat pembaruan versi sebelumnya (0.8, 0.9.x, hingga rc1–rc26) tersimpan lengkap di [**`CHANGELOG.md`**](./CHANGELOG.md).

#### Ringkasan Versi 1.0-rc31 (Pelengkapan DDL Gate 1 & Harmonisasi Inkonsistensi Lintas Dokumen)
* **Pelengkapan DDL Kanonik (`Tech 10`–`11`)**: Menambahkan DDL tabel global/platform (`plans`, `platform_users`, `platform_personal_access_tokens`, `demo_requests`, `public_site_contents`, `platform_audit_logs`), master pihak (`suppliers`, `customers`, `employees`) beserta FK pada header transaksi, tabel detail baris (`branch_transfer_lines`, `purchase_order_lines`, `goods_received_note_lines`, `supplier_bill_lines`, `sales_quotation_lines`, `sales_order_lines`, `sales_invoice_lines`, `credit_note_lines`, `payroll_batch_items`), `personal_access_tokens`, `pos_refunds`, kolom pengayaan `approval_items`, serta DDL `channel_sku_mappings` dan `sales_channel_orders` ([`Tech 10`](../tech-stack/10-skema-database-inti-dan-erd.md), [`Tech 11`](../tech-stack/11-integrasi-sales-channels-observability-dan-katalog-api.md)).
* **Penyelarasan Spesifikasi & Indeks 39 Dokumen**: Menyamakan format struk offline `OFF-{BRANCH}-{DEVICE}-{SEQ}` ([`Tech 03`](../tech-stack/03-frontend-dan-state-management.md)), mengklarifikasi `ON DELETE CASCADE` (`tenant_id`) vs `ON DELETE SET NULL` pada FK opsional (`users.branch_id`, `employees.branch_id`, `payment_transactions.branch_id`, `activity_logs.branch_id`) ([`Tech 04`](../tech-stack/04-backend-database-orm.md), [`Tech 07`](../tech-stack/07-testing-dan-qa.md)), menyelaraskan `branch_product_stocks.branch_sell_price_override` ([`PRD 05`](./05-alur-inventory-purchasing-finance-payroll.md)), memperjelas keunikan `uq_coa_tenant_code` untuk sub-akun cabang ([`PRD 18`](./18-spesifikasi-halaman-akuntan.md)), menyelaraskan rincian varian sidebar `PRD 20`–`24` dengan papan [`assets/new_japra.pen`](../../assets/new_japra.pen), serta mendaftarkan [`GATE-1-SIGNOFF-BRIEF.md`](../GATE-1-SIGNOFF-BRIEF.md) ke indeks utama.

#### Ringkasan Versi 1.0-rc30 (Penutupan Celah P1 Akuntansi Gate 1 & Pelengkapan 7 Dokumen P2)
* **Akuntansi Gate 1 & Operasional P1 (`PRD 02`, `04`–`06`, `16`, `18`)**: Melengkapi jurnal detail *Branch Transfer* (3 opsi selisih kurang + *Over-Received* + harga transfer *Moving Average* 0% markup + eliminasi konsolidasi *Due To/Due From*), iuran BPJS porsi perusahaan & PPh 21 *Gross-Up*, pelunasan tunai klaim selisih kasir (`cash-settlement`), saldo awal (*Opening Balance* `3999`) & impor migrasi CSV/XLSX, Multi-UoM & pajak PB1/Service Charge, alur *Refund* lintas shift POS, tab `SPT Pembetulan` (`TAX_RETROACTIVE_AMENDMENT_REQUIRED`), prorata & PPN tagihan SaaS, *Transfer Ownership*, dan rute `Profile > Security`.
* **Pelengkapan 5 Spesifikasi Halaman Peran Tersisa (`PRD 20`–`24`)**: Menerbitkan spesifikasi halaman lengkap untuk **Kasir POS** ([`PRD 20`](./20-spesifikasi-halaman-kasir-pos.md)), **Staf Purchasing** ([`PRD 21`](./21-spesifikasi-halaman-staf-purchasing.md)), **Staf Sales** ([`PRD 22`](./22-spesifikasi-halaman-staf-sales.md)), **Staf HR & Payroll** ([`PRD 23`](./23-spesifikasi-halaman-hr-payroll.md)), dan **Staf Manajemen Proyek** ([`PRD 24`](./24-spesifikasi-halaman-staf-proyek.md)) sehingga 100% dari 10 peran sistem kini memiliki spesifikasi antarmuka mandiri.
* **ERD/DDL Inti, *Sales Channels*, Katalog API, & Observability (`Tech 10`–`11`)**: Menerbitkan ERD lintas domain + DDL PostgreSQL 16+ untuk seluruh tabel inti ERP & *deferred balance trigger* ([`Tech 10`](../tech-stack/10-skema-database-inti-dan-erd.md)), serta arsitektur integrasi Shopee/Tokopedia/TikTok Shop, katalog endpoint operasional (termasuk `GET/POST /api/public/auditor-oversight/{token}`), stack Observability/Alerting/DR Drill, dan cakupan halaman legal/docs publik ([`Tech 11`](../tech-stack/11-integrasi-sales-channels-observability-dan-katalog-api.md)).

#### Ringkasan Versi 1.0-rc29 (Penutupan Celah P0 SQL/RLS, Konflik QRIS Dua Arah, & Harmonisasi Kontrak)
* **Hardening SQL/RLS & UU PDP (`Tech 04`, `Tech 07`)**: Menambahkan policy eksplisit `users_auth_lookup_select` bagi `app_auth_lookup` pada `users` agar pra-login tidak terblokir `FORCE ROW LEVEL SECURITY`, memperluas hak `UPDATE` + proteksi kolom inti `activity_logs` & tabel PII bagi `app_compliance_worker`, menetapkan iterasi per-tenant `app_migrator`, menyelaraskan FK `branch_id REFERENCES branches(id) ON DELETE CASCADE`, mendokumentasikan 9 role PostgreSQL, serta menambahkan klausul pembersihan 1-klik `is_sample_data = true` ([`PRD 13`](./13-spesifikasi-signup-dan-wizard-onboarding.md), [`Tech 01`](../tech-stack/01-ringkasan-tech-stack.md), [`Tech 04`](../tech-stack/04-backend-database-orm.md), [`Tech 07`](../tech-stack/07-testing-dan-qa.md)).
* **Konflik QRIS Dua Arah & Keamanan Webhook Xendit (`PRD 04`, `Tech 04`, `Tech 09`)**: Mengunci keunikan global `xendit_external_id`/`xendit_id`/`batch_reference`, memprioritaskan `p_xendit_business_id` & lookup UUID terindeks pada `resolve_xendit_webhook_tenant()`, menambahkan `checkout_snapshot JSONB` pada `payment_transactions`, dan menutup *race condition* Kasus B (webhook `SETTLED` tiba lebih dulu sebelum fallback tunai offline tersinkron via `aborted_qris_intent_id`).
* **Keamanan Operasional & Audit (`PRD 01`, `PRD 04`, `PRD 07`, `PRD 14`, `PRD 16`–`18`)**: Mendaftarkan `FLAG_MANUAL_CLOCK_CALIBRATED` ke `pos_order_anomaly_audits`, `SecurityAuditEventType`, dan `PRE_LOCK_PENDING_ANOMALIES`; mewajibkan `Auditor Email VERIFIED` sejak H+0 untuk 5 aksi berisiko tinggi Solo-Admin Profil Ketat; serta menambahkan notifikasi instan ke TA dan *Force Change Password & PIN* saat Manajer Cabang mereset kredensial staf.
* **Penutupan 14 Inkonsistensi Lintas Dokumen**: Menyelaraskan `override_policy.mode` (`NONE`, bukan `FORBIDDEN`), wewenang *opt-in* Deputy di `PRD 17`, otorisasi *Asset Disposal* ke SSOT `PRD 10`, preset *"Atur Nanti"* (`Sedang`), nama tabel Dexie (`offline_orders`), kanal Reverb POS (`private-tenant.{tenantId}.pos-device.{deviceId}`), status `employee_shortage_claims` (`OPEN`), `PERIOD_LOCKED` (menghapus `PRE_LOCK_PERIOD_CLOSED`), validasi GRN tanpa PO (`422`), rujukan PSAK 201/109 di `Tech 09`, `packages/api-contract`, `Capabilities Dial` di `PRD 15`, tautan `assets/new_japra.pen`, serta penomoran sub-bab `6.4.1`, `6.7.1`, dan 14 baris SoD.

#### Ringkasan Versi 1.0-rc28 (Harmonisasi Gate 1, RLS Xendit/Payroll, Arsitektur Teknis, & SSOT `rc28`)
* **Email Unik Global, Indeks Staf, & `app_auth_lookup`**: Menetapkan aturan `1 Email = 1 Tenant` via `uq_users_email_active` (`LOWER(email) WHERE email IS NOT NULL`), keunikan per-tenant `staff_id`/`username` (`uq_users_tenant_staff_id`, `uq_users_tenant_username`), respons `409 EMAIL_ALREADY_REGISTERED_GLOBALLY`, dan perluasan izin `app_auth_lookup` untuk Tab 1 & Tab 2 ([`PRD 09`](./09-prasyarat-gate-v1-dan-lampiran.md), [`PRD 12`](./12-spesifikasi-login-tenant-dan-super-admin.md), [`PRD 14`](./14-spesifikasi-registrasi-user-dan-manajemen-peran.md), [`Tech 04`](../tech-stack/04-backend-database-orm.md)).
* **Pre-Lock Guard Mutlak, Peran Cabang, & 5 Add-on**: Akuntan mengunci periode langsung setelah 3 prasyarat lulus tanpa override (`Reopen` via TA); menetapkan ringkasan 8 peran cabang ([`PRD 01`](./01-ringkasan-tujuan-dan-peran.md)), *state machine* 5 add-on ([`PRD 05`](./05-alur-inventory-purchasing-finance-payroll.md)), serta rekonsiliasi karantina 0-Akuntan ([`PRD 10`](./10-tabel-keputusan-sod.md), [`PRD 18`](./18-spesifikasi-halaman-akuntan.md)).
* **Inter-Unit Stock Requisition & Penyelarasan DDNS**: Mengarahkan seluruh referensi visual Gate 3 ke [`assets/new_japra.pen`](../../assets/new_japra.pen) dengan nomenklatur kanonik `.html`, memperluas DDNS `Branch Transfer` (`activeInventoryUnitsCount >= 2` pada `Business`, `Enterprise`, `Custom`), dan menyelaraskan pemohon kanonik ke Staf Gudang / Manajer Cabang ([`PRD 02`](./02-arsitektur-informasi-dan-navigasi.md), [`PRD 05`](./05-alur-inventory-purchasing-finance-payroll.md), [`PRD 10`](./10-tabel-keputusan-sod.md), [`PRD 19`](./19-spesifikasi-halaman-staf-gudang.md)).
* **Pengawasan Aktif *Owner Payroll* & Proteksi Rotasi `Auditor Email`**: Menutup celah Deputy, mensyaratkan `AWAITING_AUDITOR_SIGN_OFF` (Ketat) maupun `Auditor Email` terverifikasi + PIN TA (Ringan), mengamankan rotasi `Auditor Email` dengan 2FA + 24h Cooling Period (aksi #5) + tunda 72 jam, serta menambah penanganan `PARTIALLY_FAILED_DISBURSEMENT` XenPayouts ([`PRD 01`](./01-ringkasan-tujuan-dan-peran.md), [`PRD 05`](./05-alur-inventory-purchasing-finance-payroll.md), [`PRD 16`](./16-spesifikasi-halaman-admin-tenant.md), [`Tech 04`](../tech-stack/04-backend-database-orm.md), [`Tech 09`](../tech-stack/09-integrasi-payment-gateway-xendit.md)).
* **Arsitektur Backend, QRIS Imutabel, & Sinkronisasi SSOT**: Menggeser QRIS ke `POST /api/pos/checkout-intents/qris` agar `pos_orders` mutlak *append-only*, melengkapi indeks pra-RLS webhook di `resolve_xendit_webhook_tenant()`, memisahkan banner *Zero Void/Discount Quota* vs *72-Hour Lock*, mendokumentasikan Light CQRS, `ShouldDispatchAfterCommit`, 3 Test Harness, dan Terraform IaC, serta menyempurnakan `OverridePolicy` (`PRD 07` ↔ `Tech 06`) ([`PRD 04`](./04-alur-pos-dan-offline-mode.md), [`PRD 07`](./07-rbac-kontrak-backend-dan-rule-sod.md), [`Tech 05`](../tech-stack/05-acid-dan-idempotency.md), [`Tech 07`](../tech-stack/07-testing-dan-qa.md), [`Tech 08`](../tech-stack/08-cicd-throttling-load-balancing.md)).

#### Ringkasan Versi 1.0-rc27 (Keamanan RLS, Relokasi Darurat, Inter-Unit, & Kalibrasi Offline)
* **Isolasi Database Lapis Ganda Tabel `users`**: Mengaktifkan `FORCE ROW LEVEL SECURITY` pada tabel `users` untuk peran `app_runtime`. Mengalihkan pencarian kredensial pra-login ke koneksi sempit `app_auth_lookup` (`NOBYPASSRLS`, hanya `SELECT` kolom verifikasi) guna melenyapkan potensi kebocoran data antar-tenant ([`Tech 04`](../tech-stack/04-backend-database-orm.md)).
* **Protokol Relokasi Stok Darurat Cabang Kosong**: Mengizinkan Tenant Admin menginisiasi relokasi fisik persediaan saat cabang asal memiliki 0 staf gudang dan 0 manajer aktif melalui Berita Acara resmi ([`PRD 05`](./05-alur-inventory-purchasing-finance-payroll.md), [`PRD 10`](./10-tabel-keputusan-sod.md)).
* **Modul Permintaan Stok Antar-Unit Bisnis (*Inter-Unit Stock Requisition*)**: Mengatur transfer barang jadi antar-unit (mis. Manufaktur ke Ritel) via *Internal Requisition* dan *Internal Dispatch Note*, lengkap dengan penjurnalan otomatis rekening perantara *Due To / Due From* ([`PRD 05`](./05-alur-inventory-purchasing-finance-payroll.md), [`PRD 10`](./10-tabel-keputusan-sod.md)).
* **Kalibrasi Jam Darurat Offline POS (*RTC Reset 1970*)**: Menyediakan alur pemulihan tablet kasir saat baterai habis total dan jam sistem reset ke 1970 (`DEVICE_CLOCK_TAMPERED`). Manajer Cabang membuka blokir kasir secara lokal via PIN 6-digit + kunci fisik EOEK 16 karakter ([`PRD 04`](./04-alur-pos-dan-offline-mode.md)).
* **Harmonisasi DTO `SecurityErrorCode`**: Melengkapi 7 kode kanonik keamanan non-SoD beramplop `response_category: 'BLOCK'` pada kontrak API ([`PRD 07`](./07-rbac-kontrak-backend-dan-rule-sod.md), [`Tech 02`](../tech-stack/02-struktur-monorepo-dan-kontrak-api.md)).
* **Penguncian Batas Otorisasi**: Menetapkan formula pasti $\text{Hard Cap} = 5 \times \text{Batas Manajer}$ pada seluruh preset pendaftaran ([`PRD 13`](./13-spesifikasi-signup-dan-wizard-onboarding.md)) dan menamai ulang batas paket Basic menjadi *"Batas Otorisasi Cabang (Manajer & Akuntan Karantina)"* ([`PRD 06`](./06-alur-admin-controls-dan-matriks-sod.md)).
* **Guard Piutang Kasir & Autentikasi Bertingkat Manajer**: Mewajibkan pemeriksaan saldo `employee_shortage_claims` sebelum penonaktifan akun ([`PRD 14`](./14-spesifikasi-registrasi-user-dan-manajemen-peran.md)) serta verifikasi PIN 6-digit Manajer saat mereset kredensial staf lapangan ([`PRD 14`](./14-spesifikasi-registrasi-user-dan-manajemen-peran.md), [`PRD 17`](./17-spesifikasi-halaman-branch-manager.md)).
* **Penyelarasan SoD Penggajian Pemilik Tunggal**: Menghapus wewenang Deputy atas gaji Tenant Admin; menggantikannya dengan persetujuan mandiri TA yang terikat verifikasi kriptografis wajib via email pengawas independen (*Secondary Oversight / Auditor Email*) ([`PRD 06`](./06-alur-admin-controls-dan-matriks-sod.md), [`PRD 10`](./10-tabel-keputusan-sod.md)).
* **Penyusunan Modul Terpusat Staf Gudang**: Menerbitkan [`19-spesifikasi-halaman-staf-gudang.md`](./19-spesifikasi-halaman-staf-gudang.md) yang merinci antarmuka logistik, otentikasi Staff ID, 10 varian sidebar, penerimaan GRN, pengeluaran barang, opname persediaan berstempel waktu `counted_at`, dan transfer antar-cabang.

#### Ringkasan Versi 1.0-rc26 (Kontrak API, 13 Varian Sidebar, Write-Off Piutang, & TTL Idempotensi)
* **Sinkronisasi 13 Varian Sidebar Admin Tenant**: Menyelaraskan seluruh rujukan teks indeks menjadi 13 varian visual master (`01-Tenant-Admin-Sidebar.html`) ([`PRD 16`](./16-spesifikasi-halaman-admin-tenant.md)).
* **Harmonisasi Rute Endpoint**: Mengunci rute metrik dashboard menjadi `GET /api/dashboard/summary` dan endpoint verifikasi pemulihan Super Admin menjadi `POST /api/platform/tenants/{id}/recovery-verify` ([`PRD 15`](./15-spesifikasi-konsol-super-admin-platform.md), [`PRD 16`](./16-spesifikasi-halaman-admin-tenant.md), [`Tech 02`](../tech-stack/02-struktur-monorepo-dan-kontrak-api.md)).
* **Pembersihan Struk Gagal POS**: Mendaftarkan field `resolved_client_uuids: UUID[]` pada respons heartbeat POS untuk menghapus struk gagal secara deterministik di IndexedDB klien ([`PRD 04`](./04-alur-pos-dan-offline-mode.md), [`Tech 02`](../tech-stack/02-struktur-monorepo-dan-kontrak-api.md)).
* **Tata Kelola Pemutihan Piutang Kasir (`WRITTEN_OFF`)**: Mewajibkan persetujuan Tenant Admin untuk pemutihan piutang selisih kasir via antrean persetujuan dengan jurnal: `Debit: Beban Piutang Tak Tertagih` dan `Credit: Piutang Karyawan` ([`PRD 05`](./05-alur-inventory-purchasing-finance-payroll.md), [`PRD 10`](./10-tabel-keputusan-sod.md), [`PRD 16`](./16-spesifikasi-halaman-admin-tenant.md)).
* **Penguncian Durasi Idempotensi Redis**: Menetapkan *Lock TTL* in-flight = **120 detik** dan masa simpan respons (*Response Cache TTL*) = **24 jam** ([`Tech 05`](../tech-stack/05-acid-dan-idempotency.md)).

👉 **[Lihat Riwayat Perubahan Lengkap Versi Sebelumnya di CHANGELOG.md](./CHANGELOG.md)**

---

## Daftar Modul PRD UI/UX

Dokumen PRD ini tersusun dalam 24 modul modular untuk memudahkan navigasi teknis:

| No | Modul | Cakupan Bab | Fokus Utama |
|:---:|---|:---:|---|
| 01 | [`01-ringkasan-tujuan-dan-peran.md`](./01-ringkasan-tujuan-dan-peran.md) | Bab 1–4 | 5 status akses, prinsip desain, spesifikasi 8 peran cabang, Tenant Admin, Super Admin, dan 2 mode akses delegasi. |
| 02 | [`02-arsitektur-informasi-dan-navigasi.md`](./02-arsitektur-informasi-dan-navigasi.md) | Bab 5 | Navigasi utama, matriks sidebar peran × paket, penanda konteks cabang, kuota paket, dan skema navigasi dinamis (DDNS). |
| 03 | [`03-alur-onboarding-dashboard-dan-approval.md`](./03-alur-onboarding-dashboard-dan-approval.md) | Bab 6.1–6.4.1 | Wizard pendaftaran 7/6 langkah, widget KPI dashboard, antrean persetujuan, dan transaksi penjualan B2B. |
| 04 | [`04-alur-pos-dan-offline-mode.md`](./04-alur-pos-dan-offline-mode.md) | Bab 6.5 | Kasir POS, ketahanan offline 72 jam via IndexedDB, kriptografi PIN Web Crypto, sinkronisasi, Cover Shift, dan Refund lintas shift. |
| 05 | [`05-alur-inventory-purchasing-finance-payroll.md`](./05-alur-inventory-purchasing-finance-payroll.md) | Bab 6.6–6.7.1 | Alur 3-way matching PO/GRN, Multi-UoM, opname `counted_at`, transfer cabang & eliminasi, Opening Balance, BPJS, payroll, dan 5 add-on. |
| 06 | [`06-alur-admin-controls-dan-matriks-sod.md`](./06-alur-admin-controls-dan-matriks-sod.md) | Bab 6.8–6.9 | Pengaturan tenant, billing & prorata, force decommission POS, profil kontrol (Ketat vs Ringan), dan matriks 14 baris SoD. |
| 07 | [`07-rbac-kontrak-backend-dan-rule-sod.md`](./07-rbac-kontrak-backend-dan-rule-sod.md) | Bab 6.10–6.11 | Manajemen wewenang, alur pindah cabang, state machine transaksi, amplop payload error, dan 24 kode aturan kanonik. |
| 08 | [`08-standar-ui-ux-dan-metrik.md`](./08-standar-ui-ux-dan-metrik.md) | Bab 7–12 | Pola status UI (empty/loading/error), layout responsif, standar kontras WCAG 2.1 AA, token desain, dan target metrik. |
| 09 | [`09-prasyarat-gate-v1-dan-lampiran.md`](./09-prasyarat-gate-v1-dan-lampiran.md) | Bab 13 & Lampiran A | Rincian Gate 1–5 menuju GA, spesifikasi teknis pendukung, keputusan final 11 isu terbuka, dan log keputusan konsultan. |
| 10 | [`10-tabel-keputusan-sod.md`](./10-tabel-keputusan-sod.md) | Lampiran B | Sumber kebenaran tunggal (SSOT) matriks wewenang: profil SoD × ketersediaan peran × aksi transaksi dan aturan fallback. |
| 11 | [`11-spesifikasi-halaman-publik-dan-company-profile.md`](./11-spesifikasi-halaman-publik-dan-company-profile.md) | Bab 14 | Halaman publik & profil PT Japra Solusi Teknologi: SSR/RSC + client islands, tema Dark Glassmorphism, dan SEO. |
| 12 | [`12-spesifikasi-login-tenant-dan-super-admin.md`](./12-spesifikasi-login-tenant-dan-super-admin.md) | Bab 15.1 | Isolasi cookie sesi per domain, login email vs Staff ID UMKM, 2FA mandatori bertahap, dan pendinginan PIN TA 24 jam. |
| 13 | [`13-spesifikasi-signup-dan-wizard-onboarding.md`](./13-spesifikasi-signup-dan-wizard-onboarding.md) | Bab 15.2 | Pendaftaran mandiri tenant, wizard 7 langkah (Profil Ketat) vs 6 langkah (Profil Ringan), dan formula batas otorisasi. |
| 14 | [`14-spesifikasi-registrasi-user-dan-manajemen-peran.md`](./14-spesifikasi-registrasi-user-dan-manajemen-peran.md) | Bab 15.3 | Manajemen peran kustom, penugasan staf (1 Akun = 1 Cabang), guard piutang kasir, dan reset kredensial bertingkat. |
| 15 | [`15-spesifikasi-konsol-super-admin-platform.md`](./15-spesifikasi-konsol-super-admin-platform.md) | Bab 16 | Konsol internal platform (`admin.japra.com`): 5 peran RBAC, isolasi koneksi CMS, manajemen tenant, audit, dan support. |
| 16 | [`16-spesifikasi-halaman-admin-tenant.md`](./16-spesifikasi-halaman-admin-tenant.md) | Bab 17 | Konsol Admin Tenant (`app.japra.com`): persetujuan eksekutif, modul workspace/system, 13 varian sidebar, dan rute pemulihan. |
| 17 | [`17-spesifikasi-halaman-branch-manager.md`](./17-spesifikasi-halaman-branch-manager.md) | Bab 18 | Konsol Manajer Cabang: operasional cabang tunggal, persetujuan Level 1 ($\le$ Batas Manajer), POS Hub, dan cover shift. |
| 18 | [`18-spesifikasi-halaman-akuntan.md`](./18-spesifikasi-halaman-akuntan.md) | Bab 19 | Konsol Akuntan: verifikasi 3-way match, verifikasi AR, review opname penjualan offline, period lock, pajak, dan payroll. |
| 19 | [`19-spesifikasi-halaman-staf-gudang.md`](./19-spesifikasi-halaman-staf-gudang.md) | Bab 20 | Konsol Staf Gudang: logistik fisik cabang, penerimaan GRN, pengeluaran barang, opname fisik, dan transfer antar-cabang. |
| 20 | [`20-spesifikasi-halaman-kasir-pos.md`](./20-spesifikasi-halaman-kasir-pos.md) | Bab 21 | Antarmuka Kasir POS (`pos.japra.com`): layar register, Multi-UoM, pembayaran Tunai/QRIS, cetak ESC/POS, dan *blind cash count*. |
| 21 | [`21-spesifikasi-halaman-staf-purchasing.md`](./21-spesifikasi-halaman-staf-purchasing.md) | Bab 22 | Konsol Staf Purchasing: PO Multi-UoM, draf *Supplier Bills*, pemasok, dan batasan SoD anti-GRN. |
| 22 | [`22-spesifikasi-halaman-staf-sales.md`](./22-spesifikasi-halaman-staf-sales.md) | Bab 23 | Konsol Staf Sales: Quotations, Sales Orders, draf Credit Notes, Customers, CRM & Loyalty, dan Sales Channels. |
| 23 | [`23-spesifikasi-halaman-hr-payroll.md`](./23-spesifikasi-halaman-hr-payroll.md) | Bab 24 | Konsol Staf HR & Payroll: data staf, absensi, shift, cuti, dan draf payroll Step 1 dengan isolasi gaji eksekutif. |
| 24 | [`24-spesifikasi-halaman-staf-proyek.md`](./24-spesifikasi-halaman-staf-proyek.md) | Bab 25 | Konsol Staf Manajemen Proyek: proyek, milestone, timesheets billable, dan draf penagihan proyek unit Jasa/Agensi. |

---

### Panduan Cepat Pencarian Dokumen (*Quick Reference*)

| Kebutuhan Kerja | Dokumen Rujukan |
|---|---|
| Mengembangkan Sidebar, Header Konteks, Banner Status, & Kuota Paket | [`02-arsitektur-informasi-dan-navigasi.md`](./02-arsitektur-informasi-dan-navigasi.md) |
| Membangun Onboarding Wizard, Widget Dashboard, & Approval Inbox | [`03-alur-onboarding-dashboard-dan-approval.md`](./03-alur-onboarding-dashboard-dan-approval.md) |
| Mengembangkan Kasir POS, Mode Offline IndexedDB, & Cover Shift | [`04-alur-pos-dan-offline-mode.md`](./04-alur-pos-dan-offline-mode.md) · [`20-spesifikasi-halaman-kasir-pos.md`](./20-spesifikasi-halaman-kasir-pos.md) |
| Mengembangkan Logistik Gudang (GRN, Opname, Transfer) & Finance/Payroll | [`05-alur-inventory-purchasing-finance-payroll.md`](./05-alur-inventory-purchasing-finance-payroll.md) |
| Mengatur Tagihan (*Billing*), Pengaturan Tenant, & Kontrol SoD | [`06-alur-admin-controls-dan-matriks-sod.md`](./06-alur-admin-controls-dan-matriks-sod.md) |
| Mengintegrasikan RBAC, Pindah Cabang, State Machine, & 24 Kode Aturan SoD | [`07-rbac-kontrak-backend-dan-rule-sod.md`](./07-rbac-kontrak-backend-dan-rule-sod.md) |
| Menerapkan Komponen UI Standar, Aksesibilitas WCAG 2.1 AA, & Desain Responsif | [`08-standar-ui-ux-dan-metrik.md`](./08-standar-ui-ux-dan-metrik.md) |
| Mengecek Verifikasi Kesiapan Gate 1–5, Kriptografi PIN, & Keputusan Final | [`09-prasyarat-gate-v1-dan-lampiran.md`](./09-prasyarat-gate-v1-dan-lampiran.md) |
| Memverifikasi Matriks Keputusan Wewenang & Jalur Eskalasi SoD Terpusat | [`10-tabel-keputusan-sod.md`](./10-tabel-keputusan-sod.md) |
| Membangun Landing Page Publik, Company Profile, Pricing, & Demo Leads | [`11-spesifikasi-halaman-publik-dan-company-profile.md`](./11-spesifikasi-halaman-publik-dan-company-profile.md) |
| Mengembangkan Layar Autentikasi Login Tenant, Karyawan Lapangan, & Super Admin | [`12-spesifikasi-login-tenant-dan-super-admin.md`](./12-spesifikasi-login-tenant-dan-super-admin.md) |
| Membangun Pendaftaran Mandiri Calon Tenant & Wizard Onboarding | [`13-spesifikasi-signup-dan-wizard-onboarding.md`](./13-spesifikasi-signup-dan-wizard-onboarding.md) |
| Mengelola Pendaftaran Anggota (`Members`) & Peran Pengguna (`Roles`) | [`14-spesifikasi-registrasi-user-dan-manajemen-peran.md`](./14-spesifikasi-registrasi-user-dan-manajemen-peran.md) |
| Membangun Konsol Super Admin Platform (`admin.japra.com`) & CMS Publik | [`15-spesifikasi-konsol-super-admin-platform.md`](./15-spesifikasi-konsol-super-admin-platform.md) |
| Membangun Konsol Admin Tenant (`app.japra.com`), Persetujuan, & Billing | [`16-spesifikasi-halaman-admin-tenant.md`](./16-spesifikasi-halaman-admin-tenant.md) |
| Membangun Konsol Manajer Cabang, Persetujuan Level 1, & POS Hub | [`17-spesifikasi-halaman-branch-manager.md`](./17-spesifikasi-halaman-branch-manager.md) |
| Membangun Konsol Akuntan, 3-Way Match, Kontrol Jurnal, & Penggajian | [`18-spesifikasi-halaman-akuntan.md`](./18-spesifikasi-halaman-akuntan.md) |
| Membangun Konsol Staf Gudang, Logistik Cabang, GRN, & Opname Stok | [`19-spesifikasi-halaman-staf-gudang.md`](./19-spesifikasi-halaman-staf-gudang.md) |
| Membangun Konsol Staf Purchasing, Staf Sales, HR/Payroll, & Staf Proyek | [`PRD 21`](./21-spesifikasi-halaman-staf-purchasing.md) · [`PRD 22`](./22-spesifikasi-halaman-staf-sales.md) · [`PRD 23`](./23-spesifikasi-halaman-hr-payroll.md) · [`PRD 24`](./24-spesifikasi-halaman-staf-proyek.md) |

---

### Dokumen Pendamping Arsitektur, Tech Stack, & Pengesahan Gate 1

Spesifikasi teknis implementasi backend, frontend, skema basis data, infrastruktur, serta lembar pengesahan formal tersimpan di:

* [**Gate 1 Sign-Off Brief (Validasi Akuntansi, Pajak, & UU PDP)**](../GATE-1-SIGNOFF-BRIEF.md)
* [**00. Indeks & Arsitektur Monorepo**](../tech-stack/00-Tech%20Stack%20%26%20Arsitektur%20Monorepo%20%E2%80%93%20JapraERP.md)
* [**01. Ringkasan Eksekutif Tech Stack**](../tech-stack/01-ringkasan-tech-stack.md)
* [**02. Struktur Monorepo & Kontrak API (PHP ↔ TS)**](../tech-stack/02-struktur-monorepo-dan-kontrak-api.md)
* [**03. Frontend & State Management POS Offline**](../tech-stack/03-frontend-dan-state-management.md)
* [**04. Backend, Skema DB, Isolasi RLS, & Light CQRS**](../tech-stack/04-backend-database-orm.md)
* [**05. Transaksi ACID, Outbox After-Commit, & Idempotensi 3 Lapis**](../tech-stack/05-acid-dan-idempotency.md)
* [**06. Keamanan Zero-Trust, Kriptografi PIN & Realtime WebSocket**](../tech-stack/06-keamanan-realtime-storage.md)
* [**07. Strategi Pengujian Pest, Vitest, k6, & Test Harnesses**](../tech-stack/07-testing-dan-qa.md)
* [**08. CI/CD, Throttling, Topologi Read/Write, & Terraform IaC**](../tech-stack/08-cicd-throttling-load-balancing.md)
* [**09. Integrasi Payment Gateway & Payouts Xendit**](../tech-stack/09-integrasi-payment-gateway-xendit.md)
* [**10. Skema Basis Data Inti (ERD & DDL PostgreSQL 16+)**](../tech-stack/10-skema-database-inti-dan-erd.md)
* [**11. Integrasi Sales Channels, Katalog Endpoint Inti, & Observability**](../tech-stack/11-integrasi-sales-channels-observability-dan-katalog-api.md)
