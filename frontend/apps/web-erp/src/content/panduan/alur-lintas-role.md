# Alur Lintas Role (Siapa Menyerahkan ke Siapa)

JapraERP menerapkan **Pemisahan Tugas (Segregation of Duties / SoD)**: satu orang tidak mengerjakan proses dari awal sampai akhir sendirian. Tujuannya agar setiap transaksi punya pemeriksa independen dan kesalahan maupun kecurangan bisa dicegah lebih awal.

Halaman ini merangkum 4 alur utama yang melibatkan lebih dari satu role.

---

## 1. Alur Pembelian (Procure-to-Pay)

Dari permintaan pembelian & penawaran hingga penerimaan barang, verifikasi tagihan, retur/kredit `1125`, dan pembayaran AP.

```mermaid
flowchart LR
  PUR["1. Purchasing Staff<br/>Buat PR / RFQ atau Purchase Order"] -->|"Submit for approval"| APR["2. Branch Manager / Owner<br/>Setujui PR / PO di Approvals"]
  APR -->|"PO disetujui"| WHS["3. Warehouse Staff<br/>Terima barang fisik (GRN)"]
  WHS -->|"Stok & GRN tercatat"| PUR2["4. Purchasing Staff<br/>Buat draf Supplier Bill"]
  PUR2 -->|"Submit for 3-Way Match"| ACC["5. Branch Accountant<br/>Verifikasi 3-Way Match & bayar AP"]
  ACC -.->|"DP PO / Overpayment / Multi-Bill"| CRD["AP Payments & Kredit 1125<br/>Apply Credit FIFO ke Bill"]
  PUR2 -.->|"Retur / Koreksi (Debit Note)"| DN["Branch Manager / Warehouse / Accountant<br/>Approve, Dispatch Return & Post Adjustment"]
```

### Serah-terima penting
- **Replenishment & PR / RFQ → PO (Opsional):** Jika stok cabang turun di bawah reorder point di **Inventory → Replenishment** (`/inventory/replenishment`), [Warehouse Staff](06-warehouse-staff.md) / [Purchasing Staff](05-purchasing.md) / [Branch Manager](03-branch-manager.md) dapat langsung membuat **Draft PR** (atau **Draft Transfer** antar cabang). [Purchasing Staff](05-purchasing.md) juga dapat memulai dari **Purchase Requisition (PR)** (`/purchasing/requisitions`) lalu mengonversinya menjadi **RFQ** (`/purchasing/rfqs`) untuk membandingkan penawaran vendor sebelum **Award & Create PO**, atau langsung membuat **Purchase Order (PO)**.
- **PO → GRN:** [Purchasing Staff](05-purchasing.md) membuat PO, tetapi **tidak boleh** mencatat penerimaan barang. [Warehouse Staff](06-warehouse-staff.md) yang memeriksa fisik barang dan membuat **Goods Received Note (GRN)**.
- **GRN → Supplier Bill → 3-Way Match → AP Payments:** Setelah barang diterima, [Purchasing Staff](05-purchasing.md) membuat draf **Supplier Bill**. [Branch Accountant](04-accountant.md) mencocokkan tiga dokumen (**3-Way Match**: PO vs GRN vs Tagihan) sebelum melunasi utang per bill di `/finance/ap/[id]` atau gabungan *multi-bill* / **Supplier Deposit (DP PO)** di **Purchasing → AP Payments** (`/purchasing/payments`).
- **Debit Note & Saldo Kredit Supplier (`1125`):** Untuk retur pembelian atau koreksi tagihan, [Purchasing Staff](05-purchasing.md) mengajukan **Debit Note** (`/purchasing/debit-notes`) → disetujui di Approvals → [Warehouse Staff](06-warehouse-staff.md) menjalankan **Dispatch Return** (bila ada barang keluar) → [Branch Accountant](04-accountant.md) menjalankan **Post Adjustment**. Kelebihan bayar, DP PO, dan surplus Debit Note terkumpul di **Saldo Kredit Supplier (`1125`)** untuk dipotongkan secara FIFO (**Apply Credit**) ke tagihan berikutnya.
- **Approval:** Jika nilai PR, PO, Debit Note, atau pembayaran melewati batas `Manager Limit` cabang, persetujuan otomatis naik ke **Owner (Tenant Admin)** atau **Co-Admin**.

> [!NOTE] Unit usaha non-stok (Services / Agency)
> Pada unit usaha jasa yang tidak memakai modul Inventory, langkah GRN oleh Warehouse Staff tidak muncul karena tidak ada penerimaan barang fisik.

---

## 2. Alur Penjualan (Order-to-Cash)

Dari penawaran harga sampai piutang terverifikasi lunas.

```mermaid
flowchart LR
  SLS["1. Sales Staff<br/>Buat Quotation & Sales Order"] -->|"Submit SO (bila perlu approval)"| APR["2. Branch Manager / Owner<br/>Setujui SO / Limit Kredit"]
  APR -->|"SO disetujui"| WHS["3. Warehouse Staff<br/>Kirim barang (Delivery Order)"]
  WHS -->|"Barang terkirim"| ACC["4. Branch Accountant<br/>Terbitkan Sales Invoice"]
  ACC -->|"Pembayaran masuk"| ACC2["5. Branch Accountant<br/>Catat Receipt / Verifikasi AR"]
  ACC2 -.->|"Overpayment / DP / CN pasca-bayar"| CRD["Saldo Kredit 2115<br/>Apply Credit atau Refund"]
  CRD -.->|"Ajukan Customer Refund"| APR2["Branch Manager / Owner<br/>Setujui Refund di Approvals"]
```

### Serah-terima penting
- **SO → Invoice:** [Sales Staff](08-sales-staff.md) menangani penawaran (**Quotation**) dan pesanan (**Sales Order**), tetapi menu **Invoices** dan **Receipts** sengaja disembunyikan darinya. Penerbitan faktur komersial (**Sales Invoice**) dilakukan oleh [Branch Accountant](04-accountant.md) (atau Branch Manager bila dibutuhkan).
- **Retur / Potongan Harga:** Jika pelanggan mengembalikan barang atau ada koreksi tagihan, [Sales Staff](08-sales-staff.md) membuat draf **Credit Note** (`/sales/credit-notes`), lalu disetujui dan diposting oleh pemeriksa independen ([Branch Manager](03-branch-manager.md) / [Accountant](04-accountant.md)). Bila faktur sumber sudah terlanjur dibayar, kelebihan Credit Note otomatis masuk ke **Saldo Kredit Pelanggan (`2115`)**.
- **Pelunasan Piutang, Multi-Invoice & DP (`Receipts`):** Pembuat SO/Invoice tidak boleh memverifikasi sendiri pelunasan yang ia buat. [Branch Accountant](04-accountant.md) dapat mencatat pelunasan satu invoice, pelunasan multi-invoice sekaligus, maupun **Customer Deposit / Uang Muka (DP)** sebelum faktur terbit di **Sales → Receipts** (`/sales/receipts`).
- **Kelebihan Bayar (`2115`), Apply Credit & Customer Refund:** Kelebihan transfer (misalnya karena terbit Credit Note) atau DP pelanggan terkumpul di akun **2115 Customer Credit Liability** (dilihat di `/sales/customers/[id]`). Accountant dapat langsung memotongkannya ke tagihan berikutnya (**Apply Customer Credit** secara FIFO), atau mengajukan **Customer Refund** (`RFD-...`) untuk disetujui oleh **Branch Manager / Owner** sebelum kas/bank keluar.

---

## 3. Alur Penggajian (Payroll)

Pemisahan tiga tahap (siapkan → verifikasi → setujui final & cairkan) serta pemisahan batch berdasarkan jabatan.

```mermaid
flowchart LR
  HR["1. HR & Payroll<br/>Siapkan Payroll Run Draft"] -->|"Verifikasi hitungan, BPJS, PPh 21"| ACC["2. Branch Accountant<br/>Verifikasi Payroll"]
  ACC -->|"Kirim untuk persetujuan final"| OWN["3. Owner / Co-Admin<br/>Approval Final di Approvals"]
  OWN -->|"Disetujui final"| DISB["4. Owner / Co-Admin<br/>Cairkan Payroll (Disburse)"]
```

### Tiga sub-batch otomatis
Saat **HR & Payroll** membuat draf penggajian, sistem memisahkan karyawan menjadi tiga kelompok:
1. **Regular Staff** — staf cabang biasa.
2. **Executive Officer** — manajer cabang / pejabat eksekutif.
3. **Owner Payroll** — kompensasi pemilik usaha.

> [!IMPORTANT] Aturan khusus Payroll
> - **HR & Payroll** tidak bisa menyusun atau mengubah nominal gaji **Executive Officer** atau **Owner**, serta tidak bisa mengedit baris gajinya sendiri.
> - **Branch Accountant** memverifikasi hitungan gaji reguler; **Owner / Co-Admin** memegang persetujuan final (**Payroll Final**) dan pencairan (**Disburse**).
> - Jika di perusahaan ada lebih dari satu Admin (Owner + Co-Admin), maka **Owner Payroll** harus disetujui oleh **Co-Admin** (tidak boleh menyetujui gaji sendiri).

---

## 4. Alur Kasir & POS (Point of Sale)

Integrasi antara aplikasi kasir (`web-pos`) dan pengawasan di `web-erp`.

```mermaid
flowchart LR
  BM["1. Branch Manager<br/>Pair terminal & atur shift"] -->|"Terminal siap"| KSR["2. Kasir POS<br/>Buka Shift, catat modal & jualan"]
  KSR -->|"Transaksi normal / offline"| KSR2["3. Kasir POS<br/>Tutup Shift & cetak Z-Report"]
  KSR -.->|"Butuh Void / Refund"| PIN["Branch Manager<br/>Masukkan Manager PIN 6 digit"]
  KSR2 -.->|"Ada batch offline bermasalah (Quarantine)"| REC["Branch Manager / Accountant<br/>Rekonsiliasi di menu POS (web-erp)"]
```

### Serah-terima penting
- **Login & Aplikasi:** [Kasir POS](10-kasir-pos.md) bekerja di aplikasi kasir terpisah (`web-pos`) menggunakan **Staff ID** dan **POS PIN** (atau kata sandi).
- **Saat ada pembatalan (Void/Refund):** Kasir tidak bisa membatalkan transaksi secara sepihak; perlu **Manager PIN (6 digit)** dari [Branch Manager](03-branch-manager.md).
- **Jika kasir berhalangan:** [Branch Manager](03-branch-manager.md) bisa melakukan **Force Close Shift** atau menjalankan **Cover Shift** sementara (maksimal 12 jam) lewat menu **Point of Sale → Terminals & Cover Shift** di `web-erp`.
- **Saat internet mati:** Transaksi tetap tersimpan di perangkat kasir dan disinkronkan saat online. Jika ada batch yang ditolak/dikarantina karena selisih atau anomali (**Quarantined Batches**), [Branch Manager](03-branch-manager.md) atau [Branch Accountant](04-accountant.md) yang menyelesaikan rekonsiliasinya di `web-erp`.

---

## Ringkasan Peta Persetujuan (Approvals)

Ke mana dokumen pergi saat Anda klik **Submit for approval**?

| Kondisi Dokumen | Tingkat Persetujuan | Siapa yang Memutuskan |
| --- | --- | --- |
| Transaksi cabang (PR, PO, SO, Debit Note, Jurnal, Opname, Stock Adjustment) di bawah **Manager Limit** & ada pemeriksa independen | Level 1 (`PENDING`) | **Branch Manager** cabang tersebut (atau Deputy jika didelegasikan) |
| Nilai melebihi **Manager Limit** cabang | Level 2 (`ESCALATED`) | **Owner (Tenant Admin)** atau **Co-Admin** |
| Nilai melebihi **Hard Cap** workspace | Level 2 (`ESCALATED`) | **Owner / Co-Admin** (pada profil Ketat/Moderat bisa terkunci sesuai aturan Controls & SoD) |
| Tidak ada **Branch Manager** independen di cabang (mis. pembuatnya sendiri adalah BM) | Level 2 (`ESCALATED`) | **Owner / Co-Admin** |
| **Payroll Final** atau **Reopen Accounting Period** | Level 2 (`ESCALATED`) | **Owner / Co-Admin** (Period Reopen wajib 2FA + Online PIN + Auditor Email terverifikasi) |
| **Customer Refund (`CUSTOMER_REFUND`)** | Level 1 (`PENDING`) / Level 2 (`ESCALATED`) | **Branch Manager** (≤ *Manager Limit*) atau **Owner / Co-Admin** (> limit; wajib review satuan, *no Bulk Approve*) |

---

← Kembali ke [Daftar Isi](README.md) · Lihat juga [FAQ: Kenapa Saya Tidak Bisa…? ](faq-kenapa-tidak-bisa.md)
