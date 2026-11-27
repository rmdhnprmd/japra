> **Bagian dari**: [PRD UI/UX – ERP/POS SaaS Multi-Cabang](./00-index-dan-changelog.md)  
> **Navigasi**: ← [19-spesifikasi-halaman-staf-gudang.md](./19-spesifikasi-halaman-staf-gudang.md) | [📋 Indeks Utama PRD](./00-index-dan-changelog.md) | [21-spesifikasi-halaman-staf-purchasing.md](./21-spesifikasi-halaman-staf-purchasing.md) →

# Bab 21 (Modul 20): Spesifikasi Halaman & Antarmuka Kasir POS (`pos.japra.com`)

Dokumen ini menetapkan spesifikasi layar, navigasi lokal, interaksi transaksi tunai dan QRIS, pengelolaan shift, cetak struk thermal, serta kontrol ketahanan offline 72 jam untuk peran **Kasir POS (*Cashier*)** pada aplikasi PWA mandiri **`web-pos`** (`pos.japra.com`).

Rujukan silang:
- Mekanisme Offline 72 Jam, Idempotensi, & Cover Shift: [**`04-alur-pos-dan-offline-mode.md`**](./04-alur-pos-dan-offline-mode.md).
- Arsitektur State (`Zustand` + `Dexie.js`) & Kriptografi PIN: [**`Tech 03`**](../tech-stack/03-frontend-dan-state-management.md) dan [**`Tech 06`**](../tech-stack/06-keamanan-realtime-storage.md).
- Integrasi QRIS Dinamis & Konflik Pembayaran: [**`Tech 09`**](../tech-stack/09-integrasi-payment-gateway-xendit.md).
- Desain Visual Master: [**`new_japra.pen`**](../../assets/new_japra.pen) (kanonik `08-Cashier-POS-Sidebar.html`).

---

## 1. Ruang Lingkup Peran & Arsitektur Shell POS

Kasir murni beroperasi penuh di `pos.japra.com` tanpa sidebar ERP dan tanpa akses ke modul back-office (`Sales`, `Purchasing`, `Finance`, `Workspace`). Sistem mengunci sesi ke satu cabang (`users.branch_id NOT NULL`) dan satu perangkat terdaftar (`pos_devices`).

```text
+---------------------------------------------------------------------------------------------------+
| TOP BAR POS (64px) — [≡ Drawer]  Kuta Branch (WITA) | Shift #SH-041 (Sari)                        |
| Status: [● Online / Offline (3 antre) / Syncing]   [← Back to Branch Workspace*]  [🔒 Lock]       |
+---------------------------------------------------------------------------------------------------+
| PANEL KIRI (60%): KATALOG & PINDAI BARCODE          | PANEL KANAN (40%): KERANJANG (usePosCart)   |
| [🔍 Pindai Barcode / Cari SKU (Autofokus) ] [Kat v] | Pelanggan: [Umum / Cari Poin CRM (Online)]  |
| +----------+ +----------+ +----------+ +----------+ | ------------------------------------------- |
| | Kopi 250g| | Susu 1L  | | Roti Twr | | Air 600ml| | 1. Kopi 250g (Pcs)   [- 2 +]     Rp 70.000  |
| | Rp 35.000| | Rp 22.000| | Rp 18.000| | Rp 5.000 | | 2. Susu 1L   (Krt v) [- 1 +]    Rp 240.000  |
| | Stok: 42 | | Stok: 18 | | Stok: 9  | | Stok: 120| | ------------------------------------------- |
| +----------+ +----------+ +----------+ +----------+ | Subtotal                         Rp 310.000 |
|                                                     | Diskon / Voucher [Terapkan]           Rp 0  |
|                                                     | Pajak (PPN 11% / PB1 10%)         Rp 34.100 |
|                                                     | TOTAL                            Rp 344.100 |
|                                                     | [ Hold Bill (F4) ]   [ BAYAR (F9 / Space) ] |
+---------------------------------------------------------------------------------------------------+
*Tombol kembali hanya muncul untuk Manajer Cabang (Cover Shift) atau TA (Trial Sandbox SANDBOX-POS-01).
```

### 1.1 Struktur Drawer Navigasi Lokal POS (`08-Cashier-POS-Sidebar.html`)

Drawer geser kiri (`320px`) memuat 6 rute operasional kasir tanpa polusi badge `View Only` atau `Read Only`:
1. **`Register` (`/pos/register`)**: Layar transaksi utama (katalog, barcode, keranjang, checkout).
2. **`Held Bills` (`/pos/held-bills`)**: Daftar nota ditahan (*hold bill*) tersimpan lokal per shift untuk dilanjutkan (*Resume*) atau dibatalkan.
3. **`Orders & Receipts` (`/pos/orders`)**: Riwayat struk shift aktif (cetak ulang struk, *Same-Shift Void* dengan PIN Manajer, serta pengajuan *Cross-Shift Refund* saat online).
4. **`Shift & Cash Drawer` (`/pos/shift`)**: Status kas awal (*Opening Float*), mutasi kas masuk/keluar operasional (*Cash In/Out* ber-alasan), dan eksekusi **`Close Register`** (*Blind Cash Count*).
5. **`Sync Queue & Backup` (`/pos/sync-queue`)**: Antrean `offline_orders` di Dexie, status `RECEIVED`/`COMMITTED`/`FAILED_PENDING`, pemicu sinkronisasi manual, serta ekspor darurat `.japra-pos-backup` (memerlukan EOEK bila offline $> 7$ hari).
6. **`Switch Cashier / Lock` (Aksi Drawer)**: Kunci layar instan ke overlay PIN 6 digit atau ganti giliran kasir (*Offline Shift Handoff*).

### 1.2 Matriks Varian Shell & State Layar POS (Gate 3)

Pada berkas desain master [`new_japra.pen`](../../assets/new_japra.pen), papan navigasi kasir disusun dalam **8 kolom varian utama** (*POS Top Bar & Layout Shell*, *Basic Tier Drawer*, *Business/Enterprise Drawer*, *Offline Mode (72h Limit)*, *Suspended (Read-Only)*, *Trial Sandbox Role Preview*, *Manager Cover Shift*, dan *Logout Guard & Shift Handoff*) yang dipetakan ke 9 state perilaku antarmuka berikut:

| No | Varian / State | Kondisi Aktif | Perilaku Antarmuka |
| :-: | :--- | :--- | :--- |
| **1** | **Desktop / Tablet Landscape ($\ge 1024$px)** | Mode standar kasir (`POS Top Bar & Layout Shell`) | Split 60/40 (katalog + keranjang selalu terlihat); target sentuh tombol minimal `44×44px`. |
| **2** | **Tablet Portrait (`768px–1023px`)** | Layar tablet vertikal | Katalog penuh dengan *bottom sheet* keranjang yang dapat ditarik ke atas. |
| **3** | **Online Normal (`Basic` vs `Business+` Drawer)** | Jaringan stabil | Lencana hijau `Online`; drawer `Basic` menyembunyikan poin CRM, sedangkan `Business/Enterprise` mengaktifkan CRM & voucher kasir. |
| **4** | **Offline ($\le 72$ Jam)** | Internet putus (`Offline Mode`) | Lencana kuning `Offline (N antre)`; QRIS & CRM nonaktif (*"Requires internet connection"*); Tunai, Hold Bill, cetak ESC/POS, dan Void dalam kuota lease berjalan normal. |
| **5** | **Zero Void/Discount Quota** | Kuota lease habis ($\le 72$ jam) | Banner kuning persisten; penjualan tunai tetap berjalan, tombol Void & Diskon Manual terkunci. |
| **6** | **72-Hour Sales Lock / Suspended** | Offline $> 72$ jam atau `Suspended (Read-Only)` | Banner merah/oranye persisten; tombol `Buat Transaksi Baru` mati; `Close Register` dan ekspor backup tetap aktif hingga hari ke-7. |
| **7** | **Idle Lock Screen (15 Menit) & Shift Handoff** | 15 menit tanpa input / pergantian kasir (`Logout Guard & Shift Handoff`) | Overlay PIN Unlock tanpa menghapus isi `usePosCartStore`; tombol cepat `Ganti Kasir / Cover Shift`. |
| **8** | **Cover Shift / Trial Sandbox** | Manajer ($\le 12$ jam) atau TA Trial (`Trial Sandbox Role Preview` / `Manager Cover Shift`) | Banner penanda `Cover Shift (HH:MM tersisa)` atau `SANDBOX-POS-01` plus tombol kembali ke ERP. |
| **9** | **Hard Lock (`DECOMMISSIONED` / `CLOCK_TAMPERED`)** | Perangkat dicabut / jam mundur $> 300$ detik | Layar terkunci penuh; kasus jam reset 1970 membuka modal kalibrasi darurat (PIN Manajer + EOEK 16 karakter). |

---

## 2. Alur Layar Inti Kasir POS

### 2.1 Login, Pairing, & Buka Shift (`Open Register`)
1. **Login**: Kasir masuk via `pos.japra.com/login` memakai `tenant_slug + Staff ID + Password/PIN` (atau handoff 60 detik dari `app.japra.com`). Perangkat yang belum terdaftar ditolak dengan `403 POS_DEVICE_NOT_REGISTERED` dan memandu Manajer Cabang melakukan pairing (`/api/pos/devices/pair`).
2. **Enforce Single-Tab**: `BroadcastChannel` + `Web Locks API` mencegah tab POS ganda terbuka pada perangkat yang sama.
3. **Buka Shift**: Sebelum transaksi pertama, modal `Open Register` meminta input **Kas Awal Laci (*Opening Float*)** dalam Rupiah bulat (tanpa desimal sen) dan menyimpannya ke `offline_shifts` + `pos_shift_events`.

### 2.2 Keranjang, Multi-UoM, Diskon, & Poin CRM
* **Pindai Barcode Autofokus**: Input barcode selalu kembali fokus setelah pemindaian selesai; mendukung pemindai USB/Bluetooth dan pencarian cepat nama/SKU.
* **Pilihan Satuan (*Multi-UoM*)**: Bila SKU memiliki lebih dari satu satuan jual pada `product_uoms` (mis. `Pcs` vs `Karton`), baris keranjang menampilkan dropdown satuan yang otomatis menyesuaikan harga dan konversi `base_uom`.
* **Diskon Manual**: Memasukkan diskon melebihi ambang kasir membuka modal **Step-Up PIN Manajer Cabang 6 digit** (diverifikasi lokal via PBKDF2 $\ge 600.000$ iterasi saat offline, tunduk pada kuota lease maks. 10% struk dan Rp 300.000/shift).
* **CRM & Loyalty (Online Only, Paket Business+)**: Kasir mencari nomor ponsel pelanggan untuk melihat saldo poin, menukar poin, atau memvalidasi kode voucher. Saat offline, tombol CRM nonaktif otomatis.

### 2.3 Layar Pembayaran (*Checkout Modal* — Pembayaran Tunggal v1.0)
Rilis v1.0 menetapkan **satu metode pembayaran per struk** (*split payment* dijadwalkan di v1.1+):
1. **Tunai (*Cash*)**: Menampilkan tombol nominal cepat (`Uang Pas`, `Rp 50.000`, `Rp 100.000`, `Rp 200.000`), kalkulator kembalian real-time (`decimal.js`), mencetak struk lokal ESC/POS (58mm/80mm) via WebUSB/WebBluetooth/Print Bridge, dan mengirim sinyal buka laci kas (*cash drawer kick*).
2. **QRIS Dinamis (Online Only)**:
   * Memanggil `POST /api/pos/checkout-intents/qris` (menyimpan `checkout_snapshot` ke `payment_transactions` tanpa menyisipkan `pos_orders`).
   * Menampilkan SVG QRIS Dinamis EMVCo beserta timer hitung mundur **180 detik**.
   * Saat event Reverb `PosPaymentReceivedEvent` tiba di kanal `private-tenant.{tenantId}.pos-device.{deviceId}`, layar otomatis menampilkan status `PAID` dan mencetak struk.
   * Jika jaringan putus saat `PAYMENT_PENDING`, layar masuk modal **`QRIS_NETWORK_UNVERIFIED`** dengan aksi `Cek Status Ulang` atau `Batalkan QRIS & Ganti Tunai` (wajib Step-Up PIN Manajer, melampirkan `aborted_qris_intent_id` pada order tunai lokal).

### 2.4 Void Se-Shift, Refund Lintas Shift, & Tutup Shift (*Blind Cash Count*)
* **Same-Shift Void**: Kasir memilih struk pada `Orders & Receipts`, memilih alasan void, dan meminta Manajer memasukkan PIN 6 digit (dibatasi kuota lease maks. 3 item / Rp 200.000 per shift saat offline).
* **Cross-Shift Refund (Online Only)**: Mengajukan formulir retur `RFD-...` dengan pilihan kondisi barang (`Return to Available Stock` vs `Damaged/Quarantine`) untuk disetujui Tenant Admin ([PRD 04](./04-alur-pos-dan-offline-mode.md)).
* **Close Register (*Blind Cash Count*)**: Kasir menginput pecahan/total uang fisik laci **tanpa melihat ekspektasi saldo sistem terlebih dahulu** guna mencegah manipulasi hitung. Setelah konfirmasi, sistem menampilkan selisih kas (`closing_cash_variance`), mencetak Z-Report sementara lokal, dan mengantrekan event `SHIFT_CLOSED_OFFLINE` bila jaringan putus.

---

## 3. Penegakan SoD, Kode Error, & Kontrak Endpoint POS

| Kode / Endpoint | Perilaku di Layar Kasir POS |
|---|---|
| `POS_OFFLINE_QUOTA_EXCEEDED` (`403`) | Mengunci tombol Void & Diskon Manual offline; transaksi tunai normal tetap berjalan (*Zero-Quota Fallback*). |
| `DEVICE_CLOCK_TAMPERED` (`400`/`403`) | Mengunci layar dan menampilkan modal kalibrasi jam darurat (PIN Manajer + EOEK 16 karakter; transaksi ditandai `FLAG_MANUAL_CLOCK_CALIBRATED`). |
| `POS_DEVICE_DECOMMISSIONED` (`403`) | Menghentikan retry, memindahkan antrean ke `QUARANTINED_ARCHIVED`, dan menampilkan *Hard Lock Overlay*. |
| `COVER_SHIFT_EXPIRED` (`403`) | Mengunci tombol transaksi baru setelah 12 jam; hanya mengizinkan `Close Register`. |
| `SUBSCRIPTION_READ_ONLY_BRANCH` / `HARD_SUSPENDED` (`403`) | Menghentikan penjualan baru; data lokal IndexedDB tetap aman dan `Close Register` tetap dapat dijalankan. |
| Endpoint Inti | `GET /api/pos/bootstrap`, `POST /api/pos/heartbeat`, `POST /api/pos/sync`, `GET /api/pos/sync/batch/{id}`, `POST /api/pos/checkout-intents/qris`, `POST /api/pos/shifts/open`, `POST /api/pos/shifts/{id}/close`, `POST /api/pos/refunds`. |

---

## 4. Standar Kinerja & Aksesibilitas Kasir

* **Target Latensi**: Respons tambah/ubah keranjang `< 10 ms`, *warm load* $p95 \le 2,0\text{ detik}$, *cold load* $p95 \le 3,5\text{ detik}$ pada tablet acuan **Samsung Galaxy Tab A9** (RAM 4 GB, Android 13).
* **Kecepatan Operasional**: Mendukung $\ge 3$ transaksi tunai/menit dengan pintasan keyboard penuh (`F2` fokus barcode, `F4` hold bill, `F9` bayar, `Esc` tutup modal) dan lokalisasi Bahasa Indonesia (`id.json`) sejak v1.0.

