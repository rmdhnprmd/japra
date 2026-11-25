> **Bagian dari**: [PRD UI/UX – ERP/POS SaaS Multi-Cabang](./00-index-dan-changelog.md)  
> **Navigasi**: ← [03-alur-onboarding-dashboard-dan-approval.md](./03-alur-onboarding-dashboard-dan-approval.md) | [📋 Indeks Utama PRD](./00-index-dan-changelog.md) | [05-alur-inventory-purchasing-finance-payroll.md](./05-alur-inventory-purchasing-finance-payroll.md) →

## 6.5 Aplikasi Kasir POS & Ketahanan Mode Offline

Aplikasi kasir beroperasi dalam mode layar penuh (*full-screen PWA*) pada domain `pos.japra.com`. Desain antarmuka dioptimalkan untuk perangkat tablet dan desktop dengan target sentuh besar dan pintasan pemindai kode batang.

---

### Navigasi Masuk & Pertukaran Sesi Lintas Domain

Sistem mengisolasi cookie sesi antara portal ERP (`app.japra.com`) dan terminal kasir (`pos.japra.com`):

1. **Peran Kasir Murni**:  
   Kasir masuk langsung di `pos.japra.com/login`. Jika kasir masuk melalui `app.japra.com/login`, server menerbitkan **One-Time Auth Handoff Code** (UUIDv7, TTL 60 detik) via `POST /api/auth/pos-handoff`. Peramban dialihkan ke `pos.japra.com/pos/register`, menghapus parameter kode dari bilah URL via `history.replaceState()`, dan menukarkannya via `POST /api/pos/auth/exchange-handoff`. Antarmuka kasir meniadakan sidebar ERP; seluruh menu operasional terpasang pada Top Bar dan laci navigasi internal POS.
2. **Manajer Cabang (Akses Ganda ERP & POS)**:  
   Saat Manajer membuka kasir atau memulai pergantian shift (*Cover Shift*) dari portal ERP, sistem menukarkan tiket sesi yang sama. Bilah atas POS menyediakan tombol navigasi kembali: **`"← Back to Branch Workspace"`**.
3. **Tenant Admin (Mode Evaluasi Trial Sandbox)**:  
   Ketika pemilik memilih simulasi peran `Kasir POS` pada masa uji coba, server mem-provision terminal virtual sementara (**`SANDBOX-POS-01`**, `is_sandbox = true`) tanpa mengurangi kuota fisik tablet. Bilah atas kasir menyediakan tombol **`"← Back to ERP Sandbox"`**. Begitu paket berbayar aktif, sistem otomatis menutup shift terbuka dan menonaktifkan terminal virtual tersebut menjadi `DECOMMISSIONED`.

---

### Ketahanan Mode Offline Wajib (Hingga 72 Jam)

Kasir tetap dapat memproses transaksi penjualan saat koneksi internet terputus. Data transaksi tersinkronisasi otomatis ke server begitu jaringan pulih:

* **Fitur yang Berfungsi Normal Saat Offline**:  
  Membuka dan menutup kasir (*Open/Close Register*), penjualan tunai, penahanan nota (*hold bill*), pencetakan struk thermal, pengecekan katalog produk lokal, serta pembatalan transaksi (*void*) pada shift berjalan menggunakan verifikasi PIN lokal Manajer Cabang.
* **Fitur yang Memerlukan Koneksi Online**:  
  Pembayaran digital non-tunai (QRIS Dinamis, kartu debit/kredit, e-wallet), penukaran poin loyalitas pelanggan (*CRM & Loyalty*), pengembalian dana (*refund*) lintas shift, otorisasi eskalasi jarak jauh, dan laporan konsolidasi multi-cabang. Tombol menonaktifkan interaksi saat offline dengan pesan: *"Requires internet connection"*.
* **Penanganan QRIS Putus Jaringan (`QRIS_NETWORK_UNVERIFIED`)**:
  Jika koneksi terputus saat kasir menunggu konfirmasi webhook Xendit (`PAYMENT_PENDING`), terminal masuk ke modal **`QRIS_NETWORK_UNVERIFIED`** dan memblokir penutupan paksa tanpa konfirmasi. Modal menyediakan dua aksi: **`Cek Status Ulang`** (setelah koneksi pulih) dan **`Batalkan QRIS & Ganti Tunai`**. Setiap pembatalan QRIS ke Tunai **wajib menggunakan Step-Up PIN Manajer Cabang** (`0` pengecualian ambang), melampirkan `aborted_qris_intent_id` pada order tunai baru di `offline_orders`, dan mencatat event audit **`QRIS_OFFLINE_ABORT_FALLBACK`**.
* **Kunci Layar Otomatis (*Idle Lock Screen* 15 Menit)**:
  Setelah `15 menit` tanpa aktivitas input, terminal POS menampilkan overlay **PIN Unlock** tanpa menghapus item keranjang aktif (`usePosCartStore` yang dipersistenkan lokal hingga shift ditutup), disertai tombol cepat **`Ganti Kasir / Request Manager Cover Shift (12 jam)`**.
* **Indikator Status Jaringan**:  
  Bilah atas kasir menampilkan tiga status koneksi aktif: **`Online`** (Hijau), **`Offline`** (Kuning), dan **`Syncing`** (Biru berputar), lengkap dengan jumlah antrean nota yang menunggu pengiriman.

---

### Protokol Idempotensi Dua Lapis & Kotak Masuk Persisten

Sistem menjamin keutuhan data transaksi offline tanpa risiko duplikasi atau data hilang:

```mermaid
flowchart TD
    subgraph POS["Terminal Tablet Klien (web-pos)"]
        O1["Catat Transaksi Fisik di IndexedDB<br>Kunci: <b>client_generated_uuid</b> (UUIDv7)"]
        O2["Kemas Batch (Maks 25 Transaksi)<br>Kunci: <b>Idempotency-Key</b> (UUIDv7)"]
        O3["Kirim HTTP POST /api/pos/sync"]
    end

    subgraph Server["Server Backend & Database (PostgreSQL)"]
        S1["Simpan Payload Mentah ke <b>pos_sync_inbox</b><br>UNIQUE (tenant_id, batch_idempotency_key)"]
        S2["Kirim Konfirmasi: <b>HTTP 202 Accepted (ACK)</b>"]
        S3["Worker Horizon Memproses Per-Struk<br>UNIQUE (tenant_id, client_generated_uuid)"]
        S4["Posting Jurnal GL & Potong Kartu Stok"]
    end

    O1 --> O2 --> O3 --> S1 --> S2
    S1 --> S3 --> S4
    S2 -.->|Catat sync_acked_at| O3
    S4 -.->|WebSocket / Polling: COMMITTED| O1
```

1. **Format Identifikasi Waktu Nyata**: Seluruh ekosistem menggunakan **UUIDv7** sebagai format identifikasi transaksi berurutan waktu.
2. **Pemisahan Kunci Transport vs Kunci Transaksi Bisnis**:
   * **`Idempotency-Key` (Header HTTP)**: Kunci per-batch transport jaringan (menampung hingga 25 transaksi). Mengamankan pengiriman dari gangguan *timeout* koneksi.
   * **`client_generated_uuid` (Body Payload)**: Kunci unik permanen per-transaksi bisnis fisik di PostgreSQL (`UNIQUE (tenant_id, client_generated_uuid)`). Mencegah posting ganda ke buku besar sekalipun dikirim ulang dalam batch berbeda.
3. **Penyimpanan Tahan Banting Sebelum Konfirmasi (*Durable Inbox Before ACK*)**:  
   Backend wajib menyimpan seluruh batch payload ke tabel `pos_sync_inbox` di PostgreSQL sebelum membalas klien dengan respons **HTTP `202 Accepted`**. Redis Horizon hanya berfungsi sebagai mesin antrean pemrosesan asinkron, bukan media penyimpanan primer.
4. **Protokol Hapus Setelah Komit (*Delete-After-Commit*)**:  
   Klien POS **tidak menghapus data lokal** saat menerima respon awal 202 ACK. Antrean transaksi lokal di IndexedDB baru dihapus permanen setelah status transaksi terverifikasi definitif menjadi `COMMITTED` atau `RESOLVED`.
5. **Kebijakan Pengiriman Ulang (*Retry Policy*)**:  
   Klien mengulang pengiriman antrean gagal menggunakan algoritma eksponensial ber-jitter:
   $$\text{Jeda Retry} = \min(300\text{ detik}, (\text{base\_delay} \times 2^{\text{attempt}})) + \text{jitter}(1\text{--}10\text{ detik})$$

---

### Penanganan Struk Gagal & Pusat Resolusi Sinkronisasi (*Sync Resolution Center*)

Transaksi berstatus `Failed` terjadi apabila server menolak data akibat galat permanen (misalnya ketidaksesuaian master data atau korupsi payload). 

1. **Isolasi Granular Per-Struk & Rekonsiliasi Antrean**:  
   Jika sebagian struk dalam batch gagal validasi, server tetap membukukan transaksi sah secara individual ke buku besar dan mencatat struk gagal ke **`pos_sync_failed_items`** (`status = 'FAILED_PENDING'`), sementara batch induk ditandai `FAILED`. Baik respons `GET /api/pos/sync/batch/{id}` maupun `POST /api/pos/heartbeat` mengembalikan tiga larik kanonik untuk sinkronisasi IndexedDB: `committed_client_uuids` (dibukukan permanen, langsung dihapus dari antrean lokal), `resolved_client_uuids` (struk gagal yang sudah diselesaikan atau dikecualikan), dan `quarantined_acknowledged_uuids` (struk karantina yang sudah diakui server), sambil menahan item gagal yang tersisa agar kasir atau Manajer menindaklanjuti secara selektif.
2. **Tiga Tindakan Resolusi Manajer Cabang di Portal ERP**:
   * **`Retry with Master Data Sync`**: Menyegarkan pemetaan master data katalog terbaru di server dan menjadwalkan ulang pemrosesan dengan kunci batch baru (`batch_idempotency_key` baru).
   * **`Edit Mapping & Re-submit`**: Mengoreksi pemetaan non-finansial (misal menghubungkan barcode terhapus ke SKU aktif pengganti) tanpa mengubah nominal uang fisik struk, lalu memproses ulang via worker Horizon.
   * **`Discard with Suspense Journal`**: Membatalkan struk gagal secara permanen. Sistem otomatis: (a) memindahkan nominal uang kas fisik ke akun penampung operasional **`Disputed Offline POS Transactions / Suspense`**, dan (b) menerbitkan tugas *Ad-hoc Stock Opname* untuk merekonsiliasi fisik barang yang keluar dari toko.
3. **Eskalasi Cover Shift**: Jika transaksi gagal terjadi pada sesi *Cover Shift* milik Manajer Cabang sendiri, wewenang resolusi otomatis dialihkan ke antrean persetujuan Tenant Admin.

---

### Audit Anomali Harga & Resolusi Selisih Kas

1. **Integritas Snapshot Nilai Transaksi**:  
   Payload sinkronisasi wajib menyertakan snapshot harga satuan dan tarif pajak saat transaksi terjadi (`unit_price_snapshot`, `tax_rate_snapshot`). Server membukukan transaksi sesuai nilai struk fisik agar kas laci tetap seimbang.
2. **Penanda Anomali (*Anomaly Flag – Needs Audit*) & Konflik QRIS Dua Arah (`QRIS_LATE_SETTLEMENT_CONFLICT`)**:  
   Jika server mendeteksi penyimpangan harga, diskon offline tak wajar, transaksi ber-kalibrasi jam manual (`FLAG_MANUAL_CLOCK_CALIBRATED`), atau konflik pembayaran ganda QRIS vs fallback Tunai (`QRIS_LATE_SETTLEMENT_CONFLICT`), server memasukkan baris ke tabel `pos_order_anomaly_audits` (`status = 'PENDING_AUDIT'`) serta mengirim notifikasi ke Manajer Cabang dan Tenant Admin. Konflik QRIS ditangani secara deterministik di kedua arah tanpa memutasi `pos_orders` dan tanpa menggandakan *Sales Revenue* maupun pemotongan stok:
   * **Kasus A (Tunai Tersinkron Dulu, Webhook QRIS `SETTLED` Menyusul)**: Worker webhook membiarkan `pos_orders` tunai *immutable* dan membukukan jurnal suspens: `Debit: Xendit Clearing` (net settlement) + `Debit: Biaya MDR Gateway`, `Credit: Kewajiban Kelebihan Bayar Pembeli` (bruto QRIS).
   * **Kasus B (Webhook QRIS `SETTLED` Tiba Saat Tablet Offline, Fallback Tunai Tersinkron Belakangan)**: Worker `pos_sync_inbox` mendeteksi `aborted_qris_intent_id` sudah berstatus `SETTLED` (dan `pos_orders` QRIS sudah terbentuk), sehingga **tidak membuat `pos_orders` kedua atau memotong stok ulang**, melainkan membukukan kas fisik laci ke suspens (`Debit: Kas Laci POS`, `Credit: Kewajiban Kelebihan Bayar Pembeli`) dan menyisipkan baris `QRIS_LATE_SETTLEMENT_CONFLICT` (`PENDING_AUDIT`).
3. **Empat Aksi Resolusi Anomali (`pos_order_anomaly_audits`)**:
   * **`Accept Variance as Promotional Discount`**: Menyetujui selisih harga offline sebagai beban diskon promosi toko (`AUDITED_ACCEPTED`).
   * **`Charge Variance to Staff Receivable`**: Membebankan selisih diskon tidak sah ke akun Piutang Karyawan (`Employee Receivable / Cashier Shortage Claim`) untuk dipotong pada siklus penggajian berikutnya (`CHARGED_TO_STAFF_RECEIVABLE`).
   * **`Refund Excess QRIS Settlement`**: Memproses pengembalian dana QRIS kepada pembeli via Xendit/transfer bank (`RESOLVED_REFUNDED`; jurnal `Debit: Kewajiban Kelebihan Bayar Pembeli`, `Credit: Xendit Clearing / Bank`).
   * **`Reverse Cash Drawer Entry`**: Mengembalikan kas tunai dari laci POS kepada pembeli dengan berita acara serah-terima (`RESOLVED_CASH_REVERSED`; jurnal `Debit: Kewajiban Kelebihan Bayar Pembeli`, `Credit: Kas Laci POS`).
4. **Perlakuan Stok Negatif Sementara**:  
   Server tidak boleh menolak transaksi penjualan fisik karena stok di server habis. Server menerima transaksi dengan status **`Negative stock – needs reconciliation`**, lalu Staf Gudang dan Manajer Cabang melakukan penyesuaian fisik persediaan.

---

### Tata Kelola Perangkat saat Akun Tertangguh (*Hard Suspended*)

Jika akun tenant beralih ke status *Hard Suspended*, sistem membatasi operasional kasir secara ketat:

* **Penolakan Sinkronisasi Reguler**: Endpoint `/api/pos/sync` menolak pengiriman batch baru dengan kode HTTP 403 `SUBSCRIPTION_HARD_SUSPENDED`.
* **Penyimpanan Lokal Terkunci**: Aplikasi kasir tidak menghapus data offline dari IndexedDB, melainkan menampilkan banner: *"Workspace is hard-suspended. Offline transactions remain safely stored locally. Settle subscription payment to resume synchronization."*
* **Dua Jalur Penyelesaian**:
  * **Jalur A (Perangkat Sehat)**:  
    1. *Auto-Sync Pasca-Reaktivasi*: Jika penangguhan $> 7\text{ hari}$, Manajer melakukan otorisasi ulang kredensial login untuk memperbarui token perangkat. Transaksi $\le 30\text{ hari}$ dibukukan ke periode terbuka saat ini; transaksi $> 30\text{ hari}$ dialihkan ke karantina (`OFFLINE_TRANSACTION_STALE_AUDIT_REQUIRED`).  
    2. *Impor Cadangan Manual*: Tenant Admin mengunduh cadangan terenkripsi `.japra-pos-backup` dari tablet dan mengunggahnya via portal ERP (`POST /api/pos/import-backup`, bebas dari blokir Hard Suspended) ke tabel karantina `quarantined_offline_batches`.
  * **Jalur B (Perangkat Hilang / Rusak Fisik)**:  
    Tenant Admin menjalankan aksi **`Force Decommission Lost POS Device`**. Server mencabut token perangkat secara permanen, menutup paksa shift gantung (`FORCE_CLOSED`), dan mengalihkan antrean transaksi ke karantina (`POS_DEVICE_DECOMMISSIONED`). Klien tablet menghentikan seluruh siklus retry dan mengunci layar dengan *Hard Lock Overlay*.

---

### Keamanan Kriptografi Offline & Pembatasan Kuota (*Quota Lease*)

1. **Standar Penurunan Kunci Web Crypto**:  
   Verifikasi PIN offline menggunakan **`PBKDF2-HMAC-SHA256` dengan minimal 600.000 iterasi** dan salt unik per perangkat guna menurunkan kunci `CryptoKey AES-GCM 256-bit` (`extractable: false`). Verifikasi WebAuthn/TPM diaktifkan secara kondisional pada tablet yang mendukung perangkat keras keamanan.
2. **Perlindungan Manipulasi Jam (*Anti-Clock Tampering*)**:  
   * **Deteksi Lokal**: Aplikasi menyimpan `max_local_timestamp`. Jika jam tablet melompat mundur $> 300\text{ detik}$ (misalnya saat baterai habis total dan jam RTC reset ke 1970), aplikasi mengunci diri ke status **`DEVICE_CLOCK_TAMPERED`**.
   * **Mode Kalibrasi Jam Darurat Offline**: Manajer Cabang dapat membuka blokir jam tanpa internet dengan memasukkan: (a) PIN Manajer 6 digit, (b) kunci darurat fisik EOEK 16 karakter, dan (c) input tanggal/jam lokal manual toko. Setiap transaksi yang dibuat selama mode kalibrasi diberi penanda audit `FLAG_MANUAL_CLOCK_CALIBRATED`, otomatis masuk ke tabel `pos_order_anomaly_audits` (`PENDING_AUDIT`) saat sinkronisasi, dan **menahan `Pre-Lock Period Guard` (`PRE_LOCK_PENDING_ANOMALIES`)** hingga diaudit oleh Manajer Cabang atau Tenant Admin.
   * **Validasi Server**: Saat sinkronisasi, server menolak batch jika jam tablet berselisih $> 15\text{ menit}$ dari jam NTP server tanpa bukti kalibrasi yang sah.
3. **Alokasi Kuota Offline Bertanda Tangan Server (*Multi-Shift Quota Lease*)**:  
   Tindakan pembatalan dan diskon manual saat offline dibatasi ketat:
   * **Batas Void Offline**: Maksimal **3 item per shift** dan akumulasi nominal void $\le \text{Rp 200.000 per shift}$.
   * **Batas Diskon Manual Offline**: Maksimal **10% dari nilai bruto struk** dan akumulasi nominal diskon $\le \text{Rp 300.000 per shift}$.
   * **Cadangan Multi-Shift (Hingga 8 Shift / 72 Jam)**: Server menerbitkan paket lease bertanda tangan untuk 8 shift berturut-turut. Jika shift ke-9 dibuka sebelum internet pulih, transaksi penjualan tunai tetap berjalan dengan kuota void dan diskon manual offline sebesar nol.
   * ***Zero Void/Discount Quota Fallback Banner*** **($\le 72\text{ Jam}$)**: Ketika kuota void atau diskon manual offline habis sementara masa lease $\le 72\text{ jam}$ masih berlaku, terminal menampilkan *banner* peringatan kuning persisten dan mengunci aksi void/diskon manual offline, tetapi transaksi penjualan tunai reguler tetap berjalan.
   * ***72-Hour Offline Sales Lock Banner*** **($> 72\text{ Jam}$ / Kapasitas Habis)**: Ketika batas durasi 72 jam terlampaui atau kapasitas transaksi penjualan offline habis (`quota_remaining === 0`), terminal menonaktifkan tombol **`Buat Transaksi Baru`**, menampilkan *banner* merah persisten berisi panduan sinkronisasi ulang, dan mempertahankan akses baca saja ke **`Antrean Lokal & Ringkasan Shift`**.
   * ***Offline Shift Handoff* (`SHIFT_CLOSED_OFFLINE`)**: Kasir A dapat menutup shift saat offline; Dexie menghitung ekspektasi kas dari `offline_orders`, mencetak Z-Report sementara lokal, dan mengantrekan event **`SHIFT_CLOSED_OFFLINE`** ke `pos_sync_inbox` agar Kasir B dapat membuka shift baru. Penguncian periode akuntansi tetap diblokir (`PRE_LOCK_POS_OPEN_SHIFT` / `PRE_LOCK_UNSYNCED_OFFLINE_TX`) sampai seluruh sinkronisasi perangkat tuntas.
4. **Penyelarasan Masa Aktif Token Perangkat (7 Hari) vs Batas Penjualan (72 Jam)**:  
   * Batas **72 jam** adalah batas penghentian penjualan baru (*sales lock*).
   * Token perangkat dan cache PIN offline tetap berlaku hingga **7 hari kalender**. Dalam rentang hari ke-4 hingga hari ke-7, kasir tetap dapat menjalankan penutupan kasir (*Close Register*) dan mengekspor cadangan darurat `.japra-pos-backup`.
   * Pasca-hari ke-7, perangkat mengunci total dan mewajibkan autentikasi online atau penggunaan kunci darurat **EOEK** (*Emergency Offline Export Key* 16 karakter fisik) untuk mengekstrak data cadangan ke media penyimpanan USB.

---

### Alur Kerja Manajer Merangkap Kasir (*Cover Shift*)

1. **Aktivasi Bertenggat Waktu**:  
   Manajer Cabang menginisiasi Cover Shift dari portal ERP atau terminal kasir dengan alasan tertulis. Sesi dibatasi maksimal 12 jam kalender; setelah 12 jam, sistem memblokir penjualan baru (`COVER_SHIFT_EXPIRED`) dan mewajibkan penutupan kasir.
2. **Dua Opsi Penyelesaian Selisih Kas Laci Kasir**:  
   Saat penutupan kasir (*Close Register* reguler maupun *Force Close Shift*), jika terdapat selisih uang tunai fisik (`closing_cash_variance != 0`), antarmuka menyediakan 2 opsi penyelesaian:
   * **`Record as Cash Shortage / Overage Expense`**: Membukukan selisih kurang ke Beban Selisih Kas atau selisih lebih ke Pendapatan Lain-lain.
   * **`Charge Shortage to Staff Receivable`**: Membebankan selisih kurang ke Piutang Karyawan kasir terkait (pemotongan gaji maksimal $\le 50\%$ gaji bruto sesuai PP 36/2021).
3. **Pemisahan Laci & Eskalasi Otomatis ke Tenant Admin**:  
   Sesi Cover Shift menggunakan laci kas terpisah atas nama Manajer Cabang. Setiap selisih kas atau anomali pada sesi Cover Shift **otomatis dieskalasi ke antrean persetujuan Tenant Admin (`Approvals > Needs my decision`)** guna mencegah Manajer memverifikasi selisih kasnya sendiri.

---

### Alur *Refund* Lintas Shift & Retur Barang POS (Wajib Online)

Pengembalian dana lintas shift (*Cross-Shift Refund*) tunduk pada aturan persetujuan dan pembalikan buku besar berikut:

1. **Prasyarat & Otorisasi**: Wajib terhubung online; kasir atau Manajer Cabang mengajukan draf retur (`RFD-{BranchCode}-{Seq}`) yang terikat pada `pos_order_id` asli (maksimal nominal $\le$ nilai struk asal). Seluruh refund lintas shift dieskalasikan ke **Tenant Admin** (`Approvals > Needs my decision`) untuk mencegah manipulasi kas pasca-tutup shift.
2. **Perlakuan Fisik Stok**: Formulir retur menetapkan kondisi barang per baris:
   * **`Return to Available Stock`**: Mengembalikan kuantitas ke stok siap jual cabang dan membalik beban HPP sesuai biaya *Moving Average* transaksi asal (`Debit: Inventory`, `Credit: COGS`).
   * **`Return to Damaged / Quarantine`**: Mencatat barang rusak ke zona karantina tanpa menambah stok siap jual (`Debit: Damaged Goods / Shrinkage Loss`, `Credit: COGS`).
3. **Metode Pengembalian Dana & Jurnal Pembalik**:
   * **Transaksi Asal Tunai**: Dikembalikan dari kas cabang/laci aktif (`Debit: Sales Returns`, `Debit: Utang PPN / PB1`, `Credit: Kas Laci POS / Kas Cabang`).
   * **Transaksi Asal QRIS / Digital**: Diproses melalui **Xendit Refund API** (atau transfer bank cabang terverifikasi bila melampaui jendela refund gateway) dengan jurnal `Debit: Sales Returns`, `Debit: Utang PPN / PB1`, `Credit: Kliring Xendit / Bank Cabang`. Baris `pos_orders` asal tetap *immutable*; refund dicatat sebagai dokumen pembalik terpisah.
