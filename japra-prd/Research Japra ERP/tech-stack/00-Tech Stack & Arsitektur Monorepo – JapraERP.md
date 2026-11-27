# Tech Stack & Arsitektur Monorepo – JapraERP

**Versi 1.0-rc31** · Dokumen ini menetapkan arsitektur teknis, pemilihan teknologi (*tech stack*), struktur *monorepo*, manajemen status antarmuka, jaminan transaksi **ACID & Idempotency**, keamanan berlapis, strategi pengujian, dan infrastruktur sistem untuk **JapraERP (ERP/POS SaaS Multi-Cabang & Multi-Bisnis)**. Dokumen ini berpasangan langsung dengan [`prd-ui-ux/00-index-dan-changelog.md`](../prd-ui-ux/00-index-dan-changelog.md) dan lembar pengesahan [`GATE-1-SIGNOFF-BRIEF.md`](../GATE-1-SIGNOFF-BRIEF.md).

> [!NOTE]
> Berkas ini berfungsi sebagai **indeks arsitektur utama**. Setiap modul teknis dipecah ke berkas terpisah agar mudah dipelajari dan efisien dalam konsumsi token LLM.

---

## Daftar Modul Teknis

| Bagian | Dokumen Spesifikasi | Fokus Arsitektur & Teknologi |
|:---:|---|---|
| **§1** | [**01-ringkasan-tech-stack.md**](./01-ringkasan-tech-stack.md) | Tabel ringkasan lapisan teknologi terpilih beserta rasional teknisnya. |
| **§2** | [**02-struktur-monorepo-dan-kontrak-api.md**](./02-struktur-monorepo-dan-kontrak-api.md) | Tata letak direktori monorepo (`frontend/` & `backend/`), baseline repositori vs target Sprint 0, kontrak tipe PHP ↔ TS, 24 `RuleCode`, 11 `SecurityErrorCode`, dan `PeriodLockErrorCode`. |
| **§3** | [**03-frontend-dan-state-management.md**](./03-frontend-dan-state-management.md) | Pemisahan 5 kategori status data antarmuka (TanStack Query, Zustand, Dexie.js, nuqs, RHF+Zod) dan ketahanan POS offline 72 jam. |
| **§4** | [**04-backend-database-orm.md**](./04-backend-database-orm.md) | Single Source of Truth, isolasi multi-tenant lapis ganda (Eloquent + PostgreSQL RLS), 9 role DB, pola *Light CQRS*, dan integritas transaksi. |
| **§5** | [**05-acid-dan-idempotency.md**](./05-acid-dan-idempotency.md) | Empat pilar transaksi ACID, kontrak *Transactional Domain Events* (`ShouldDispatchAfterCommit`), dan 3 lapis idempotensi. |
| **§6** | [**06-keamanan-realtime-storage.md**](./06-keamanan-realtime-storage.md) | Keamanan Zero-Trust, otentikasi Sanctum, kriptografi PIN offline Web Crypto PBKDF2, WebSocket Reverb, cetak struk ESC/POS, dan penyimpanan R2. |
| **§7** | [**07-testing-dan-qa.md**](./07-testing-dan-qa.md) | Strategi pengujian 5 lapis dan 3 *Test Harness* (`RlsAndSodTestHarness`, `OctaneStateLeakHarness`, & `OfflinePosSyncHarness`): Pest PHP v3, Vitest, Playwright, axe-core, Larastan, dan k6. |
| **§8** | [**08-cicd-throttling-load-balancing.md**](./08-cicd-throttling-load-balancing.md) | CI/CD *zero-downtime*, *Infrastructure as Code* (Terraform), pembatasan laju request 4 tingkat, penyeimbang beban, dan pemisahan kueri baca/tulis. |
| **§9** | [**09-integrasi-payment-gateway-xendit.md**](./09-integrasi-payment-gateway-xendit.md) | Integrasi gateway pembayaran Xendit: penagihan langganan SaaS, QRIS Dinamis kasir per tenant, pencairan dana massal (*payouts*), dan keamanan webhook. |
| **§10** | [**10-skema-database-inti-dan-erd.md**](./10-skema-database-inti-dan-erd.md) | Entity Relationship Diagram (ERD) lintas domain, DDL PostgreSQL 16+ seluruh tabel inti ERP/akuntansi, dan *deferred balance trigger*. |
| **§11** | [**11-integrasi-sales-channels-observability-dan-katalog-api.md**](./11-integrasi-sales-channels-observability-dan-katalog-api.md) | Integrasi *Sales Channels* (Shopee, Tokopedia, TikTok Shop), katalog endpoint inti (termasuk konfirmasi *Auditor Email*), Observability, dan jadwal DR Drill. |

---

## Referensi Silang Antar-Dokumen

* **Indeks Utama PRD UI/UX**: [`../prd-ui-ux/00-index-dan-changelog.md`](../prd-ui-ux/00-index-dan-changelog.md)
* **Konsol Workspace Admin Tenant**: [`../prd-ui-ux/16-spesifikasi-halaman-admin-tenant.md`](../prd-ui-ux/16-spesifikasi-halaman-admin-tenant.md) (portal `app.japra.com`, 4 rute pemulihan `Hard Suspended`, 13 varian sidebar, persetujuan eksekutif, dan penegakan 2FA)
* **Konsol Super Admin Platform**: [`../prd-ui-ux/15-spesifikasi-konsol-super-admin-platform.md`](../prd-ui-ux/15-spesifikasi-konsol-super-admin-platform.md) (portal internal `admin.japra.com`, RBAC 5 peran platform, dan manajemen konten situs publik terstruktur)
* **Kontrak SoD & Taksonomi Error**: [`../prd-ui-ux/07-rbac-kontrak-backend-dan-rule-sod.md`](../prd-ui-ux/07-rbac-kontrak-backend-dan-rule-sod.md) (definisi 24 `RuleCode`, 11 `SecurityErrorCode`, `PeriodLockErrorCode`, `ComplianceWorkflowStatus`, `InventorySyncEventCode`, `SecurityAuditEventType`, dan DTO response payload)
