> **Bagian dari**: [PRD UI/UX – ERP/POS SaaS Multi-Cabang](./00-index-dan-changelog.md)  
> **Navigasi**: ← [20-spesifikasi-halaman-kasir-pos.md](./20-spesifikasi-halaman-kasir-pos.md) | [📋 Indeks Utama PRD](./00-index-dan-changelog.md) | [22-spesifikasi-halaman-staf-sales.md](./22-spesifikasi-halaman-staf-sales.md) →

# Bab 22 (Modul 21): Spesifikasi Halaman & Konsol Staf Purchasing (`app.japra.com`)

Dokumen ini menetapkan arsitektur navigasi, layar pengadaan barang dan jasa, pemantauan penerimaan parsial, pembuatan draf tagihan vendor, serta batas pemisahan tugas (SoD) untuk **Staf Purchasing (*Purchasing Staff*)** pada portal **`app.japra.com`**.

Rujukan silang:
- Alur PO, GRN, & *3-Way Matching* AP: [**`05-alur-inventory-purchasing-finance-payroll.md`**](./05-alur-inventory-purchasing-finance-payroll.md).
- Matriks SSOT SoD: [**`10-tabel-keputusan-sod.md`**](./10-tabel-keputusan-sod.md).
- Desain Visual Master: [**`new_japra.pen`**](../../assets/new_japra.pen) (kanonik `05-Purchasing-Sidebar.html`).

---

## 1. Ruang Lingkup Peran & Batasan Akses

Staf Purchasing bertindak sebagai **Pembuat Pengadaan (*Procurement Maker*)** pada satu cabang fisik (`users.branch_id NOT NULL`, *idle timeout* 120 menit, wajib email kerja terverifikasi).

* **Akses yang Dimiliki**: Membuat dan mengelola `Purchase Orders`, membuat draf `Supplier Bills`, mengelola direktori `Suppliers`, membaca stok (`Inventory > Products` *View*), serta membaca kebutuhan bahan (`Manufacturing` *View* pada cabang pabrik paket Business+).
* **Batasan SoD Mutlak**:
  1. **Tanpa Akses `Goods Received (GRN)`**: Sub-item `Goods Received` disembunyikan dari sidebar agar pembuat PO tidak merekayasa penerimaan barang fiktif (`rule_code: SOD_SELF_APPROVAL`).
  2. **Tanpa Akses `Verify 3-Way Match`, `Approve`, & `Pay`**: Staf Purchasing dilarang menyetujui PO buatannya, memverifikasi *3-way match*, atau mencairkan pembayaran kas/bank.
  3. **Tanpa Menu `Workspace`, `System`, `Finance`, `Sales`, `HR`, dan `Approvals` Tingkat Atas**: Pelacakan persetujuan draf dilakukan lewat tab **`My submissions`**.

---

## 2. Tata Letak Navigasi & Varian Sidebar (`05-Purchasing-Sidebar.html`)

```text
app.japra.com (Sidebar Staf Purchasing — Single-Branch Scope, 280px)
├── Header Konteks: [Nama Cabang] • PURCHASING • SINGLE-BRANCH SCOPE
├── OPERATIONS
│   ├── Dashboard            [Overview] (/dashboard)
│   ├── Purchasing           [Purchase Orders, Supplier Bills (Draft), Suppliers]
│   └── Inventory            [Products (View Stok & ROP)] (Unit Dagang/Mfg)
└── ADD-ON MODULES (Kondisional Unit & Paket)
    └── Manufacturing        [Material Requirements (View)] (Unit Mfg, Business+)
```

### Matriks Varian Sidebar (10 Varian pada Gate 3 — `new_japra.pen`)
1. **`Variant 1: TRIAL`**: Menampilkan `Dashboard`, `Purchasing` (`PO`, `Bills`, `Suppliers`), `Inventory` (`Products` cek stok), dan pratinjau `Manufacturing` dengan banner kuning Trial 14 hari.
2. **`Variant 2: BASIC TIER`**: Menampilkan modul inti `Purchasing` & `Inventory` (unit Dagang); `Manufacturing` disembunyikan penuh tanpa ikon gembok.
3. **`Variant 3: BUSINESS TIER`**: Menu Dagang lengkap ditambah lencana antrean pengadaan aktif.
4. **`Variant 4: ENTERPRISE TIER`**: Tata letak multi-unit skala besar dengan dukungan volume PO/pemasok tinggi.
5. **`Variant 5: SUSPENDED`**: Kartu oranye suspensi; tombol `+ New PO` dan `+ Draft Bill` dinonaktifkan (`SUBSCRIPTION_READ_ONLY_BRANCH`).
6. **`Variant 6: SERVICES UNIT`**: Modul `Inventory` disembunyikan; `Purchasing` berfokus pada pengadaan jasa/operasional non-stok.
7. **`Variant 7: MANUFACTURING PLANT`**: Mengaktifkan sub-item `Manufacturing > Material Requirements (View)` untuk perencanaan bahan baku BOM.
8. **`Variant 8: RAIL (64px)`**: Mode rel ikon vertikal `64px` dengan tooltip dan lencana antrean.
9. **`Variant 9: FLYOUT (240px)`**: Panel submenu melayang saat kursor diarahkan ke ikon pada mode rail.
10. **`Variant 10: MOBILE DRAWER (320px)`**: Laci navigasi responsif dengan menu profil pribadi di pojok bawah (`Profile > Security`).

---

## 3. Spesifikasi Layar Operasional

### 3.1 Dashboard Pengadaan (`/dashboard`)
Menyajikan 4 blok ringkasan tugas (refresh 15 menit):
1. **Stok di Bawah *Reorder Point* (ROP)**: Daftar SKU kritis beserta tombol pintas **`Create Draft PO`**.
2. **PO Menunggu Penerimaan (`Pending Receipt`)**: Daftar PO berstatus `Approved` atau `Partially Received` lengkap dengan persentase penerimaan fisik dari gudang.
3. **Draf Tagihan Vendor Belum Diajukan**: GRN yang sudah diposting gudang namun belum dipasangkan dengan faktur vendor (*Supplier Bill*).
4. **Antrean Saya (`My Submissions`)**: Status draf PO yang sedang menunggu persetujuan Manajer Cabang atau Tenant Admin, termasuk catatan revisi (`Request changes`).

### 3.2 Pesanan Pembelian (`Purchasing > Purchase Orders` — `/purchasing/orders`)
* **Form Pembuatan PO**: Memilih pemasok, tanggal kirim target, termin pembayaran, daftar SKU dengan dukungan **Multi-UoM** (mis. pesan dalam `Karton`/`Sak`, sistem menampilkan konversi `base_uom`), harga satuan, diskon baris, dan tarif PPN/pajak masukan.
* **Siklus Status**: `Draft` → `Pending Approval` → `Approved (Open)` → `Partially Received` → `Fully Received` → `Closed / Cancelled`.
* **Revisi PO & Kelebihan Kirim**: Jika gudang menolak penerimaan karena kuantitas melebihi PO (*Over-Received Guard*), Staf Purchasing membuat revisi PO yang kembali melewati persetujuan Manajer Cabang ($\le$ Batas Manajer) atau Tenant Admin ($>$ Batas Manajer).
* **Retur Pembelian (*Purchase Return*)**: Mengajukan nota retur atas barang rusak yang ditandai gudang pada GRN agar otomatis memotong nilai tagihan AP.

### 3.3 Draf Tagihan Pemasok (`Purchasing > Supplier Bills` — `/purchasing/bills`)
* Staf Purchasing membuat draf `Supplier Bill` dari PO/GRN yang sudah tercatat, menginput nomor faktur vendor, nomor Faktur Pajak Masukan, tanggal jatuh tempo, dan mengunggah berkas PDF/foto faktur.
* Klik **`Submit for 3-Way Match`** mengubah status menjadi `Pending Verification` dan menyerahkan antrean ke **Akuntan Cabang** (atau Manajer Cabang pada Jalur 3 cabang 0-Akuntan).
* Tombol `Verify`, `Approve`, dan `Pay` tidak dirender bagi Staf Purchasing.

### 3.4 Direktori Pemasok (`Purchasing > Suppliers` — `/purchasing/suppliers`)
* Mengelola profil pemasok (nama legal, NPWP, alamat, PIC, termin kredit default, dan rekening bank vendor untuk XenPayouts).
* Perubahan nomor rekening bank pemasok yang sudah aktif memicu pencatatan audit dan persetujuan Manajer Cabang / Tenant Admin untuk mencegah fraud pengalihan rekening (*vendor bank account takeover*).

---

## 4. Matriks SoD & Kontrak Endpoint

| Kode Error / Endpoint | Skenario & Perilaku Sistem |
|---|---|
| `SOD_SELF_APPROVAL` (`403`) | Ditolak bila staf perangkap `Purchasing + Gudang` mencoba memposting GRN atas PO buatannya, atau perangkap `Purchasing + Akuntan` mencoba memverifikasi/membayar tagihannya sendiri. |
| `MANAGER_LIMIT_EXCEEDED` (`403` / `ESCALATE`) | PO di atas Batas Manajer otomatis naik ke antrean `Needs my decision` Tenant Admin. |
| `APPROVAL_RESUBMIT_LIMIT_ESCALATED` (`ESCALATE`) | Pengajuan ulang PO ke-2 pasca 2× `Request changes` otomatis naik ke Tenant Admin. |
| `BRANCH_CONTEXT_MISMATCH` (`403`) | Upaya mengakses atau membuat PO untuk cabang lain di luar `users.branch_id`. |
| Endpoint Inti | `GET/POST /api/purchasing/orders`, `POST /api/purchasing/orders/{id}/submit`, `GET/POST /api/purchasing/bills`, `POST /api/purchasing/bills/{id}/submit`, `GET/POST/PATCH /api/purchasing/suppliers`. |

