# §7 Strategi Testing & Quality Assurance – JapraERP

> Bagian dari: [Tech Stack & Arsitektur Monorepo – JapraERP](./00-Tech%20Stack%20%26%20Arsitektur%20Monorepo%20%E2%80%93%20JapraERP.md)

JapraERP menerapkan strategi pengujian berlapis (*defense-in-depth testing*) untuk menjamin keutuhan isolasi multi-tenant, kepatuhan matriks SoD, serta keandalan transaksi kasir POS offline.

```mermaid
flowchart TD
    L1["1. Backend Unit, SoD & DB<br>(Pest PHP v3 + PostgreSQL Test DB)"] --> L2["2. Frontend Unit & Offline IDB<br>(Vitest + RTL + fake-indexeddb)"]
    L2 --> L3["3. E2E Multi-Role & Offline<br>(Playwright Multi-Context)"]
    L3 --> L4["4. Aksesibilitas Otomatis<br>(@axe-core/playwright WCAG 2.1 AA)"]
    L4 --> L5["5. Kinerja & Beban Kritis<br>(Larastan + Lighthouse CI + Grafana k6)"]
```

---

## 5 Lapis Pengujian Sistem

### 1. Backend Unit, SoD & Database (`Pest PHP v3` — transisi dari kerangka `PHPUnit` Sprint 0)
Pengujian berjalan di atas container PostgreSQL terisolasi (paket awal repositori `phpunit/phpunit` dimigrasi ke `pestphp/pest` v3 pada Sprint 0):
* **Matriks Aturan SoD & Payload**: Memvalidasi seluruh 24 `RuleCode`, 11 `SecurityErrorCode`, `PeriodLockErrorCode` (0-override), tantangan 256-bit `AWAITING_AUDITOR_SIGN_OFF`, payload pemblokiran terstruktur (*Structured Block Payload*), serta pemecahan otomatis (*auto-split*) baris gaji pimpinan pada modul Payroll.
* **Integritas Konkurensi & Status**: Menguji mekanisme `lockForUpdate()` pada *Branch Transfer*, penutupan periode akuntansi (*Period Lock*), dan rekonsiliasi struk offline lintas periode.
* **Arsitektur & Skema Basis Data (`arch()` & Migration Audit)**:
  * Memastikan seluruh model operasional menggunakan trait `BelongsToTenant`.
  * Memastikan seluruh kalkulasi moneter menggunakan tipe numerik presisi (`NUMERIC(19,4)`), bukan `float`.
  * Memvalidasi bahwa seluruh *Foreign Key* berlingkup `tenant_id` mendeklarasikan `ON DELETE CASCADE` (sedangkan referensi opsional/audit seperti `users.branch_id`, `users.acting_as_bm_branch_id`, `employees.branch_id`, `payment_transactions.branch_id`, `activity_logs.branch_id`, dan `employee_shortage_claims.last_payroll_batch_id` memakai `ON DELETE SET NULL`), serta menjaga eksekusi *Tiered Hard Purge* bebas dari kebuntuan constraint `RESTRICT`.
  * Memverifikasi trigger `enforce_immutable_audit_tables()` menolak mutasi status pada tabel `pos_orders`.
* **Isolasi RLS Multi-Tenant & Ketahanan Audit**:
  * Menjalankan kueri langsung via koneksi `app_runtime` tanpa menyetel `SET LOCAL app.current_tenant_id` dan memverifikasi hasil tepat **0 baris data**.
  * Memastikan peran `app_platform_cms` dan `app_platform_auth` memiliki **0 hak akses** (*permission denied*) ke tabel operasional tenant, serta memblokir login pengguna platform pada portal `app.japra.com`.
  * Memverifikasi transaksi `SUPPORT_SESSION_READ_ONLY` dan pembatalan transaksi HTTP `403`/`422` (`ROLLBACK` di `TenantScope`) tetap berhasil menulis audit log permanen melalui koneksi terpisah `pgsql_audit` (`app_audit_writer`).
* **Isolasi Konteks Worker Octane & Stickiness**:
  * Menyimulasikan dua *request* berurutan pada worker Laravel Octane yang sama dengan tenant dan domain berbeda (`app.japra.com` vs `admin.japra.com`).
  * Memverifikasi isolasi cookie sesi (`ResolveHostSessionCookie`) dan memastikan koneksi default Eloquent di-reset kembali ke `'pgsql_write'` pada tahap `terminate()`.
  * Memverifikasi kunci Redis `rw_stickiness:{tenant_id}:{user_id}` mengarahkan pembacaan segera pasca-mutasi ke Primary database.
  * Memastikan request `GET` terautentikasi Bearer pada `pgsql_read` tidak memicu error `SQLSTATE 25006` saat eksekusi debounce pembaruan `personal_access_tokens.last_used_at`.

### 2. Frontend Unit & Offline IndexedDB (`Vitest` + `React Testing Library` + `fake-indexeddb`)
* **Kalkulasi Keranjang POS**: Menguji perhitungan diskon, pajak, dan pembulatan pada store `Zustand`.
* **Antrean Transaksi Lokal**: Memvalidasi penyimpanan dan antrean FIFO pada `Dexie.js`.
* **Kredensial Kasir**: Memverifikasi hashing PIN 6 digit dan penguncian laci kasir setelah 5 kali gagal.
* **Prioritas Notifikasi**: Memvalidasi hierarki penumpukan spanduk (*Banner Stacking*) saat terjadi anomali sistem.

### 3. End-to-End Multi-Peran & Simulasi Offline (`Playwright`)
* **Alur Multi-Peran Paralel**: Menjalankan skenario *Maker → Checker → Escalation* secara simultan menggunakan beberapa browser context terisolasi.
* **Ketahanan Mode Offline POS**:
  ```typescript
  // 1. Simulasikan koneksi terputus
  await context.setOffline(true);
  await posPage.createCashOrder({ amount: 50000 });
  await posPage.verifySingleTabLock();

  // 2. Pulihkan koneksi jaringan
  await context.setOffline(false);
  await posPage.waitForSyncSuccess();
  await expect(postgresDb.orders.count()).resolves.toBe(1);
  ```

### 4. Audit Aksesibilitas Otomatis (`@axe-core/playwright`)
Memindai seluruh antarmuka utama terhadap standar kontras warna, pembaca layar (*screen reader*), dan navigasi keyboard **WCAG 2.1 AA** sebelum proses build lolos ke tahap rilis.

### 5. Analisis Statis, Kinerja & Uji Beban

* **Analisis Statis (`Larastan / PHPStan` + `tsc`)**: Menegakkan keselarasan tipe antara backend PHP dan frontend TypeScript dengan standar nol kesalahan pengetikan (*zero type-error*).
* **Kinerja Antarmuka Sisi Klien (`Lighthouse CI` + `RUM Staging`)**:
  * Memvalidasi standar kecepatan: *cold load* $\le 3,5\text{ detik}$ (Approval Inbox $\le 3,0\text{ detik}$ pada profil 4G) dan *warm load* $p95 \le 2,0\text{ detik}$.
  * Membandingkan hasil lab dengan data telemetri RUM (*Real User Monitoring*) dari lingkungan staging pada perangkat acuan Gate 5 (Samsung Galaxy Tab A9, RAM 4 GB, Android 13). Selisih lab vs lapangan $> 30\%$ otomatis memicu investigasi akar masalah (*RCA*).
* **Uji Beban & Throughput Kritis (`Grafana k6`)**:
  * **Simulasi 200 Tablet POS Aktif (Jitter 1–10 Detik)**: Menguji ketahanan sinkronisasi massal dengan target *throughput* $\ge 500\text{ Transaksi/Detik (TPS)}$ melalui rentang $20\text{--}50\text{ Batch HTTP RPS}$ (1 batch membawa hingga 25 transaksi).
  * **Uji Kapasitas Ingestion API**: Menguji endpoint `/api/pos/sync` secara berkelanjutan dengan target $\ge 500\text{ RPS}$ (ACK 202).
  * **Pemisahan SLA Latensi**:
    * *Ingestion ACK SLA*: Waktu penulisan durable write ke `pos_sync_inbox` hingga penerbitan respons HTTP `202 Accepted` wajib mencapai $p95 \le 500\text{ ms}$ dengan tingkat kesalahan 0%.
    * *Async Processing SLA*: Pemrosesan batch oleh antrean worker Horizon hingga status transaksi berubah menjadi `COMMITTED` wajib mencapai $p95 \le 5\text{ detik}$.
  * **Konkurensi Approval**: Memastikan 100 approver simultan pada antrean Approval Inbox berjalan lancar tanpa mengalami kebuntuan (*deadlock*).
* **Target Pemulihan Bencana (*RPO & RTO Targets*)**:
  * **RPO $\le$ 5 Menit**: Didukung oleh arsip berkelanjutan PostgreSQL WAL dan Point-in-Time Recovery (PITR).
  * **RTO $\le$ 60 Menit**: Batas waktu pemulihan penuh kluster basis data pasca kegagalan infrastruktur.

---

## Spesifikasi *Test Harness* Internal

Untuk menghindari duplikasi kode pengujian dan menjamin konsistensi verifikasi keamanan, repositori menyediakan tiga *Test Harness* standar:

| Nama *Test Harness* | Lokasi & Kerangka Kerja | Cakupan Verifikasi Otomatis |
|---|---|---|
| **`RlsAndSodTestHarness`** | `backend/tests/Support/RlsAndSodTestHarness.php`<br>(`Pest PHP v3`) | • Mengeksekusi satu skenario transaksi secara berurutan pada dua tenant berbeda (`Tenant A` & `Tenant B`) dan memverifikasi isolasi baris `FORCE ROW LEVEL SECURITY`.<br>• Menguji matriks izin lintas **9 role PostgreSQL** (`app_migrator`, `app_runtime`, `app_audit_writer`, `app_compliance_worker`, `app_auth_lookup`, `app_platform_auth`, `app_platform_cms`, `app_super_admin`, dan `japra_owner` `NOLOGIN`), termasuk policy `SELECT` pra-login `app_auth_lookup` pada `users`, redaksi PII `UPDATE` `activity_logs` oleh `app_compliance_worker`, dan isolasi hapus `is_sample_data = true`.<br>• Memvalidasi struktur 8 atribut JSON *Structured Block Payload* untuk setiap `RuleCode` dan `SecurityErrorCode`. |
| **`OctaneStateLeakHarness`** | `backend/tests/Support/OctaneStateLeakHarness.php`<br>(`Pest PHP v3`) | • Menyimulasikan eksekusi *request* beruntun dalam satu proses worker FrankenPHP/Octane lintas domain (`app.japra.com`, `admin.japra.com`, `pos.japra.com`).<br>• Memastikan tidak ada variabel statis, sesi cookie, koneksi `pgsql_read`/`pgsql_write`, atau `app.current_tenant_id` yang bocor ke *request* berikutnya. |
| **`OfflinePosSyncHarness`** | `frontend/apps/web-pos/test/harness/OfflinePosSyncHarness.ts`<br>(`Vitest` + `Playwright`) | • Membangkitkan pasangan kunci `ECDSA P-256`, tanda tangan header `X-POS-DPoP`, dan batch struk `UUIDv7` di `fake-indexeddb`.<br>• Menyimulasikan skenario batas: masa offline 72 jam vs 7 hari, manipulasi waktu sistem (`DEVICE_CLOCK_TAMPERED`), penggunaan PIN manajer yang telah dicabut (`REVOKED_MANAGER_PIN_USED_OFFLINE`), ekspor berkas terenkripsi `.japra-pos-backup`, serta resolusi selektif `Delete-After-Commit`. |
