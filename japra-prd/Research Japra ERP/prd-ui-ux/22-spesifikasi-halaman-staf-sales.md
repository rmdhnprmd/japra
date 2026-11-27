> **Bagian dari**: [PRD UI/UX – ERP/POS SaaS Multi-Cabang](./00-index-dan-changelog.md)  
> **Navigasi**: ← [21-spesifikasi-halaman-staf-purchasing.md](./21-spesifikasi-halaman-staf-purchasing.md) | [📋 Indeks Utama PRD](./00-index-dan-changelog.md) | [23-spesifikasi-halaman-hr-payroll.md](./23-spesifikasi-halaman-hr-payroll.md) →

# Bab 23 (Modul 22): Spesifikasi Halaman & Konsol Staf Sales (`app.japra.com`)

Dokumen ini menetapkan spesifikasi antarmuka penjualan B2B, pengelolaan prospek CRM, pemrosesan pesanan marketplace (*Sales Channels*), serta batas pemisahan tugas (SoD) untuk **Staf Sales (*Sales Staff*)** pada portal **`app.japra.com`**.

Rujukan silang:
- Alur Penjualan B2B & Marketplace: [**`03-alur-onboarding-dashboard-dan-approval.md` §6.4.1**](./03-alur-onboarding-dashboard-dan-approval.md#641-alur-penjualan-b2b-quotation--sales-order--invoice--payment).
- State Machine CRM & Sales Channels: [**`05-alur-inventory-purchasing-finance-payroll.md` §6.7.1**](./05-alur-inventory-purchasing-finance-payroll.md#671-spesifikasi-alur-kerja-state-machine--sod-5-modul-add-on-standar).
- Desain Visual Master: [**`new_japra.pen`**](../../assets/new_japra.pen) (kanonik `06-Sales-Sidebar.html`).

---

## 1. Ruang Lingkup Peran & Batasan Akses

Staf Sales mengelola penawaran harga, pesanan penjualan, prospek pelanggan, dan antrean pesanan omnichannel dalam cakupan satu cabang fisik (`users.branch_id NOT NULL`, *idle timeout* 120 menit, wajib email kerja terverifikasi).

* **Akses yang Dimiliki**: `Sales` (`Quotations`, `Sales Orders`, draf `Credit Notes`, `Customers`), `Inventory > Products` (cek *Available Stock* baca-saja), `CRM & Loyalty` (`Leads`, `Loyalty & Vouchers`), dan `Sales Channels` (`Channels`, `Channel Orders`).
* **Batasan SoD Mutlak**:
  1. **Tanpa Akses `Sales > Invoices`**: Sub-item `Invoices` disembunyikan penuh agar pembuat pesanan tidak menerbitkan atau memanipulasi faktur AR secara sepihak.
  2. **Tanpa Akses Persetujuan Kredit/Diskon & Verifikasi AR**: Pengajuan termin kredit, diskon di atas batas standar, dan `Credit Notes` wajib disetujui Manajer Cabang ($\le$ Limit) atau Tenant Admin ($>$ Limit); verifikasi pelunasan AR dan *settlement* marketplace dieksekusi Akuntan.
  3. **Larangan Dispatch Mandiri**: Staf perangkap `Sales + Gudang` diblokir dari mendispatch Delivery Order atau menerima retur fisik atas pesanan buatannya (`SOD_SELF_APPROVAL`).

---

## 2. Tata Letak Navigasi & Varian Sidebar (`06-Sales-Sidebar.html`)

```text
app.japra.com (Sidebar Staf Sales — Single-Branch Scope, 280px)
├── Header Konteks: [Nama Cabang] • SALES • SINGLE-BRANCH SCOPE
├── OPERATIONS
│   ├── Dashboard            [Overview] (/dashboard)
│   ├── Sales                [Quotations, Sales Orders, Credit Notes (Draft), Customers]
│   └── Inventory            [Products (View Available Stock)] (Unit Dagang/Mfg)
└── ADD-ON MODULES (Paket Trial / Business / Enterprise / Custom)
    ├── CRM & Loyalty        [Leads, Loyalty & Vouchers]
    └── Sales Channels       [Channels, Channel Orders]
```

### Matriks Varian Sidebar (10 Varian pada Gate 3 — `new_japra.pen`)
1. **`Variant 1: TRIAL`**: Membuka `Dashboard`, `Sales`, `Inventory (View)`, `CRM & Loyalty`, dan `Sales Channels` untuk evaluasi 14 hari.
2. **`Variant 2: BASIC TIER`**: Menampilkan `Dashboard`, `Sales`, dan `Inventory (View)` pada unit Dagang; `CRM & Loyalty` serta `Sales Channels` disembunyikan bersih tanpa ikon gembok.
3. **`Variant 3: BUSINESS TIER`**: Membuka `CRM & Loyalty` dan `Sales Channels` penuh pada unit Dagang.
4. **`Variant 4: ENTERPRISE TIER`**: Portofolio penjualan omnichannel penuh dengan kapasitas kuota cabang/kanal skala korporat.
5. **`Variant 5: SUSPENDED`**: Kartu oranye suspensi; seluruh tombol buat/konversi/cetak resi mutasi dikunci (`SUBSCRIPTION_READ_ONLY_BRANCH`).
6. **`Variant 6: SERVICES UNIT`**: Modul `Inventory` disembunyikan; penawaran dan SO berfokus pada layanan/termin jasa.
7. **`Variant 7: MANUFACTURING PLANT`**: Menyesuaikan antrean penjualan B2B/kontrak produk jadi pabrik dengan cek stok bahan/produk jadi (`View`).
8. **`Variant 8: RAIL (64px)`**: Mode rel ikon vertikal `64px` dengan lencana notifikasi pipeline.
9. **`Variant 9: FLYOUT (240px)`**: Panel submenu melayang saat kursor diarahkan ke ikon pada mode rail.
10. **`Variant 10: MOBILE DRAWER (320px)`**: Laci navigasi responsif dengan menu profil pribadi (`Profile > Security`).

---

## 3. Spesifikasi Layar Operasional

### 3.1 Dashboard Pipeline Penjualan (`/dashboard`)
1. **Quotation Mendekati Kedaluwarsa**: Daftar penawaran dengan masa berlaku $\le 3\text{ hari}$ (`quotations.expiring_soon`).
2. **Sales Order Menunggu Konfirmasi / Peringatan Konflik Stok**: Menampilkan SO `Pending Approval` dan alert **`Out-of-Stock Conflict`** dari gudang (bila stok fisik terpotong transaksi POS offline sehingga perlu tindakan *Hold Order* atau *Partial Delivery*).
3. **Pesanan Marketplace Baru**: Antrean pesanan `ORDER_SYNCED` dari Shopee/Tokopedia/TikTok Shop yang perlu diproses dan diteruskan ke gudang.
4. **Antrean Saya (`My Submissions`)**: Status draf SO kredit/diskon khusus dan `Credit Notes` yang menunggu keputusan approver.

### 3.2 Penawaran & Pesanan Penjualan (`Sales > Quotations` & `Sales Orders`)
* **Quotation (`/sales/quotations`)**: Menyusun penawaran harga (mendukung Multi-UoM dan harga cabang), mengirim PDF via email (`Sent`), mencatat respons pelanggan (`Accepted`/`Rejected`), dan mengonversi satu klik **`Convert to Sales Order`**.
* **Sales Order (`/sales/orders`)**:
  * Menampilkan indikator real-time *Available Stock* (`on_hand - committed`) dan sisa **Plafon Kredit Pelanggan** (*Credit Limit*).
  * SO tunai tanpa diskon khusus dapat langsung dikonfirmasi (`Confirmed`, mengalokasikan *committed stock*).
  * SO bertempo, melampaui plafon kredit, atau berdiskon khusus masuk status `Pending Approval` menuju Manajer Cabang ($\le$ Limit) atau Tenant Admin ($>$ Limit).
* **Credit Notes (`/sales/credit-notes`)**: Staf Sales membuat draf pengajuan retur/koreksi harga untuk disetujui Manajer/TA; penyesuaian buku besar AR diposting oleh Akuntan pasca barang fisik diterima gudang.
* **Customers (`/sales/customers`)**: Mengelola data pelanggan B2B/B2C dan mengajukan usulan perubahan plafon kredit (perubahan plafon kredit wajib persetujuan Manajer Cabang / Tenant Admin).

### 3.3 Add-on CRM & Loyalty (`/crm/*` — Paket Business+)
* **Pipeline Leads (`/crm/leads`)**: Papan kanban dan tabel status `LEAD_OPEN` → `QUALIFIED` → `WON` / `LOST` dengan konversi langsung ke `Quotation`.
* **Loyalty & Vouchers (`/crm/loyalty`)**: Membuat draf kampanye kupon diskon dan aturan perolehan poin (aktivasi kampanye dan koreksi poin manual wajib persetujuan Manajer Cabang $\le$ Limit atau Tenant Admin $>$ Limit).

### 3.4 Add-on Sales Channels (`/channels/*` — Paket Business+)
* **Katalog & Pesanan Kanal (`/channels/orders`)**: Melihat status koneksi Shopee, Tokopedia, dan TikTok Shop (`CHANNEL_CONNECTED`), memproses pesanan berstatus `ORDER_SYNCED` (otomatis mereservasi stok), mencetak label pengiriman/resi (`SHIPPED`), dan memantau pembatalan/retur marketplace.
* **Isolasi Finansial**: Tab rekonsiliasi pencairan dana (*Settlement Payouts*) disembunyikan dari Staf Sales dan hanya tampil pada Konsol Akuntan.

---

## 4. Matriks SoD & Kontrak Endpoint

| Kode Error / Endpoint | Skenario & Perilaku Sistem |
|---|---|
| `SOD_SELF_APPROVAL` (`403`) | Staf Sales merangkap Gudang mencoba memproses DO/retur atas SO buatannya, atau merangkap Akuntan mencoba memverifikasi AR pesanannya sendiri. |
| `MANAGER_LIMIT_EXCEEDED` (`ESCALATE`) | SO kredit, diskon khusus, atau `Credit Note` di atas Batas Manajer otomatis dieskalasi ke Tenant Admin. |
| `MODULE_NOT_IN_PLAN` (`403`) | Akses langsung URL `/crm/*` atau `/channels/*` pada paket Basic ditolak middleware DDNS. |
| Endpoint Inti | `GET/POST /api/sales/quotations`, `POST /api/sales/quotations/{id}/convert`, `GET/POST /api/sales/orders`, `POST /api/sales/orders/{id}/submit`, `GET/POST /api/sales/credit-notes`, `GET/POST /api/crm/leads`, `GET/POST /api/channels/orders/{id}/ship`. |

