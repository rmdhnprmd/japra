# §3 Arsitektur Frontend & Manajemen Status – JapraERP

> Bagian dari: [Tech Stack & Arsitektur Monorepo – JapraERP](./00-Tech%20Stack%20%26%20Arsitektur%20Monorepo%20%E2%80%93%20JapraERP.md)

Frontend JapraERP memisahkan penyimpanan status data ke dalam **lima kategori terisolasi** guna mencegah terciptanya *global store* monolitik yang rentan kebocoran memori.

---

## 1. Lima Kategori Status Data (*State*)

```mermaid
flowchart TD
    subgraph FrontendState["Arsitektur State Frontend JapraERP"]
        S1["1. Server & API State<br><b>TanStack Query v5</b>"]
        S2["2. UI & Cart State<br><b>Zustand Store</b>"]
        S3["3. Offline Persistent State<br><b>Dexie.js (IndexedDB)</b>"]
        S4["4. URL & Filter State<br><b>nuqs (Type-Safe Search)</b>"]
        S5["5. Form & Validation State<br><b>React Hook Form + Zod</b>"]
    end
```

### 1. Status Server & API (`TanStack Query v5`)
* **Pengambilan & Sinkronisasi**: Mengelola cache data dari Laravel API. Struktur *Query Key* selalu menyertakan konteks aktif: `['sales-orders', tenantId, unitId, branchId, filters]`.
* **Pembaruan Optimistik**: Jika terjadi benturan konkurensi pada Approval Inbox (`409 APPROVAL_STATE_CONFLICT`), TanStack Query memperbarui baris antrean dan menampilkan banner inline tanpa memuat ulang halaman.
* **Interseptor Error Global**: Mengurai atribut `response_category` dari payload backend:
  * **`CONTEXT`**: Membuka modal pembaruan konteks saat penugasan peran atau cabang berubah (`409 BRANCH_CONTEXT_CHANGED`).
  * **`BLOCK`**: Menampilkan banner penolakan merah sesuai `user_message`. Pada respon `403 POS_DEVICE_DECOMMISSIONED`, klien menghentikan pengiriman ulang, mengarsipkan transaksi lokal, dan mengunci layar secara permanen.
  * **`ESCALATE`**: Menampilkan banner eskalasi oranye dan tombol aksi penindak lanjut berdasarkan nilai `next_step_actor` (`INDEPENDENT_CHECKER` $\rightarrow$ *"Teruskan ke pemeriksa independen"*; `TENANT_ADMIN` $\rightarrow$ *"Eskalasi ke Tenant Admin"*).
  * **`EVENT`**: Menampilkan lencana status informasi tanpa memblokir alur transaksi.
  * **Kode Keamanan & Kuota Non-SoD**:
    * `PIN_RESET_COOLING_PERIOD_ACTIVE` (HTTP 403): Mengaktifkan banner hitung mundur 24 jam dan menonaktifkan tombol aksi sensitif.
    * `MFA_SETUP_REQUIRED` (HTTP 403): Membuka dialog aktivasi 2FA sebelum eksekusi aksi sensitif.
    * `DEVICE_CLOCK_TAMPERED` & `POS_DEVICE_NOT_REGISTERED`: Menampilkan instruksi sinkronisasi jam atau panduan pairing tablet.
    * `POS_DEVICE_QUOTA_EXCEEDED` & `BRANCH_QUOTA_EXCEEDED`: Membuka modal upgrade paket langganan.

### 2. Status Antarmuka Global & Keranjang POS (`Zustand`)
* **`useWorkspaceStore` (`web-erp`)**:
  * Mengelola tata letak navigasi: bilah samping penuh vs ramping (*collapsed rail 64px*), laci seluler (*drawer 320px*), dan antrean banner peringatan.
  * Menyimpan objek sesi aktif `WorkspaceContext` (peran aktif, penugasan cabang, modul aktif, status langganan, dan rute whitelist pemulihan darurat).
  * Menjalankan *Navigation Resolver Engine* terhadap skema DDNS deklaratif untuk merender hierarki menu yang tersaring secara deterministik saat berpindah cabang.
* **`usePosCartStore` (`web-pos`)**:
  * Mengelola keranjang belanja kasir aktif (item produk, jumlah, diskon, penahanan nota *hold bill*, dan status koneksi jaringan).

### 3. Status Persisten POS Offline 72 Jam (`Dexie.js / IndexedDB`)
Sistem menghindari pemakaian `localStorage` karena batas kapasitas penyimpanan yang kecil dan sifatnya yang sinkron. IndexedDB menyimpan 6 tabel lokal terisolasi:

| Tabel Lokal | Struktur Data & Peran Sistem |
|---|---|
| **`catalog_items`** | Menyimpan master produk, harga jual, tarif pajak, dan kuantitas stok cabang berstempel sinkronisasi terakhir. |
| **`offline_orders`** | Menyimpan transaksi kasir tunai dengan `client_generated_uuid` (UUIDv7), nomor struk sementara `OFF-{BRANCH}-{DEVICE}-{SEQ}`, snapshot harga, dan `batch_idempotency_key`. Data diisolasi per shift (`offline_orders_shift_<shift_id>`). |
| **`offline_shifts`** | Merekam pembukaan dan penutupan shift kasir beserta rekonsiliasi kas laci untuk dikirim secara FIFO saat online. |
| **`manager_pin_verifiers`** | Menyimpan verifier PIN Manajer Cabang (6 digit PBKDF2 $\ge 600.000$ iterasi) terenkripsi kunci `AES-GCM 256-bit` perangkat (`extractable: false`). Terkunci otomatis setelah 5 kali gagal dan berlaku maksimal 7 hari. |
| **`cashier_pin_verifiers`** | Menyimpan verifier PIN Kasir aktif cabang untuk mendukung pembukaan kunci layar offline dan pergantian giliran kasir (*Shift Handoff*). |
| **`device_security_state`** | Menyimpan status kriptografi perangkat: `eoek_hash`, kunci asimetris `ECDSA P-256`, kunci publik server `RSA-OAEP-256`, dan kuota transaksi offline bertanda tangan server (*Offline Lease Allocation* 8 shift / 72 jam). |

### 4. Status URL & Parameter Filter (`nuqs`)
Menyimpan filter pencarian, status dokumen, rentang tanggal, dan pagination langsung pada query string URL peramban. Pola ini memungkinkan tautan filter dibagikan (*deep-linking*) dan menjaga posisi filter saat tombol navigasi mundur ditekan.

### 5. Status Formulir Transaksi (`React Hook Form` + `Zod`)
* Mengelola input data pada seluruh formulir operasional (PO, GRN, Stock Opname, Jurnal, dan Penggajian).
* Memanfaatkan atribut `formState.isDirty` untuk mencegah perpindahan halaman tanpa menyimpan perubahan (*Unsaved Changes Guard*).
* Menerapkan pemformatan mata uang Rupiah otomatis (*auto-masking IDR*) saat pengguna mengetik nominal.

---

## 2. Ketahanan Aplikasi Kasir POS Offline (`web-pos`)

Aplikasi kasir dirancang untuk bertahan dan beroperasi normal tanpa jaringan internet hingga 72 jam:

### 1. Pembatasan Tab Tunggal (*Single-Tab Enforcement*)
Menggunakan kombinasi `BroadcastChannel` dan `Web Locks API` untuk memblokir pembukaan tab POS ganda. Mekanisme ini mencegah benturan nomor struk sementara dan selisih pencatatan saldo laci kas.

### 2. Service Worker & Layar Kunci Offline
Pustaka `@serwist/next` menyimpan seluruh aset aplikasi secara lokal. Jika peramban disegarkan saat offline, sistem menampilkan layar kunci (*Lock Screen*) berbasis PIN lokal, bukan mengarahkan pengguna ke halaman login online.

### 3. Protokol Konfirmasi Hapus Transaksi (*Delete-After-Commit*)
Frontend kasir **tidak menghapus transaksi lokal** saat menerima respon awal HTTP `202 Accepted (ACK)`:
* Klien mencatat `sync_acked_at` dan menyimpan `batch_idempotency_key` pada data lokal.
* Transaksi lokal baru dihapus permanen dari IndexedDB setelah status batch mencapai `COMMITTED` atau `RESOLVED`.
* Jika batch berstatus `FAILED` akibat kegagalan sebagian struk, klien menghapus struk sukses pada array `committed_client_uuids` dan mempertahankan struk gagal (`FAILED_PENDING`) untuk resolusi manual.
* Jika server mengembalikan `quarantined_acknowledged_uuids` (struk telah diselamatkan melalui unggahan cadangan darurat), klien menandai transaksi lokal sebagai `QUARANTINED_ARCHIVED` dan membersihkannya dari antrean aktif.

### 4. Pergantian Giliran Kasir Offline (*Shift Handoff*)
Memungkinkan Kasir B masuk ke perangkat yang sama saat offline tanpa memutus antrean transaksi:
* Klien memvalidasi PIN Kasir B terhadap cache `cashier_pin_verifiers`.
* Antrean transaksi Kasir A disegel rapi ke sub-namespace `offline_orders_shift_<shift_id>`.
* Saat internet pulih, antrean Kasir A dikirim otomatis ke server secara FIFO di latar belakang.

### 5. Cadangan Terenkripsi Darurat (`.japra-pos-backup`)
Jika tablet mengalami kerusakan fisik atau gagal sinkron:
* Klien mengekspor berkas biner `.japra-pos-backup` terenkripsi `AES-256-GCM` dengan DEK yang dibungkus kunci publik server `RSA-OAEP-256`, disertai tanda tangan digital `ECDSA P-256` perangkat.
* Pada isolasi offline $> 7\text{ hari}$ (*Mode Export-Only*), tablet meminta input kunci darurat EOEK 16 karakter fisik untuk mengizinkan ekspor cadangan.
* Tenant Admin mengunggah berkas cadangan melalui portal ERP pada menu `Units & Branches > [Cabang] > tab POS Devices > Import Emergency Offline Backup` (`POST /api/pos/import-backup`). Endpoint ini tetap aktif sekalipun akun berstatus *Hard Suspended*.

---

## 3. Strategi SSR Halaman Publik & Profil Perusahaan (`web-erp/(public)`)

Halaman publik (`japra.com`) menggunakan pendekatan *Server-Side Rendering* (SSR) berbasis *React Server Components* (RSC):

* **Pemisahan Kerangka Server & Pulau Klien (*Client Component Islands*)**:
  * Halaman `page.tsx` dan struktur tata letak semantik dieksekusi sebagai Server Components agar struktur HTML dan *Metadata API* (OpenGraph, Twitter Cards, JSON-LD) terindeks mesin pencari secara instan.
  * Komponen animasi interaktif (GSAP + Lenis, visualisasi arsitektur, dan formulir booking demo berpelindung Turnstile) diisolasi sebagai Client Components (`"use client"`) pada komponen daun untuk meminimalkan beban hidrasi JS dan menjaga metrik `CLS ≤ 0.05`.
* **Pengambilan Data Dinamis & On-Demand ISR**:
  * Komponen server mengambil konten editorial publik via endpoint stateless `GET /api/public/site-config` dengan penanda `next: { tags: ['public-site'] }`.
  * Saat Super Admin memublikasikan konten baru di konsol platform, server memicu *On-Demand ISR Revalidation* (`revalidateTag('public-site')`) dan membersihkan cache tepi Cloudflare CDN tanpa perlu mendeploy ulang kode aplikasi.
* **Stateless SSR Tanpa Cookie Sesi**:
  * Rute publik dilarang membaca cookie autentikasi (`japra_erp_session`). Kebijakan ini memastikan halaman publik bersifat *stateless*, aman disimpan di cache CDN, dan terlindung dari risiko kerentanan keracunan cache (*CDN Cache Poisoning*).
