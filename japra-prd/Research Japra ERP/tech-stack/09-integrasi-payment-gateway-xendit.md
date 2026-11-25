# §9 Arsitektur Integrasi Payment Gateway (Xendit) – JapraERP

> Bagian dari: [Tech Stack & Arsitektur Monorepo – JapraERP](./00-Tech%20Stack%20%26%20Arsitektur%20Monorepo%20%E2%80%93%20JapraERP.md)

> [!IMPORTANT]
> **Kepatuhan Regulasi & Standar Keuangan**:
> 1. **Bank Indonesia**: Pemrosesan transaksi QRIS wajib mematuhi standar **QRIS Dinamis MPM (Merchant Presented Mode)** dengan batas masa berlaku (*time-to-live*) dan pencocokan nominal otomatis.
> 2. **PCI-DSS SAQ-A**: Server aplikasi tidak pernah menyimpan, memproses, atau mentransmisikan data mentah kartu kredit (*PAN/CVV*). Seluruh pemrosesan kartu kredit didelegasikan penuh ke antarmuka terenkripsi Xendit melalui *Tokenization* dan *3D-Secure*.
> 3. **Standar Akuntansi (PSAK 201 & PSAK 109 / Gate 1)**: Potongan biaya transaksi (*MDR*) dan biaya transfer (*disbursement fee*) wajib dibukukan otomatis ke akun beban perantara (*Payment Gateway & Bank Administrative Expense*) secara *real-time* saat pengakuan jurnal *settlement*.

---

## 1. Ruang Lingkup & Tri-Fungsi Layanan Pembayaran

Xendit bertindak sebagai penyedia resmi pemrosesan pembayaran dan transfer dana keluar (*disbursement*) untuk tiga ranah utama di JapraERP:

```mermaid
flowchart TD
    subgraph PlatformDomain["1. Platform Domain (SaaS JapraERP)"]
        TA["Tenant Admin"] -->|Tagihan Langganan Bulanan/Tahunan| XenditSub["Xendit Subscriptions & Invoicing"]
        XenditSub -->|Settlement Dana SaaS| JapraBank["Rekening Resmi Platform JapraERP"]
    end

    subgraph TenantDomain["2. Tenant Customer Domain (POS & B2B Invoicing)"]
        Customer["Pelanggan POS & Klien B2B"] -->|Scan QRIS / VA / Kartu| XenPlatform["Xendit xenPlatform (Sub-Account Tenant)"]
        XenPlatform -->|Split Settlement Bersih| TenantBalance["Rekening Kas/Bank Cabang Tenant"]
        XenPlatform -->|Potong Biaya MDR & SaaS Fee| JapraFee["Platform Escrow / Revenue"]
    end

    subgraph DisbursementDomain["3. Payout & Payroll Domain (Beban Operasional)"]
        PayrollUser["Akuntan & Tenant Admin"] -->|Eksekusi Payroll & Bayar Supplier| XenPayouts["Xendit XenPayouts (Batch Disbursement)"]
        XenPayouts -->|Transfer Otomatis| EmployeeBank["Rekening Bank Karyawan & Vendor"]
    end
```

| Ranah | Produk Xendit | Target Aktor | Deskripsi Fungsional |
|---|---|---|---|
| **Platform Billing** | Invoicing & Recurring API | Tenant Admin | Penagihan langganan otomatis per cabang aktif dan add-on kuota, dilengkapi pengingat email/WhatsApp dan debit otomatis. |
| **Kasir POS & Penjualan** | xenPlatform + Dynamic QRIS + VA API | Pembeli Toko & Pelanggan B2B | Penerbitan QRIS dinamis langsung di tablet kasir, pembuatan tautan bayar (*Payment Link*) pada faktur PDF, dan pemisahan dana per tenant (*Sub-Account*). |
| **Penggajian & Tagihan AP** | XenPayouts (Batch Disbursement) | Karyawan & Pemasok | Transfer dana massal ke 140+ bank dan dompet digital di Indonesia dengan otorisasi bertingkat SoD. |

---

## 2. Arsitektur Multi-Tenant: xenPlatform (Managed Sub-Accounts)

Sistem memisahkan arus kas antar-tenant dan melindungi dana operasional pelanggan:

1. **Penyediaan Akun Terkelola (*Sub-Account Provisioning*)**:
   * Saat tenant menyelesaikan verifikasi legalitas (KYC) pada Konsol Admin Tenant, sistem membuat sub-account via API Xendit (`POST /v2/accounts`).
   * ID Sub-Account (`xendit_sub_account_id`) disimpan pada tabel `tenant_payment_configs` dan dilindungi oleh *Row Level Security (RLS)*.
2. **Perutean Permintaan (*Request Routing*)**:
   * Seluruh pemanggilan API transaksi tenant wajib menyertakan header penanda:
     ```http
     for-user-id: {tenant.xendit_sub_account_id}
     ```
   * Header ini mengalokasikan penerimaan dana transaksi langsung ke saldo rekening sub-account tenant terkait, terpisah dari rekening penampung platform.
3. **Pembagian Biaya (*Fee Split*)**:
   Sistem menyuntikkan parameter `fee_rule_id` untuk memotong biaya platform (*SaaS fee*) atau membebankan biaya MDR (misal: 0,7% QRIS) secara transparan ke pembeli atau pemotong saldo akhir.

---

## 3. Integrasi Modul Kasir POS & Penjualan B2B

### 3.1. Kasir POS: QRIS Dinamis & Penyiaran Real-Time

```mermaid
sequenceDiagram
    autonumber
    participant Cashier as Tablet Kasir POS
    participant API as Laravel Octane Backend
    participant Xen as Xendit QR API
    participant Rev as Laravel Reverb (WebSocket)

    Cashier->>API: POST /api/pos/checkout-intents/qris
    API->>Xen: POST /qr_codes (amount, external_id, for-user-id)
    Xen-->>API: qr_string (TTL 180 Detik)
    API-->>Cashier: Intent PENDING & Data QRIS Dinamis
    Cashier->>Cashier: Render SVG QR Code (Customer Display)
    Xen->>API: Webhook Pembayaran Sukses (SETTLED)
    API->>API: Insert Immutable pos_orders (PAID) / Deteksi Konflik
    API->>Rev: Broadcast PosPaymentReceivedEvent
    Rev-->>Cashier: Event Pembayaran Diterima
    Cashier->>Cashier: Tampilkan PAID, Buka Laci & Cetak Struk
```

* **Penerbitan QRIS Dinamis (*Append-Only Safe*)**: Backend menulis *checkout intent* berstatus `PENDING` ke `payment_transactions` (`reference_type = 'POS_CHECKOUT_INTENT'`, `reference_id = client_generated_uuid` UUIDv7 intent, serta menyimpan `checkout_snapshot JSONB` berisi *line items*, pajak, kasir, dan `shift_id`) dan meminta string QRIS standar EMVCo bertenggat (*TTL*) **180 detik (3 menit)** tanpa menyisipkan baris ke `pos_orders`.
* **Finalisasi Imutabel & Konfirmasi Real-Time**: Saat webhook sukses tiba dari Xendit, backend memperbarui `payment_transactions` menjadi `SETTLED`, menjalankan *single immutable `INSERT`* ke `pos_orders` (`status = 'PAID'`), `pos_order_lines`, `stock_movements`, dan `journal_entries` berdasarkan `checkout_snapshot`, lalu menyiarkan `PosPaymentReceivedEvent` ke kanal kanonik `private-tenant.{tenantId}.pos-device.{deviceId}` via **Laravel Reverb**.
* **Penanganan Konflik Dua Arah (`QRIS_LATE_SETTLEMENT_CONFLICT`)**:
  1. **Kasus A (Order Tunai Tersinkron Lebih Dulu, Webhook `SETTLED` Menyusul)**: Jika `pos_orders` sudah terbentuk melalui fallback tunai offline, worker webhook tidak memutasi `pos_orders`, melainkan mencatat `QRIS_LATE_SETTLEMENT_CONFLICT` di `pos_order_anomaly_audits` (`PENDING_AUDIT`) dan membukukan jurnal suspens (`Debit: Kliring Xendit + Beban MDR`, `Credit: Kewajiban Kelebihan Bayar Pembeli`).
  2. **Kasus B (Webhook `SETTLED` Tiba Saat Tablet Offline, Fallback Tunai Tersinkron Belakangan)**: Saat kasir mengeksekusi `QRIS_OFFLINE_ABORT_FALLBACK` secara offline, payload order tunai membawa `aborted_qris_intent_id` (UUID *intent* QRIS asal) beserta `client_generated_uuid` baru. Saat worker `pos_sync_inbox` memproses order tunai tersebut dan mendeteksi `payment_transactions` atas `aborted_qris_intent_id` sudah berstatus `SETTLED` (dan sudah membuat `pos_orders` QRIS), worker **tidak meng-INSERT `pos_orders` maupun memotong stok kedua kalinya** (*zero double revenue / zero double stock deduction*), melainkan membukukan kas fisik laci ke suspens (`Debit: Kas Laci POS`, `Credit: Kewajiban Kelebihan Bayar Pembeli`), menandai item sinkronisasi `RESOLVED`, dan menyisipkan `QRIS_LATE_SETTLEMENT_CONFLICT` ke `pos_order_anomaly_audits` (`PENDING_AUDIT`) untuk penyelesaian `RESOLVED_REFUNDED` atau `RESOLVED_CASH_REVERSED`.

> [!CAUTION]
> **Ketahanan Mode Offline & Konflik QRIS Putus Jaringan**:
> Sesuai [PRD Modul 04](../prd-ui-ux/04-alur-pos-dan-offline-mode.md), **seluruh pembayaran digital (QRIS, Kartu, Dompet Digital) dinonaktifkan mutlak saat offline**. Jika koneksi terputus saat QRIS berstatus `PAYMENT_PENDING`, kasir masuk modal **`QRIS_NETWORK_UNVERIFIED`** (`Cek Status Ulang` atau `Batalkan QRIS & Ganti Tunai`). Setiap aksi pembatalan ke Tunai **wajib menggunakan Step-Up PIN Manajer Cabang (`0` pengecualian ambang)**, melampirkan `aborted_qris_intent_id` pada payload tunai lokal, dan mencatat `QRIS_OFFLINE_ABORT_FALLBACK`. Baik saat webhook `SETTLED` menyusul (Kasus A) maupun tiba lebih dulu sebelum tablet online (Kasus B), `pos_orders` tetap **immutable**, tanpa penggandaan pendapatan atau stok, dan wajib diselesaikan di `pos_order_anomaly_audits` (`PENDING_AUDIT`).

### 3.2. Penjualan B2B & Faktur Tagihan (Payment Links)
* Sistem membuat faktur Xendit otomatis (`POST /v2/invoices`) saat Sales Order disahkan.
* Tautan dan kode QR faktur disematkan ke dalam berkas PDF faktur penjualan (`Spatie Laravel PDF`).
* Webhook pelunasan memicu penutupan piutang usaha (AR) otomatis di buku besar dan mengirimkan tanda terima digital ke pelanggan.

---

## 4. Pencairan Penggajian & Pembayaran Tagihan Pemasok (Payouts)

1. **Penegakan Matriks SoD Kriptografis & Tantangan Auditor**:
   * Staf HR atau Akuntan memfinalisasi draf batch penggajian atau tagihan AP di `payroll_batches`.
   * Untuk sub-batch *Owner Payroll* Solo-Admin Profil Ketat (`requires_auditor_oversight = true`), status harus mencapai **`APPROVED_FOR_DISBURSEMENT`** melalui verifikasi tantangan kriptografis 256-bit Auditor Email sebelum eksekusi transfer (`secondary_oversight_token` terisi). Deputy Approver dilarang mutlak menyetujui maupun mencairkan sub-batch *Executive & Owner Payroll*.
   * Sistem menolak eksekusi API XenPayouts jika batch belum berstatus sah (`AUDITOR_SIGN_OFF_REQUIRED` bila `AWAITING_AUDITOR_SIGN_OFF`).
2. **Pencairan Massal (*Batch Disbursement*) & Kegagalan Parsial Asinkron**:
   * Sistem memicu transfer via XenPayouts (`POST /payouts`) dengan kunci idempotensi unik (`Idempotency-Key` UUIDv7 per baris) serta mencatat `payout_batches.payroll_batch_id` dan `payout_batches.secondary_oversight_token`.
   * Sistem menjalankan validasi rekening penerima (*Bank Account Validation*) sebelum transfer untuk mencegah salah sasaran.
   * Jika webhook XenPayouts melaporkan penolakan rekening bank tujuan (misal nomor rekening tidak aktif), sistem menandai baris `payout_batch_items` terkait sebagai `FAILED` beserta `failure_code`, memindahkan status `payroll_batches` ke `PARTIALLY_FAILED_DISBURSEMENT`, membukukan **jurnal pembalik (*append-only reversal journal*)** ke pos `Hutang Gaji Tertunda`, dan membuka aksi **`Retry Failed Payout Items`** khusus penerima gagal dengan kunci idempotensi baru (tanpa mengirim ulang baris yang sudah sukses).
3. **Pencatatan Audit Permanen**:
   Setiap transaksi keluar dicatat pada tabel `payout_batch_items` dan `activity_logs` lengkap dengan referensi transfer eksternal `xendit_disbursement_id`.

---

## 5. Keamanan Webhook & Mesin Penerima Tahan Gangguan

Webhook Xendit diproses melalui pola *Durable Inbox Before ACK* untuk mencegah kegagalan sistem dan serangan pengulangan (*replay attacks*):

```mermaid
sequenceDiagram
    autonumber
    participant Xendit as Server Webhook Xendit
    participant API as Controller Laravel Octane
    participant PG as PostgreSQL (payment_webhook_events)
    participant Hor as Worker Antrean Horizon
    participant GL as Buku Besar Akuntansi

    Xendit->>API: POST /api/webhooks/xendit (x-callback-token / Signature)
    API->>API: Verifikasi hash_equals(x-callback-token) / HMAC-SHA256 SEBELUM DB
    alt Token Tidak Sah
        API-->>Xendit: 401 Unauthorized (Tanpa Write Inbox)
    else Token Sah
        API->>PG: INSERT INTO payment_webhook_events (event_id, payload, 'RECEIVED')
        alt ID Duplikat (Event Sudah Ada)
            PG-->>API: UNIQUE Violation
            API-->>Xendit: 200 OK (Idempotent ACK)
        else Berhasil Tersimpan
            API->>Hor: Dispatch ProcessXenditWebhookJob
            API-->>Xendit: 200 OK (Fast ACK <= 500ms)
            Hor->>PG: SELECT resolve_xendit_webhook_tenant(business_id, ext_id, tx_id)
            Hor->>PG: BEGIN; SET LOCAL app.current_tenant_id = '<resolved>'; lockForUpdate()
            Hor->>GL: Perbarui Status / Catat Suspens QRIS Conflict, Buat Jurnal, Siarkan Reverb
            Hor->>PG: UPDATE payment_webhook_events SET status = 'PROCESSED'
            Hor->>PG: COMMIT
        end
    end
```

### Spesifikasi Keamanan Webhook

1. **Validasi Tanda Tangan Pra-Penulisan**: Backend memverifikasi `hash_equals` pada header `x-callback-token` (atau HMAC-SHA256 `x-callback-signature`) menggunakan kunci KMS **sebelum** menulis baris apa pun ke `payment_webhook_events`; token palsu ditolak seketika dengan `401 Unauthorized`.
2. **Resolusi Tenant Pra-RLS (`resolve_xendit_webhook_tenant`)**: `ProcessXenditWebhookJob` memanggil fungsi `SECURITY DEFINER` PostgreSQL `resolve_xendit_webhook_tenant(p_xendit_business_id, p_external_id, p_provider_tx_id)` ([Tech 04 §2](./04-backend-database-orm.md)) sebelum `SET LOCAL app.current_tenant_id` agar kueri ber-RLS di `payment_transactions` dan `tenant_payment_configs` dapat dijalankan. Jika mengembalikan `NULL`, webhook ditandai `UNMATCHED_TENANT` untuk inspeksi Platform Ops.
3. **Konfirmasi Cepat (*Fast ACK $\le 500\text{ ms}$*)**: Controller tidak memproses jurnal finansial di dalam siklus HTTP; payload terautentikasi ditulis ke `payment_webhook_events` sebelum mengembalikan `200 OK`.
4. **Jaminan Idempotensi Tunggal**: Konstrain unik basis data `uq_payment_webhook_events_event` mencegah pemrosesan ganda jika Xendit mengirim ulang webhook yang sama.

---

## 6. Desain Kode Backend (Adapter Pattern)

Implementasi mengikuti prinsip *Clean Architecture* agar sistem fleksibel terhadap penyedia gerbang pembayaran alternatif:

```
backend/app/
├── Contracts/Payment/
│   ├── PaymentGatewayInterface.php
│   └── PayoutGatewayInterface.php
├── Services/Payment/
│   ├── Xendit/
│   │   ├── XenditClientFactory.php
│   │   ├── XenditPaymentService.php
│   │   ├── XenditPayoutService.php
│   │   └── XenditWebhookHandler.php
│   └── Mock/
│       └── FakePaymentService.php
├── Jobs/Payment/
│   ├── ProcessXenditWebhookJob.php
│   └── ExecuteBatchPayoutJob.php
└── Enums/
    ├── PaymentMethodType.php
    └── PaymentStatus.php
```

### Kontrak Antarmuka Layanan (`PaymentGatewayInterface`)

```php
namespace App\Contracts\Payment;

use App\DTO\Payment\CreateInvoiceDTO;
use App\DTO\Payment\CreateQrisDTO;
use App\DTO\Payment\PaymentResultDTO;

interface PaymentGatewayInterface
{
    /** Buat tagihan payment link (B2B dan langganan SaaS). */
    public function createInvoice(CreateInvoiceDTO $dto, ?string $subAccountId = null): PaymentResultDTO;

    /** Terbitkan QRIS Dinamis respons cepat untuk kasir POS. */
    public function createDynamicQris(CreateQrisDTO $dto, ?string $subAccountId = null): PaymentResultDTO;

    /** Periksa status transaksi terkini ke server gateway (re-query). */
    public function getPaymentStatus(string $externalId, ?string $subAccountId = null): PaymentResultDTO;

    /** Batalkan transaksi atau kedaluwarsa invoice sebelum batas TTL. */
    public function expirePayment(string $paymentId, ?string $subAccountId = null): bool;
}
```

---

## 7. Skema Basis Data PostgreSQL (UUIDv7 & RLS)

```sql
-- 1. Konfigurasi Akun Sub-Account Tenant
CREATE TABLE tenant_payment_configs (
    id UUID PRIMARY KEY, -- UUIDv7 dihasilkan Laravel (Str::uuid7())
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    xendit_sub_account_id VARCHAR(100) NULL,
    xendit_account_status VARCHAR(50) NOT NULL DEFAULT 'PENDING',
    is_qris_enabled BOOLEAN NOT NULL DEFAULT true,
    is_va_enabled BOOLEAN NOT NULL DEFAULT true,
    is_card_enabled BOOLEAN NOT NULL DEFAULT false,
    split_fee_rule_id VARCHAR(100) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_tenant_payment_configs_tenant UNIQUE (tenant_id)
);
ALTER TABLE tenant_payment_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenant_payment_configs FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_payment_configs_isolation ON tenant_payment_configs
    AS PERMISSIVE FOR ALL
    TO app_runtime, app_compliance_worker, app_migrator
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::UUID)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::UUID);
CREATE UNIQUE INDEX uq_tenant_payment_configs_sub_account
    ON tenant_payment_configs (xendit_sub_account_id)
    WHERE xendit_sub_account_id IS NOT NULL;

-- 2. Transaksi Finansial Pembayaran (Terproteksi Audit Status)
CREATE TABLE payment_transactions (
    id UUID PRIMARY KEY, -- UUIDv7
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NULL REFERENCES branches(id) ON DELETE SET NULL,
    reference_type VARCHAR(50) NOT NULL, -- 'POS_CHECKOUT_INTENT', 'POS_ORDER', 'SALES_INVOICE', 'SAAS_SUBSCRIPTION'
    reference_id UUID NOT NULL, -- Pada 'POS_CHECKOUT_INTENT' bernilai client_generated_uuid intent
    client_generated_uuid UUID NULL, -- Business idempotency key
    xendit_id VARCHAR(100) NOT NULL,
    xendit_external_id VARCHAR(100) NOT NULL, -- Format wajib unik global ber-UUIDv7 (mis. 'jpr-qris-<uuidv7>')
    payment_method VARCHAR(50) NOT NULL, -- 'QRIS', 'VA_BCA', 'VA_MANDIRI', 'EWALLET'
    gross_amount NUMERIC(19, 4) NOT NULL,
    fee_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000, -- Beban MDR
    net_amount NUMERIC(19, 4) NOT NULL,
    status VARCHAR(30) NOT NULL, -- 'PENDING', 'SETTLED', 'EXPIRED', 'FAILED'
    paid_at TIMESTAMPTZ NULL,
    checkout_snapshot JSONB NULL, -- Snapshot imutabel keranjang, line items, pajak, shift_id, & cashier_id untuk POS_CHECKOUT_INTENT
    raw_response JSONB NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_payment_transactions_external UNIQUE (xendit_external_id),
    CONSTRAINT uq_payment_transactions_xendit_id UNIQUE (xendit_id)
);
ALTER TABLE payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE payment_transactions FORCE ROW LEVEL SECURITY;
CREATE POLICY payment_transactions_isolation ON payment_transactions
    AS PERMISSIVE FOR ALL
    TO app_runtime, app_compliance_worker, app_migrator
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::UUID)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::UUID);
CREATE INDEX idx_payment_transactions_tenant_ref ON payment_transactions (tenant_id, reference_type, reference_id);

-- 3. Kotak Masuk Webhook Terjamin (Tingkat Sistem Global — Non-RLS)
CREATE TABLE payment_webhook_events (
    id UUID PRIMARY KEY, -- UUIDv7
    provider VARCHAR(30) NOT NULL DEFAULT 'XENDIT',
    event_id VARCHAR(150) NOT NULL,
    event_type VARCHAR(100) NOT NULL,
    resolved_tenant_id UUID NULL, -- Diisi worker via resolve_xendit_webhook_tenant()
    payload JSONB NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'RECEIVED', -- 'RECEIVED', 'PROCESSED', 'FAILED', 'IGNORED', 'UNMATCHED_TENANT'
    failure_reason TEXT NULL,
    processed_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_payment_webhook_events_event UNIQUE (provider, event_id)
);
CREATE INDEX idx_payment_webhook_events_status ON payment_webhook_events (status, created_at);
GRANT SELECT, INSERT, UPDATE ON payment_webhook_events TO app_runtime;

-- 4. Batch Pencairan Dana & Penggajian Massal (XenPayouts)
CREATE TABLE payout_batches (
    id UUID PRIMARY KEY, -- UUIDv7
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NULL REFERENCES branches(id) ON DELETE CASCADE,
    payroll_batch_id UUID NULL REFERENCES payroll_batches(id) ON DELETE CASCADE,
    batch_reference VARCHAR(100) NOT NULL, -- Format wajib unik global ber-UUIDv7
    source_type VARCHAR(50) NOT NULL, -- 'PAYROLL', 'VENDOR_AP'
    total_recipients INT NOT NULL,
    total_amount NUMERIC(19, 4) NOT NULL,
    total_fee NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING_APPROVAL',
    authorized_by_user_id UUID NOT NULL,
    secondary_oversight_token VARCHAR(255) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_payout_batches_reference UNIQUE (batch_reference)
);
ALTER TABLE payout_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE payout_batches FORCE ROW LEVEL SECURITY;
CREATE POLICY payout_batches_isolation ON payout_batches
    AS PERMISSIVE FOR ALL
    TO app_runtime, app_compliance_worker, app_migrator
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::UUID)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::UUID);
CREATE INDEX idx_payout_batches_tenant_ref ON payout_batches (tenant_id, batch_reference);

CREATE TABLE payout_batch_items (
    id UUID PRIMARY KEY, -- UUIDv7
    payout_batch_id UUID NOT NULL REFERENCES payout_batches(id) ON DELETE CASCADE,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    recipient_reference_id UUID NOT NULL,
    bank_code VARCHAR(30) NOT NULL,
    account_number VARCHAR(50) NOT NULL,
    account_holder_name VARCHAR(150) NOT NULL,
    amount NUMERIC(19, 4) NOT NULL,
    xendit_disbursement_id VARCHAR(100) NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'QUEUED',
    failure_code VARCHAR(100) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE payout_batch_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE payout_batch_items FORCE ROW LEVEL SECURITY;
CREATE POLICY payout_batch_items_isolation ON payout_batch_items
    AS PERMISSIVE FOR ALL
    TO app_runtime, app_compliance_worker, app_migrator
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::UUID)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::UUID);
CREATE INDEX idx_payout_batch_items_disbursement_id
    ON payout_batch_items (xendit_disbursement_id)
    WHERE xendit_disbursement_id IS NOT NULL;
```

---

## 8. Pemetaan Status & Rekonsiliasi Akuntansi

### 8.1. Matriks Pemetaan Status Transaksi

| Status Xendit | Status Internal | Aksi Sistem | Jurnal Buku Besar |
|---|---|---|---|
| `PENDING` | `PAYMENT_PENDING` | Tampilkan QRIS / petunjuk transfer ke pembeli. | Tidak ada jurnal (komitmen transaksi). |
| `COMPLETED` / `PAID` / `SETTLED` | `PAYMENT_SETTLED` | • Perbarui `payment_transactions` menjadi `SETTLED`.<br>• Pada `POS_CHECKOUT_INTENT`, jalankan *single immutable `INSERT`* ke `pos_orders` (`PAID`), rincian struk, dan stok (atau catat `QRIS_LATE_SETTLEMENT_CONFLICT` jika order tunai sudah tercatat).<br>• Pada `SALES_INVOICE`, perbarui status tagihan B2B menjadi `PAID`.<br>• Siarkan event Reverb, buka laci kasir, dan cetak struk fisik. | **Debit**: Kas / Kliring Xendit (Nilai Netto)<br>**Debit**: Beban Administrasi Bank & MDR (Fee)<br>**Kredit**: Pendapatan Penjualan / Piutang Usaha |
| `SETTLED` (setelah QRIS dibatalkan ke Tunai) | `QRIS_LATE_SETTLEMENT_CONFLICT` | • Biarkan `pos_orders` immutable.<br>• Sisipkan `pos_order_anomaly_audits` (`PENDING_AUDIT`).<br>• Selesaikan via `RESOLVED_REFUNDED` atau `RESOLVED_CASH_REVERSED`. | **Debit**: Kliring Xendit (Netto) & Beban MDR<br>**Kredit**: Kewajiban Kelebihan Bayar Pembeli (Suspens; **tanpa** menggandakan Pendapatan) |
| `EXPIRED` | `PAYMENT_EXPIRED` | Batalkan sesi QRIS kasir dan sediakan opsi metode bayar alternatif. | Tidak ada jurnal. |
| `FAILED` | `PAYMENT_FAILED` | Tampilkan kode galat spesifik kepada kasir atau pengguna. | Tidak ada jurnal. |

### 8.2. Rekonsiliasi Otomatis Harian (*Daily Settlement Cron*)

Setiap pukul **`02:00 WIB`**, tugas berkala `finance:reconcile-xendit` berjalan secara otomatis:
1. Mengunduh berkas laporan rekonsiliasi resmi dari API Laporan Xendit.
2. Memverifikasi keselarasan `net_amount` dan akumulasi `fee_amount` terhadap seluruh baris `payment_transactions` yang tercatat di basis data internal.
3. Mendeteksi selisih atau anomali rekonsiliasi. Jika ditemukan perbedaan nominal $\ge \text{Rp 1}$, sistem memasukkan transaksi ke dalam antrean *Reconciliation Discrepancy Queue* pada Konsol Akuntan ([18-spesifikasi-halaman-akuntan.md](../prd-ui-ux/18-spesifikasi-halaman-akuntan.md)) untuk investigasi manual.
