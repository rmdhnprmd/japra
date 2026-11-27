# §10 Skema Basis Data Inti (ERD & DDL PostgreSQL 16+) – JapraERP

> Bagian dari: [Tech Stack & Arsitektur Monorepo – JapraERP](./00-Tech%20Stack%20%26%20Arsitektur%20Monorepo%20%E2%80%93%20JapraERP.md)

Dokumen ini melengkapi [**Tech 04**](./04-backend-database-orm.md) dan [**Tech 09**](./09-integrasi-payment-gateway-xendit.md) dengan **Entity Relationship Diagram (ERD)** dan **DDL kanonik PostgreSQL 16+** untuk seluruh tabel inti ERP, akuntansi, persediaan, transaksi, dan audit. Seluruh skema mengikuti konvensi: `UUIDv7`, `NUMERIC(19, 4)`, `TIMESTAMPTZ`, `ON DELETE CASCADE`, penanda `is_sample_data`, serta `FORCE ROW LEVEL SECURITY` bagi tabel berlingkup tenant.

> [!IMPORTANT]
> **Prasyarat Gate 1**: Pembekuan skema migrasi final menunggu validasi akuntan eksternal dan penasihat hukum ([PRD 09 §13.1](../prd-ui-ux/09-prasyarat-gate-v1-dan-lampiran.md)).

---

## 1. Entity Relationship Diagram (ERD Inti Lintas Domain)

```mermaid
erDiagram
    TENANTS ||--o{ BUSINESS_UNITS : owns
    BUSINESS_UNITS ||--o{ BRANCHES : operates
    TENANTS ||--o{ USERS : employs
    BRANCHES ||--o{ USERS : assigns
    USERS ||--o{ ROLE_USER : holds
    ROLES ||--o{ ROLE_USER : grants
    ROLES ||--o{ ROLE_PERMISSION : bundles
    PERMISSIONS ||--o{ ROLE_PERMISSION : defines
    TENANTS ||--o{ APPROVAL_RULES : configures
    BRANCHES ||--o{ APPROVAL_ITEMS : queues

    BUSINESS_UNITS ||--o{ PRODUCTS : catalogs
    PRODUCTS ||--o{ PRODUCT_UOMS : converts
    BRANCHES ||--o{ BRANCH_PRODUCT_STOCKS : stocks
    PRODUCTS ||--o{ BRANCH_PRODUCT_STOCKS : tracks
    BRANCHES ||--o{ STOCK_MOVEMENTS : records
    BRANCHES ||--o{ STOCK_OPNAMES : audits
    BRANCHES ||--o{ BRANCH_TRANSFERS : ships

    BRANCHES ||--o{ PURCHASE_ORDERS : orders
    PURCHASE_ORDERS ||--o{ GOODS_RECEIVED_NOTES : receives
    PURCHASE_ORDERS ||--o{ SUPPLIER_BILLS : bills
    BRANCHES ||--o{ SALES_ORDERS : sells
    SALES_ORDERS ||--o{ SALES_INVOICES : invoices
    SALES_INVOICES ||--o{ CREDIT_NOTES : credits

    BRANCHES ||--o{ POS_SHIFTS : opens
    POS_SHIFTS ||--o{ POS_SHIFT_EVENTS : logs
    POS_SHIFTS ||--o{ POS_ORDERS : rings
    POS_ORDERS ||--o{ POS_ORDER_LINES : itemizes

    TENANTS ||--o{ CHART_OF_ACCOUNTS : structures
    BRANCHES ||--o{ ACCOUNTING_PERIODS : locks
    BRANCHES ||--o{ JOURNAL_ENTRIES : posts
    JOURNAL_ENTRIES ||--|{ JOURNAL_ENTRY_LINES : balances
    BRANCHES ||--o{ CASH_BANK_ACCOUNTS : holds
    TENANTS ||--o{ ACTIVITY_LOGS : audits
    TENANTS ||--o{ TAX_COMPLIANCE_VAULT : archives

    TENANTS ||--o{ SUPPLIERS : sources_from
    TENANTS ||--o{ CUSTOMERS : sells_to
    TENANTS ||--o{ EMPLOYEES : rosters
    SUPPLIERS ||--o{ PURCHASE_ORDERS : supplies
    CUSTOMERS ||--o{ SALES_ORDERS : orders
    BRANCH_TRANSFERS ||--|{ BRANCH_TRANSFER_LINES : details
    PURCHASE_ORDERS ||--|{ PURCHASE_ORDER_LINES : details
    GOODS_RECEIVED_NOTES ||--|{ GOODS_RECEIVED_NOTE_LINES : details
    SUPPLIER_BILLS ||--|{ SUPPLIER_BILL_LINES : details
    SALES_QUOTATIONS ||--|{ SALES_QUOTATION_LINES : details
    SALES_ORDERS ||--|{ SALES_ORDER_LINES : details
    SALES_INVOICES ||--|{ SALES_INVOICE_LINES : details
    CREDIT_NOTES ||--|{ CREDIT_NOTE_LINES : details
    POS_ORDERS ||--o{ POS_REFUNDS : refunds
    PAYROLL_BATCHES ||--|{ PAYROLL_BATCH_ITEMS : pays
    PLATFORM_USERS ||--o{ PLATFORM_AUDIT_LOGS : logs
```

---

## 2. DDL Tabel Global Platform, Organisasi, Pengguna, RBAC, & Kalender Kerja

```sql
-- 0. Tabel Global & Platform Internal (Non-RLS)
CREATE TABLE plans (
    id UUID PRIMARY KEY,
    code VARCHAR(30) NOT NULL UNIQUE CHECK (code IN ('TRIAL', 'BASIC', 'BUSINESS', 'ENTERPRISE', 'CUSTOM')),
    name VARCHAR(100) NOT NULL,
    monthly_price_per_branch NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    max_branches INT NULL,
    max_business_units INT NULL,
    max_pos_devices_per_branch INT NULL,
    included_modules JSONB NOT NULL DEFAULT '[]'::jsonb,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE platform_users (
    id UUID PRIMARY KEY,
    full_name VARCHAR(150) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    -- 5 peran kanonik PRD 15 (bootstrap awal dapat memetakan alias sebelum migrasi konsol platform)
    platform_role VARCHAR(40) NOT NULL
        CHECK (platform_role IN ('PLATFORM_ROOT_ADMIN', 'PLATFORM_OPS_BILLING', 'PLATFORM_COMPLIANCE', 'PLATFORM_SUPPORT', 'PLATFORM_CONTENT_EDITOR')),
    is_mfa_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    mfa_secret TEXT NULL,
    mfa_recovery_codes JSONB NULL,
    allowed_ips JSONB NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'DEACTIVATED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE platform_personal_access_tokens (
    id UUID PRIMARY KEY,
    platform_user_id UUID NOT NULL REFERENCES platform_users(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    token VARCHAR(64) NOT NULL UNIQUE,
    abilities JSONB NOT NULL DEFAULT '["*"]'::jsonb,
    last_used_at TIMESTAMPTZ NULL,
    expires_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE demo_requests (
    id UUID PRIMARY KEY,
    full_name VARCHAR(150) NOT NULL,
    work_email VARCHAR(255) NOT NULL,
    company_name VARCHAR(200) NOT NULL,
    phone_number VARCHAR(40) NULL,
    plan_interest VARCHAR(40) NULL,
    branch_count_range VARCHAR(40) NULL,
    notes TEXT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'NEW'
        CHECK (status IN ('NEW', 'CONTACTED', 'SCHEDULED_DEMO', 'CONVERTED', 'ARCHIVED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Manajemen Konten Publik Terstruktur Opsi B (dikelola app_platform_cms)
CREATE TABLE public_site_contents (
    id UUID PRIMARY KEY,
    section_key VARCHAR(64) NOT NULL,
    locale VARCHAR(10) NOT NULL DEFAULT 'en',
    version INT NOT NULL DEFAULT 1,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'PUBLISHED', 'ARCHIVED')),
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    published_at TIMESTAMPTZ NULL,
    updated_by UUID NULL REFERENCES platform_users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX uq_public_site_contents_published
    ON public_site_contents (section_key, locale)
    WHERE status = 'PUBLISHED';

-- Log Audit Platform Imutabel (Append-Only; trigger enforce_immutable_audit_tables)
CREATE TABLE platform_audit_logs (
    id UUID PRIMARY KEY,
    platform_actor_id UUID NULL REFERENCES platform_users(id) ON DELETE SET NULL,
    platform_role VARCHAR(50) NOT NULL,
    event_type VARCHAR(80) NOT NULL,
    target_tenant_id UUID NULL,
    target_type VARCHAR(64) NULL,
    target_id UUID NULL,
    ip_address INET NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 1. Direktori Tenant Global (Non-RLS; kolom terbatas dibaca app_auth_lookup)
CREATE TABLE tenants (
    id UUID PRIMARY KEY, -- UUIDv7
    legal_name VARCHAR(200) NOT NULL,
    display_name VARCHAR(200) NOT NULL,
    slug VARCHAR(80) NOT NULL UNIQUE,
    entity_type VARCHAR(20) NOT NULL CHECK (entity_type IN ('UMKM', 'CV', 'PT')),
    sod_profile VARCHAR(20) NOT NULL CHECK (sod_profile IN ('STRICT', 'LIGHT')),
    subscription_tier VARCHAR(20) NOT NULL DEFAULT 'TRIAL'
        CHECK (subscription_tier IN ('TRIAL', 'BASIC', 'BUSINESS', 'ENTERPRISE', 'CUSTOM')),
    selected_plan_intent VARCHAR(20) NOT NULL DEFAULT 'TRIAL'
        CHECK (selected_plan_intent IN ('TRIAL', 'BASIC', 'BUSINESS', 'ENTERPRISE', 'CUSTOM')),
    is_single_approver_mode BOOLEAN NOT NULL DEFAULT FALSE,
    has_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(30) NOT NULL DEFAULT 'TRIAL'
        CHECK (status IN ('TRIAL', 'ACTIVE', 'GRACE_PERIOD', 'SUSPENDED_READ_ONLY', 'HARD_SUSPENDED', 'ARCHIVED')),
    default_timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Jakarta',
    tax_id_vault_ref UUID NULL, -- Referensi ke tax_compliance_vault
    is_pkp BOOLEAN NOT NULL DEFAULT FALSE,
    auditor_email VARCHAR(255) NULL,
    auditor_email_status VARCHAR(20) NOT NULL DEFAULT 'UNREGISTERED'
        CHECK (auditor_email_status IN ('UNREGISTERED', 'PENDING_VERIFICATION', 'VERIFIED', 'ROTATION_PENDING')),
    auditor_verification_code_hash VARCHAR(255) NULL,
    auditor_verification_expires_at TIMESTAMPTZ NULL,
    auditor_email_verified_at TIMESTAMPTZ NULL,
    auditor_pending_email VARCHAR(255) NULL,
    auditor_rotation_effective_at TIMESTAMPTZ NULL,
    auditor_rotation_cancel_token_hash VARCHAR(255) NULL,
    single_owner_override_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    pin_cooling_ends_at TIMESTAMPTZ NULL,
    onboarding_step SMALLINT NOT NULL DEFAULT 1,
    onboarding_completed_at TIMESTAMPTZ NULL,
    trial_ends_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2. Unit Bisnis & Cabang
CREATE TABLE business_units (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name VARCHAR(150) NOT NULL,
    unit_type VARCHAR(20) NOT NULL CHECK (unit_type IN ('RETAIL', 'SERVICES', 'MANUFACTURING', 'AGENCY')),
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ARCHIVED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE branches (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    business_unit_id UUID NOT NULL REFERENCES business_units(id) ON DELETE CASCADE,
    code VARCHAR(32) NOT NULL,
    name VARCHAR(150) NOT NULL,
    address TEXT NULL,
    phone_number VARCHAR(40) NULL,
    timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Jakarta',
    tax_scheme VARCHAR(20) NOT NULL DEFAULT 'PPN' CHECK (tax_scheme IN ('NONE', 'PPN', 'PB1')),
    service_charge_rate NUMERIC(6, 4) NOT NULL DEFAULT 0.0000,
    is_tax_inclusive BOOLEAN NOT NULL DEFAULT FALSE,
    active_modules JSONB NOT NULL DEFAULT '[]'::jsonb,
    active_roles JSONB NOT NULL DEFAULT '[]'::jsonb,
    offline_sales_limit_hours SMALLINT NOT NULL DEFAULT 72 CHECK (offline_sales_limit_hours BETWEEN 1 AND 72),
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'ARCHIVED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_branches_tenant_code UNIQUE (tenant_id, code)
);

-- 3. Pengguna & Token Sesi (FORCE RLS + uq_users_email_active / staff_id / username pada Tech 04)
CREATE TABLE users (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NULL REFERENCES branches(id) ON DELETE SET NULL, -- Opsional (NULL untuk TA); bersih via tenant_id ON DELETE CASCADE
    full_name VARCHAR(150) NOT NULL,
    email VARCHAR(255) NULL, -- Unik global via uq_users_email_active; NULL untuk staf lapangan non-email / pasca UU PDP
    phone_number VARCHAR(40) NULL,
    username VARCHAR(80) NULL,
    staff_id VARCHAR(60) NULL,
    pseudonym_id CHAR(64) NULL, -- HMAC-SHA256(secret_tenant, PII) pasca UU PDP redaction
    password_hash VARCHAR(255) NOT NULL,
    online_pin_hash VARCHAR(255) NULL, -- Khusus Tenant Admin (6 digit)
    online_pin_failed_attempts SMALLINT NOT NULL DEFAULT 0,
    online_pin_locked_until TIMESTAMPTZ NULL,
    pos_pin_hash VARCHAR(255) NULL, -- Khusus Manajer Cabang & Kasir (PBKDF2 >= 600k)
    pin_verifiers_version INT NOT NULL DEFAULT 1,
    is_mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    mfa_secret TEXT NULL,
    mfa_recovery_codes JSONB NULL,
    force_change_credentials BOOLEAN NOT NULL DEFAULT FALSE,
    has_export_permission BOOLEAN NOT NULL DEFAULT FALSE,
    acting_as_bm_branch_id UUID NULL REFERENCES branches(id) ON DELETE SET NULL, -- Khusus TA Profil Ringan (maks. 1 cabang)
    context_version INT NOT NULL DEFAULT 1,
    email_verified_at TIMESTAMPTZ NULL,
    last_active_at TIMESTAMPTZ NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('INVITED', 'ACTIVE', 'DEACTIVATED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Token API Sanctum untuk perangkat POS & akses API (last_used_at di-debounce ke pgsql_write)
CREATE TABLE personal_access_tokens (
    id BIGSERIAL PRIMARY KEY,
    tokenable_type VARCHAR(255) NOT NULL,
    tokenable_id UUID NOT NULL,
    name TEXT NOT NULL,
    token VARCHAR(64) NOT NULL UNIQUE,
    abilities TEXT NULL,
    last_used_at TIMESTAMPTZ NULL,
    expires_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NULL,
    updated_at TIMESTAMPTZ NULL
);

-- 3a. Master Pihak Eksternal & Karyawan (Direferensikan oleh UU PDP app_compliance_worker)
CREATE TABLE suppliers (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    code VARCHAR(60) NOT NULL,
    name VARCHAR(200) NOT NULL,
    contact_email VARCHAR(255) NULL,
    phone_number VARCHAR(40) NULL,
    tax_id_npwp VARCHAR(40) NULL,
    payment_terms_days SMALLINT NOT NULL DEFAULT 30,
    bank_code VARCHAR(30) NULL,
    bank_account_number VARCHAR(60) NULL,
    bank_account_holder VARCHAR(150) NULL,
    pending_bank_payload JSONB NULL,
    bank_change_status VARCHAR(30) NOT NULL DEFAULT 'NONE',
    pseudonym_id CHAR(64) NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_suppliers_tenant_code UNIQUE (tenant_id, code)
);

CREATE TABLE customers (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    code VARCHAR(60) NOT NULL,
    name VARCHAR(200) NOT NULL,
    contact_email VARCHAR(255) NULL,
    phone_number VARCHAR(40) NULL,
    credit_limit NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    pseudonym_id CHAR(64) NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_customers_tenant_code UNIQUE (tenant_id, code)
);

CREATE TABLE employees (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NULL REFERENCES branches(id) ON DELETE SET NULL,
    user_id UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    employee_code VARCHAR(60) NOT NULL,
    full_name VARCHAR(150) NOT NULL,
    contact_email VARCHAR(255) NULL,
    bank_code VARCHAR(30) NULL,
    bank_account_number VARCHAR(50) NULL,
    monthly_base_salary NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    is_executive BOOLEAN NOT NULL DEFAULT FALSE,
    pseudonym_id CHAR(64) NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_employees_tenant_code UNIQUE (tenant_id, employee_code)
);

-- 4. RBAC, Penanda Tugas SoD, Deputy, & Antrean Persetujuan
CREATE TABLE roles (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    code VARCHAR(60) NOT NULL, -- 'TENANT_ADMIN', 'BRANCH_MANAGER', dll. atau custom
    name VARCHAR(100) NOT NULL,
    is_built_in BOOLEAN NOT NULL DEFAULT FALSE,
    base_built_in_code VARCHAR(60) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_roles_tenant_code UNIQUE (tenant_id, code)
);

CREATE TABLE permissions (
    id UUID PRIMARY KEY,
    code VARCHAR(100) NOT NULL UNIQUE,
    module VARCHAR(50) NOT NULL,
    task_marker VARCHAR(20) NOT NULL
        CHECK (task_marker IN ('Create', 'Receive', 'Verify', 'Approve', 'Pay', 'Reconcile', 'View', 'Configure', 'Export'))
);

CREATE TABLE role_permission (
    role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE role_user (
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, role_id)
);

CREATE TABLE deputy_assignments (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    delegator_admin_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    deputy_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    starts_at TIMESTAMPTZ NOT NULL,
    ends_at TIMESTAMPTZ NOT NULL,
    grant_payroll_final BOOLEAN NOT NULL DEFAULT FALSE,
    grant_bank_settlement BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('SCHEDULED', 'ACTIVE', 'REVOKED', 'EXPIRED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE approval_rules (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    transaction_type VARCHAR(50) NOT NULL,
    manager_limit NUMERIC(19, 4) NOT NULL DEFAULT 10000000.0000,
    hard_cap NUMERIC(19, 4) NOT NULL DEFAULT 50000000.0000, -- Formula baku: 5 * manager_limit
    branch_sla_business_days SMALLINT NOT NULL DEFAULT 1,
    ta_sla_business_days SMALLINT NOT NULL DEFAULT 1,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_approval_rules_tenant_tx UNIQUE (tenant_id, transaction_type)
);

CREATE TABLE approval_items (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    subject_type VARCHAR(50) NOT NULL,
    subject_id UUID NOT NULL,
    subject_reference VARCHAR(120) NULL,
    subject_summary TEXT NULL,
    maker_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    tier_level SMALLINT NOT NULL DEFAULT 1 CHECK (tier_level IN (1, 2)), -- 1=BM, 2=TA
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'REQUEST_CHANGES', 'ESCALATED', 'CANCELLED')),
    rule_code VARCHAR(60) NULL,
    has_anomaly_flag BOOLEAN NOT NULL DEFAULT FALSE,
    requires_single_owner_override BOOLEAN NOT NULL DEFAULT FALSE,
    is_payroll_final BOOLEAN NOT NULL DEFAULT FALSE,
    payroll_sub_batch VARCHAR(30) NULL
        CHECK (payroll_sub_batch IS NULL OR payroll_sub_batch IN ('REGULAR', 'EXECUTIVE', 'OWNER')),
    is_period_reopen BOOLEAN NOT NULL DEFAULT FALSE,
    resubmit_count SMALLINT NOT NULL DEFAULT 0,
    version INT NOT NULL DEFAULT 1, -- Optimistic locking (409 APPROVAL_STATE_CONFLICT)
    first_submitted_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    sla_due_at TIMESTAMPTZ NOT NULL,
    sla_paused_at TIMESTAMPTZ NULL,
    decided_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    decided_at TIMESTAMPTZ NULL,
    decision_notes TEXT NULL,
    timeline JSONB NOT NULL DEFAULT '[]'::jsonb,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 5. Kalender Kerja & Hari Libur (Acuan SLA Hari Kerja)
CREATE TABLE system_holidays (
    id UUID PRIMARY KEY,
    holiday_date DATE NOT NULL UNIQUE,
    name VARCHAR(150) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE work_calendars (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    working_days SMALLINT[] NOT NULL DEFAULT '{1,2,3,4,5}', -- 1=Senin .. 7=Minggu
    workday_start TIME NOT NULL DEFAULT '08:00:00',
    workday_end TIME NOT NULL DEFAULT '17:00:00',
    CONSTRAINT uq_work_calendars_tenant UNIQUE (tenant_id)
);

CREATE TABLE tenant_holidays (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    holiday_date DATE NOT NULL,
    name VARCHAR(150) NOT NULL,
    CONSTRAINT uq_tenant_holidays_date UNIQUE (tenant_id, holiday_date)
);
```

---

## 3. DDL Tabel Persediaan, Multi-UoM, Opname, & Transfer

```sql
CREATE TABLE products (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    business_unit_id UUID NOT NULL REFERENCES business_units(id) ON DELETE CASCADE,
    sku VARCHAR(80) NOT NULL,
    barcode VARCHAR(100) NULL,
    name VARCHAR(200) NOT NULL,
    base_uom VARCHAR(30) NOT NULL DEFAULT 'Pcs',
    default_sell_price NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    tax_rate NUMERIC(6, 4) NOT NULL DEFAULT 0.1100,
    is_stock_tracked BOOLEAN NOT NULL DEFAULT TRUE,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_products_tenant_sku UNIQUE (tenant_id, sku)
);

CREATE TABLE product_uoms (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    uom_name VARCHAR(30) NOT NULL, -- mis. 'Karton', 'Sak'
    conversion_to_base NUMERIC(19, 4) NOT NULL CHECK (conversion_to_base > 0), -- mis. 12.0000
    barcode VARCHAR(100) NULL,
    sell_price_override NUMERIC(19, 4) NULL,
    CONSTRAINT uq_product_uoms UNIQUE (tenant_id, product_id, uom_name)
);

CREATE TABLE branch_product_stocks (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    on_hand_qty NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    committed_qty NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    in_transit_qty NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    avg_unit_cost NUMERIC(19, 4) NOT NULL DEFAULT 0.0000, -- PSAK 202 Moving Average per Cabang
    branch_sell_price_override NUMERIC(19, 4) NULL,
    min_reorder_level NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    rack_location VARCHAR(60) NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_branch_product_stocks UNIQUE (tenant_id, branch_id, product_id)
);

-- Tabel Imutabel (Append-Only; trigger enforce_immutable_audit_tables)
CREATE TABLE stock_movements (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    movement_type VARCHAR(40) NOT NULL
        CHECK (movement_type IN ('GRN', 'SALES_DO', 'POS_SALE', 'POS_VOID', 'POS_REFUND', 'OPNAME_ADJ', 'TRANSFER_OUT', 'TRANSFER_IN', 'MFG_ISSUE', 'MFG_FG', 'OPENING_BALANCE')),
    reference_type VARCHAR(50) NOT NULL,
    reference_id UUID NOT NULL,
    qty NUMERIC(19, 4) NOT NULL, -- Dalam base_uom (+ masuk, - keluar)
    unit_cost NUMERIC(19, 4) NOT NULL,
    balance_after NUMERIC(19, 4) NOT NULL,
    occurred_at TIMESTAMPTZ NOT NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE stock_opnames (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    opname_number VARCHAR(60) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'IN_PROGRESS'
        CHECK (status IN ('IN_PROGRESS', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'CANCELLED')),
    started_at TIMESTAMPTZ NOT NULL,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    approved_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_stock_opnames_number UNIQUE (tenant_id, opname_number)
);

CREATE TABLE stock_opname_lines (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    stock_opname_id UUID NOT NULL REFERENCES stock_opnames(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    counted_at_snapshot_qty NUMERIC(19, 4) NOT NULL,
    counted_qty NUMERIC(19, 4) NOT NULL,
    adjustment_variance NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    counted_at TIMESTAMPTZ NOT NULL -- Anti-double-deduction benchmark
);

CREATE TABLE branch_transfers (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    transfer_number VARCHAR(60) NOT NULL,
    transfer_scope VARCHAR(30) NOT NULL DEFAULT 'INTERNAL_UNIT'
        CHECK (transfer_scope IN ('INTERNAL_UNIT', 'INTER_UNIT_REQUISITION', 'EMERGENCY_RELOCATION')),
    origin_branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    destination_branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    status VARCHAR(30) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'PENDING_APPROVAL', 'IN_TRANSIT', 'RECEIVED', 'SHORTAGE_ESCALATED', 'OVER_RECEIVED', 'RESOLVED', 'CANCELLED')),
    dispatched_at TIMESTAMPTZ NULL,
    received_at TIMESTAMPTZ NULL,
    bap_attachment_key VARCHAR(255) NULL,
    notes TEXT NULL,
    shortage_resolution VARCHAR(40) NULL,
    over_receive_resolution VARCHAR(40) NULL,
    resolution_notes TEXT NULL,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    dispatched_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    received_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    resolved_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    resolved_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_branch_transfers_number UNIQUE (tenant_id, transfer_number)
);

CREATE TABLE branch_transfer_lines (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_transfer_id UUID NOT NULL REFERENCES branch_transfers(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    requested_qty NUMERIC(19, 4) NOT NULL CHECK (requested_qty > 0),
    dispatched_qty NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (dispatched_qty >= 0),
    received_qty NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (received_qty >= 0),
    unit_cost_snapshot NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    notes TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
```

---

## 4. DDL Tabel Transaksi Purchasing, Sales, POS Imutabel, & Payroll Lines

```sql
-- Purchasing: PO, GRN, & Supplier Bills (+ Line Tables)
CREATE TABLE purchase_orders (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
    po_number VARCHAR(60) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'PARTIALLY_RECEIVED', 'FULLY_RECEIVED', 'CLOSED', 'CANCELLED')),
    total_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    expected_delivery_date DATE NULL,
    notes TEXT NULL,
    idempotency_key UUID NULL,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    approved_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    submitted_at TIMESTAMPTZ NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_po_tenant_number UNIQUE (tenant_id, po_number),
    CONSTRAINT uq_po_idempotency UNIQUE (tenant_id, idempotency_key)
);

CREATE TABLE purchase_order_lines (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    purchase_order_id UUID NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    uom_name VARCHAR(30) NOT NULL DEFAULT 'Pcs',
    conversion_to_base NUMERIC(19, 4) NOT NULL DEFAULT 1.0000 CHECK (conversion_to_base > 0),
    ordered_qty NUMERIC(19, 4) NOT NULL CHECK (ordered_qty > 0),
    received_qty NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (received_qty >= 0),
    unit_price NUMERIC(19, 4) NOT NULL CHECK (unit_price >= 0),
    tax_rate NUMERIC(6, 4) NOT NULL DEFAULT 0.1100,
    line_total NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    notes TEXT NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE goods_received_notes (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    purchase_order_id UUID NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
    grn_number VARCHAR(60) NOT NULL,
    vendor_delivery_no VARCHAR(100) NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'POSTED',
    notes TEXT NULL,
    received_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    received_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT uq_grn_tenant_number UNIQUE (tenant_id, grn_number)
);

CREATE TABLE goods_received_note_lines (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    goods_received_note_id UUID NOT NULL REFERENCES goods_received_notes(id) ON DELETE CASCADE,
    purchase_order_line_id UUID NOT NULL REFERENCES purchase_order_lines(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    uom_name VARCHAR(30) NOT NULL DEFAULT 'Pcs',
    conversion_to_base NUMERIC(19, 4) NOT NULL DEFAULT 1.0000 CHECK (conversion_to_base > 0),
    received_qty NUMERIC(19, 4) NOT NULL CHECK (received_qty >= 0),
    damaged_qty NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (damaged_qty >= 0),
    unit_cost NUMERIC(19, 4) NOT NULL CHECK (unit_cost >= 0),
    line_total NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    notes TEXT NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE supplier_bills (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    purchase_order_id UUID NULL REFERENCES purchase_orders(id) ON DELETE SET NULL,
    supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
    bill_number VARCHAR(60) NOT NULL,
    vendor_invoice_no VARCHAR(100) NULL,
    tax_invoice_no VARCHAR(100) NULL,
    attachment_key VARCHAR(255) NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'PENDING_VERIFICATION', 'VERIFIED', 'APPROVED', 'PARTIALLY_PAID', 'PAID', 'CANCELLED')),
    total_amount NUMERIC(19, 4) NOT NULL,
    paid_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    due_date DATE NOT NULL,
    notes TEXT NULL,
    idempotency_key UUID NULL,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    verified_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    approved_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    submitted_at TIMESTAMPTZ NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_bills_tenant_number UNIQUE (tenant_id, bill_number),
    CONSTRAINT uq_bills_idempotency UNIQUE (tenant_id, idempotency_key)
);

CREATE TABLE supplier_bill_lines (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    supplier_bill_id UUID NOT NULL REFERENCES supplier_bills(id) ON DELETE CASCADE,
    purchase_order_line_id UUID NULL REFERENCES purchase_order_lines(id) ON DELETE SET NULL,
    product_id UUID NULL REFERENCES products(id) ON DELETE SET NULL,
    description VARCHAR(255) NOT NULL,
    qty NUMERIC(19, 4) NOT NULL CHECK (qty > 0),
    unit_price NUMERIC(19, 4) NOT NULL CHECK (unit_price >= 0),
    tax_rate NUMERIC(6, 4) NOT NULL DEFAULT 0.1100,
    line_total NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Sales B2B: Quotations, Orders, Invoices, & Credit Notes (+ Line Tables)
CREATE TABLE sales_quotations (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    quotation_number VARCHAR(60) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'EXPIRED')),
    valid_until DATE NOT NULL,
    total_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_quotations_number UNIQUE (tenant_id, quotation_number)
);

CREATE TABLE sales_quotation_lines (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    sales_quotation_id UUID NOT NULL REFERENCES sales_quotations(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    uom_name VARCHAR(30) NOT NULL DEFAULT 'Pcs',
    conversion_to_base NUMERIC(19, 4) NOT NULL DEFAULT 1.0000 CHECK (conversion_to_base > 0),
    qty NUMERIC(19, 4) NOT NULL CHECK (qty > 0),
    unit_price NUMERIC(19, 4) NOT NULL CHECK (unit_price >= 0),
    discount_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    tax_rate NUMERIC(6, 4) NOT NULL DEFAULT 0.1100,
    line_total NUMERIC(19, 4) NOT NULL DEFAULT 0.0000
);

CREATE TABLE sales_orders (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    so_number VARCHAR(60) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'CONFIRMED', 'PARTIALLY_DELIVERED', 'INVOICED', 'PARTIALLY_PAID', 'PAID', 'CANCELLED')),
    total_amount NUMERIC(19, 4) NOT NULL,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    approved_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_so_tenant_number UNIQUE (tenant_id, so_number)
);

CREATE TABLE sales_order_lines (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    sales_order_id UUID NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    uom_name VARCHAR(30) NOT NULL DEFAULT 'Pcs',
    conversion_to_base NUMERIC(19, 4) NOT NULL DEFAULT 1.0000 CHECK (conversion_to_base > 0),
    ordered_qty NUMERIC(19, 4) NOT NULL CHECK (ordered_qty > 0),
    delivered_qty NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (delivered_qty >= 0),
    unit_price NUMERIC(19, 4) NOT NULL CHECK (unit_price >= 0),
    discount_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    tax_rate NUMERIC(6, 4) NOT NULL DEFAULT 0.1100,
    line_total NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE sales_invoices (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    sales_order_id UUID NULL REFERENCES sales_orders(id) ON DELETE SET NULL,
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    invoice_number VARCHAR(60) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'ISSUED' CHECK (status IN ('DRAFT', 'ISSUED', 'PARTIALLY_PAID', 'PAID', 'VOIDED')),
    total_amount NUMERIC(19, 4) NOT NULL,
    paid_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    due_date DATE NOT NULL,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    ar_verified_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_invoices_tenant_number UNIQUE (tenant_id, invoice_number)
);

CREATE TABLE sales_invoice_lines (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    sales_invoice_id UUID NOT NULL REFERENCES sales_invoices(id) ON DELETE CASCADE,
    sales_order_line_id UUID NULL REFERENCES sales_order_lines(id) ON DELETE SET NULL,
    product_id UUID NULL REFERENCES products(id) ON DELETE SET NULL,
    description VARCHAR(255) NOT NULL,
    qty NUMERIC(19, 4) NOT NULL CHECK (qty > 0),
    unit_price NUMERIC(19, 4) NOT NULL CHECK (unit_price >= 0),
    tax_rate NUMERIC(6, 4) NOT NULL DEFAULT 0.1100,
    line_total NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE credit_notes (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    sales_invoice_id UUID NOT NULL REFERENCES sales_invoices(id) ON DELETE CASCADE,
    cn_number VARCHAR(60) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'POSTED', 'REJECTED')),
    total_amount NUMERIC(19, 4) NOT NULL,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    approved_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_cn_tenant_number UNIQUE (tenant_id, cn_number)
);

CREATE TABLE credit_note_lines (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    credit_note_id UUID NOT NULL REFERENCES credit_notes(id) ON DELETE CASCADE,
    product_id UUID NULL REFERENCES products(id) ON DELETE SET NULL,
    return_condition VARCHAR(30) NOT NULL DEFAULT 'AVAILABLE' CHECK (return_condition IN ('AVAILABLE', 'DAMAGED_QUARANTINE', 'PRICE_ADJUSTMENT')),
    qty NUMERIC(19, 4) NOT NULL CHECK (qty > 0),
    unit_price NUMERIC(19, 4) NOT NULL CHECK (unit_price >= 0),
    tax_rate NUMERIC(6, 4) NOT NULL DEFAULT 0.1100,
    line_total NUMERIC(19, 4) NOT NULL DEFAULT 0.0000
);

-- POS Shifts, Events, Orders (Append-Only), & Cross-Shift Refunds
CREATE TABLE pos_shifts (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    device_id UUID NOT NULL REFERENCES pos_devices(id) ON DELETE CASCADE,
    cashier_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    client_generated_uuid UUID NOT NULL,
    is_cover_shift BOOLEAN NOT NULL DEFAULT FALSE,
    opening_cash_float NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    expected_closing_cash NUMERIC(19, 4) NULL,
    actual_closing_cash NUMERIC(19, 4) NULL,
    closing_cash_variance NUMERIC(19, 4) NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'OPEN'
        CHECK (status IN ('OPEN', 'CLOSED', 'FORCE_CLOSED', 'EXCEPTION_RAISED')),
    opened_at TIMESTAMPTZ NOT NULL,
    closed_at TIMESTAMPTZ NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT uq_pos_shifts_client_uuid UNIQUE (tenant_id, client_generated_uuid)
);

CREATE TABLE pos_shift_events (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    pos_shift_id UUID NOT NULL REFERENCES pos_shifts(id) ON DELETE CASCADE,
    event_type VARCHAR(40) NOT NULL CHECK (event_type IN ('OPENED', 'CASH_IN', 'CASH_OUT', 'SHIFT_CLOSED_OFFLINE', 'CLOSED', 'FORCE_CLOSED')),
    amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    actor_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    notes TEXT NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE pos_orders (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    pos_shift_id UUID NOT NULL REFERENCES pos_shifts(id) ON DELETE CASCADE,
    device_id UUID NOT NULL REFERENCES pos_devices(id) ON DELETE CASCADE,
    client_generated_uuid UUID NOT NULL,
    aborted_qris_intent_id UUID NULL, -- Tautan audit kasus fallback tunai pasca QRIS offline
    receipt_number VARCHAR(100) NOT NULL,
    payment_method VARCHAR(30) NOT NULL CHECK (payment_method IN ('CASH', 'QRIS', 'CARD', 'EWALLET')),
    subtotal_amount NUMERIC(19, 4) NOT NULL,
    discount_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    tax_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    service_charge_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    total_amount NUMERIC(19, 4) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PAID' CHECK (status IN ('PAID', 'COMMITTED')), -- Mutlak append-only
    transaction_timestamp TIMESTAMPTZ NOT NULL,
    posting_date DATE NOT NULL,
    snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_pos_orders_client_uuid UNIQUE (tenant_id, client_generated_uuid),
    CONSTRAINT uq_pos_orders_receipt UNIQUE (tenant_id, receipt_number)
);

CREATE TABLE pos_order_lines (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    pos_order_id UUID NOT NULL REFERENCES pos_orders(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    uom_name VARCHAR(30) NOT NULL,
    qty NUMERIC(19, 4) NOT NULL,
    base_qty NUMERIC(19, 4) NOT NULL,
    unit_price_snapshot NUMERIC(19, 4) NOT NULL,
    tax_rate_snapshot NUMERIC(6, 4) NOT NULL,
    cogs_unit_cost NUMERIC(19, 4) NOT NULL,
    line_total NUMERIC(19, 4) NOT NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE pos_refunds (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    pos_order_id UUID NOT NULL REFERENCES pos_orders(id) ON DELETE CASCADE,
    refund_number VARCHAR(60) NOT NULL, -- Format: RFD-{BranchCode}-{Seq}
    stock_condition VARCHAR(30) NOT NULL CHECK (stock_condition IN ('AVAILABLE_STOCK', 'DAMAGED_QUARANTINE')),
    refund_method VARCHAR(30) NOT NULL CHECK (refund_method IN ('CASH', 'XENDIT_REFUND', 'BANK_TRANSFER')),
    refund_amount NUMERIC(19, 4) NOT NULL CHECK (refund_amount > 0),
    tax_reversal_amount NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING_APPROVAL' CHECK (status IN ('PENDING_APPROVAL', 'APPROVED', 'PROCESSED', 'REJECTED')),
    reason TEXT NOT NULL,
    requested_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    approved_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    reversal_journal_entry_id UUID NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_pos_refunds_number UNIQUE (tenant_id, refund_number)
);

-- Rincian Baris Slip Gaji Karyawan per Batch (Pasangan payroll_batches di Tech 04 §5F)
CREATE TABLE payroll_batch_items (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    payroll_batch_id UUID NOT NULL REFERENCES payroll_batches(id) ON DELETE CASCADE,
    employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
    gross_salary NUMERIC(19, 4) NOT NULL,
    pph21_employee NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    pph21_gross_up_allowance NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    bpjs_kes_employee NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    bpjs_jht_employee NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    bpjs_jp_employee NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    bpjs_employer_total NUMERIC(19, 4) NOT NULL DEFAULT 0.0000, -- Beban perusahaan (Kes 4%, JKK, JKM, JHT 3.7%, JP 2%)
    shortage_claim_deduction NUMERIC(19, 4) NOT NULL DEFAULT 0.0000, -- Dibatasi <= 50% gross_salary (PP 36/2021)
    net_take_home_pay NUMERIC(19, 4) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_payroll_batch_employee UNIQUE (tenant_id, payroll_batch_id, employee_id),
    CONSTRAINT chk_pp36_deduction_cap CHECK (shortage_claim_deduction <= gross_salary * 0.5000)
);
```

---

## 5. DDL Tabel Akuntansi, Buku Besar Imutabel, Audit, & Tax Vault

```sql
CREATE TABLE chart_of_accounts (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NULL REFERENCES branches(id) ON DELETE CASCADE, -- NULL untuk akun induk tenant; diisi untuk sub-akun cabang
    code VARCHAR(30) NOT NULL,
    name VARCHAR(150) NOT NULL,
    account_type VARCHAR(20) NOT NULL CHECK (account_type IN ('ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'COGS', 'EXPENSE')),
    is_interbranch_clearing BOOLEAN NOT NULL DEFAULT FALSE, -- Dieliminasi otomatis pada laporan konsolidasi
    is_system_account BOOLEAN NOT NULL DEFAULT FALSE,
    -- Unik per tenant agar laporan konsolidasi bebas tabrakan kode; sub-akun cabang memakai kode pembeda (mis. 1101-BR01)
    CONSTRAINT uq_coa_tenant_code UNIQUE (tenant_id, code)
);

CREATE TABLE accounting_periods (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    period_year_month CHAR(7) NOT NULL, -- 'YYYY-MM'
    status VARCHAR(40) NOT NULL DEFAULT 'OPEN'
        CHECK (status IN ('OPEN', 'LOCKED', 'REOPENED_48H', 'PENDING_COMPLIANCE_CLEARANCE', 'REOPEN_REJECTED_BY_COMPLIANCE')),
    reopen_count SMALLINT NOT NULL DEFAULT 0,
    reopen_window_ends_at TIMESTAMPTZ NULL,
    locked_by UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    locked_at TIMESTAMPTZ NULL,
    CONSTRAINT uq_periods_branch_ym UNIQUE (tenant_id, branch_id, period_year_month)
);

CREATE TABLE cash_bank_accounts (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    coa_id UUID NOT NULL REFERENCES chart_of_accounts(id) ON DELETE CASCADE,
    name VARCHAR(120) NOT NULL,
    account_type VARCHAR(20) NOT NULL CHECK (account_type IN ('CASH', 'BANK', 'XENDIT_CLEARING')),
    balance NUMERIC(19, 4) NOT NULL DEFAULT 0.0000,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Buku Besar Imutabel (Append-Only; trigger enforce_immutable_audit_tables + balance check)
CREATE TABLE journal_entries (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    journal_number VARCHAR(60) NOT NULL,
    source_type VARCHAR(50) NOT NULL, -- 'POS_ORDER', 'AP_PAYMENT', 'PAYROLL', 'TRANSFER', 'OPENING_BALANCE', 'MANUAL', 'REVERSAL'
    source_id UUID NULL,
    posting_date DATE NOT NULL,
    transaction_date TIMESTAMPTZ NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'POSTED' CHECK (status IN ('POSTED')),
    description TEXT NOT NULL,
    idempotency_key UUID NULL,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_journal_tenant_number UNIQUE (tenant_id, journal_number),
    CONSTRAINT uq_journal_idempotency UNIQUE (tenant_id, idempotency_key)
);

CREATE TABLE journal_entry_lines (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    journal_entry_id UUID NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
    coa_id UUID NOT NULL REFERENCES chart_of_accounts(id) ON DELETE CASCADE,
    debit NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (debit >= 0),
    credit NUMERIC(19, 4) NOT NULL DEFAULT 0.0000 CHECK (credit >= 0),
    memo TEXT NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    CONSTRAINT chk_jel_one_side_positive CHECK ((debit > 0 AND credit = 0) OR (credit > 0 AND debit = 0))
);

-- Audit Log Imutabel (INSERT oleh app_runtime & app_audit_writer; UPDATE JSONB terbatas oleh app_compliance_worker)
CREATE TABLE activity_logs (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NULL REFERENCES branches(id) ON DELETE SET NULL,
    actor_id UUID NULL,
    event_type VARCHAR(80) NOT NULL,
    rule_code VARCHAR(60) NULL,
    target_type VARCHAR(64) NULL,
    target_id UUID NULL,
    audit_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    ip_address INET NULL,
    is_sample_data BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Isolasi NIK/NPWP Retensi Pajak 10 Tahun (UU KUP vs UU PDP)
CREATE TABLE tax_compliance_vault (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    entity_type VARCHAR(30) NOT NULL CHECK (entity_type IN ('TENANT', 'CUSTOMER', 'SUPPLIER', 'EMPLOYEE')),
    entity_id UUID NOT NULL,
    pseudonym_id CHAR(64) NOT NULL,
    encrypted_tax_payload BYTEA NOT NULL, -- Envelope encrypted AES-256-GCM + Cloud KMS KEK
    kms_key_id VARCHAR(120) NOT NULL,
    retention_until DATE NOT NULL, -- Minimal +10 tahun (UU KUP)
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
```

---

## 6. Keseimbangan Buku Besar (*Deferred Balance Trigger*) & Penegakan RLS

Seluruh tabel berkolom `tenant_id` di atas wajib mengaktifkan `ENABLE ROW LEVEL SECURITY`, `FORCE ROW LEVEL SECURITY`, dan `tenant_isolation_policy` sesuai template [**Tech 04 §2**](./04-backend-database-orm.md). Selain itu, PostgreSQL menegakkan keseimbangan debit–kredit di akhir transaksi (`CONSTRAINT TRIGGER ... DEFERRABLE INITIALLY DEFERRED`):

```sql
CREATE OR REPLACE FUNCTION verify_journal_entry_balanced()
RETURNS TRIGGER AS $$
DECLARE
    v_diff NUMERIC(19, 4);
BEGIN
    SELECT COALESCE(SUM(debit), 0) - COALESCE(SUM(credit), 0)
      INTO v_diff
      FROM journal_entry_lines
     WHERE journal_entry_id = NEW.journal_entry_id;

    IF v_diff <> 0 THEN
        RAISE EXCEPTION 'Unbalanced journal entry %: debit-credit diff = %', NEW.journal_entry_id, v_diff;
    END IF;
    RETURN NULL;
END;
$$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER trg_verify_journal_balanced
    AFTER INSERT ON journal_entry_lines
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION verify_journal_entry_balanced();
```

