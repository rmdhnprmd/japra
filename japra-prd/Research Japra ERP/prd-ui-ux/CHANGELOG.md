# Changelog Lengkap – PRD UI/UX JapraERP

> Dokumen ini mencatat riwayat iterasi, resolusi pengujian produk, perbaikan arsitektur pemisahan tugas (SoD), kontrak backend, dan harmonisasi spesifikasi PRD UI/UX JapraERP.  
> **Navigasi Utama**: [📋 00-index-dan-changelog.md](./00-index-dan-changelog.md)

---

## Versi 1.0-rc31 (2026-11-25)
**Pelengkapan DDL Skema Gate 1 & Harmonisasi Inkonsistensi Lintas Dokumen**
- **Pelengkapan DDL Kanonik (`Tech 10`, `Tech 11`)**: Menambahkan DDL tabel global/platform (`plans`, `platform_users`, `platform_personal_access_tokens`, `demo_requests`, `public_site_contents`, `platform_audit_logs`), tabel master pihak (`suppliers`, `customers`, `employees`) beserta FK pada tabel transaksi, tabel detail baris (`branch_transfer_lines`, `purchase_order_lines`, `goods_received_note_lines`, `supplier_bill_lines`, `sales_quotation_lines`, `sales_order_lines`, `sales_invoice_lines`, `credit_note_lines`, `payroll_batch_items`), `personal_access_tokens`, `pos_refunds`, kolom pengayaan `approval_items`, serta DDL `channel_sku_mappings` dan `sales_channel_orders` ([Tech 10](../tech-stack/10-skema-database-inti-dan-erd.md), [Tech 11](../tech-stack/11-integrasi-sales-channels-observability-dan-katalog-api.md)).
- **Penyelarasan Spesifikasi & Skema Lintas Dokumen**: Menyamakan format struk offline `OFF-{BRANCH}-{DEVICE}-{SEQ}` ([Tech 03](../tech-stack/03-frontend-dan-state-management.md)), mengklarifikasi kebijakan `ON DELETE CASCADE` (`tenant_id`) vs `ON DELETE SET NULL` pada FK opsional (`users.branch_id`, `employees.branch_id`, `payment_transactions.branch_id`, `activity_logs.branch_id`) ([Tech 04](../tech-stack/04-backend-database-orm.md), [Tech 07](../tech-stack/07-testing-dan-qa.md)), menyelaraskan `branch_product_stocks.branch_sell_price_override` ([PRD 05](./05-alur-inventory-purchasing-finance-payroll.md)), memperjelas keunikan `uq_coa_tenant_code` untuk sub-akun cabang ([PRD 18](./18-spesifikasi-halaman-akuntan.md)), menyelaraskan matriks varian sidebar `PRD 20`–`24` dengan papan [`new_japra.pen`](../../assets/new_japra.pen), serta mendaftarkan [`GATE-1-SIGNOFF-BRIEF.md`](../GATE-1-SIGNOFF-BRIEF.md) ke indeks 39 dokumen ([PRD 00](./00-index-dan-changelog.md)).

---

## Versi 1.0-rc30 (2026-11-25)
**Penutupan Celah P1 Akuntansi Gate 1 & Pelengkapan 7 Dokumen Spesifikasi P2 (38 Dokumen Lengkap)**
- **Akuntansi Gate 1 & Operasional P1**: Menetapkan jurnal detail *Branch Transfer* (harga transfer *Moving Average* 0% markup, eliminasi konsolidasi *Due To/Due From*, 3 opsi selisih kurang, dan *Over-Received*), memisahkan iuran BPJS porsi perusahaan & opsi PPh 21 *Gross-Up* pada payroll, menambahkan alur pelunasan tunai klaim kasir (`cash-settlement`), *Opening Balance* (`3999`) & impor data migrasi, Multi-UoM & pajak PB1/Service Charge, *Refund* lintas shift POS, tab `SPT Pembetulan` (`TAX_RETROACTIVE_AMENDMENT_REQUIRED`), prorata & PPN invoice SaaS, *Transfer Ownership*, serta menu `Profile > Security` ([PRD 02](./02-arsitektur-informasi-dan-navigasi.md), [PRD 04](./04-alur-pos-dan-offline-mode.md), [PRD 05](./05-alur-inventory-purchasing-finance-payroll.md), [PRD 06](./06-alur-admin-controls-dan-matriks-sod.md), [PRD 16](./16-spesifikasi-halaman-admin-tenant.md), [PRD 18](./18-spesifikasi-halaman-akuntan.md)).
- **Pelengkapan 5 Spesifikasi Halaman Peran Tersisa (`PRD 20`–`24`)**: Menerbitkan spesifikasi lengkap untuk **Kasir POS** ([PRD 20](./20-spesifikasi-halaman-kasir-pos.md)), **Staf Purchasing** ([PRD 21](./21-spesifikasi-halaman-staf-purchasing.md)), **Staf Sales** ([PRD 22](./22-spesifikasi-halaman-staf-sales.md)), **Staf HR & Payroll** ([PRD 23](./23-spesifikasi-halaman-hr-payroll.md)), dan **Staf Manajemen Proyek** ([PRD 24](./24-spesifikasi-halaman-staf-proyek.md)).
- **ERD/DDL Inti, *Sales Channels*, Katalog API, & Observability (`Tech 10`–`11`)**: Menerbitkan ERD lintas domain + DDL PostgreSQL 16+ tabel inti & *deferred balance trigger* ([Tech 10](../tech-stack/10-skema-database-inti-dan-erd.md)) serta arsitektur Shopee/Tokopedia/TikTok Shop, katalog endpoint operasional termasuk `/api/public/auditor-oversight/{token}`, stack Observability/Alerting/DR Drill, dan cakupan halaman legal/docs publik ([Tech 11](../tech-stack/11-integrasi-sales-channels-observability-dan-katalog-api.md)).

---

## Versi 1.0-rc29 (2026-11-25)
**Penutupan Celah P0 SQL/RLS, Konflik QRIS Dua Arah, Guard Keamanan Operasional, & Harmonisasi 14 Inkonsistensi Lintas Dokumen**
- **Perbaikan Policy RLS `app_auth_lookup`, Redaksi PII `activity_logs`, & Migrasi `app_migrator`**: Menambahkan `CREATE POLICY users_auth_lookup_select` bagi `app_auth_lookup` di tabel `users` agar pra-login tidak terblokir *default-deny* `FORCE ROW LEVEL SECURITY`; menambahkan izin `UPDATE` serta validasi integritas kolom inti `activity_logs` dan tabel PII (`payout_batch_items`, `payment_transactions`, `pos_sync_inbox`, `quarantined_offline_batches`) bagi `app_compliance_worker`; menetapkan prosedur iterasi per-tenant `SET LOCAL app.current_tenant_id` untuk `app_migrator`; menyelaraskan `REFERENCES branches(id) ON DELETE CASCADE` di tabel operasional; dan menyelaraskan hitungan resmi menjadi **9 role PostgreSQL** ([Tech 01](../tech-stack/01-ringkasan-tech-stack.md), [Tech 04](../tech-stack/04-backend-database-orm.md), [Tech 07](../tech-stack/07-testing-dan-qa.md)).
- **Hardening Webhook Xendit & Konflik QRIS Dua Arah (`QRIS_LATE_SETTLEMENT_CONFLICT`)**: Mengunci keunikan global `xendit_external_id`, `xendit_id`, dan `batch_reference`; memprioritaskan resolusi `p_xendit_business_id` (`for-user-id`) + validasi *fail-closed* + lookup UUID terindeks pada `resolve_xendit_webhook_tenant()`; menambahkan `checkout_snapshot JSONB` pada `payment_transactions` untuk `POS_CHECKOUT_INTENT`; serta menutup *race condition* Kasus B (webhook `SETTLED` tiba lebih dulu saat tablet offline sebelum fallback tunai tersinkron via `aborted_qris_intent_id`) ([PRD 04](./04-alur-pos-dan-offline-mode.md), [Tech 04](../tech-stack/04-backend-database-orm.md), [Tech 09](../tech-stack/09-integrasi-payment-gateway-xendit.md)).
- **Audit Kalibrasi Jam Manual, *Sample Data Purge*, `Auditor Email` H+0, & Reset Staf BM**: Mendaftarkan `FLAG_MANUAL_CLOCK_CALIBRATED` ke `pos_order_anomaly_audits`, `SecurityAuditEventType`, dan `PRE_LOCK_PENDING_ANOMALIES`; menambahkan klausul hapus 1-klik `is_sample_data = true` di trigger `enforce_immutable_audit_tables()` khusus Trial; mewajibkan `Auditor Email VERIFIED` sejak H+0 untuk 5 aksi berisiko tinggi Solo-Admin Profil Ketat; serta mewajibkan notifikasi alert ke Tenant Admin dan *Force Change Password & PIN* pasca reset kredensial staf oleh Manajer Cabang ([PRD 01](./01-ringkasan-tujuan-dan-peran.md), [PRD 04](./04-alur-pos-dan-offline-mode.md), [PRD 07](./07-rbac-kontrak-backend-dan-rule-sod.md), [PRD 13](./13-spesifikasi-signup-dan-wizard-onboarding.md), [PRD 14](./14-spesifikasi-registrasi-user-dan-manajemen-peran.md), [PRD 16](./16-spesifikasi-halaman-admin-tenant.md), [PRD 17](./17-spesifikasi-halaman-branch-manager.md), [PRD 18](./18-spesifikasi-halaman-akuntan.md), [Tech 02](../tech-stack/02-struktur-monorepo-dan-kontrak-api.md), [Tech 04](../tech-stack/04-backend-database-orm.md)).
- **Penyelarasan 14 Inkonsistensi Lintas Dokumen**: Mengubah `override_policy.mode` dari `FORBIDDEN` ke `NONE` ([PRD 07](./07-rbac-kontrak-backend-dan-rule-sod.md), [Tech 06](../tech-stack/06-keamanan-realtime-storage.md)); menyelaraskan wewenang *opt-in* Deputy ([PRD 17](./17-spesifikasi-halaman-branch-manager.md)); menyelaraskan otorisasi *Asset Disposal* ke SSOT ([PRD 05](./05-alur-inventory-purchasing-finance-payroll.md), [PRD 06](./06-alur-admin-controls-dan-matriks-sod.md)); menyelaraskan preset *"Atur Nanti"* menjadi **Sedang** ([PRD 03](./03-alur-onboarding-dashboard-dan-approval.md)); menyeragamkan tabel Dexie (`offline_orders`), kanal Reverb POS (`private-tenant.{tenantId}.pos-device.{deviceId}`), status `employee_shortage_claims` (`OPEN`), kode `PERIOD_LOCKED` (menghapus `PRE_LOCK_PERIOD_CLOSED`), validasi GRN tanpa PO (`422`) & `403 MODULE_NOT_IN_PLAN` ([PRD 19](./19-spesifikasi-halaman-staf-gudang.md)), rujukan PSAK 201 & PSAK 109 ([Tech 09](../tech-stack/09-integrasi-payment-gateway-xendit.md)), `packages/api-contract`, `Capabilities Dial` di CMS ([PRD 15](./15-spesifikasi-konsol-super-admin-platform.md)), rujukan aset `assets/new_japra.pen` ([PRD 00](./00-index-dan-changelog.md), [PRD 08](./08-standar-ui-ux-dan-metrik.md), [PRD 09](./09-prasyarat-gate-v1-dan-lampiran.md)), serta penomoran sub-bab `6.4.1`, `6.7.1`, rujukan `§13.1`, dan 14 baris SoD.

---

## Versi 1.0-rc28 (2026-11-13)
**Harmonisasi Penuh Gate 1: Unik Email Global, Pre-Lock Mutlak, Inter-Unit DDNS, Owner Payroll Oversight, Hardening Xendit/RLS, & Target Stack Next 16**
- **Unik Email Global & Perluasan `app_auth_lookup` (Q1)**: Menegakkan `1 Email = 1 Tenant` melalui indeks unik parsial `uq_users_email_active` (`LOWER(email) WHERE email IS NOT NULL`) dan pesan netral `409 EMAIL_ALREADY_REGISTERED_GLOBALLY`, sambil memperluas `GRANT SELECT` role `app_auth_lookup` pada `tenants` dan `users` agar mendukung Login Tab 1 & Tab 2 ([PRD 09](./09-prasyarat-gate-v1-dan-lampiran.md), [PRD 12](./12-spesifikasi-login-tenant-dan-super-admin.md), [PRD 14](./14-spesifikasi-registrasi-user-dan-manajemen-peran.md), [Tech 04](../tech-stack/04-backend-database-orm.md)).
- **Pre-Lock Period Guard Mutlak Tanpa Override (Q2)**: Menghapus klausa pengabaian tertulis di PRD 05; penguncian periode buku oleh Akuntan berlanjut otomatis (`POST /api/finance/periods/{id}/lock`) hanya setelah 3 prasyarat (`PRE_LOCK_POS_OPEN_SHIFT`, `PRE_LOCK_UNSYNCED_OFFLINE_TX`, `PRE_LOCK_PENDING_ANOMALIES`) lolos, sedangkan `Reopen` tetap mewajibkan Tenant Admin ([PRD 05](./05-alur-inventory-purchasing-finance-payroll.md), [PRD 10](./10-tabel-keputusan-sod.md), [PRD 18](./18-spesifikasi-halaman-akuntan.md)).
- **Inter-Unit Stock Requisition Tanpa Revisi HTML Sidebar (Q3)**: Mempertahankan keutuhan 10 HTML sidebar Gate 3, memperluas kondisi DDNS `Branch Transfer` (`activeInventoryUnitsCount >= 2` pada `Business`, `Enterprise`, `Custom`), membuka tab `Inter-Unit Requisition` di `/inventory/transfers`, menyelaraskan peran kanonis + row-level isolation, dan menetapkan 2 opsi resolusi *Over-Received* TA ([PRD 02](./02-arsitektur-informasi-dan-navigasi.md), [PRD 05](./05-alur-inventory-purchasing-finance-payroll.md), [PRD 10](./10-tabel-keputusan-sod.md), [PRD 19](./19-spesifikasi-halaman-staf-gudang.md)).
- **Konfirmasi Kriptografis Aktif Solo-Admin Owner Payroll & Penutupan Celah Deputy (Q4)**: Menghapus sisa pengecualian `Deputy` di PRD 10/16, menempatkan state `AWAITING_AUDITOR_SIGN_OFF` → `secondary_oversight_token` → `APPROVED_FOR_DISBURSEMENT` / `REJECTED_BY_AUDITOR` pada tabel kanonis `payroll_batches` (mengikat *Mark as Paid* manual maupun Xendit *Disburse*), dan mendefinisikan fungsi pra-RLS `resolve_auditor_payroll_oversight()` ([PRD 05](./05-alur-inventory-purchasing-finance-payroll.md), [PRD 16](./16-spesifikasi-halaman-admin-tenant.md), [Tech 04](../tech-stack/04-backend-database-orm.md), [Tech 09](../tech-stack/09-integrasi-payment-gateway-xendit.md)).
- **Pembaruan Versi Monorepo & Baseline Migrasi (Q5)**: Memutakhirkan target stack ke **Next.js 16.x, React 19.x, Tailwind CSS v4**, dan **Laravel 13.x**, sambil mendokumentasikan baseline repo saat ini (`frontend/` `npm` single-app Next `16.4.3`, `backend/` Laravel `13.17` `phpunit`) dan jalur migrasi Sprint-0 ke `pnpm` Turborepo + Pest v3 ([Tech 01](../tech-stack/01-ringkasan-tech-stack.md), [Tech 02](../tech-stack/02-struktur-monorepo-dan-kontrak-api.md), [Tech 07](../tech-stack/07-testing-dan-qa.md)).
- **Hardening Xendit/RLS, POS *Edge-Case* UI, & Sinkronisasi SSOT**: Menyeragamkan `RuleCode` #20 & #23 (`EVENT`), objek `OverridePolicy`, `PeriodLockErrorCode`, `SecurityAuditEventType`, `InventorySyncEventCode`; melengkapi `WITH CHECK` & `TO app_runtime...` + UUIDv7 + `resolve_xendit_webhook_tenant()` + jurnal suspens `QRIS_LATE_SETTLEMENT_CONFLICT` di Tech 04/09; memperkaya UI offline `web-pos` di PRD 04; memperbaiki nama HTML (`07-HR-Sidebar.html`, `08-Cashier-POS-Sidebar.html`), lebar sidebar (`280px`/`320px`), varian `Variant 3-F` (PRD 17), matrik Akuntan (PRD 18), kapasitas unit (PRD 13), sandi 10/8 karakter, dan seluruh tautan/anchor rusak ([PRD 04](./04-alur-pos-dan-offline-mode.md), [PRD 07](./07-rbac-kontrak-backend-dan-rule-sod.md), [Tech 09](../tech-stack/09-integrasi-payment-gateway-xendit.md)).
- **Penutupan 14 Celah Audit Lintas 31 Dokumen (`rc28` Final)**: Menambahkan ringkasan 8 peran operasional cabang ([PRD 01](./01-ringkasan-tujuan-dan-peran.md)), *state machine* 5 modul add-on & baris CRM pada matriks SoD ([PRD 05](./05-alur-inventory-purchasing-finance-payroll.md), [PRD 06](./06-alur-admin-controls-dan-matriks-sod.md), [PRD 10](./10-tabel-keputusan-sod.md)), indeks unik per-tenant `uq_users_tenant_staff_id` & `uq_users_tenant_username`, arsitektur Light CQRS + `ShouldDispatchAfterCommit` + 3 Test Harnesses + Terraform IaC ([Tech 04](../tech-stack/04-backend-database-orm.md), [Tech 05](../tech-stack/05-acid-dan-idempotency.md), [Tech 07](../tech-stack/07-testing-dan-qa.md), [Tech 08](../tech-stack/08-cicd-throttling-load-balancing.md)), alur QRIS *checkout-intent* bebas mutasi `pos_orders`, indeks pra-RLS webhook, penanganan `PARTIALLY_FAILED_DISBURSEMENT` XenPayouts, pengalihan tautan Gate 3 ke [`new_japra.pen`](../../assets/new_japra.pen), perluasan proteksi rotasi `Auditor Email` & aksi #5 Cooling Period/2FA, serta sinkronisasi penuh larik rekonsiliasi POS dan catatan SSOT `OverridePolicy`.

---

## Versi 1.0-rc27 (2026-11-11)
**Pengerasan Keamanan RLS Multi-Tenant, Spesifikasi Staf Gudang (Modul 19), Relokasi Darurat, & Harmonisasi DTO**
- **Spesifikasi Staf Gudang (`19-spesifikasi-halaman-staf-gudang.md`)**: Memusatkan antarmuka pelaksana logistik (*Single-Branch Scope*), login non-email (*Staff ID / Username*), 10 varian sidebar master `04-Warehouse-Sidebar.html`, dashboard logistik 5 widget, penerimaan barang vendor (GRN), pengeluaran pesanan penjualan (*Outbound Deliveries*), audit fisik (*Stock Opname* berbasis `counted_at`), transfer cabang, add-on Manufaktur & Aset, serta 8 kode SoD backend ([PRD 19](./19-spesifikasi-halaman-staf-gudang.md)).
- **Isolasi Database Lapis Ganda (`app_auth_lookup` vs `app_runtime`)**: Mengaktifkan kembali `FORCE ROW LEVEL SECURITY` pada tabel `users` untuk role `app_runtime`, serta mengisolasi pra-autentikasi login ke role berizin terbatas `app_auth_lookup` (`NOBYPASSRLS`, hanya `SELECT id, tenant_id, email, password_hash, status, is_mfa_enabled`) ([Tech 04](../tech-stack/04-backend-database-orm.md)).
- **Protokol Relokasi Darurat (*Emergency Stock Relocation*)**: Menetapkan klausul pengecualian terhadap `STRICT_TA_CREATE_BLOCKED` pada cabang kosong tanpa staf aktif; Tenant Admin diizinkan merelokasi persediaan dengan melampirkan Berita Acara fisik yang divalidasi oleh cabang penerima ([PRD 05](./05-alur-inventory-purchasing-finance-payroll.md), [PRD 10](./10-tabel-keputusan-sod.md)).
- **Permintaan Stok Antar-Unit Bisnis (*Inter-Unit Stock Requisition*)**: Menyediakan alur transfer barang jadi antar-unit bisnis (misal pabrik ke ritel) menggunakan *Internal Requisition*, penerbitan *Internal Dispatch Note* (IDN), dan penjurnalan otomatis rekening perantara *Due to / Due from* ([PRD 05](./05-alur-inventory-purchasing-finance-payroll.md)).
- **Kalibrasi Jam Darurat Tablet Kasir (*RTC 1970 Recovery*)**: Menyediakan mode pemulihan saat baterai tablet habis dan RTC reset ke 1970 (`DEVICE_CLOCK_TAMPERED`) tanpa internet via otorisasi PIN 6 digit Manajer Cabang + 16 karakter fisik EOEK ([PRD 04](./04-alur-pos-dan-offline-mode.md)).
- **Penyelarasan DTO `SecurityErrorCode`**: Melengkapi definisi `SecurityErrorCode` pada PRD 07 §6.11 mencakup 7 kode kanonik: `PIN_RESET_COOLING_PERIOD_ACTIVE`, `MFA_SETUP_REQUIRED`, `DEVICE_CLOCK_TAMPERED`, `POS_DEVICE_NOT_REGISTERED`, `SSO_USER_NOT_PROVISIONED`, `BRANCH_CONTEXT_MISMATCH`, dan `COVER_SHIFT_EXPIRED` ([PRD 07](./07-rbac-kontrak-backend-dan-rule-sod.md), [Tech 02](../tech-stack/02-struktur-monorepo-dan-kontrak-api.md)).
- **Penguncian Formula Hard Cap & Batas Ganda Basic**: Menetapkan rumus pasti $\text{Hard Cap} = 5 \times \text{Batas Manajer}$ pada Wizard Onboarding ([PRD 13](./13-spesifikasi-signup-dan-wizard-onboarding.md)) dan memperjelas nomenklatur batas otorisasi cabang di paket Basic ([PRD 06](./06-alur-admin-controls-dan-matriks-sod.md)).
- **Pengecekan Piutang Kasir & Step-Up Authentication**: Memeriksa saldo `employee_shortage_claims` sebelum menonaktifkan pengguna di `Members` ([PRD 14](./14-spesifikasi-registrasi-user-dan-manajemen-peran.md)), serta mewajibkan verifikasi PIN Manajer Cabang saat mereset kredensial staf lapangan ([PRD 17](./17-spesifikasi-halaman-branch-manager.md)).
- **Eliminasi Pengesahan Gaji Pemilik oleh Bawahan**: Menghapus wewenang Deputy Approver atas sub-batch gaji Tenant Admin; menggantikannya dengan otorisasi mandiri TA yang diverifikasi kriptografis oleh `Auditor Email` ([PRD 06](./06-alur-admin-controls-dan-matriks-sod.md), [PRD 10](./10-tabel-keputusan-sod.md)).
- **Sinkronisasi 13 Varian Sidebar Admin Tenant**: Memperbaiki rujukan visual Admin Tenant menjadi 13 varian resmi di seluruh dokumen ([PRD 00](./00-index-dan-changelog.md), [PRD 16](./16-spesifikasi-halaman-admin-tenant.md)).

---

## Versi 1.0-rc26 (2026-11-11)
**Harmonisasi Write-Off Piutang Kasir, Guardrail Stok Outbound POS Offline, Standardisasi TTL Idempotensi, & Penyelarasan Endpoint**
- **Matriks 13 Varian Sidebar Admin Tenant**: Menyelaraskan seluruh rujukan visual Admin Tenant menjadi 13 varian master (`01-Tenant-Admin-Sidebar.html`) pasca-kelulusan penuh Gate 3 ([PRD 00](./00-index-dan-changelog.md), [PRD 09](./09-prasyarat-gate-v1-dan-lampiran.md)).
- **Otorisasi Pemutihan Piutang Kasir (`WRITTEN_OFF`)**: Menetapkan bahwa pemutihan klaim piutang selisih kas (`employee_shortage_claims`) wajib disetujui Tenant Admin via `Approvals > Needs my decision` dan membukukan jurnal penyesuaian: `Debit: Bad Debt Expense`, `Credit: Employee Receivable` ([PRD 05](./05-alur-inventory-purchasing-finance-payroll.md), [PRD 10](./10-tabel-keputusan-sod.md)).
- **Guardrail Tabrakan Stok Fisik vs POS Offline**: Menambahkan status *Out-of-Stock Conflict* pada antrean pengiriman barang jika stok rak berkurang akibat transaksi POS offline yang baru sinkron, dengan opsi: (1) `Partial Delivery` atau (2) `Hold Order` ([PRD 03](./03-alur-onboarding-dashboard-dan-approval.md)).
- **Kuantitatif TTL Idempotensi Redis**: Menetapkan batas waktu kunci konkurensi (*Lock TTL*) sebesar **120 detik** dan masa simpan respons (*Response Cache TTL*) sebesar **24 jam** ([Tech 05](../tech-stack/05-acid-dan-idempotency.md)).
- **Penyelarasan Endpoint Dashboard**: Menstandardisasi rute pembacaan dashboard menjadi **`GET /api/dashboard/summary`** ([PRD 16](./16-spesifikasi-halaman-admin-tenant.md), [Tech 02](../tech-stack/02-struktur-monorepo-dan-kontrak-api.md)).
- **Koreksi Rute Recovery Verify & Payload Heartbeat POS**: Memperbaiki rute verifikasi pemulihan menjadi `POST /api/platform/tenants/{id}/recovery-verify` dan menambahkan field `resolved_client_uuids: UUID[]` pada respons heartbeat POS ([Tech 02](../tech-stack/02-struktur-monorepo-dan-kontrak-api.md)).
- **Penegasan Kode `COVER_SHIFT_EXPIRED`**: Mendaftarkan kode keamanan `COVER_SHIFT_EXPIRED` (HTTP 403 / terminal lock) saat sesi cover shift manajer melewati 12 jam ([PRD 04](./04-alur-pos-dan-offline-mode.md)).

---

## Versi 1.0-rc25 (2026-11-11)
**Harmonisasi Error Kontrak, Path Endpoint POS/HR, Kolom DDL reason_code, Matriks SoD BM vs Akuntan, & Skema Klaim Piutang**
- **Pemisahan Taksonomi Error**: Mendaftarkan `SSO_USER_NOT_PROVISIONED`, `BRANCH_CONTEXT_MISMATCH`, dan `COVER_SHIFT_EXPIRED` ke `SecurityErrorCode` dengan amplop `BLOCK`, terpisah dari 24 kode kanonik SoD ([PRD 07](./07-rbac-kontrak-backend-dan-rule-sod.md), [Tech 02](../tech-stack/02-struktur-monorepo-dan-kontrak-api.md)).
- **Standardisasi Endpoint POS & HR**: Mengunci rute penutupan paksa shift ke `POST /api/pos/devices/{device_id}/force-close-shift` dan mendaftarkan `POST /api/hr/staff/{id}/reset-credentials` khusus bagi Manajer Cabang ([PRD 14](./14-spesifikasi-registrasi-user-dan-manajemen-peran.md), [PRD 17](./17-spesifikasi-halaman-branch-manager.md)).
- **Penyempurnaan DDL PostgreSQL**: Menambahkan kolom `reason_code VARCHAR(50) NOT NULL` pada `pos_quarantined_items` dan klausa `ON DELETE CASCADE` pada seluruh DDL tabel berlingkup tenant ([Tech 04](../tech-stack/04-backend-database-orm.md)).
- **Penyelarasan SoD Manajer Cabang vs Akuntan**: Rekonsiliasi batch karantina $\le$ Batas Manajer dieksekusi oleh Akuntan (atau eskalasi ke TA); kriteria *Bulk Approve* dibatasi $\le 10\%$ Batas Manajer ([PRD 10](./10-tabel-keputusan-sod.md), [PRD 17](./17-spesifikasi-halaman-branch-manager.md)).
- **Skema Model Klaim Piutang Karyawan (`employee_shortage_claims`)**: Menetapkan tabel pelacakan saldo selisih kas kasir dengan penegakan batas potongan $\le 50\%$ upah bruto bulanan sesuai PP No. 36/2021 ([PRD 05](./05-alur-inventory-purchasing-finance-payroll.md)).
- **Penutupan Atomik Shift Virtual Sandbox**: Event upgrade paket secara atomik menutup shift terbuka pada terminal virtual `SANDBOX-POS-01` dan menetapkan status `DECOMMISSIONED` ([PRD 16](./16-spesifikasi-halaman-admin-tenant.md)).
- **Penyelesaian Penuh Gate 3**: Seluruh 10 peran sistem memiliki master desain HTML lengkap di `assets/sidebar/` ([PRD 09](./09-prasyarat-gate-v1-dan-lampiran.md)).

---

## Versi 1.0-rc24 (2026-11-11)
**Spesifikasi Konsol Tenant Admin (Modul 16) & Operasional Manajer Cabang (Modul 17)**
- **Spesifikasi Manajer Cabang (`17-spesifikasi-halaman-branch-manager.md`)**: Memusatkan wewenang operasional cabang, isolasi *Single-Branch Scope*, PIN POS Offline PBKDF2 $\ge 600$k, hak reset kredensial staf non-email, 10 varian sidebar master, Approvals Hub Level 1 $\le$ Rp 10.000.000, *Bulk Approve* 5 syarat, penanganan Z-Report & selisih kas, alur *Cover Shift* maks. 12 jam, dan penugasan Deputy Approver ([PRD 17](./17-spesifikasi-halaman-branch-manager.md)).
- **Spesifikasi Tenant Admin (`16-spesifikasi-halaman-admin-tenant.md`)**: Memusatkan seluruh arsitektur portal pemilik usaha pada `Route Group (erp)`, 2FA mandatory, PIN 6 digit dengan masa tenang 24 jam, pengawasan Co-Admin/Auditor Email, preview peran sandbox, 13 varian sidebar master, dan tabel 4 whitelist rute pemulihan saat *Hard Suspended* ([PRD 16](./16-spesifikasi-halaman-admin-tenant.md)).

---

## Versi 1.0-rc23 (2026-11-11)
**Konsol Super Admin Platform (Modul 15), CMS Terstruktur Opsi B, & RBAC Internal**
- **Konsol Super Admin (`15-spesifikasi-konsol-super-admin-platform.md`)**: Memusatkan konsol platform pada domain terpisah `admin.japra.com` (session timeout 15 menit, wajib 2FA/Passkey, IP allowlist, dan 9 varian sidebar Gate 3), antrean prospek demo (`demo_requests`), antrean pemulihan 4 dokumen legalitas, dan monitoring purge langganan ([PRD 15](./15-spesifikasi-konsol-super-admin-platform.md)).
- **Manajemen Konten Terstruktur (Opsi B)**: Editor JSON *schema-locked* anti-XSS untuk situs publik (`public_site_contents`), alur Draft $\to$ Preview $\to$ Publish, revalidasi on-demand ISR (`revalidateTag('public-site')`), dan pembersihan cache Cloudflare Edge via endpoint stateless `GET /api/public/site-config` ([PRD 11](./11-spesifikasi-halaman-publik-dan-company-profile.md), [PRD 15](./15-spesifikasi-konsol-super-admin-platform.md)).
- **Isolasi Database `app_platform_cms`**: Peran `PLATFORM_CONTENT_EDITOR` berjalan di bawah role database non-bypass RLS `app_platform_cms` tanpa akses ke tabel tenant ([Tech 04](../tech-stack/04-backend-database-orm.md)).

---

## Versi 1.0-rc22 (2026-11-11)
**Audit Konkurensi Database, Keamanan POS, Fallback Payroll 0-HR, & Kalender Kerja**
- **Role Audit Khusus (`app_audit_writer`)**: Menambahkan role `app_audit_writer` (`pgsql_audit`, hanya INSERT pada `activity_logs`) agar pencatatan audit log tetap persisten menembus mode read-only dan rollback transaksi ([Tech 04](../tech-stack/04-backend-database-orm.md)).
- **Siklus Transaksi `TenantScope`**: Memisahkan transaksi baca (`pgsql_read`, read-only) dari mutasi (`pgsql_write`, commit hanya bila bebas exception) ([Tech 04](../tech-stack/04-backend-database-orm.md)).
- **Rotasi Kunci Darurat EOEK POS**: Mengganti tampilan plaintext kunci darurat dengan sistem *one-time reveal* saat pairing (server hanya menyimpan hash PBKDF2) dan menyediakan aksi rotasi remote `POST /api/pos/devices/{device_id}/rotate-eoek` ([PRD 04](./04-alur-pos-dan-offline-mode.md), [Tech 06](../tech-stack/06-keamanan-realtime-storage.md)).
- **Indeks Karantina Granular (`pos_quarantined_items`)**: Mencegah posting ganda saat sinkronisasi ulang perangkat pasca-karantina ([Tech 04](../tech-stack/04-backend-database-orm.md)).
- **Penyelesaian Batch Gagal (`pos_sync_failed_items`)**: Mendukung resolusi parsial per-struk: perbaikan mapping, sinkronisasi master data, atau pembuangan ke akun suspense ([Tech 04](../tech-stack/04-backend-database-orm.md)).
- **Guardrail Moving Average Stok Negatif**: Jika penerimaan barang masuk ke saldo negatif dan saldo tetap negatif (`old_qty + in_qty < 0`), nilai unit cost rata-rata dipertahankan sama guna menjaga keseimbangan buku besar ([PRD 05](./05-alur-inventory-purchasing-finance-payroll.md)).
- **Fallback Penggajian 0 HR & 0 Akuntan**: Manajer Cabang menyusun draf gaji staf non-manajer dengan penanda audit khusus dan verifikasi dilewati ke Tenant Admin, sedangkan gaji Manajer di-*auto-split* ke *Executive Payroll* ([PRD 05](./05-alur-inventory-purchasing-finance-payroll.md)).
- **Plafon Potongan Upah PP 36/2021**: Potongan klaim selisih kas pada slip gaji dibatasi maksimal $\le 50\%$ upah bruto bulanan dengan sisa klaim dibawa ke siklus berikutnya ([PRD 05](./05-alur-inventory-purchasing-finance-payroll.md)).
- **Tabel Kalender Kerja & Hari Libur**: Menambahkan tabel global `work_calendars`, `tenant_holidays`, dan `system_holidays` untuk perhitungan SLA hari kerja ([Tech 04](../tech-stack/04-backend-database-orm.md)).
- **Tier 0 Rate Limiting**: Membatasi endpoint publik pendaftaran dan demo maksimal 3 request/jam per IP dilindungi Cloudflare Turnstile ([Tech 08](../tech-stack/08-cicd-throttling-load-balancing.md)).

---

## Versi 1.0-rc21 (2026-11-10)
**Spesifikasi Server-Side Rendering (SSR) Halaman Publik & Isolasi Edge Cache**
- **Arsitektur Server Shell + Client Component Islands**: Halaman Company Profile (`/`) dirender di server (RSC); direktif `"use client"` diisolasi pada daun komponen interaktif (Lenis/GSAP, drawer mobile, form Turnstile) ([PRD 11](./11-spesifikasi-halaman-publik-dan-company-profile.md)).
- **Metadata API & JSON-LD**: Markup SSR menyertakan tag OpenGraph, Twitter Cards, dan skema JSON-LD `Organization` serta `SoftwareApplication` ([PRD 11](./11-spesifikasi-halaman-publik-dan-company-profile.md)).
- **Stateless SSR Tanpa Cookie Sesi**: Rute publik dilarang membaca atau menerbitkan cookie sesi ERP/Admin guna mencegah peracunan cache pada Cloudflare Edge CDN ([PRD 11](./11-spesifikasi-halaman-publik-dan-company-profile.md)).

---

## Versi 1.0-rc20 (2026-11-08)
**Konstrain FORCE_CLOSED, Navigasi Account Security, & Kondisi Pre-Lock Period Guard**
- **Enum `FORCE_CLOSED`**: Memperluas check constraint `last_shift_status` pada DDL `pos_devices` dan kontrak heartbeat agar mencakup status penutupan paksa shift ([Tech 02](../tech-stack/02-struktur-monorepo-dan-kontrak-api.md), [Tech 04](../tech-stack/04-backend-database-orm.md)).
- **Sub-Item `Account Security`**: Menambahkan rute `/settings/security` pada seluruh paket langganan untuk pengelolaan 2FA/MFA, PIN TA, dan Sesi Support ([PRD 02](./02-arsitektur-informasi-dan-navigasi.md)).
- **Kondisi Pre-Lock Period Guard**: Menambahkan validasi keberadaan transaksi gagal, karantina, dan anomali sebelum penutupan buku disahkan ([PRD 05](./05-alur-inventory-purchasing-finance-payroll.md), [Tech 06](../tech-stack/06-keamanan-realtime-storage.md)).

---

## Versi 1.0-rc19 (2026-11-08)
**Partial Unique Index POS Devices, Terminal Sandbox, & Route Guard Hard Suspended**
- **Partial Unique Index `pos_devices`**: Mengubah konstrain fingerprint menjadi partial unique index `WHERE status != 'DECOMMISSIONED'` agar perangkat bekas dapat di-pair ulang ([Tech 04](../tech-stack/04-backend-database-orm.md)).
- **Pengecualian Terminal Virtual `SANDBOX-POS-01`**: Shift pada terminal sandbox ditutup otomatis dan dikecualikan dari pemeriksaan penutupan buku produksi ([PRD 05](./05-alur-inventory-purchasing-finance-payroll.md)).
- **Route Guard `isHardSuspended`**: Saat akun diblokir penuh, seluruh rute di luar 4 rute pemulihan dialihkan langsung ke `/workspace/billing` ([PRD 02](./02-arsitektur-informasi-dan-navigasi.md), [Tech 03](../tech-stack/03-frontend-dan-state-management.md)).

---

## Versi 1.0-rc18 (2026-11-08)
**Integritas RLS Cascade Migrator, Whitelist MFA Suspended, & Endpoint Handoff Web**
- **Klausa RLS `app_migrator`**: Memasukkan `app_migrator` ke kebijakan RLS tabel operasional agar pembersihan beruntun (*cascade purge*) tidak tertolak RLS ([Tech 04](../tech-stack/04-backend-database-orm.md)).
- **Whitelist Akses Pengaturan Keamanan saat Suspended**: Menjamin Tenant Admin tetap dapat membuka `/settings/security` untuk aktivasi 2FA dan otorisasi sesi support saat akun ditangguhkan ([PRD 01](./01-ringkasan-tujuan-dan-peran.md), [PRD 12](./12-spesifikasi-login-tenant-dan-super-admin.md)).
- **Pemisahan Endpoint Handoff**: Memisahkan endpoint handoff web ERP `POST /api/auth/exchange-handoff` dari endpoint perangkat fisik kasir `POST /api/pos/auth/exchange-handoff` ([Tech 02](../tech-stack/02-struktur-monorepo-dan-kontrak-api.md)).

---

## Versi 1.0-rc17 (2026-11-08)
**Short Transaction RLS, Read-After-Write Stickiness, & Alur Karantina Berkas Cadangan**
- **Request-Scoped Short Transaction**: Membatasi transaksi basis data pada durasi request singkat dengan *Read-After-Write Stickiness* untuk mencegah pembacaan data basi ([Tech 04](../tech-stack/04-backend-database-orm.md)).
- **Karantina Berkas Cadangan Darurat**: Berkas cadangan `.japra-pos-backup` diimpor ke tabel karantina dengan 5 kode alasan kanonik guna pencocokan fisik sebelum diposting ([Tech 06](../tech-stack/06-keamanan-realtime-storage.md)).

---

## Versi 1.0-rc14 s.d. rc16 (2026-11-06)
**Kriptografi Cadangan POS Offline, Evaluasi DDNS, & Pengerasan Monorepo**
- **Kriptografi Asimetris Cadangan Kasir**: Format `.japra-pos-backup` dienkripsi AES-256-GCM, dibungkus RSA-OAEP-256 server, dan ditandatangani ECDSA P-256 perangkat ([Tech 06](../tech-stack/06-keamanan-realtime-storage.md)).
- **Kontrak DDNS WorkspaceContext**: Evaluasi menu `Branch Transfer` dibatasi pada unit bisnis dengan $\ge 2$ cabang aktif ([PRD 02](./02-arsitektur-informasi-dan-navigasi.md)).
- **Arsitektur Hybrid Monorepo**: Memisahkan build `web-pos` (PWA client-only) dari `web-erp` (Next.js App Router multi-domain) ([Tech 00](../tech-stack/00-Tech%20Stack%20%26%20Arsitektur%20Monorepo%20%E2%80%93%20JapraERP.md)).

---

## Versi 1.0-rc10 s.d. rc13 (2026-11-04 s.d. 2026-11-05)
**Resolusi Audit Eksternal, Idempotensi Batch POS, & Penguncian 24 Kode Kanonik SoD**
- **Idempotensi Dua Lapis POS Offline**: `Idempotency-Key` (UUIDv7) pada header HTTP mengamankan transport batch, dan `client_generated_uuid` di payload mengamankan transaksi bisnis ([Tech 05](../tech-stack/05-acid-dan-idempotency.md)).
- **Penguncian 24 Kode Kanonik SoD**: Menetapkan 24 kode aturan tunggal yang diturunkan dari enum PHP `RuleCode`, termasuk penambahan `POS_SYNC_DUPLICATE_BATCH` ([PRD 07](./07-rbac-kontrak-backend-dan-rule-sod.md), [PRD 10](./10-tabel-keputusan-sod.md)).
- **Target Kinerja Beban k6 (Gate 5c)**: Throughput $\ge 500\text{ TPS}$ dari 200 tablet konkuren dengan jitter 1–10 detik; latensi ingestion ACK $p95 \le 500\text{ ms}$ (error rate 0%) dan Horizon commit $p95 \le 5\text{ detik}$ ([PRD 09](./09-prasyarat-gate-v1-dan-lampiran.md)).
- **Pencegahan Jam Mundur (*Anti-Clock Tampering*)**: Toleransi deviasi jam klien maksimal 15 menit; deviasi lebih besar ditolak dengan kode `DEVICE_CLOCK_TAMPERED` ([PRD 04](./04-alur-pos-dan-offline-mode.md)).

---

## Versi 1.0-rc1 s.d. rc9 (2026-10-25 s.d. 2026-11-04)
**Konsolidasi Awal, Pembentukan Alur SoD, & Standar Gate Rilis**
- **Penetapan 5 Gate Rilis v1.0**: Gate 1 (audit akuntansi & hukum), Gate 2 (simulasi eskalasi), Gate 3 (desain visual sidebar 10 peran), Gate 4 (token desain & WCAG 2.1 AA), dan Gate 5 (keamanan zero-trust & uji beban k6) ([PRD 09](./09-prasyarat-gate-v1-dan-lampiran.md)).
- **Pembentukan Profil SoD**: Memisahkan Profil Ketat (PT wajib, CV default) dari Profil Ringan (UMKM), serta merumuskan tata kelola `Single-owner override` dengan kewajiban `Auditor Email` ([PRD 01](./01-ringkasan-tujuan-dan-peran.md), [PRD 06](./06-alur-admin-controls-dan-matriks-sod.md)).
- **Alur Transaksi Utama**: Memetakan alur penjualan B2B ([PRD 03](./03-alur-onboarding-dashboard-dan-approval.md)), pengadaan barang vendor dan *3-way matching* ([PRD 05](./05-alur-inventory-purchasing-finance-payroll.md)), pembukuan buku besar otomatis, penggajian karyawan, dan audit fisik opname dengan stempel waktu `counted_at`.
- **Fondasi Monorepo & Kontrak Backend**: Mengadopsi Turborepo, Laravel 11/12 Octane, PostgreSQL 16 RLS, Redis 7, Dexie.js IndexedDB, dan TanStack Query v5 ([Tech 00–08](../tech-stack/00-Tech%20Stack%20%26%20Arsitektur%20Monorepo%20%E2%80%93%20JapraERP.md)).

---

### Catatan Enumerasi Prompt Historis
Riwayat iterasi mencakup Prompt #1 hingga #72. Penomoran prompt #45 dan #49 tidak tercatat dalam sekuens historis. Jumlah kode kanonik SoD berevolusi secara tertib dari 16 kode (#47) $\to$ 17 kode (#48) $\to$ 18 kode (#50) $\to$ 23 kode pada rc8, hingga dikunci secara permanen pada **24 kode kanonik SoD** yang diturunkan dari satu enum backend PHP pada versi 1.0-rc10 (#72).

---

> 🔗 **Dokumen Terkait**:
> - [00-index-dan-changelog.md](./00-index-dan-changelog.md) · Indeks Utama & Ringkasan Perubahan
> - [07-rbac-kontrak-backend-dan-rule-sod.md](./07-rbac-kontrak-backend-dan-rule-sod.md) · Kontrak API & 24 Kode Kanonik SoD
> - [09-prasyarat-gate-v1-dan-lampiran.md](./09-prasyarat-gate-v1-dan-lampiran.md) · Prasyarat Gerbang Rilis (Gate 1–5)
> - [10-tabel-keputusan-sod.md](./10-tabel-keputusan-sod.md) · Matriks Tunggal Keputusan Pemisahan Tugas (SoD)
