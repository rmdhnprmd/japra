# §5 Jaminan Transaksi: ACID & 3 Lapis Idempotency – JapraERP

> Bagian dari: [Tech Stack & Arsitektur Monorepo – JapraERP](./00-Tech%20Stack%20%26%20Arsitektur%20Monorepo%20%E2%80%93%20JapraERP.md)

> [!IMPORTANT]
> **Ketergantungan Prasyarat Gate 1 (PRD Bab 13.1)**:  
> Tim teknis belum boleh membekukan skema buku besar dan database sebelum akuntan eksternal dan konsultan hukum menyetujui: model keseimbangan jurnal (PSAK 202), rekening perantara transfer antar-cabang, perlakuan Faktur Pajak/PPN atas transaksi POS offline lintas periode, penyesuaian HPP saldo negatif, serta skema pseudonimisasi data pribadi.

---

## 1. Empat Pilar ACID

Sistem menerapkan transaksi ACID pada seluruh operasi data:

### 1. Atomicity (Keutuhan Transaksi)
* Setiap mutasi multi-tabel (Persetujuan PO, Transfer Cabang, Verifikasi AR, Sinkronisasi POS, dan Finalisasi Payroll) dibungkus dalam blok `DB::transaction(function () { ... })`.
* Kegagalan pada salah satu langkah otomatis memicu pembatalan menyeluruh (`ROLLBACK` 100%).

### 2. Consistency (Kekekalan Aturan Bisnis)
PostgreSQL menegakkan integritas data secara ketat:
* **Keseimbangan Buku Besar**: Mesin database menolak jurnal yang tidak seimbang (`SUM(debit) == SUM(credit)`).
* **Nir-Hapus Permanen (*Zero Hard-Delete*)**: Tabel finansial bersifat kekal (*append-only*). Database memblokir perintah `UPDATE` dan `DELETE` pada `journal_entries`, `journal_entry_lines`, `stock_movements`, `pos_orders`, `pos_order_lines`, `pos_shift_events`, dan `activity_logs`.
* **Koreksi Transaksi**: Sistem membukukan koreksi hanya melalui dokumen *Void*, *Credit Note*, atau Jurnal Pembalik (*Reversal Journal*).
* **Pemisahan Status Operasional POS**: Transisi status shift kasir dicatat di tabel riwayat `pos_shift_events`. Hasil audit anomali struk offline dicatat di tabel `pos_order_anomaly_audits` agar baris `pos_orders` tidak pernah dimutasi.
* **Kepatuhan Privasi (UU PDP) & Retensi Pajak (UU KUP)**:
  * Sistem memisahkan identitas pribadi menggunakan teknik pseudonimisasi: join internal memakai `pseudonym_id` berbasis `HMAC-SHA256(secret_tenant, nilai_PII)`.
  * Tampilan antarmuka publik dan ekspor data menggunakan token acak per-rekaman (`Redacted-[UUIDv7]`).
  * Prosedur kepatuhan meredaksi cuplikan data pribadi pada kolom `JSONB` melalui sesi khusus (`SET LOCAL app.allow_pii_redaction = 'true'`).
  * Data identitas fiskal (NIK/NPWP) diisolasi ke dalam tabel terenkripsi `tax_compliance_vault` untuk memenuhi masa retensi pajak 10 tahun tanpa menghapus riwayat transaksi.

### 3. Isolation (Pemisahan Transaksi Konkuren)
Sistem mencegah tabrakan data serentak menggunakan penguncian baris pesimistik (*Pessimistic Row Locking* via `->lockForUpdate()` / `SELECT ... FOR UPDATE`):
* Mengunci alokasi stok saat status berpindah dari `Available` ke `In-Transit Stock`.
* Membekukan saldo `counted_at_snapshot_qty` pada *Stock Opname* dan mengantrekan transaksi POS offline terdahulu ke `opname_concurrent_offline_reviews`.
* Mengunci baris transaksi keuangan saat tombol `Approve` ditekan. Transaksi konkuren kedua wajib mengantre hingga transaksi pertama tuntas.

### 4. Durability (Daya Tahan Data)
* **Sisi Server**: Mengandalkan PostgreSQL *Write-Ahead Logging* (WAL) dan pemulihan berbasis waktu (*Point-in-Time Recovery* / PITR).
* **Sisi Klien POS**: Menyimpan transaksi offline di IndexedDB (`Dexie.js`) dengan izin penyimpanan persisten (`navigator.storage.persist()`) agar data struk tidak hilang saat perangkat kehabisan daya.

### 5. Kontrak *Event-Driven* Internal: *After-Commit Dispatch* & *Durable Inbox*
Sistem menggabungkan jaminan transaksi ACID dengan pemrosesan asinkron melalui dua aturan tegas:
* **Kewajiban `ShouldDispatchAfterCommit`**: Seluruh *Domain Event*, *Listener*, *Notification* (termasuk tantangan Auditor Email dan peringatan `SINGLE_OWNER_OVERRIDE`), *Broadcast Event* WebSocket Reverb (`PosBatchCommittedEvent`, `PosPaymentReceivedEvent`), serta *Queued Job* Horizon wajib mengimplementasikan kontrak `ShouldDispatchAfterCommit` (atau `->afterCommit()`). Laravel menahan pengiriman event ke Redis hingga transaksi PostgreSQL berhasil mengeksekusi `COMMIT`. Jika transaksi mengalami `ROLLBACK`, seluruh event dalam transaksi tersebut dibatalkan otomatis sehingga tidak pernah terjadi pengiriman notifikasi palsu (*phantom event*).
* **Pola *Durable Inbox Before ACK***: Untuk event eksternal berfrekuensi tinggi—sinkronisasi batch POS offline (`pos_sync_inbox`) dan webhook pembayaran Xendit (`payment_webhook_events`)—sistem menyimpan payload mentah ke tabel PostgreSQL terlebih dahulu sebelum membalas klien dengan HTTP `202 Accepted` / `200 OK` ($\le 500\text{ ms}$). Worker Horizon kemudian memproses baris inbox tersebut secara idempoten di latar belakang.

---

## 2. Tiga Lapis Idempotensi (Pencegahan Duplikasi)

Sistem memastikan setiap transaksi fisik dan batch pengiriman jaringan hanya diproses **tepat satu kali**:

```mermaid
flowchart TD
    A["Klien POS / Web"] -->|1. Idempotency-Key Header + UI Lock| B["Lapis 1: Frontend"]
    B -->|2. Redis Lock 120s & Response Cache 24h| C["Lapis 2: Middleware & Horizon"]
    C -->|3. Unique Constraint PostgreSQL| D["Lapis 3: Database Engine"]
```

### Lapis 1 – Antarmuka Frontend & Payload Data
1. **Penguncian Tombol Aksi**: Tombol persetujuan dan eksekusi kasir langsung berstatus *disabled* dan menampilkan indikator *loading* pada klik pertama.
2. **Pemisahan Kunci Jaringan vs Kunci Bisnis**:
   * **Header `Idempotency-Key: <UUIDv7>` (Kunci Jaringan)**: Unik per-request HTTP untuk mengamankan pengiriman batch (hingga 25 transaksi POS). Kunci ini menangani pengiriman ulang akibat gangguan koneksi.
   * **Atribut `client_generated_uuid` (Kunci Transaksi Bisnis)**: Unik per-transaksi fisik (UUIDv7 berurutan waktu). Kunci ini tertanam permanen pada payload penjualan atau pembukaan shift agar transaksi fisik tidak terbukukan ganda ke buku besar, meskipun dikirim ulang dalam batch berbeda.

### Lapis 2 – Middleware Laravel, Redis Lock & Durable Inbox
1. **Pencegahan Request Ganda**:
   * Middleware memeriksa `Idempotency-Key` di Redis (`Cache::lock` dengan batas waktu *lock timeout* **120 detik**).
   * Request konkuren yang masuk saat request pertama masih berjalan ditolak dengan kode `409 Conflict`.
   * Jika request pertama telah selesai dan klien mengirim ulang, Laravel mengembalikan salinan respons dari Redis (*Response Cache TTL* **24 jam** / 86.400 detik) tanpa memproses ulang pemotongan stok atau jurnal.
2. **Kotak Masuk Persisten Sebelum ACK (*Durable Inbox Before ACK*)**:
   * Pada sinkronisasi POS offline (`/api/pos/sync`), server menulis seluruh batch payload ke tabel `pos_sync_inbox` sebelum merespons dengan `202 Accepted (ACK)`.
   * Pengiriman ulang dengan `batch_idempotency_key` yang sama mengembalikan status batch aktif (`POS_SYNC_DUPLICATE_BATCH`, HTTP 200).
   * Frontend POS membersihkan data lokal di IndexedDB secara deterministik:
     * Menghapus seluruh struk dalam batch jika status `inbox_status === 'COMMITTED'` atau `'RESOLVED'`.
     * Menghapus struk gagal yang telah mencapai status akhir di `pos_sync_failed_items` (`RESOLVED_COMMITTED` atau `DISCARDED_SUSPENSE`).
     * Memindahkan struk yang telah diselamatkan via `POST /api/pos/import-backup` ke arsip lokal `QUARANTINED_ARCHIVED` dan menghapusnya dari antrean aktif.
     * Jika status `inbox_status === 'FAILED'`, frontend hanya mempertahankan item berstatus `FAILED_PENDING` atau `RESUBMITTED` hingga batch pengganti sukses berkomit.
3. **Penguncian Terdistribusi Ingestion POS (*Redlock*)**:
   * Server mengakuisisi kunci Redis per-struk: `lock:pos_order_ingest:{tenant_id}:{client_generated_uuid}` (TTL **30 detik**) sebelum menulis ke `pos_orders` atau `pos_quarantined_items`.
   * Proses konkuren yang mendeteksi kunci aktif otomatis berhenti dan mengembalikan status idempoten tanpa mencatat duplikasi.

> **Catatan Optimistic Lock**: Benturan status persetujuan `APPROVAL_STATE_CONFLICT` (HTTP 409) tidak melalui middleware idempotensi, melainkan ditangani melalui mekanisme *optimistic locking* pada antrean Approval Inbox (PRD §6.3).

### Lapis 3 – Batasan Unik Mesin Basis Data (PostgreSQL)
Sebagai benteng pertahanan terakhir, PostgreSQL menegakkan batasan indeks unik:
* **`UNIQUE (tenant_id, batch_idempotency_key)`** pada tabel `pos_sync_inbox`: Mengunci keunikan batch pengiriman jaringan.
* **`UNIQUE (tenant_id, pos_sync_inbox_id, client_generated_uuid)`** pada `pos_sync_failed_items` dan **`UNIQUE (tenant_id, client_generated_uuid)`** pada `pos_quarantined_items`: Mencegah benturan antara sinkronisasi online reguler dan unggahan cadangan darurat.
* **`UNIQUE (tenant_id, client_generated_uuid)`** pada tabel `pos_orders` dan `pos_shifts`: Menjamin keunikan transaksi bisnis fisik.
* **`UNIQUE (tenant_id, idempotency_key)`** pada tabel mutasi keuangan ERP.
