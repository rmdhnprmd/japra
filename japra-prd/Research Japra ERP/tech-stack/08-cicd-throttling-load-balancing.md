# §8 CI/CD, Infrastructure as Code (Terraform), Throttling & Load Balancing – JapraERP

> Bagian dari: [Tech Stack & Arsitektur Monorepo – JapraERP](./00-Tech%20Stack%20%26%20Arsitektur%20Monorepo%20%E2%80%93%20JapraERP.md)

Dokumen ini mendefinisikan rilis berkelanjutan *zero-downtime*, penyediaan infrastruktur berbasis kode (*Infrastructure as Code* dengan Terraform/OpenTofu), kendali laju trafik (*rate limiting*), serta topologi pemisahan kueri basis data (*read/write splitting*).

---

## 1. CI/CD Zero-Downtime (`GitHub Actions`)

1. **Penyaringan Jalur Cerdas (*Smart Path Filtering*)**:
   Perubahan pada direktori `frontend/` hanya memicu alur kerja Turborepo dan deployment ulang container Next.js tanpa merestart container Laravel Octane, begitu pula sebaliknya.
2. **Pola Rilis Bertahap (*Blue-Green / Rolling*) & Migrasi Basis Data**:
   * Setiap *merge* ke cabang `main` yang lulus seluruh pengujian otomatis memicu pembangunan citra Docker baru.
   * **Pola Migrasi *Expand-and-Contract***:
     * Operasi penambahan kolom wajib bersifat `NULLABLE` atau tanpa kunci eksklusif berkepanjangan (`ACCESS EXCLUSIVE LOCK`).
     * Pembuatan indeks wajib menggunakan klausa `CREATE INDEX CONCURRENTLY` pada berkas migrasi terpisah yang mendeklarasikan `public $withinTransaction = false;` (PostgreSQL melarang eksekusi *concurrent* di dalam transaksi atomik).
     * Penghapusan atau pengubahan nama kolom lama ditunda hingga rilis berikutnya setelah seluruh container lama dinonaktifkan.
   * Sistem menyalakan container baru di samping container aktif, memvalidasi endpoint kesehatan `/api/health`, lalu mengalihkan trafik Load Balancer dengan **0 detik downtime**.
   * Worker memproses sinyal `php artisan horizon:terminate` untuk menyelesaikan tugas antrean sebelum berhenti.
3. **Pembaruan Aman Tablet POS (*Service Worker Safe Update*)**:
   Pembaruan Service Worker pada aplikasi `web-pos` diunduh di latar belakang. Antarmuka menampilkan notifikasi *"Update available – will apply on next shift / reload"* agar pembaruan aset tidak memutus transaksi kasir yang sedang berjalan.

---

## 2. Empat Tingkat Kendali Laju Trafik (*Throttling / Rate Limiting*)

Sistem tidak menerapkan pembatasan laju trafik secara merata per alamat IP pada modul operasional, karena staf dan beberapa tablet POS dalam satu cabang berbagi alamat IP publik yang sama. Pengecualian berlaku pada Tier 0.

| Tingkat | Target Pembatasan | Ambang Batas & Mekanisme Proteksi |
|---|---|---|
| **Tier 0: Endpoint Publik & Registrasi**<br>`/api/public/signup`<br>`/verify-otp`, `/demo-requests` | Alamat IP + Wajib **Cloudflare Turnstile** (`CF-Turnstile-Response`) | **Maksimal 3 request/jam/IP**.<br>Mencegah spam pendaftaran, registrasi akun bot, dan penyalahgunaan kuota SMS/WhatsApp OTP. |
| **Tier 1: Proteksi Login & Kredensial PIN** | `(identifier + tenant_slug + IP)` atau `(identifier + device_id + IP)` | **5 kali percobaan gagal berturut-turut** $\rightarrow$ Kunci akun/laci kasir otomatis tanpa memblokir IP jaringan cabang. Dilindungi Cloudflare WAF. |
| **Tier 2: Operasional ERP Reguler** | Per `user_id` & per `tenant_id` (Tersimpan di Redis) | Default: **120 req/menit per pengguna**, **1.000 req/menit per tenant**.<br>Mencegah lonjakan trafik abnormal dari skrip eksternal. |
| **Tier 3: Sinkronisasi Kasir POS Offline**<br>`/api/pos/sync` | Perangkat POS aktif + Kunci Idempotensi Transport | Pengiriman antrean terbagi (*chunked*) maksimal **25 transaksi per request** dengan *transport header* `Idempotency-Key` (UUIDv7) dan penundaan acak (*jitter*) 1–10 detik. Penulisan *durable* ke `pos_sync_inbox` sebelum respons ACK 202 ($p95 \le 500\text{ ms}$). |

---

## 3. Topologi Load Balancing & Database Read/Write Split

```mermaid
graph TD
    Client["Klien: Pengguna Web ERP, Konsol Platform & Tablet POS"] --> CF["1. Cloudflare Edge (CDN, SSL, WAF, Turnstile, Static Asset Cache)"]
    CF --> LB["2. Load Balancer (AWS ALB / Traefik - Hostname & Path Routing)"]
    
    LB -->|"japra.com, app.japra.com, admin.japra.com"| NextErp["Pool Next.js: web-erp (Public, Tenant ERP, Platform Admin)"]
    LB -->|"pos.japra.com"| NextPos["Pool Next.js: web-pos (PWA Offline-First Kasir)"]
    LB -->|"/api/*"| Octane["Pool Laravel Octane FrankenPHP (Stateless API Engine)"]
    LB -->|"/ws"| Reverb["Cluster Laravel Reverb (WebSocket Real-Time Server)"]
    
    Octane --> PgB["3. PgBouncer (Transaction Pooler, max_prepared_statements = 200)"]
    Octane --> RedisP["4a. Redis Persistent (noeviction + AOF: Horizon, Session, Locks)"]
    Octane --> RedisC["4b. Redis Cache (allkeys-lru: Dashboard Aggregates, Rate Limits, Reverb)"]
    Reverb --> RedisC
    
    PgB --> PgPrimary["PostgreSQL Primary (Write & Kritis: POS Sync, Approvals, SoD, Jurnal)"]
    PgB --> PgReplica["PostgreSQL Read-Replica (Read-Only: Analytics, Supervisory View, CSV Export)"]
```

### 3.1. Prinsip Pembagian Kueri (*Query Routing*)

* **PostgreSQL Primary (Nol *Replication Lag*)**:
  Menangani kueri mutasi data serta pembacaan kritis: modul `Approvals` (`Needs my decision`, `Pending`, `Payroll final`), lencana hitungan persetujuan (*Counter Badge*) di Dashboard, mesin aturan SoD, pemrosesan transaksi kasir POS, penguncian saldo persediaan, dan pemeliharaan periode akuntansi.
* **PostgreSQL Read-Replica (Beban Analitik)**:
  Menangani seluruh kueri agregasi historis dan pengawasan: tampilan pengawas Tenant Admin (*Supervisory View*), laporan operasional Manajer Cabang, grafik analitik Dashboard, dan ekspor data audit massal (CSV/Excel).

### 3.2. Isolasi Fisik Dua Kluster Redis

Kebijakan penggusuran memori (`maxmemory-policy`) dan persistensi `AOF` pada Redis berlaku di tingkat instans, bukan per basis data logis. Sistem memisahkan Redis menjadi dua kluster independen:
1. **`redis_persistent` (`maxmemory-policy: noeviction` + AOF `everysec`)**:
   Menyimpan antrean tugas **Laravel Horizon**, data sesi terotentikasi (`japra_erp_session`, `japra_admin_session`), kunci idempotensi (*Idempotency Locks*), dan tiket operasional sekali pakai (*One-Time Handoff Ticket*) agar tidak hilang terhapus oleh algoritma LRU.
2. **`redis_cache` (`maxmemory-policy: allkeys-lru`)**:
   Menyimpan *cache* kueri agregasi dashboard, pencatat limit transaksi (*Rate Limiter* Tier 1–3), serta saluran pub/sub untuk penskalaan horizontal **Laravel Reverb**.

### 3.3. Proteksi Edge Cloudflare & Pengaturan Cache

* **Bypass Cache Mutlak**: Diterapkan pada seluruh jalur API terautentikasi (`/api/*`), koneksi WebSocket (`/ws`), pratinjau konten CMS (`GET /api/public/site-config?preview_token=*`), serta seluruh domain internal (`app.japra.com` dan `admin.japra.com`) menggunakan header `Cache-Control: no-store, private` untuk mencegah keracunan cache CDN (*cache poisoning*).
* **Edge Caching untuk Situs Publik (`japra.com`)**: Halaman publik bersifat nir-status (*stateless*) dan disimpan pada Cloudflare Edge CDN. Setiap pembaruan konten di Konsol Super Admin memicu otomatisasi **On-Demand ISR Revalidation (`revalidateTag('public-site')`)** dan pembersihan cache CDN (*Edge Cache Purge*).
* **Batas Waktu WebSocket**: Load Balancer mempertahankan batas waktu diam (*Idle Timeout*) $\ge 60\text{ detik}$ selaras dengan interval *heartbeat* Laravel Reverb.

### 3.4. Transaksi Lingkup-Permintaan PgBouncer (`TenantScope`)

Untuk membatasi jumlah koneksi aktif ke PostgreSQL dari ribuan worker Octane:
* **Kueri Pembacaan (`GET`/`HEAD`)**:
  Middleware `TenantScope` membuka transaksi read-only singkat pada Read-Replica (`SET LOCAL TRANSACTION READ ONLY; SET LOCAL app.current_tenant_id = '<uuid>';`).
* **Pemisahan Pembaruan Token Sanctum**:
  Pembaruan kolom `personal_access_tokens.last_used_at` dipisahkan (*decoupled*) dan ditunda (*debounced* minimal 60 detik) ke koneksi `pgsql_write` terpisah agar permintaan baca tidak memicu error `SQLSTATE 25006`.
* **Kueri Mutasi (`POST`/`PUT`/`PATCH`/`DELETE`)**:
  `TenantScope` membuka transaksi pada `pgsql_write` dan hanya melakukan `COMMIT` jika tidak terjadi kesalahan dan status HTTP $< 400$. Jika gagal, sistem mengeksekusi `ROLLBACK` penuh. Audit log pemblokiran HTTP `403` tetap dicatat secara independen melalui koneksi `pgsql_audit`.
* **Ekspor Data Skala Besar (*Keyset Streaming*)**:
  Ekspor CSV besar pada `pgsql_read` dieksekusi tanpa transaksi luar panjang. Kueri dipecah menggunakan *keyset pagination* per 1.000 baris dalam transaksi singkat untuk mencegah error `max_standby_streaming_delay`.
* **Pembersihan Worker**:
  Pada siklus `terminate()`, worker Octane wajib mengembalikan koneksi default Eloquent ke `'pgsql_write'` dan membatalkan transaksi yang menggantung.

### 3.5. Konsistensi Baca Pasca-Tulis (*Read-After-Write Stickiness*)

Ketika mutasi data terjadi pada `pgsql_write`:
* **Intra-Request**: Sistem menetapkan penanda `$hasWrittenInCurrentRequest = true` untuk mengarahkan seluruh pembacaan berikutnya di dalam permintaan yang sama ke `pgsql_write`.
* **Cross-Request**: Sistem menetapkan kunci Redis `rw_stickiness:{tenant_id}:{user_id}` berdurasi **3–5 detik** di kluster `redis_cache`. Selama kunci aktif, permintaan pembacaan refetch dari TanStack Query pada frontend Next.js dialihkan ke Primary database, meniadakan anomali *replication lag*.

### 3.6. Penegakan RLS pada Antrean Latar Belakang Horizon

Setiap tugas latar belakang (*background job*) multi-tenant pada Laravel Horizon wajib membungkus operasinya di dalam transaksi eksplisit dan mengonfigurasi variabel konteks tenant:
```sql
SET LOCAL app.current_tenant_id = '<tenant-uuid>';
```
Variabel ini dibersihkan otomatis oleh PostgreSQL saat transaksi `COMMIT` atau `ROLLBACK`, mencegah kontaminasi data antar-tenant pada worker persisten.

---

## 4. Penyediaan Infrastruktur Berbasis Kode (*Infrastructure as Code* — Terraform / OpenTofu)

Seluruh sumber daya cloud untuk lingkungan `staging` dan `production` dikelola secara deklaratif menggunakan **Terraform (atau OpenTofu)** di direktori `infra/terraform/` guna mencegah kesalahan konfigurasi manual (*configuration drift*) dan menjamin target pemulihan bencana (**RTO $\le 60\text{ menit}$**, **RPO $\le 5\text{ menit}$**):

| Modul Terraform (`infra/terraform/modules/`) | Sumber Daya yang Dikelola | Parameter Kritis yang Dikunci di Kode |
|---|---|---|
| **`edge-cloudflare/`** | DNS 5 Subdomain (`japra.com`, `app`, `pos`, `admin`, `status` CNAME), WAF Rules, Turnstile, Caching Rules | • Mengunci aturan *Cache Bypass* (`Cache-Control: no-store, private`) untuk `/api/*`, `/ws`, `app.japra.com`, dan `admin.japra.com`.<br>• Mengatur Rate Limiting Tier 0 (`/api/public/signup` maks. 3 req/jam/IP).<br>• Mengarahkan `status.japra.com` (CNAME *DNS-only*) ke *Public Status Page* eksternal di luar infrastruktur utama. |
| **`database-postgres/`** | PostgreSQL 16 Primary, Read-Replica, PgBouncer, WAL Archiving | • Mengaktifkan pengarsipan WAL berkelanjutan ke S3/R2 untuk Point-in-Time Recovery (PITR $\le 5\text{ menit}$).<br>• Mengonfigurasi `pgbouncer.ini` (`pool_mode = transaction`, `max_prepared_statements = 200`). |
| **`cache-redis/`** | Dua Kluster Redis Terpisah (`redis_persistent` & `redis_cache`) | • Mengunci `maxmemory-policy = noeviction` dan `appendonly = yes (everysec)` pada `redis_persistent` (Horizon, Session, Idempotency Lock).<br>• Mengunci `maxmemory-policy = allkeys-lru` tanpa AOF pada `redis_cache` (Cache, Rate Limiter, Stickiness, Reverb). |
| **`storage-kms/`** | Bucket Privat Tenant, Bucket Publik CDN, Glacier Vault, Cloud KMS | • Memisahkan secara fisik bucket privat `/tenants/{tenant_id}/` (akses *Presigned URL* 15 menit) dari bucket publik `/public-assets/`.<br>• Mengunci *Object Lock / Lifecycle Retention* 10 tahun pada arsip dingin S3/R2 Glacier dan kunci KMS (`tax_compliance_vault`) sesuai mandat UU KUP. |
| **`compute-network/`** | VPC Privat, Load Balancer (ALB/Traefik), Container Pools | • Menempatkan PostgreSQL, PgBouncer, dan kedua kluster Redis di *private subnet* tanpa IP publik.<br>• Mengatur *Idle Timeout* Load Balancer $\ge 60\text{ detik}$ untuk jalur WebSocket `/ws` Laravel Reverb. |

### Alur Kerja Eksekusi Terraform di CI/CD
1. **Penyimpanan Status Terkunci (*Remote State & Locking*)**: Berkas `terraform.tfstate` disimpan terenkripsi di bucket S3/R2 khusus infrastruktur dengan penguncian status (*state locking*) untuk mencegah eksekusi serentak.
2. **Validasi Otomatis pada Pull Request**: Setiap perubahan pada `infra/terraform/**` memicu `terraform fmt -check`, `terraform validate`, dan `terraform plan` otomatis di GitHub Actions. Hasil rencana perubahan wajib ditinjau dan disetujui oleh *Platform Root Admin* sebelum digabungkan ke cabang `main`.

---

## 5. Health Check API & Pemantauan Uptime (*Public Status Page*)

Sistem memisahkan pemantauan publik dari infrastruktur aplikasi utama untuk meniadakan *single point of failure*.

1. ***Public Status Page* Terpisah (`status.japra.com`)**:
   * Layanan *uptime monitoring* eksternal (**Better Stack**, **UptimeRobot**, **Atlassian Statuspage**, atau **Uptime Kuma** pada node independen) mengoperasikan `status.japra.com`, ditautkan dari footer `japra.com` ([PRD 11 §3.10](../prd-ui-ux/11-spesifikasi-halaman-publik-dan-company-profile.md)).
   * Beroperasi di luar codebase `web-erp`, halaman ini tetap menampilkan status *partial/full outage*, riwayat *uptime* 90 hari, dan pembaruan insiden saat server utama padam.
2. **Dua Lapisan *Health Check* Backend**:
   * **`GET /api/health` (*Liveness Probe* — Load Balancer)**: Mengembalikan `200 OK` langsung dari Laravel Octane tanpa kueri basis data untuk validasi rilis *zero-downtime* (§1) dan *health check* ALB/Traefik.
   * **`GET /api/health/services` (*Readiness Probe* — Header `X-Health-Probe-Token`)**: Memeriksa setiap subsistem untuk *synthetic monitor* eksternal dan mengembalikan status ringkas (`operational` | `degraded` | `down`) tanpa membocorkan konfigurasi internal. Endpoint `GET /api/platform/system/health` menyajikan agregasi yang sama di tab `System > Server Health` ([PRD 15 §4.5](../prd-ui-ux/15-spesifikasi-konsol-super-admin-platform.md)).
3. **Komponen Layanan yang Dipantau**:

| Komponen di `status.japra.com` | Target Pemeriksaan | Kondisi *Degraded / Down* |
|---|---|---|
| **Web ERP & Company Site** | HTTP probe `https://japra.com` & `https://app.japra.com` | Status non-`2xx/3xx` atau latensi melewati ambang batas. |
| **Core API & Auth** | `GET /api/health` & koneksi `pgsql_write` (PgBouncer) | Container Octane mati atau transaksi Primary DB gagal. |
| **POS Sync & Offline Queue** | Kluster `redis_persistent` & *heartbeat* **Laravel Horizon** | Antrean `pos_sync_inbox` tertahan atau `redis_persistent` putus. |
| **Realtime WebSocket** | Handshake `/ws` **Laravel Reverb** & `redis_cache` | Koneksi WebSocket putus atau pub/sub `redis_cache` gagal. |
| **Reporting & Read-Replica** | Kueri `SELECT 1` pada `pgsql_read` & metrik *replication lag* | Read-Replica putus atau *replication lag* melampaui batas. |
| **Payment & Payouts (Xendit)** | Konektivitas API Xendit & *heartbeat* webhook | Koneksi TLS/API gagal atau error webhook melonjak. |
