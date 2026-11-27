# §11 Integrasi Sales Channels, Katalog Endpoint Inti, & Observability – JapraERP

> Bagian dari: [Tech Stack & Arsitektur Monorepo – JapraERP](./00-Tech%20Stack%20%26%20Arsitektur%20Monorepo%20%E2%80%93%20JapraERP.md)

Dokumen ini menetapkan arsitektur teknis **Add-on *Sales Channels* (Shopee, Tokopedia, TikTok Shop)**, **katalog kontrak endpoint operasional inti** (termasuk konfirmasi kriptografis satu-klik *Auditor Email*), serta **stack Observability, Alerting, dan Verifikasi Pemulihan Bencana (DR)**.

---

## 1. Arsitektur Integrasi *Sales Channels* (Shopee, Tokopedia, TikTok Shop)

Modul *Sales Channels* (aktif pada paket Trial, Business, Enterprise, dan Custom) menghubungkan pesanan dan stok cabang ke 3 marketplace utama Indonesia melalui pola **Adapter** dan **Durable Webhook Inbox**.

```mermaid
flowchart LR
    MP["Shopee / Tokopedia / TikTok Shop"] -->|Webhook + HMAC| API["POST /api/webhooks/channels/{provider}"]
    API -->|Fast ACK 200 <= 500ms| Inbox["channel_webhook_events (Durable Inbox)"]
    Inbox --> Hor["Horizon Worker (ProcessChannelWebhookJob)"]
    Hor -->|lockForUpdate()| Stock["branch_product_stocks & sales_channel_orders"]
    Stock -->|Outbox Debounce 5s| Push["PushChannelStockJob (Rate-Limited)"]
    Push -->|Sync Stok Tersedia - Buffer| MP
```

### 1.1 Struktur Adapter & Keamanan OAuth2
* **Kontrak Adapter (`App\Contracts\Channels\MarketplaceChannelInterface`)**: Implementasi terpisah per platform (`ShopeeAdapter`, `TokopediaAdapter`, `TikTokShopAdapter`, dan `FakeChannelAdapter` untuk pengujian).
* **Penyimpanan Token Terenkripsi**: `access_token` dan `refresh_token` OAuth2 tiap toko cabang dienkripsi via *envelope encryption* Cloud KMS pada tabel `sales_channel_connections` (`FORCE ROW LEVEL SECURITY`). Worker terjadwal (`channels:refresh-tokens`) memperbarui token otomatis 30 menit sebelum kedaluwarsa.
* **Pemetaan SKU (`channel_sku_mappings`)**: Memetakan `external_sku_id` / `external_variant_id` marketplace ke pasangan `(product_id, product_uom_id)` lokal. Pesanan dengan SKU belum terpetakan masuk status `UNMAPPED_SKU_HOLD` pada layar Staf Sales ([PRD 22](../prd-ui-ux/22-spesifikasi-halaman-staf-sales.md)).

### 1.2 Sinkronisasi Stok Dua Arah & Anti-Overselling
1. **Reservasi Stok Atomik**: Saat webhook pesanan berbayar (`ORDER_SYNCED`) diproses worker Horizon, backend mengunci baris `branch_product_stocks` (`SELECT ... FOR UPDATE`) dan menaikkan `committed_qty`. Jika stok fisik kurang akibat transaksi POS offline, pesanan masuk status `OUT_OF_STOCK_CONFLICT` untuk ditindaklanjuti gudang & sales.
2. **Debounce Push Stok (5 Detik)**: Perubahan stok lokal (POS, GRN, DO, Opname) memicu `PushChannelStockJob` melalui `ShouldDispatchAfterCommit` yang digabung (*debounced*) per `(branch_id, product_id)` tiap 5 detik guna mematuhi *rate limit* API marketplace.
3. **Stok Penyangga (*Safety Buffer Stock*)**: Setiap koneksi kanal dapat menyetel `buffer_qty` (mis. `2 unit`) sehingga kuantitas yang dipublikasikan ke marketplace adalah `MAX(0, available_qty - buffer_qty)`, meminimalkan risiko *overselling* selama jendela sinkronisasi POS offline.
4. **Pembatalan, Retur, & *Settlement* Finansial**:
   * Webhook pembatalan sebelum kirim otomatis melepas `committed_qty`.
   * Pencairan dana marketplace (`PAYOUT_SETTLED`) diimpor secara idempoten berdasarkan `UNIQUE (tenant_id, channel_id, settlement_id)` dan diverifikasi oleh **Akuntan Cabang** (0-Akuntan dieskalasi ke Tenant Admin) dengan jurnal: `Debit: Kas/Kliring Kanal` + `Debit: Beban Komisi Marketplace`, `Credit: Piutang Marketplace`.

### 1.3 Skema Tabel Pendukung *Sales Channels*

```sql
CREATE TABLE sales_channel_connections (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    provider VARCHAR(30) NOT NULL CHECK (provider IN ('SHOPEE', 'TOKOPEDIA', 'TIKTOK_SHOP')),
    external_shop_id VARCHAR(100) NOT NULL,
    encrypted_tokens BYTEA NOT NULL,
    token_expires_at TIMESTAMPTZ NOT NULL,
    buffer_qty INT NOT NULL DEFAULT 0 CHECK (buffer_qty >= 0),
    status VARCHAR(30) NOT NULL DEFAULT 'CHANNEL_CONNECTED' CHECK (status IN ('CHANNEL_CONNECTED', 'TOKEN_EXPIRED', 'DISCONNECTED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_channel_provider_shop UNIQUE (provider, external_shop_id)
);

CREATE TABLE channel_sku_mappings (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    connection_id UUID NOT NULL REFERENCES sales_channel_connections(id) ON DELETE CASCADE,
    external_sku_id VARCHAR(120) NOT NULL,
    external_variant_id VARCHAR(120) NULL,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    product_uom_id UUID NULL REFERENCES product_uoms(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_channel_sku_mapping UNIQUE (tenant_id, connection_id, external_sku_id, external_variant_id)
);

CREATE TABLE sales_channel_orders (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    connection_id UUID NOT NULL REFERENCES sales_channel_connections(id) ON DELETE CASCADE,
    external_order_id VARCHAR(120) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'ORDER_SYNCED'
        CHECK (status IN ('ORDER_SYNCED', 'UNMAPPED_SKU_HOLD', 'OUT_OF_STOCK_CONFLICT', 'SHIPPED', 'PAYOUT_SETTLED', 'DISPUTED', 'CANCELLED')),
    gross_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    marketplace_fee_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    net_settlement_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    settlement_id VARCHAR(120) NULL,
    tracking_number VARCHAR(120) NULL,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    settled_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_sales_channel_orders_ext UNIQUE (tenant_id, connection_id, external_order_id),
    CONSTRAINT uq_sales_channel_orders_settlement UNIQUE (tenant_id, connection_id, settlement_id)
);

CREATE TABLE channel_webhook_events (
    id UUID PRIMARY KEY,
    provider VARCHAR(30) NOT NULL,
    event_id VARCHAR(150) NOT NULL,
    external_shop_id VARCHAR(100) NOT NULL,
    resolved_tenant_id UUID NULL,
    payload JSONB NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'RECEIVED' CHECK (status IN ('RECEIVED', 'PROCESSED', 'FAILED', 'IGNORED', 'UNMATCHED_SHOP')),
    processed_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_channel_webhook_event UNIQUE (provider, event_id)
);
```

---

## 2. Katalog Kontrak Endpoint Inti Lengkap

Melengkapi endpoint POS dan Platform pada [**Tech 02 §4–5**](./02-struktur-monorepo-dan-kontrak-api.md), seluruh rute operasional berikut menerapkan `TenantScope`, `Idempotency-Key` pada mutasi, dan paginasi *cursor/keyset* standar:

### 2.1 Endpoint Kriptografis Publik & Onboarding
| Endpoint | Metode | Autentikasi | Fungsi & Validasi |
|---|:---:|---|---|
| `/api/public/auditor-oversight/{token}` | `GET` | Token 256-bit sekali pakai (tanpa login; resolve via `resolve_auditor_payroll_oversight()`) | Menampilkan ringkasan batch *Owner Payroll* (nominal total, periode, nama tenant; bebas PII staf lain) dan status kedaluwarsa 24 jam. |
| `/api/public/auditor-oversight/{token}/decide` | `POST` | Token 256-bit + Turnstile + Rate Limit Tier 0 | Menetapkan putusan `APPROVE` (`APPROVED_FOR_DISBURSEMENT` + simpan `secondary_oversight_token` + log `OWNER_PAYROLL_AUDITOR_SIGNED`) atau `REJECT` (`REJECTED_BY_AUDITOR` + wajib alasan), lalu menandai `auditor_challenge_consumed_at = NOW()`. |
| `/api/onboarding/sample-data` | `DELETE` | Sesi Tenant Admin (khusus status `TRIAL`) | Menghapus seluruh baris `is_sample_data = true` secara atomik melalui `app_compliance_worker` (`SET LOCAL app.allow_sample_data_purge = 'true'`). |
| `/api/webhooks/channels/{provider}` | `POST` | Verifikasi HMAC marketplace | Menulis webhook Shopee/Tokopedia/TikTok ke `channel_webhook_events` sebelum ACK `200 OK`. |

### 2.2 Endpoint Modul Operasional ERP (`app.japra.com`)
| Domain | Endpoint Kunci | Metode | Koneksi & Aturan Inti |
|---|---|:---:|---|
| **Profile & Security** | `/api/profile/security/password`, `/api/profile/security/pos-pin`, `/api/workspace/transfer-ownership` | `POST` | `pgsql_write`; rotasi PIN Manajer menaikkan `pin_verifiers_version` & `revoked_manager_ids`. |
| **Purchasing** | `/api/purchasing/orders`, `/orders/{id}/submit`, `/grn`, `/bills`, `/bills/{id}/verify-3way`, `/suppliers` | `GET`/`POST`/`PATCH` | Menegakkan anti-self-GRN (`SOD_SELF_APPROVAL`) & *Over-Received Guard* (`422`). |
| **Inventory** | `/api/inventory/products`, `/movements`, `/outbound/{id}/dispatch`, `/opnames`, `/opnames/{id}/lines`, `/transfers`, `/transfers/{id}/dispatch`, `/transfers/{id}/receive` | `GET`/`POST`/`PATCH` | `lockForUpdate()` pada stok; `counted_at` per baris opname; *Inter-Unit Requisition* & *Mirror Due To/Due From*. |
| **Sales & CRM** | `/api/sales/quotations`, `/orders`, `/invoices`, `/invoices/{id}/verify-ar`, `/credit-notes`, `/crm/leads`, `/crm/vouchers` | `GET`/`POST`/`PATCH` | Pemisahan `Sales` vs `Invoices` & `Verify AR`; cek *Available Stock* dan plafon kredit. |
| **Finance & Tax** | `/api/finance/opening-balances`, `/journals`, `/bank-reconciliations`, `/periods/{id}/lock`, `/periods/{id}/request-lock`, `/periods/{id}/request-reopen`, `/shortage-claims/{id}/cash-settlement`, `/shortage-claims/{id}/request-write-off`, `/tax/retroactive-amendments` | `GET`/`POST` | `Pre-Lock Guard` 0-override (`422`); jurnal *append-only* seimbang; pelunasan tunai & *write-off* klaim kasir; tab SPT Pembetulan (`AMENDMENT_FILED`). |
| **HR & Payroll** | `/api/hr/staff`, `/staff/{id}/reset-credentials`, `/attendance`, `/shifts`, `/leave`, `/payroll/batches`, `/batches/{id}/verify`, `/batches/{id}/disburse`, `/batches/{id}/retry-failed-payouts` | `GET`/`POST`/`PATCH` | *Auto-split* gaji pimpinan (`PAYROLL_SELF_ACTION_BLOCKED`); batas potong kasir $\le 50\%$ PP 36/2021; `AUDITOR_SIGN_OFF_REQUIRED` sebelum cair. |
| **POS & Add-ons** | `/api/pos/checkout-intents/qris`, `/pos/refunds`, `/manufacturing/work-orders`, `/projects`, `/projects/timesheets`, `/assets`, `/assets/{id}/dispose`, `/channels/orders` | `GET`/`POST`/`PATCH` | QRIS *append-only* (`checkout_snapshot`); refund lintas shift wajib online + TA; `PERIOD_LOCKED` lintas add-on. |

---

## 3. Observability, Alerting, & Verifikasi Pemulihan Bencana (DR)

### 3.1 Empat Pilar Observability Produksi
| Pilar | Stack Rekomendasi | Aturan Implementasi & Privasi |
|---|---|---|
| **Error Tracking** | **Sentry** (Next.js + Laravel) | Menerapkan *PII Scrubber* sebelum kirim (menyensor email, NPWP, NIK, token, nomor rekening, dan PIN). Memisahkan proyek `web-erp`, `web-pos`, dan `api-laravel`. |
| **Structured Logging** | JSON Logs → **Grafana Loki / CloudWatch** | Setiap log membawa `trace_id`, `tenant_id`, `branch_id`, `actor_role`, dan `rule_code` tanpa payload rahasia. |
| **Metrics & APM** | **OpenTelemetry + Prometheus + Grafana** | Memantau latensi `p50/p95/p99` API, durasi `POST /api/pos/sync`, kedalaman antrean Horizon (`pos-sync`, `webhooks`, `payouts`), *PostgreSQL replication lag*, dan utilisasi pool PgBouncer. |
| **Uptime Eksternal** | `status.japra.com` ([Tech 08 §5](./08-cicd-throttling-load-balancing.md)) | Memprobe `/api/health` dan `/api/health/services` tiap 60 detik dari node di luar infrastruktur utama. |

### 3.2 Ambang Batas Alerting Kritis (PagerDuty / Slack Ops)
1. **SEV-1 (Respons $\le 15\text{ menit}$, 24/7)**:
   * `GET /api/health` gagal 2× berturut-turut atau error rate 5xx $> 1\%$ selama 3 menit.
   * `POST /api/pos/sync` latensi ACK $p95 > 500\text{ ms}$ atau antrean `pos_sync_inbox` tertahan $> 2\text{ menit}$.
   * *Replication lag* `pgsql_read` $> 10\text{ detik}$ atau koneksi PgBouncer $> 85\%$ kapasitas.
   * Lonjakan kegagalan *dead-letter queue* pada `payment_webhook_events` (Xendit) atau `channel_webhook_events` ($> 5$ gagal dalam 5 menit).
2. **SEV-2 (Respons $\le 1\text{ jam}$)**:
   * Kegagalan job rekonsiliasi harian `finance:reconcile-xendit` (`02:00 WIB`) atau ditemukan `UNMATCHED_TENANT` pada webhook.
   * Kegagalan pembaruan token OAuth2 marketplace (`TOKEN_EXPIRED`).

### 3.3 Jadwal Verifikasi Backup & DR Drill (Validasi RPO $\le 5\text{ mnt}$ / RTO $\le 60\text{ mnt}$)
* **Uji Restore Otomatis Mingguan**: Pipeline CI/CD memulihkan snapshot terbaru + PostgreSQL WAL (PITR) ke lingkungan *ephemeral staging* dan menjalankan suite verifikasi integritas (`verify_journal_entry_balanced`, jumlah baris `activity_logs`, dan tes RLS).
* **Simulasi Failover Kuartalan (*Quarterly DR Drill*)**: Tim infrastruktur menguji promosi Read-Replica menjadi Primary dan pemulihan kluster `redis_persistent` dari berkas AOF dengan target terukur `RTO <= 60 menit` dan `RPO <= 5 menit`.

---

## 4. Cakupan Halaman Pendukung Publik (`japra.com`)

Untuk memenuhi kriteria nol tautan rusak (404) pada [PRD 11 §3.10 & §7](../prd-ui-ux/11-spesifikasi-halaman-publik-dan-company-profile.md):
* **`/privacy`, `/terms`, `/security`**: Halaman SSR statis berbasis MDX terversi di `web-erp/(public)` (memuat kebijakan UU PDP, SaaS SLA, dan ringkasan arsitektur Zero-Trust); perubahan teks hukum melewati *pull request* teraudit.
* **`/docs` & `/changelog`**: Portal dokumentasi produk dan catatan rilis publik berbasis MDX statis di dalam route group `(public)` (tanpa cookie sesi, *edge-cached* di Cloudflare).

