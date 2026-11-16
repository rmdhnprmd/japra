> **Bagian dari**: [PRD UI/UX – ERP/POS SaaS Multi-Cabang](./00-index-dan-changelog.md)  
> **Navigasi**: ← [04-alur-pos-dan-offline-mode.md](./04-alur-pos-dan-offline-mode.md) | [📋 Indeks Utama PRD](./00-index-dan-changelog.md) | [06-alur-admin-controls-dan-matriks-sod.md](./06-alur-admin-controls-dan-matriks-sod.md) → | [10-tabel-keputusan-sod.md](./10-tabel-keputusan-sod.md) (Sumber Tunggal SoD)

## 6. Alur Utama dan Layar (Lanjutan)

### 6.6 Inventory dan Purchasing

Sistem mengelola persediaan per cabang menggunakan metode penilaian **Rata-rata Tertimbang Bergerak (*Moving Average per Branch*)** pada rilis v1.0. Metode ini menjamin ketahanan terhadap rekonsiliasi stok negatif akibat sinkronisasi kasir POS offline yang tertunda.

> [!NOTE]
> **Pemisahan Lapisan Biaya (*Costing Layer*) vs Fisik (*Physical Layer*)**:
> Valuasi HPP di buku besar akuntansi terkunci 100% menggunakan *Moving Average per Cabang*. Fitur pelacakan fisik gudang (Nomor Batch/Lot, Serial Number, dan kedaluwarsa FEFO) dialokasikan pada Roadmap v1.1+ tanpa mengubah mesin perhitungan biaya dasar.

#### 1. Pengaman Saldo Stok Negatif (`old_qty <= 0`)
Ketika penerimaan barang baru (*Goods Received* atau penyesuaian stok positif) dibukukan pada cabang bersaldo nol atau negatif akibat transaksi offline, sistem menerapkan dua perlakuan deterministik:
1. **Penerimaan Belum Menutup Defisit (`old_qty + in_qty < 0`)**:
   * Sistem mempertahankan biaya satuan baru sama dengan biaya historis: $\text{new\_avg\_unit\_cost} = \text{old\_avg\_unit\_cost}$.
   * Selisih harga beli atas unit masuk dibukukan ke akun variansi:
     $$\text{Variansi} = \text{in\_qty} \times (\text{in\_cost} - \text{old\_avg\_cost}) \longrightarrow \text{Akun COGS / Inventory Valuation Variance}$$
2. **Penerimaan Menutup Defisit atau Bersaldo Positif (`old_qty + in_qty >= 0`)**:
   * Sistem menetapkan harga beli baru sebagai biaya satuan untuk sisa stok neto: $\text{new\_avg\_unit\_cost} = \text{in\_cost}$.
   * Selisih nilai atas kuantitas defisit yang berhasil ditutup dibukukan ke akun variansi:
     $$\text{Variansi} = \min(|\text{old\_qty}|, \text{in\_qty}) \times (\text{in\_cost} - \text{old\_avg\_cost}) \longrightarrow \text{Akun COGS / Inventory Valuation Variance}$$

#### 2. Siklus Status Dokumen Bisnis

```mermaid
flowchart LR
    subgraph PO["Purchase Order (PO)"]
        PODraft["Draft"] --> POPending["Pending Approval"]
        POPending --> POApproved["Approved (Open)"]
        POApproved --> POPartial["Partially Received"]
        POPartial --> POFull["Fully Received"]
        POApproved --> POClosed["Closed / Cancelled"]
    end

    subgraph AP["Supplier Bill (AP)"]
        APDraft["Draft"] --> APVerify["Pending Verification (3-Way Match)"]
        APVerify --> APVerified["Verified"]
        APVerified --> APApproved["Approved"]
        APApproved --> APPartial["Partially Paid"]
        APPartial --> APPaid["Paid / Cancelled"]
    end
```

* **Penerimaan Barang (*Goods Received / GRN*)**: Staf Gudang mencocokkan fisik barang dengan PO yang disetujui. Satu PO mendukung penerimaan bertahap (*partial receipt*, $\sum \text{qty diterima} \le \text{qty PO}$) serta pencatatan retur barang rusak ke pemasok.

#### 3. Stock Opname & Ketahanan Waktu Nyata

Saat sesi opname dimulai (*Start Count*), server membekukan angka stok sistem sebagai acuan (**`counted_at_snapshot_qty`**). Untuk mencegah distorsi akibat penjualan kasir selama opname berjalan, sistem merekam stempel waktu **`counted_at`** pada setiap baris item hitung.

$$\text{adjustment\_variance} = \text{counted\_qty} - (\text{counted\_at\_snapshot\_qty} + \text{movements\_before\_line\_counted\_at})$$

```mermaid
flowchart TD
    StartOpname["Mulai Opname (Freeze Snapshot)"] --> CountLine["Staf Gudang Hitung Fisik (Catat counted_at)"]
    CountLine --> DetectOffline{"Ada Transaksi POS Offline Terlambat?"}
    DetectOffline -->|Waktu POS < counted_at| OffsetGL["Offset Stok Fisik (qty_deducted = 0)<br>Reklasifikasi GL: Debit COGS, Credit Inventory Shrinkage"]
    DetectOffline -->|Waktu POS antara Started & counted_at| FlagConcurrent["Tandai OPNAME_CONCURRENT_OFFLINE_TX<br>Review Manual di Inventory > Concurrent Review"]
    DetectOffline -->|Waktu POS > counted_at| NormalSale["Penjualan Normal Mengurangi Stok Pasca-Opname"]
    OffsetGL --> CloseOpname["Persetujuan & Posting Jurnal Penyesuaian"]
    FlagConcurrent --> CloseOpname
    NormalSale --> CloseOpname
```

* **Proteksi Sinkronisasi POS Terlambat (*Anti-Double-Deduction*)**:
  * Jika struk POS offline terjadi sebelum waktu hitung baris fisik (`transaction_timestamp < line.counted_at`) dan baru tersinkronisasi setelah opname disahkan, barang tersebut sudah keluar sebelum dihitung.
  * Server membatalkan pemotongan saldo stok kedua kalinya (`qty_deducted = 0`) dan mereklasifikasi jurnal buku besar:
    * **Debit**: `COGS / Harga Pokok Penjualan`
    * **Kredit**: `Inventory Shrinkage / Stock Adjustment Variance` (menggantikan akun aset `Inventory`).
* **Anomali Waktu Konkuren (`OPNAME_CONCURRENT_OFFLINE_TX`)**:
  * Transaksi dengan stempel waktu di antara `opname.started_at` dan `line.counted_at` ditandai berstatus `PENDING_REVIEW` pada tabel `opname_concurrent_offline_reviews`.
  * Akuntan atau Manajer Cabang merekonsiliasi transaksi pada tab *Concurrent Offline Sales Review* melalui keputusan `ADJUSTMENT_POSTED` atau `ACCEPTED_AS_IS`.

#### 4. Transfer Antar-Cabang (*Branch Transfer*) & Penanganan Selisih

Alur standar: Draf disiapkan oleh Staf Gudang Asal (`Create`) → Disetujui dan dikirim sekaligus melalui **`Approve & Dispatch`** oleh Manajer Cabang Asal (status berubah menjadi **`In transit`**) → Diterima oleh Staf Gudang Tujuan (**`Received`**; pembuat dilarang menerima).

* **Alur Fallback Tanpa Staf Gudang**:
  * Cabang Asal tanpa Staf Gudang: Draf dibuat oleh Manajer Cabang Asal; aksi `Approve & Dispatch` dieskalasi ke Tenant Admin.
  * Cabang Tujuan tanpa Staf Gudang: Penerimaan fisik (`Receive`) dieksekusi oleh Manajer Cabang Tujuan. Jika cabang tujuan tidak memiliki manajer aktif, aksi dialihkan ke Tenant Admin dengan wajib melampirkan berkas bukti fisik penerimaan.
* **Pemantauan Umur Barang (*In-Transit Stock Aging*)**:
  * Sistem mengirim pengingat otomatis ke cabang tujuan pada **$+3\text{ hari kerja}$** dan **$+7\text{ hari kerja}$**.
  * Jika barang belum diterima setelah **$+7\text{ hari kerja}$**, sistem otomatis mengeskalasikan dokumen ke Tenant Admin untuk investigasi pengiriman tertunda.
* **Penanganan Selisih Pengiriman**:
  * **Penerimaan Kurang ($\text{Fisik Diterima} < \text{Dikirim}$)**: Sistem memasukkan fisik diterima ke stok cabang tujuan, menahan selisih di akun transit, dan meminta Tenant Admin memilih 1 dari 3 opsi alokasi:
    1. `Charge Origin Branch` (Membebankan ke cabang asal).
    2. `Charge Destination Branch` (Membebankan ke cabang tujuan).
    3. `Record as Logistics / Insurance Claim Receivable` (Klaim asuransi/ekspedisi).
  * **Penerimaan Berlebih (*Over-Received*, $\text{Fisik Diterima} > \text{Dikirim}$)**: Sistem menolak penambahan stok otomatis, menandai dokumen sebagai `Over-received`, dan mengeskalasi keputusan ke antrean `Approvals > Needs my decision` milik Tenant Admin dengan 2 opsi eksplisit:
    1. **`Accept Excess & Adjust Origin`**: Menyetujui kelebihan fisik untuk cabang tujuan serta menyesuaikan saldo stok dan valuasi cabang pengirim secara otomatis.
    2. **`Reject Excess & Return/Quarantine`**: Menolak pengakuan stok utama atas selisih berlebih dan memasukkannya ke zona karantina/retur pengirim.
* **Relokasi Darurat (*Emergency Stock Relocation*)**:
  * Jika cabang asal tutup atau tidak memiliki staf aktif (`warehouse_staff = 0` dan `branch_manager = 0`), Tenant Admin berwenang menginisiasi transfer darurat dengan wajib mengunggah **Surat Perintah Relokasi / BAP Fisik Penutupan Toko** (PDF/JPG minimal 100 KB).
* **Penyaluran Antar-Unit Bisnis (*Inter-Unit Stock Requisition*)**:
  * Paket **Business**, **Enterprise**, dan **Custom** dengan $\ge 2$ unit inventori aktif (`activeInventoryUnitsCount >= 2`) membuka tab **`Inter-Unit Requisition`** di `/inventory/transfers`.
  * Permintaan diajukan oleh Staf Gudang / Manajer Cabang unit pemohon (menggantikan peran usang non-kanonik) dengan isolasi baris berbasis kepemilikan cabang (`origin_branch_id` atau `destination_branch_id`).
  * Unit pengirim menerbitkan *Internal Dispatch Note* (IDN) setelah otorisasi Manajer unit asal, memotong stok sumber, lalu membukukan jurnal cermin (*Mirror Due To / Due From Journals*) melalui akun perantara (*Inter-Unit Clearing Account*) sebelum gudang penerima mencatat GRN.

---

### 6.7 Finance dan Payroll

Sistem menjalankan jurnal, buku besar, dan pelaporan keuangan terpisah per cabang.

#### 1. Penguncian (`Lock Period`) & Pembukaan Kembali (`Reopen Closed Period`) Periode Akuntansi

Kontrol periode akuntansi ditempatkan di `Workspace > Controls & SoD > Overview` dan antrean persetujuan `Approvals > Needs my decision` untuk menjaga menu `Finance` milik Tenant Admin tetap murni *View-Only*.

```mermaid
stateDiagram-v2
    [*] --> Terbuka: Periode Berjalan
    Terbuka --> Terkunci: Lock Period (Akuntan / TA Approval)
    Terkunci --> Jendela48Jam: Reopen Disetujui (PIN TA + 48 Jam Window)
    Jendela48Jam --> Terkunci: Timer 48 Jam Habis (Auto-Lock)
    Terkunci --> ReviewKepatuhan: Reopen Ke-3 & Seterusnya
    ReviewKepatuhan --> Jendela48Jam: Clearance Approved (SLA 2 Hari Kerja)
    ReviewKepatuhan --> TerkunciPermanen: REOPEN_REJECTED_BY_COMPLIANCE (Veto Mutlak)
```

* **Validasi Sebelum Penguncian Periode (`Lock Period` — 0-Override)**:
  Akuntan mengeksekusi penguncian bulanan langsung (`POST /api/finance/periods/{id}/lock`) di tab *Accounting Periods* pada **Profil Ketat maupun Profil Ringan** setelah seluruh validasi prasyarat lulus. Hanya **cabang tanpa Akuntan** dan permohonan **Reopen Period** yang diajukan kepada Tenant Admin. Server memvalidasi 3 kondisi mutlak sebelum mengunci:
  1. Seluruh shift terminal POS fisik cabang berstatus tertutup (`CLOSED` → pelanggaran: `PRE_LOCK_POS_OPEN_SHIFT`).
  2. Perangkat POS aktif (token $\le 7\text{ hari}$) telah menyelesaikan seluruh sinkronisasi antrean lokal (`PRE_LOCK_UNSYNCED_OFFLINE_TX`).
  3. Antrean sinkronisasi server dan tabel `pos_order_anomaly_audits` bebas dari status `Failed`, `Quarantined`, atau `PENDING_AUDIT` (`PRE_LOCK_PENDING_ANOMALIES`).
  Pelanggaran salah satu kondisi di atas **memblokir penguncian secara mutlak dengan `422 Unprocessable Entity` (`PeriodLockErrorCode`) tanpa mekanisme *override* manual**.
* **Spesifikasi Pembukaan Kembali Periode (*Reopen Closed Period*)**:
  * Persetujuan pembukaan kembali membuka jendela koreksi selama **maksimal 48 jam** (dilengkapi hitungan mundur `HH:MM:SS` pada header modul Finance).
  * Mewajibkan verifikasi PIN Online 6 digit Tenant Admin (tunduk pada *24-Hour Cooling Period*) dan alasan tertulis.
  * Sistem otomatis mengirimkan notifikasi keamanan prioritas tinggi ke `Secondary Oversight / Auditor Email`.
  * **Batas Pembukaan Berulang**:
    * Reopen ke-1 dan ke-2: Wajib persetujuan Tenant Admin dengan PIN online dan alasan baru.
    * Reopen ke-3 dan seterusnya: Wajib memperoleh persetujuan investigasi kepatuhan (**Platform Compliance Clearance**) dari tim Platform Support dengan SLA maksimal 2 hari kerja.
    * Jika Platform Support menolak (*Reject*), pengajuan dibatalkan permanen dengan status `REOPEN_REJECTED_BY_COMPLIANCE` (tombol buka periode dikunci mati; koreksi selanjutnya wajib menggunakan Jurnal Penyesuaian Retrospektif pada periode aktif).
* **Perlakuan Struk POS Offline Lintas Periode**:
  * Transaksi kasir offline yang tersinkronisasi ke periode yang telah dikunci **tidak ditolak**, melainkan dibukukan dengan:
    $$\text{Posting Date} = \text{Hari Pertama Periode Aktif yang Terbuka}$$
    $$\text{Transaction Date} = \text{Stempel Waktu Asli Transaksi Offline}$$
    disertai penanda audit: `"Late offline sync – posted to current open period"`.
  * Dokumen online yang diberi tanggal mundur (*backdated*) ke periode terkunci ditolak mutlak (`rule_code: PERIOD_LOCKED`).

#### 2. Matriks Pemisahan Tugas Utang Usaha (AP)

| Jalur | Kondisi Cabang | Pembuat (`Create`) | Pemeriksa 3-Way Match (`Verify`) | Penyetuju (`Approve`) | Pengeksekusi Bayar (`Pay`) |
|---|---|---|---|---|---|
| **Jalur 1** | Standar (Ada Purchasing & Akuntan) | Staf Purchasing / Sistem | Akuntan Cabang | Manajer Cabang | Akuntan Cabang |
| **Jalur 2** | Tagihan Manual Akuntan (Tanpa Purchasing) | Akuntan Cabang | Manajer Cabang | • Ketat: Eskalasi Tenant Admin<br>• Ringan: Manajer Cabang | • Akuntan Kedua (bila $\ge 2$ Akuntan)<br>• Ketat: Tenant Admin (Approvals)<br>• Ringan: Manajer Cabang |
| **Jalur 3** | Cabang Tanpa Akuntan (Ada Purchasing) | Staf Purchasing | Manajer Cabang | • Ketat: Eskalasi Tenant Admin<br>• Ringan: Manajer Cabang | • Ketat: Manajer ($\le$ Batas Manajer, bukan maker); Tenant Admin ($>$ Batas Manajer)<br>• Ringan: Manajer Cabang |
| **Jalur 4** | Tanpa Purchasing & Tanpa Akuntan | Manajer Cabang | Eskalasi ke Tenant Admin | Eskalasi ke Tenant Admin | Tenant Admin (*Executive Emergency Settlement*) |

*Setiap eksekusi `Pay` atau `Verify AR` oleh Tenant Admin dijalankan melalui sub-form detail di dalam antrean `Approvals > Needs my decision` untuk menjaga menu Finance tetap murni View-Only.*

#### 3. Alur Penggajian 4 Langkah (*Payroll Lifecycle*)

```mermaid
flowchart LR
    P1["1. Draft / Prepare (HR / Fallback Akuntan)"] --> P2["2. Verify (Akuntan Independen)"]
    P2 --> P3["3. Final Approval (Tenant Admin / Co-Admin)"]
    P3 --> P4["4. Disburse / Mark as Paid (Akuntan / Sub-form Approvals)"]
```

1. **Langkah 1: Penyusunan Draf (*Draft / Prepare*)**: Disiapkan oleh staf HR cabang. Jika cabang tidak memiliki HR, draf disusun melalui perangkapan `HR + Akuntan` atau fallback oleh Akuntan cabang. Jika cabang tidak memiliki HR dan Akuntan, Manajer Cabang menyusun draf terbatas bagi staf non-manajer.
2. **Langkah 2: Pemeriksaan Independen (*Verify*)**: Akuntan cabang memverifikasi komponen hitungan. Jika draf disusun oleh Akuntan (karena tanpa HR) atau Manajer Cabang, langkah verifikasi otomatis dilewati dan batch langsung naik ke Tenant Admin (`rule_code: SOD_NO_INDEPENDENT_CHECKER`).
3. **Langkah 3: Persetujuan Akhir (*Final Approval*)**: Disahkan oleh Tenant Admin atau Co-Admin di antrean `Approvals > Payroll final`. Deputy Approver hanya menyetujui **sub-batch Staf Reguler** dengan mandat tertulis eksplisit dan **dilarang mutlak** menyetujui atau mencairkan sub-batch *Executive & Owner Payroll*.
4. **Langkah 4: Pencairan Dana (*Disburse / Mark as Paid*)**:
   * **Staf Reguler**: Akuntan mencairkan melalui `Finance > Cash & Bank`. Jika cabang tanpa akuntan, Tenant Admin mencairkan melalui tombol pencairan di panel detail Approvals.
   * **Pembatasan Deputy**: Tombol kasir/bank ini terkunci bawaan bagi Deputy Approver kecuali Tenant Admin mengaktifkan opsi eksplisit `"Grant Bank Settlement & Payroll Disbursement Authority"`, serta tetap terkunci mutlak untuk sub-batch *Executive & Owner Payroll*.
   * **Validasi Tantangan Auditor**: Seluruh endpoint pencairan (`Mark as Paid` manual maupun `Xendit Disburse`) menolak eksekusi (`AUDITOR_SIGN_OFF_REQUIRED`) jika batch berstatus selain `APPROVED_FOR_DISBURSEMENT` saat `requires_auditor_oversight = true`.
   * **Penanganan Kegagalan Parsial Asinkron XenPayouts**: Jika bank tujuan menolak sebagian rekening penerima melalui webhook XenPayouts, sistem menandai `payout_batch_items` gagal sebagai `FAILED`, mengubah status batch ke `PARTIALLY_FAILED_DISBURSEMENT`, membukukan **jurnal pembalik (*append-only reversal journal*)** ke pos `Hutang Gaji Tertunda`, dan menyediakan tombol **`Retry Failed Payout Items`** khusus penerima gagal tanpa mengirim ulang baris yang sudah sukses.

#### 4. Pemisahan Gaji Pimpinan & Ketentuan Admin Tunggal

* **Pemisahan Otomatis Gaji Pejabat (*Executive / Officer Payroll*)**:
  Sistem memecah otomatis (*auto-split*) baris gaji milik HR, Akuntan, Manajer Cabang, dan Deputy ke dalam sub-batch terisolasi yang **hanya terlihat oleh Tenant Admin / Co-Admin**. Staf operasional cabang dan Deputy Approver diblokir total dari melihat maupun memutus baris gaji pejabat ini.
* **Finalisasi Gaji Tenant Admin Sendiri (*Owner / Tenant Admin Payroll*)**:
  * **Multi-Admin ($\ge 2$ TA)**: Jika terdapat $\ge 2$ Tenant Admin aktif (*Co-Admin*), persetujuan gaji Tenant Admin A wajib dialihkan ke Tenant Admin B.
  * **Solo-Admin (Profil Ketat)**: Jika hanya ada satu Tenant Admin, pengajuan finalisasi gaji mandiri **tidak pernah cair langsung** dan memasuki status **`AWAITING_AUDITOR_SIGN_OFF`**. Tanpa **`Secondary Oversight / Auditor Email` terverifikasi**, pengajuan diblokir dengan `rule_code: AUDITOR_EMAIL_REQUIRED`.
  * **Tantangan Kriptografis Auditor**: Sistem mengirim tautan tantangan 256-bit sekali pakai (hash SHA-256 di server, TTL `24 jam`) ke Auditor Email untuk konfirmasi `POST` satu klik (`APPROVED_FOR_DISBURSEMENT` atau `REJECTED_BY_AUDITOR`). Pencairan hanya berjalan setelah `secondary_oversight_token` tercatat dan event `OWNER_PAYROLL_AUDITOR_SIGNED` masuk ke log audit.
  * **Solo-Admin (Profil Ringan)**: Finalisasi mandiri mensyaratkan alamat `Auditor Email` aktif terverifikasi (`VERIFIED`) dan otorisasi PIN 6 digit TA (ditolak dengan `AUDITOR_EMAIL_REQUIRED` jika belum terverifikasi), lalu disahkan dengan penanda audit `"Owner self-payroll approved"` dan notifikasi instan ke Auditor Email.

#### 5. Komponen Penggajian & Kepatuhan Hukum

* **Potongan Wajib & Sukarela**: Antarmuka menyediakan kolom input nominal terdedikasi untuk `Tax Deduction (PPh 21)` dan `BPJS Deduction` yang terhubung langsung ke akun kewajiban (*Payable*) cabang.
* **Batas Maksimal Potongan Pinjaman/Selisih Kasir (PP No. 36 Tahun 2021 Pasal 65)**:
  * Pemotongan saldo klaim selisih kas POS (`Employee Receivable / Cashier Shortage Claim`) ditegakkan secara otomatis dengan batas maksimal:
    $$\text{Total Potongan Non-Wajib} \le 50\% \times \text{Upah Bruto Bulanan}$$
  * Sisa kelebihan klaim otomatis dialihkan ke siklus penggajian bulan berikutnya (*auto carry-forward*).
* **Pemutihan Piutang Selisih Kasir (*Write-Off*)**:
  * Penutupan status klaim kasir macet menjadi `WRITTEN_OFF` wajib disetujui Tenant Admin di antrean `Approvals > Needs my decision` (dilarang diputuskan oleh Manajer Cabang).
  * Sistem membukukan jurnal otomatis:
    * **Debit**: `Bad Debt Expense / Beban Piutang Tak Tertagih`
    * **Kredit**: `Employee Receivable / Piutang Karyawan (Cashier Shortage Claim)`

---

### 6.8 Spesifikasi Alur Kerja, *State Machine*, & SoD 5 Modul Add-on Standar

Lima modul add-on bisnis beroperasi di dalam batas *row-level* cabang serta mewarisi aturan `RuleCode`, `Lock Period`, dan SoD inti:

| Modul Add-on | Siklus *State Machine* Kanonik | Pemisahan Peran (*Maker → Verifier → Approver*) | Dampak Stok & Jurnal Otomatis |
|---|---|---|---|
| **Manufacturing (MRP & BOM)** | `BOM_DRAFT` → `WO_PLANNED` → `MATERIAL_ISSUED` → `PRODUCTION_COMPLETED` / `SCRAPPED` | **Staf Gudang / Produksi** (buat draf BOM/WO & konsumsi bahan); **Akuntan** (verifikasi selisih biaya overhead/scrap); **Manajer Cabang** ($\le$ Limit) / **Tenant Admin** ($>$ Limit atau revisi BOM aktif). | Konsumsi bahan mengurangi nilai Moving Average bahan baku (**Kredit** Persediaan Bahan) dan membentuk WIP; penyelesaian produksi mendebit **Persediaan Barang Jadi** (**PSAK 202**). |
| **Projects & Timesheets** | `PROJECT_ACTIVE` → `TIMESHEET_SUBMITTED` → `MILESTONE_BILLED` → `INVOICED` → `CLOSED` | **Staf Proyek** (input *timesheet*, *deliverables*, draf penagihan); **Manajer Cabang** (setujui jam kerja & progres); **Akuntan** (terbitkan & verifikasi AR `Verify AR` faktur proyek). | Jam kerja *billable* yang disetujui membentuk pengakuan **Piutang Usaha / Pendapatan Proyek** saat faktur diterbitkan Akuntan; Staf Proyek dilarang menerbitkan faktur sepihak. |
| **CRM & Loyalty** | `LEAD_OPEN` → `QUALIFIED` → `WON` / `LOST`;<br>Poin & Voucher: `EARNED` → `REDEEMED` / `EXPIRED` | **Staf Sales** (kelola *leads* & kampanye draf); **Kasir POS** (*earn/redeem* poin sesuai aturan baku); **Manajer Cabang / Tenant Admin** (setujui aturan poin, plafon diskon, & koreksi poin manual di luar batas POS). | Penukaran (*redeem*) poin/voucher diakui sebagai pengurang pendapatan penjualan atau **Beban Program Loyalitas** (Debit **Liabilitas Poin/Beban Promo**, Kredit **Pendapatan**). Koreksi poin manual mensyaratkan alasan audit. |
| **Asset & Maintenance** | `ASSET_REGISTERED` → `IN_SERVICE` → `MAINTENANCE_SCHEDULED` → `DEPRECIATED` → `DISPOSED` | **Staf Gudang** (registrasi fisik & jadwal servis); **Akuntan** (verifikasi nilai buku, akumulasi penyusutan bulanan, & jurnal penghapusan); **Manajer Cabang** ($\le$ Limit servis) / **Tenant Admin** (`DISPOSED` & penjualan/penghapusan aset). | Jalannya penyusutan bulanan memposting **Debit Beban Penyusutan / Kredit Akumulasi Penyusutan** (diblokir saat periode terkunci); `DISPOSED` membalik nilai buku & mencatat untung/rugi pelepasan aset. |
| **Sales Channels (Marketplace)** | `CHANNEL_CONNECTED` → `ORDER_SYNCED` → `SHIPPED` → `PAYOUT_SETTLED` / `DISPUTED` | **Staf Sales** (sinkronisasi katalog, proses pesanan, & cetak resi); **Staf Gudang** (penyerahan barang & potong stok); **Akuntan** (verifikasi settlement dana & rekonsiliasi selisih biaya kanal; 0-Akuntan eskalasi ke TA). | `ORDER_SYNCED` mereservasi stok fisik (`Outbound`); `PAYOUT_SETTLED` membukukan **Debit Kas/Kliring + Beban Biaya Kanal**, **Kredit Piutang Marketplace** secara atomik & idempoten per `settlement_id`. |

> **Penegakan Invariant Lintas Add-on**: Seluruh pengakuan biaya HPP produksi, penyusutan aset, koreksi poin manual, maupun penyelesaian dana *marketplace* tunduk pada kunci periode (`PRE_LOCK_PERIOD_CLOSED`) dan memicu eskalasi 4 lapis ke Tenant Admin bila cabang tidak memiliki Akuntan (`SOD_NO_INDEPENDENT_CHECKER`).
