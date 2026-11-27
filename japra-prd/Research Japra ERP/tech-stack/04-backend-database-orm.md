# §4 Arsitektur Backend, Basis Data & ORM – JapraERP

> Bagian dari: [Tech Stack & Arsitektur Monorepo – JapraERP](./00-Tech%20Stack%20%26%20Arsitektur%20Monorepo%20%E2%80%93%20JapraERP.md)

## 1. Single Source of Truth

Next.js mengakses database PostgreSQL hanya melalui **Laravel API** $\rightarrow$ **Laravel Eloquent ORM** (dan *Query Builder* untuk laporan agregasi berat). Arsitektur ini menjamin evaluasi aturan SoD, kebijakan Row-Level Security, dan pencatatan jejak audit selalu aktif pada setiap transaksi.

> [!IMPORTANT]
> **Ketergantungan Prasyarat Gate 1 (PRD Bab 13.1)**:  
> Tim teknis belum boleh membekukan skema basis data (*schema freeze*) sebelum akuntan eksternal dan konsultan hukum menyetujui: kesesuaian pembukuan PSAK 202, rekening perantara transfer antar-cabang (*Inter-branch Due To / Due From*), penanganan *over-received*, faktur pajak transaksi POS offline lintas masa buku, penomoran struk, klausul jurnal variansi persediaan saat saldo negatif, serta skema pseudonimisasi data pribadi (UU PDP vs retensi UU KUP 10 tahun).

---

## 2. Isolasi Multi-Tenant Lapis Ganda

Sistem mengadopsi arsitektur basis data tunggal dengan kolom diskriminator `tenant_id` (+ `branch_id` pada tabel cabang operasional):

| Lapis Isolasi | Komponen | Mekanisme Penegakan |
|---|---|---|
| **Lapis 1 – Aplikasi** | `Eloquent Global Scope` | Trait `BelongsToTenant` dan `BelongsToBranch` menyuntikkan klausa `WHERE tenant_id = ?` secara otomatis pada setiap kueri Eloquent. |
| **Lapis 2 – Database Engine** | `PostgreSQL Row-Level Security (RLS)` | Kebijakan RLS memfilter baris via `tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid`. RLS menjamin data tenant lain mustahil terbaca sekalipun terjadi kelalaian *raw query*. |
| **Lapis 2b – Database Enforcement** | `FORCE ROW LEVEL SECURITY` | Perintah `ALTER TABLE ... FORCE ROW LEVEL SECURITY` memaksa evaluasi RLS pada seluruh pengguna, termasuk pemilik tabel. Runtime aplikasi menggunakan peran non-owner (`app_runtime`), sementara eksekusi migrasi DDL dipisah ke `app_migrator`. |

### Klasifikasi Tabel & Pemisahan Peran PostgreSQL

Sistem membagi tabel menjadi dua kategori guna mencegah kebuntuan antara autentikasi pra-login dengan penegakan RLS:

1. **Tabel Global & Fungsi Pencarian Kredensial Pra-RLS (`app_auth_lookup` & `SECURITY DEFINER`)**:
   * Tabel global non-tenant (`plans`, `system_holidays`, `demo_requests`, `public_site_contents`, `platform_audit_logs`) dapat dibaca sebelum `app.current_tenant_id` disetel; tabel `tenants` (kolom non-rahasia `id, slug, status`) juga dapat dicari saat login Tab 2.
   * **Keunikan Email Global (`1 Email = 1 Tenant`) & Kredensial Staf Non-Email (`users`)**: Tabel `users` mengaktifkan `FORCE ROW LEVEL SECURITY` dan menegakkan indeks unik global bagi akun ber-email (anonimasi UU PDP menyetel `email = NULL` untuk mengizinkan pendaftaran ulang) serta indeks unik per tenant bagi `staff_id` dan `username`:
     ```sql
     CREATE UNIQUE INDEX uq_users_email_active
         ON users (LOWER(email))
         WHERE email IS NOT NULL;

     CREATE UNIQUE INDEX uq_users_tenant_staff_id
         ON users (tenant_id, LOWER(staff_id))
         WHERE staff_id IS NOT NULL;

     CREATE UNIQUE INDEX uq_users_tenant_username
         ON users (tenant_id, LOWER(username))
         WHERE username IS NOT NULL;
     ```
   * Pencarian login **Tab 1 (`Work Email + Password`)** dan **Tab 2 (`tenant_slug + username / staff_id + Password / PIN`)** berjalan via peran sempit **`app_auth_lookup`** (`NOBYPASSRLS`) yang dilengkapi kebijakan RLS baca khusus pada `users` (karena `FORCE ROW LEVEL SECURITY` bersifat *default-deny* dan `tenants` adalah tabel direktori global non-RLS):
     ```sql
     CREATE ROLE app_auth_lookup WITH LOGIN NOBYPASSRLS PASSWORD 'auth_pool_secret';
     GRANT CONNECT ON DATABASE japra_erp TO app_auth_lookup;
     GRANT USAGE ON SCHEMA public TO app_auth_lookup;
     GRANT SELECT (id, slug, status) ON tenants TO app_auth_lookup;
     GRANT SELECT (
         id, tenant_id, branch_id, email, username, staff_id,
         password_hash, pos_pin_hash, context_version, status, is_mfa_enabled
     ) ON users TO app_auth_lookup;

     -- Wajib eksplisit agar app_auth_lookup dapat menemukan baris pra-login di bawah FORCE ROW LEVEL SECURITY
     CREATE POLICY users_auth_lookup_select ON users
         AS PERMISSIVE FOR SELECT
         TO app_auth_lookup
         USING (true);
     ```
     Setelah autentikasi valid dan `tenant_id` ditemukan, request pindah ke peran `app_runtime` di bawah proteksi penuh RLS.
   * **Fungsi `SECURITY DEFINER` Pra-RLS (Dimiliki `japra_owner WITH NOLOGIN BYPASSRLS`)**: Untuk worker Xendit dan konfirmasi satu klik Auditor Email yang tiba tanpa sesi login, sistem menyediakan dua fungsi terisolasi bertipe `SECURITY DEFINER` dengan `SET search_path = pg_catalog, public` dan hak `EXECUTE` terbatas pada `app_runtime`. Fungsi `resolve_xendit_webhook_tenant` memprioritaskan pencocokan `p_xendit_business_id` (`for-user-id`) serta memvalidasi format UUID secara terindeks sebelum membandingkan ke tabel transaksi ber-`xendit_external_id` unik global:
     ```sql
     CREATE ROLE japra_owner WITH NOLOGIN BYPASSRLS;

     CREATE FUNCTION resolve_xendit_webhook_tenant(
         p_xendit_business_id TEXT,
         p_external_id TEXT,
         p_provider_tx_id TEXT
     ) RETURNS UUID
     LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
     DECLARE
         v_sub_account_tenant_id UUID;
         v_tx_tenant_id UUID;
         v_external_uuid UUID;
     BEGIN
         -- 1. Prioritaskan resolusi via Xendit Sub-Account (for-user-id) bila tersedia
         IF p_xendit_business_id IS NOT NULL THEN
             SELECT tenant_id INTO v_sub_account_tenant_id
               FROM tenant_payment_configs
              WHERE xendit_sub_account_id = p_xendit_business_id
              LIMIT 1;
         END IF;

         -- 2. Cari transaksi pada payment_transactions (xendit_external_id & xendit_id unik global)
         IF p_external_id IS NOT NULL OR p_provider_tx_id IS NOT NULL THEN
             SELECT tenant_id INTO v_tx_tenant_id
               FROM payment_transactions
              WHERE (p_external_id IS NOT NULL AND xendit_external_id = p_external_id)
                 OR (p_provider_tx_id IS NOT NULL AND xendit_id = p_provider_tx_id)
              LIMIT 1;
         END IF;

         -- 3. Cari pada payout_batch_items (cast UUID terindeks, tanpa full table scan id::text)
         IF v_tx_tenant_id IS NULL AND (p_provider_tx_id IS NOT NULL OR p_external_id IS NOT NULL) THEN
             IF p_external_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
                 v_external_uuid := p_external_id::uuid;
             END IF;
             SELECT tenant_id INTO v_tx_tenant_id
               FROM payout_batch_items
              WHERE (p_provider_tx_id IS NOT NULL AND xendit_disbursement_id = p_provider_tx_id)
                 OR (v_external_uuid IS NOT NULL AND id = v_external_uuid)
              LIMIT 1;
         END IF;

         -- 4. Cari pada payout_batches (batch_reference unik global)
         IF v_tx_tenant_id IS NULL AND p_external_id IS NOT NULL THEN
             SELECT tenant_id INTO v_tx_tenant_id
               FROM payout_batches
              WHERE batch_reference = p_external_id
              LIMIT 1;
         END IF;

         -- 5. Fail-closed bila tenant sub-account tidak cocok dengan tenant transaksi
         IF v_sub_account_tenant_id IS NOT NULL AND v_tx_tenant_id IS NOT NULL
            AND v_sub_account_tenant_id <> v_tx_tenant_id THEN
             RETURN NULL;
         END IF;

         RETURN COALESCE(v_sub_account_tenant_id, v_tx_tenant_id);
     END; $$;
     ALTER FUNCTION resolve_xendit_webhook_tenant(TEXT, TEXT, TEXT) OWNER TO japra_owner;
     REVOKE ALL ON FUNCTION resolve_xendit_webhook_tenant(TEXT, TEXT, TEXT) FROM PUBLIC;
     GRANT EXECUTE ON FUNCTION resolve_xendit_webhook_tenant(TEXT, TEXT, TEXT) TO app_runtime;

     CREATE FUNCTION resolve_auditor_payroll_oversight(p_challenge_hash VARCHAR(64))
     RETURNS TABLE (
         tenant_id UUID,
         payroll_batch_id UUID,
         status VARCHAR(40),
         auditor_challenge_expires_at TIMESTAMPTZ,
         auditor_challenge_consumed_at TIMESTAMPTZ
     )
     LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
         SELECT pb.tenant_id, pb.id, pb.status,
                pb.auditor_challenge_expires_at, pb.auditor_challenge_consumed_at
           FROM payroll_batches pb
          WHERE pb.auditor_challenge_hash = p_challenge_hash
          LIMIT 1;
     $$;
     ALTER FUNCTION resolve_auditor_payroll_oversight(VARCHAR) OWNER TO japra_owner;
     REVOKE ALL ON FUNCTION resolve_auditor_payroll_oversight(VARCHAR) FROM PUBLIC;
     GRANT EXECUTE ON FUNCTION resolve_auditor_payroll_oversight(VARCHAR) TO app_runtime;
     ```
2. **Tabel Operasional Tenant & Master Data (`app_runtime`)**:
   * Seluruh tabel cabang, master, transaksi, dan audit wajib mengaktifkan `ENABLE` dan `FORCE ROW LEVEL SECURITY`:
     ```sql
     ALTER TABLE <table_name> ENABLE ROW LEVEL SECURITY;
     ALTER TABLE <table_name> FORCE ROW LEVEL SECURITY;

     CREATE POLICY tenant_isolation_policy ON <table_name>
         AS PERMISSIVE FOR ALL
         TO app_runtime, app_compliance_worker, app_migrator
         USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid)
         WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);

     CREATE POLICY activity_logs_audit_writer_insert ON activity_logs
         AS PERMISSIVE FOR INSERT
         TO app_audit_writer
         WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid);
     ```

### Pembagian Sembilan Peran Database PostgreSQL

Untuk memenuhi prinsip hak akses terkecil (*least privilege*), koneksi basis data dibagi menjadi **9 peran terisolasi** (8 peran login operasional/platform + 1 peran pemilik fungsi `NOLOGIN`):

* **`app_migrator` (DDL & Seeding)**: Pemilik tabel (*table owner*, `NOBYPASSRLS`) dengan hak penuh DDL (`CREATE`, `ALTER`, `DROP`). Digunakan khusus pada pipeline CI/CD (`php artisan migrate`). Karena tabel mengaktifkan `FORCE ROW LEVEL SECURITY`, migrasi data lintas-tenant wajib melakukan iterasi per tenant dengan `SET LOCAL app.current_tenant_id = '<tenant_uuid>'` (§7). Tidak pernah digunakan oleh runtime aplikasi.
* **`app_runtime` (Operasional Aplikasi)**: Peran non-owner (`NOBYPASSRLS`) untuk Laravel Octane dan Horizon (`pgsql_write` & `pgsql_read`). Dilarang keras menjalankan `UPDATE`, `DELETE`, dan `TRUNCATE` pada tabel buku besar dan audit imutabel.
* **`app_audit_writer` (Penulis Audit Independen via `pgsql_audit`)**: Peran non-owner (`NOBYPASSRLS`) dengan izin tunggal: `GRANT INSERT ON activity_logs TO app_audit_writer`. Digunakan untuk mencatat insiden keamanan (misalnya penolakan SoD atau blokir Sesi Support) secara persisten tanpa membatalkan transaksi utama.
* **`app_compliance_worker` (Worker Redaksi PII, Sample Data Purge, & Tiered Purge)**: Peran khusus pemenuhan *Right to Erasure* UU PDP, penghapusan 1-klik `is_sample_data = true` saat Trial, dan prosedur *Tiered Hard Purge*. Satu-satunya peran yang memiliki izin `UPDATE` terbatas pada tabel PII (termasuk kolom JSONB `activity_logs`) dan `DELETE` berstatus compliance.
* **`app_auth_lookup` (Pencarian Kredensial Pra-Login)**: Peran non-owner (`NOBYPASSRLS`) dengan izin `SELECT` kolom terbatas pada `tenants` dan `users` (didukung policy `users_auth_lookup_select`) untuk autentikasi Tab 1 & Tab 2 sebelum `app.current_tenant_id` disetel.
* **`app_platform_auth` (Autentikasi Internal Platform)**: Peran non-owner (`NOBYPASSRLS`) khusus untuk middleware `AuthenticatePlatform` pada `admin.japra.com`. Hanya memiliki akses baca pada `platform_users` dan `platform_personal_access_tokens`.
* **`app_platform_cms` (Editor Konten Publik Opsi B)**: Peran terisolasi (`NOBYPASSRLS`) khusus untuk rute `/api/platform/public-site/*`. Hanya memiliki hak kelola pada `public_site_contents` dan `platform_audit_logs`, tanpa akses ke tabel tenant mana pun.
* **`app_super_admin` (Operasi Internal Platform Global)**: Peran internal berhak `BYPASSRLS` khusus konsol Super Admin di luar CMS dan Sesi Support, untuk manajemen tenant, penagihan SaaS, dan permohonan pembukaan periode buku.
* **`japra_owner` (Pemilik Fungsi `SECURITY DEFINER`, `NOLOGIN BYPASSRLS`)**: Peran non-login khusus pemilik fungsi pra-RLS terisolasi (`resolve_xendit_webhook_tenant` dan `resolve_auditor_payroll_oversight`) dengan `SET search_path = pg_catalog, public`.

---

## 3. Konfigurasi PgBouncer & Variabel `SET LOCAL`

Sistem menggunakan **PgBouncer** dengan mode *transaction pooling* untuk melayani ribuan koneksi konkuren dari container Laravel Octane.

1. **Keharusan `SET LOCAL`**: Penggunaan `SET app.current_tenant_id = ...` tingkat sesi **dilarang keras** agar variabel tenant tidak tertinggal pada koneksi PgBouncer fisik. Konteks tenant wajib disuntikkan menggunakan `SET LOCAL` di dalam blok transaksi aktif:
   ```sql
   BEGIN;
   SET LOCAL app.current_tenant_id = '<tenant_uuid>';
   -- Eksekusi kueri DML
   COMMIT;
   ```
   Nilai `app.current_tenant_id` otomatis terhapus saat transaksi berakhir (`COMMIT` atau `ROLLBACK`).
2. **Prepared Statements di PgBouncer**: Berkas `pgbouncer.ini` wajib mengaktifkan `max_prepared_statements = 200` agar protokol kueri terencana `pdo_pgsql` berjalan lancar.
3. **Urutan Prioritas Middleware Laravel (`bootstrap/app.php`)**:
   `ResolveHostSessionCookie` $\rightarrow$ `StartSession` $\rightarrow$ `Authenticate` $\rightarrow$ `TenantScope` $\rightarrow$ `VerifyPosDeviceBinding` $\rightarrow$ `SubstituteBindings`.
4. **Pola *Light CQRS* & Pemisahan Kueri Baca/Tulis (`pgsql_read` vs `pgsql_write`)**:
   Sistem memisahkan jalur *Command* (`app/Actions/`) dan *Query* (`app/Queries/`) di atas skema PostgreSQL tunggal tanpa menduplikasi tabel ke penyimpanan *event-sourcing* terpisah:
   * **Query Path — Kueri Baca Analitik (`GET` / `HEAD` via `app/Queries/`)**: `TenantScope` mengarahkan kueri ke `pgsql_read` (Read-Replica) dalam transaksi singkat: `SET LOCAL TRANSACTION READ ONLY; SET LOCAL app.current_tenant_id = '<uuid>';`. Pembaruan token Sanctum `last_used_at` dipisahkan ke koneksi tersendiri agar replika tidak melempar galat `SQLSTATE 25006`.
   * **Strong-Consistency Query Path (`#[RequiresPrimaryRead]`)**: Modul persetujuan SoD, lencana hitungan antrean dashboard, dan pengecekan stok fisik dialihkan langsung ke `pgsql_write` untuk menjamin nol *replication lag*.
   * **Command Path — Mutasi Atomik (`POST` / `PUT` / `PATCH` / `DELETE` via `app/Actions/`)**: Berjalan di `pgsql_write` dengan penguncian baris pesimistik (`SELECT ... FOR UPDATE`). `TenantScope` mengeksekusi `COMMIT` hanya jika tidak ada exception dan status HTTP $< 400$; respons 4xx/5xx memicu `ROLLBACK` penuh.
   * **Read-After-Write Stickiness**: Setiap mutasi sukses menyetel kunci Redis `rw_stickiness:{tenant_id}:{user_id}` berdurasi 3–5 detik untuk mengarahkan pembacaan ulang (*refetch*) pengguna tersebut langsung ke `pgsql_write`, meniadakan anomali *stale read*.
5. **Mitigasi Kebocoran Konteks pada Worker Octane**:
   * Metode `handle()` mereset konteks tenant lama pada memori worker sebelum mengeksekusi request baru.
   * Metode `terminate()` memastikan tidak ada transaksi yang menggantung (`transactionLevel() > 0`), mengembalikan koneksi default ke `pgsql_write`, dan menghapus tenant context dari container layanan.

---

## 4. Konvensi Skema Basis Data PostgreSQL 16+

| Parameter | Standar Keputusan | Rasional Arsitektur |
|---|---|---|
| **Primary Key** | `UUID (16-byte)` UUIDv7 via `Symfony\Component\Uid\Uuid::v7()` | Terurut berdasarkan waktu, efisien untuk indeks B-Tree, dan kompatibel dengan ID offline klien kasir. |
| **Presisi Finansial** | `NUMERIC(19, 4)` | Dilarang menggunakan tipe `FLOAT` atau `REAL` guna mencegah distorsi pecahan sen pada perhitungan akuntansi. |
| **Zona Waktu & Kalender** | `TIMESTAMPTZ` (UTC) | Menyesuaikan zona waktu lokal via `branches.timezone` dan kalender kerja `work_calendars` untuk penghitungan SLA. |
| **Snapshot Dokumen** | `JSONB` terindeks `GIN` | Menyimpan rincian harga saat transaksi kasir offline terjadi dan payload jejak audit. |
| **Valuasi HPP** | Moving Average per Cabang (`avg_unit_cost NUMERIC(19, 4)`) | Sesuai standar PSAK 202. Menjaga stabilitas saldo nilai persediaan saat terjadi penjualan POS offline bertanggal lampau. |
| **Data Pribadi Fiskal** | `tax_compliance_vault` & `pseudonym_id` | Menampung NIK/NPWP selama 10 tahun (UU KUP). Join data internal memakai HMAC-SHA256 ber-KMS tanpa mengekspos PII mentah. |
| **Penanda Data Contoh** | `is_sample_data BOOLEAN NOT NULL DEFAULT FALSE` | Menandai baris *Sample Data* masa Trial pada tabel operasional/imutabel agar pembersihan 1-klik tetap mematuhi trigger `enforce_immutable_audit_tables()`. |
| **Penghapusan Bertingkat** | `ON DELETE CASCADE` pada seluruh FK `tenant_id` (dan `ON DELETE SET NULL` untuk FK opsional seperti `users.branch_id`, `users.acting_as_bm_branch_id`, `employees.branch_id`, `payment_transactions.branch_id`, `activity_logs.branch_id`, & `employee_shortage_claims.last_payroll_batch_id`) | Menjamin prosedur penghapusan akun tenant kadaluarsa (*Tiered Hard Purge*) selesai tuntas tanpa pelanggaran constraint, sekaligus menjaga integritas akun/audit ketika sebuah cabang diarsipkan atau dihapus. |

---

## 5. Skema DDL Tabel Kritis

> [!WARNING]
> **DRAFT TEKNIS MENUNGGU KELULUSAN GATE 1**: Struktur tabel di bawah ini merupakan acuan resmi implementasi yang akan dibekukan setelah validasi penasihat hukum dan akuntan eksternal selesai.

### A. Kotak Masuk POS Offline Persisten (`pos_sync_inbox` & `pos_sync_failed_items`)

```sql
CREATE TABLE pos_sync_inbox (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    device_id UUID NOT NULL,
    batch_idempotency_key UUID NOT NULL,
    payload JSONB NOT NULL,
    received_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    committed_at TIMESTAMPTZ NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'RECEIVED' 
        CHECK (status IN ('RECEIVED', 'PROCESSING', 'COMMITTED', 'FAILED', 'RESOLVED')),
    failed_reason TEXT NULL,
    resolution_action VARCHAR(50) NULL 
        CHECK (resolution_action IS NULL OR resolution_action IN ('RETRY_MASTER_SYNC', 'EDIT_RESUBMIT', 'DISCARD_SUSPENSE', 'MIXED_ITEM_RESOLUTION')),
    replaced_by_batch_key UUID NULL,
    resolved_by UUID NULL,
    resolved_at TIMESTAMPTZ NULL,
    audit_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_pos_sync_inbox_tenant_batch UNIQUE (tenant_id, batch_idempotency_key)
);

CREATE INDEX idx_pos_sync_inbox_tenant_status ON pos_sync_inbox (tenant_id, status);
CREATE INDEX idx_pos_sync_inbox_tenant_device ON pos_sync_inbox (tenant_id, device_id);

CREATE TABLE pos_sync_failed_items (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    pos_sync_inbox_id UUID NOT NULL REFERENCES pos_sync_inbox(id) ON DELETE CASCADE,
    client_generated_uuid UUID NOT NULL,
    receipt_number VARCHAR(100) NOT NULL,
    error_code VARCHAR(80) NOT NULL,
    failure_reason TEXT NOT NULL,
    item_status VARCHAR(30) NOT NULL DEFAULT 'FAILED_PENDING'
        CHECK (item_status IN ('FAILED_PENDING', 'RESUBMITTED', 'RESOLVED_COMMITTED', 'DISCARDED_SUSPENSE')),
    resolution_action VARCHAR(50) NULL
        CHECK (resolution_action IS NULL OR resolution_action IN ('RETRY_MASTER_SYNC', 'EDIT_RESUBMIT', 'DISCARD_SUSPENSE')),
    replaced_by_batch_key UUID NULL,
    resolved_by UUID NULL,
    resolved_at TIMESTAMPTZ NULL,
    resolution_notes TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_pos_sync_failed_item_inbox_client UNIQUE (tenant_id, pos_sync_inbox_id, client_generated_uuid)
);

CREATE INDEX idx_pos_sync_failed_items_status ON pos_sync_failed_items (tenant_id, branch_id, item_status);
CREATE INDEX idx_pos_sync_failed_items_replaced ON pos_sync_failed_items (tenant_id, replaced_by_batch_key) WHERE replaced_by_batch_key IS NOT NULL;
```

---

### B. Registrasi Perangkat POS Fisik (`pos_devices`)

```sql
CREATE TABLE pos_devices (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    device_name VARCHAR(100) NOT NULL,
    device_fingerprint VARCHAR(255) NOT NULL,
    device_public_key TEXT NOT NULL,
    public_key_thumbprint VARCHAR(128) NOT NULL,
    is_sandbox BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE', 'DECOMMISSIONED', 'SUSPENDED')),
    last_shift_status VARCHAR(20) NULL
        CHECK (last_shift_status IN ('OPEN', 'CLOSED', 'EXCEPTION_RAISED', 'FORCE_CLOSED')),
    pending_queue_count INT NOT NULL DEFAULT 0,
    oldest_unsynced_tx_at TIMESTAMPTZ NULL,
    last_synced_at TIMESTAMPTZ NULL,
    token_expires_at TIMESTAMPTZ NOT NULL,
    eoek_hash VARCHAR(255) NOT NULL,
    eoek_last4 CHAR(4) NULL,
    eoek_version INT NOT NULL DEFAULT 1,
    eoek_rotated_at TIMESTAMPTZ NULL,
    app_version VARCHAR(50) NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX uq_pos_devices_tenant_active_fingerprint
    ON pos_devices (tenant_id, device_fingerprint)
    WHERE status != 'DECOMMISSIONED';
CREATE INDEX idx_pos_devices_tenant_branch ON pos_devices (tenant_id, branch_id);
CREATE INDEX idx_pos_devices_tenant_status ON pos_devices (tenant_id, status);
```

---

### C. Antrean Karantina Transaksi Offline (`quarantined_offline_batches` & `pos_quarantined_items`)

```sql
CREATE TABLE quarantined_offline_batches (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    device_id UUID NOT NULL,
    quarantine_batch_id UUID NOT NULL,
    reason_code VARCHAR(50) NOT NULL
        CHECK (reason_code IN (
            'POS_DEVICE_DECOMMISSIONED',
            'RECOVERED_OFFLINE_PENDING_REVIEW',
            'OFFLINE_TRANSACTION_STALE_AUDIT_REQUIRED',
            'HARD_SUSPENDED_REACTIVATION',
            'RECOVERED_AFTER_PURGE_AUDIT_ONLY'
        )),
    status VARCHAR(50) NOT NULL DEFAULT 'PENDING_REVIEW'
        CHECK (status IN (
            'PENDING_REVIEW',
            'FORCE_COMMIT_TO_ACTIVE_LEDGER',
            'REJECT_AND_WRITE_OFF',
            'RECONCILE_WITH_ADJUSTMENT',
            'PURGED_LOST_DEVICE'
        )),
    payload JSONB NOT NULL,
    resolved_by UUID NULL,
    resolved_at TIMESTAMPTZ NULL,
    purge_reason TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_quarantined_batches_tenant_batch UNIQUE (tenant_id, quarantine_batch_id)
);

CREATE TABLE pos_quarantined_items (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    device_id UUID NOT NULL,
    quarantined_batch_ref_id UUID NOT NULL REFERENCES quarantined_offline_batches(id) ON DELETE CASCADE,
    client_generated_uuid UUID NOT NULL,
    receipt_number VARCHAR(100) NULL,
    reason_code VARCHAR(50) NOT NULL
        CHECK (reason_code IN (
            'POS_DEVICE_DECOMMISSIONED',
            'RECOVERED_OFFLINE_PENDING_REVIEW',
            'OFFLINE_TRANSACTION_STALE_AUDIT_REQUIRED',
            'HARD_SUSPENDED_REACTIVATION',
            'RECOVERED_AFTER_PURGE_AUDIT_ONLY'
        )),
    status VARCHAR(50) NOT NULL DEFAULT 'PENDING_REVIEW'
        CHECK (status IN (
            'PENDING_REVIEW',
            'FORCE_COMMIT_TO_ACTIVE_LEDGER',
            'REJECT_AND_WRITE_OFF',
            'RECONCILE_WITH_ADJUSTMENT',
            'PURGED_LOST_DEVICE'
        )),
    pos_order_id UUID NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_pos_quarantined_items_tenant_client UNIQUE (tenant_id, client_generated_uuid)
);

CREATE INDEX idx_pos_quarantined_items_device ON pos_quarantined_items (tenant_id, device_id, status);
```

---

### D. Audit Anomali POS (`pos_order_anomaly_audits`) & Opname Konkuren (`opname_concurrent_offline_reviews`)

```sql
CREATE TABLE pos_order_anomaly_audits (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    pos_order_id UUID NOT NULL,
    rule_code VARCHAR(50) NOT NULL
        CHECK (rule_code IN (
            'ANOMALY_FLAG_NEEDS_AUDIT',
            'REVOKED_MANAGER_PIN_USED_OFFLINE',
            'QRIS_LATE_SETTLEMENT_CONFLICT',
            'FLAG_MANUAL_CLOCK_CALIBRATED'
        )),
    status VARCHAR(40) NOT NULL DEFAULT 'PENDING_AUDIT'
        CHECK (status IN (
            'PENDING_AUDIT',
            'AUDITED_ACCEPTED',
            'CHARGED_TO_STAFF_RECEIVABLE',
            'RESOLVED_REFUNDED',
            'RESOLVED_CASH_REVERSED'
        )),
    revoked_authorizer_id UUID NULL,
    pin_revoked_at TIMESTAMPTZ NULL,
    discrepancy_amount NUMERIC(19, 4) NOT NULL DEFAULT 0,
    resolution_notes TEXT NULL,
    reimbursement_journal_entry_id UUID NULL,
    resolved_by UUID NULL,
    resolved_at TIMESTAMPTZ NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_pos_order_anomaly_order_rule UNIQUE (tenant_id, pos_order_id, rule_code)
);

CREATE TABLE opname_concurrent_offline_reviews (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    stock_opname_id UUID NOT NULL,
    pos_order_id UUID NOT NULL,
    product_id UUID NOT NULL,
    offline_qty_delta NUMERIC(19, 4) NOT NULL,
    reason_code VARCHAR(50) NOT NULL DEFAULT 'OPNAME_CONCURRENT_OFFLINE_TX',
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING_REVIEW'
        CHECK (status IN ('PENDING_REVIEW', 'ADJUSTMENT_POSTED', 'ACCEPTED_AS_IS')),
    adjustment_journal_entry_id UUID NULL,
    resolved_by UUID NULL,
    resolved_at TIMESTAMPTZ NULL,
    resolution_notes TEXT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_opname_concurrent_offline UNIQUE (tenant_id, stock_opname_id, pos_order_id, product_id)
);
```

---

### E. Pelacakan Klaim Selisih Kasir PP 36/2021 (`employee_shortage_claims`)

```sql
CREATE TABLE employee_shortage_claims (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    employee_user_id UUID NOT NULL,
    source_type VARCHAR(40) NOT NULL
        CHECK (source_type IN ('SHIFT_VARIANCE', 'ANOMALY_AUDIT', 'DECOMMISSION_LOSS')),
    source_reference_id UUID NOT NULL,
    total_claim_amount NUMERIC(19, 4) NOT NULL,
    deducted_amount NUMERIC(19, 4) NOT NULL DEFAULT 0,
    remaining_balance NUMERIC(19, 4) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'OPEN'
        CHECK (status IN ('OPEN', 'PARTIALLY_SETTLED', 'FULLY_SETTLED', 'WRITTEN_OFF')),
    last_payroll_batch_id UUID NULL REFERENCES payroll_batches(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_claim_balance_non_negative CHECK (remaining_balance >= 0)
);

CREATE INDEX idx_employee_shortage_claims_balance 
    ON employee_shortage_claims (tenant_id, employee_user_id, status) 
    WHERE status IN ('OPEN', 'PARTIALLY_SETTLED');
```

---

### F. Batch Penggajian & Tantangan Auditor Eksternal (`payroll_batches`)

```sql
CREATE TABLE payroll_batches (
    id UUID PRIMARY KEY, -- UUIDv7
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    branch_id UUID NULL REFERENCES branches(id) ON DELETE CASCADE,
    period_year_month CHAR(7) NOT NULL,
    batch_scope VARCHAR(30) NOT NULL
        CHECK (batch_scope IN ('REGULAR_STAFF', 'EXECUTIVE_OFFICER', 'OWNER_PAYROLL')),
    status VARCHAR(40) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN (
            'DRAFT', 'VERIFIED', 'AWAITING_AUDITOR_SIGN_OFF',
            'APPROVED_FOR_DISBURSEMENT', 'REJECTED_BY_AUDITOR',
            'DISBURSED', 'PARTIALLY_FAILED_DISBURSEMENT'
        )),
    requires_auditor_oversight BOOLEAN NOT NULL DEFAULT false,
    auditor_challenge_hash VARCHAR(64) NULL, -- SHA-256 hex token 256-bit sekali pakai
    auditor_challenge_expires_at TIMESTAMPTZ NULL, -- TTL 24 jam
    auditor_challenge_consumed_at TIMESTAMPTZ NULL,
    auditor_signed_at TIMESTAMPTZ NULL,
    secondary_oversight_token TEXT NULL,
    created_by UUID NOT NULL,
    approved_by UUID NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE payroll_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE payroll_batches FORCE ROW LEVEL SECURITY;

CREATE POLICY payroll_batches_isolation ON payroll_batches
    AS PERMISSIVE FOR ALL
    TO app_runtime, app_compliance_worker, app_migrator
    USING (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::UUID)
    WITH CHECK (tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::UUID);

CREATE UNIQUE INDEX uq_payroll_batches_auditor_challenge
    ON payroll_batches (auditor_challenge_hash)
    WHERE auditor_challenge_hash IS NOT NULL;
```

---

## 6. Trigger Database: Imutabilitas & Kepatuhan UU PDP

Database menegakkan prinsip kekekalan data (*append-only*) melalui trigger penolak operasi mutasi:

```sql
CREATE OR REPLACE FUNCTION enforce_no_truncate()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'Zero Hard-Delete violation: TRUNCATE is strictly prohibited on table %', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION enforce_immutable_audit_tables()
RETURNS TRIGGER AS $$
DECLARE
    current_session_user TEXT := SESSION_USER;
BEGIN
    IF TG_TABLE_NAME = 'platform_audit_logs' THEN
        RAISE EXCEPTION 'Immutability violation: % is strictly prohibited on platform_audit_logs', TG_OP;
    END IF;

    IF TG_OP = 'DELETE' THEN
        IF current_session_user = 'app_compliance_worker'
           AND current_setting('app.allow_tenant_hard_purge', true) = 'true'
           AND OLD.tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid THEN
            RETURN OLD;
        END IF;

        -- Pembersihan 1-klik Sample Data khusus masa Trial (hanya baris is_sample_data = true)
        IF current_session_user = 'app_compliance_worker'
           AND current_setting('app.allow_sample_data_purge', true) = 'true'
           AND OLD.tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
           AND (to_jsonb(OLD)->>'is_sample_data')::boolean IS TRUE THEN
            RETURN OLD;
        END IF;

        RAISE EXCEPTION 'Zero Hard-Delete violation: DELETE is strictly prohibited on immutable table %', TG_TABLE_NAME;
    END IF;

    IF TG_OP = 'UPDATE' THEN
        IF current_session_user = 'app_compliance_worker' AND current_setting('app.allow_pii_redaction', true) = 'true' THEN
            IF OLD.id != NEW.id OR OLD.tenant_id != NEW.tenant_id OR OLD.created_at != NEW.created_at THEN
                RAISE EXCEPTION 'Security violation: Primary key, tenant_id, and timestamp cannot be modified during PII redaction on %', TG_TABLE_NAME;
            END IF;

            IF TG_TABLE_NAME = 'pos_orders' THEN
                IF OLD.branch_id != NEW.branch_id OR OLD.total_amount != NEW.total_amount OR OLD.status IS DISTINCT FROM NEW.status THEN
                    RAISE EXCEPTION 'Financial integrity violation on pos_orders';
                END IF;
            ELSIF TG_TABLE_NAME = 'journal_entries' THEN
                IF OLD.branch_id != NEW.branch_id OR OLD.posting_date != NEW.posting_date OR OLD.status IS DISTINCT FROM NEW.status THEN
                    RAISE EXCEPTION 'Financial integrity violation on journal_entries';
                END IF;
            ELSIF TG_TABLE_NAME = 'stock_movements' THEN
                IF OLD.branch_id != NEW.branch_id OR OLD.product_id != NEW.product_id OR OLD.qty != NEW.qty THEN
                    RAISE EXCEPTION 'Inventory integrity violation on stock_movements';
                END IF;
            ELSIF TG_TABLE_NAME = 'activity_logs' THEN
                IF OLD.actor_id IS DISTINCT FROM NEW.actor_id
                   OR OLD.event_type IS DISTINCT FROM NEW.event_type
                   OR OLD.rule_code IS DISTINCT FROM NEW.rule_code
                   OR OLD.target_type IS DISTINCT FROM NEW.target_type
                   OR OLD.target_id IS DISTINCT FROM NEW.target_id THEN
                    RAISE EXCEPTION 'Audit integrity violation on activity_logs: only JSONB PII payload may be redacted';
                END IF;
            END IF;

            RETURN NEW;
        END IF;

        RAISE EXCEPTION 'Immutability violation: UPDATE is strictly prohibited on immutable table %', TG_TABLE_NAME;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Pencabutan izin mutasi dari peran runtime aplikasi standar dan platform
REVOKE UPDATE, DELETE, TRUNCATE ON pos_orders, pos_order_lines, stock_movements, journal_entries, journal_entry_lines, activity_logs, pos_shift_events FROM app_runtime;
GRANT SELECT, INSERT ON pos_orders, pos_order_lines, stock_movements, journal_entries, journal_entry_lines, activity_logs, pos_shift_events TO app_runtime;

REVOKE UPDATE, DELETE, TRUNCATE ON platform_audit_logs FROM PUBLIC, app_runtime, app_platform_cms, app_super_admin, app_compliance_worker;
GRANT SELECT, INSERT ON platform_audit_logs TO app_platform_cms, app_super_admin;

REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM app_audit_writer;
GRANT INSERT ON activity_logs TO app_audit_writer;

-- Izin terbatas worker kepatuhan UU PDP (pseudonimisasi termasuk JSONB activity_logs & payout_batch_items), Sample Data Purge, & Tiered Hard Purge
GRANT SELECT, UPDATE, DELETE ON users, employees, customers, suppliers, pos_orders, journal_entries, stock_movements, activity_logs, payout_batch_items, payment_transactions, pos_sync_inbox, quarantined_offline_batches TO app_compliance_worker;
GRANT SELECT, DELETE ON pos_order_lines, journal_entry_lines, pos_shift_events TO app_compliance_worker;

-- Pasang trigger imutabilitas pada tabel transaksi dan log
CREATE TRIGGER trg_immutable_pos_orders BEFORE UPDATE OR DELETE ON pos_orders FOR EACH ROW EXECUTE FUNCTION enforce_immutable_audit_tables();
CREATE TRIGGER trg_immutable_pos_order_lines BEFORE UPDATE OR DELETE ON pos_order_lines FOR EACH ROW EXECUTE FUNCTION enforce_immutable_audit_tables();
CREATE TRIGGER trg_immutable_stock_movements BEFORE UPDATE OR DELETE ON stock_movements FOR EACH ROW EXECUTE FUNCTION enforce_immutable_audit_tables();
CREATE TRIGGER trg_immutable_journal_entries BEFORE UPDATE OR DELETE ON journal_entries FOR EACH ROW EXECUTE FUNCTION enforce_immutable_audit_tables();
CREATE TRIGGER trg_immutable_journal_entry_lines BEFORE UPDATE OR DELETE ON journal_entry_lines FOR EACH ROW EXECUTE FUNCTION enforce_immutable_audit_tables();
CREATE TRIGGER trg_immutable_activity_logs BEFORE UPDATE OR DELETE ON activity_logs FOR EACH ROW EXECUTE FUNCTION enforce_immutable_audit_tables();
CREATE TRIGGER trg_immutable_pos_shift_events BEFORE UPDATE OR DELETE ON pos_shift_events FOR EACH ROW EXECUTE FUNCTION enforce_immutable_audit_tables();
CREATE TRIGGER trg_immutable_platform_audit_logs BEFORE UPDATE OR DELETE ON platform_audit_logs FOR EACH ROW EXECUTE FUNCTION enforce_immutable_audit_tables();

CREATE TRIGGER trg_no_truncate_pos_orders BEFORE TRUNCATE ON pos_orders FOR EACH STATEMENT EXECUTE FUNCTION enforce_no_truncate();
CREATE TRIGGER trg_no_truncate_pos_order_lines BEFORE TRUNCATE ON pos_order_lines FOR EACH STATEMENT EXECUTE FUNCTION enforce_no_truncate();
CREATE TRIGGER trg_no_truncate_journal_entries BEFORE TRUNCATE ON journal_entries FOR EACH STATEMENT EXECUTE FUNCTION enforce_no_truncate();
CREATE TRIGGER trg_no_truncate_journal_entry_lines BEFORE TRUNCATE ON journal_entry_lines FOR EACH STATEMENT EXECUTE FUNCTION enforce_no_truncate();
CREATE TRIGGER trg_no_truncate_stock_movements BEFORE TRUNCATE ON stock_movements FOR EACH STATEMENT EXECUTE FUNCTION enforce_no_truncate();
CREATE TRIGGER trg_no_truncate_activity_logs BEFORE TRUNCATE ON activity_logs FOR EACH STATEMENT EXECUTE FUNCTION enforce_no_truncate();
CREATE TRIGGER trg_no_truncate_pos_shift_events BEFORE TRUNCATE ON pos_shift_events FOR EACH STATEMENT EXECUTE FUNCTION enforce_no_truncate();
CREATE TRIGGER trg_no_truncate_platform_audit_logs BEFORE TRUNCATE ON platform_audit_logs FOR EACH STATEMENT EXECUTE FUNCTION enforce_no_truncate();
```

---

## 7. Kompatibilitas Mundur & Validasi Migrasi

Perubahan kode aturan ke enum 24 kanonik `RuleCode` tunduk pada prosedur migrasi berisolasi RLS (karena `app_migrator` berjalan di bawah `FORCE ROW LEVEL SECURITY`, migrasi data dan validasi lintas-tenant wajib beriterasi per `tenants.id` dengan `SET LOCAL app.current_tenant_id`):
* Baris audit historis dengan `rule_code = 'SUBSCRIPTION_READ_ONLY'` dipetakan otomatis ke `SUBSCRIPTION_READ_ONLY_TA`.
* Nilai lama tetap dicadangkan pada atribut `audit_metadata.legacy_rule_code`.
* Nilai `SOD_NO_INDEPENDENT_CHECKER` historis pada resubmit ke-2 dialihkan ke `APPROVAL_RESUBMIT_LIMIT_ESCALATED`.

Perintah validasi integritas pasca-migrasi (dijalankan per tenant oleh `app_migrator` / `app_super_admin`):
```sql
DO $$
DECLARE v_tenant UUID;
BEGIN
    FOR v_tenant IN SELECT id FROM tenants LOOP
        PERFORM set_config('app.current_tenant_id', v_tenant::text, true);
        -- Verifikasi seluruh hasil menjadi subset dari 24 nilai kanonik RuleCode
        IF EXISTS (
            SELECT 1 FROM (
                SELECT DISTINCT rule_code FROM activity_logs
                WHERE rule_code IS NOT NULL AND event_type IN ('SOD_BLOCK', 'SOD_ESCALATE', 'SOD_EVENT', 'SOD_CONTEXT')
                UNION
                SELECT DISTINCT rule_code FROM approval_items
            ) AS codes
            WHERE rule_code NOT IN (/* 24 nilai kanonik RuleCode */)
        ) THEN
            RAISE EXCEPTION 'Invalid non-canonical rule_code detected for tenant %', v_tenant;
        END IF;
    END LOOP;
END $$;
```
