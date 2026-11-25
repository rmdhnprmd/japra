> **Bagian dari**: [PRD UI/UX – ERP/POS SaaS Multi-Cabang](./00-index-dan-changelog.md)  
> **Navigasi**: ← [05-alur-inventory-purchasing-finance-payroll.md](./05-alur-inventory-purchasing-finance-payroll.md) | [📋 Indeks Utama PRD](./00-index-dan-changelog.md) | [07-rbac-kontrak-backend-dan-rule-sod.md](./07-rbac-kontrak-backend-dan-rule-sod.md) →

> [!NOTE]
> **Rujukan Terpusat Admin Tenant**: Rangkuman menyeluruh konsol **Admin Tenant** (portal `app.japra.com`, 4 rute pemulihan `Hard Suspended`, dan 13 varian visual sidebar) tersimpan di [**`16-spesifikasi-halaman-admin-tenant.md`**](./16-spesifikasi-halaman-admin-tenant.md).

---

## 6.8 Tagihan (*Billing*) & Pengaturan (*Settings*)

Penagihan sistem dihitung per cabang aktif dalam siklus bulanan (atau tahunan opsional) dan digabung ke dalam satu invoice per tenant. 

### Ketentuan Kuota & Status Tagihan
* **Entitas Terarsip**: Cabang atau unit berstatus **`Archived Branch / Unit`** tidak dihitung dalam kuota aktif dan tidak ditagih sebagai *extra branch*.
* **Perangkat POS Dinonaktifkan**: Perangkat kasir berstatus **`DECOMMISSIONED`** tidak dihitung dalam kuota aktif cabang dan tidak ditagih sebagai *extra POS device*.
* **Batas Kuota Dasar Tablet Kasir Fisik**:
  * `Trial`: Maksimal 2 perangkat fisik.
  * `Basic`: Maksimal 2 perangkat fisik per cabang.
  * `Business`: Maksimal 5 perangkat fisik per cabang.
  * `Enterprise / Custom`: Disesuaikan dengan kontrak kerja sama.
* **Prorata Siklus Tagihan (*Proration*) & PPN Tagihan SaaS**:
  * Penambahan cabang aktif, add-on perangkat POS, atau *upgrade* paket di tengah periode berjalan ditagih secara **prorata harian** untuk sisa hari siklus berjalan (`(sisa_hari / total_hari_siklus) × selisih_tarif`), lalu diselaraskan penuh pada tanggal perpanjangan berikutnya.
  * Pengarsipan cabang atau *downgrade* paket tidak menerbitkan pengembalian tunai (*non-refundable*), tetapi langsung memotong tagihan siklus perpanjangan berikutnya (kredit sisa kuota dihitung pada paket tahunan sesuai kontrak).
  * Seluruh invoice langganan SaaS PT Japra Solusi Teknologi menambahkan **PPN sesuai tarif UU HPP** dan menerbitkan **e-Faktur pajak masukan** (PDF tersedia di `Workspace > Billing > Invoices`) bila tenant melengkapi NPWP perusahaan di `Settings > Company`.

---

### Tata Kelola Perubahan Paket (Upgrade & Downgrade)

Alur perubahan paket mengacu pada skenario perubahan paket di [Bab 5.4.3](./02-arsitektur-informasi-dan-navigasi.md#543-dampak-perubahan-paket-upgrade--downgrade).

1. **Prasyarat Penurunan Paket (*Downgrade*)**:  
   Tenant Admin wajib menonaktifkan cabang atau unit yang melebihi kuota paket tujuan menjadi **`Archived Branch / Unit`** terlebih dahulu. Aksi pengarsipan tetap diizinkan saat tenant berstatus `Suspended (Read-only)` maupun `Hard Suspended`.
2. **Modal Konfirmasi Dampak Downgrade**:  
   Sebelum penurunan paket dieksekusi, antarmuka menampilkan dialog rincian dampak:
   * **Modul Terkunci**: Daftar add-on yang beralih status menjadi **`Locked Module`** (data historis tetap dapat diekspor via `Settings > Data & Export`).
   * **Penyederhanaan Aturan Persetujuan**: Menetapkan nilai **Batas Manajer** tunggal per jenis transaksi berdasarkan batas paling konservatif.
   * **Kelebihan Perangkat POS**: Perangkat aktif di atas kuota paket tujuan wajib di-*decommission* atau didaftarkan sebagai add-on berbayar.
   * **Peralihan Peran Staf**: Pengguna dengan peran `Staf Manajemen Proyek` atau peran kustom pada unit Jasa wajib dialihkan kembali ke 8 peran bawaan paket Basic.
   * **Pencabutan Integrasi Enterprise**: Penonaktifan fitur SSO, API, dan dukungan prioritas. Sistem otomatis mengirim email penyetelan kata sandi lokal kepada seluruh pengguna SSO agar akses akun tidak terputus.

---

### Penanganan Perangkat Kasir: Perangkat Sehat vs Force Decommission

Pengarsipan cabang mensyaratkan tidak ada sesi kasir yang terbuka, tidak ada transaksi offline yang menggantung, dan tidak ada transfer stok yang sedang berjalan (*In transit*).

```mermaid
flowchart TD
    A["Pengarsipan Cabang / Tutup Buku"] --> B{"Kondisi Perangkat POS?"}
    B -->|Perangkat Sehat| C["Jalur A: Sinkronisasi Normal / Unggah Backup"]
    B -->|Perangkat Hilang / Rusak| D["Jalur B: Force Decommission Lost Device"]
    
    C --> C1["Sinkronkan saat online ATAU<br>Unggah .japra-pos-backup ke Karantina"]
    
    D --> D1["Input Uang Fisik Terakhir<br>(Recovered Physical Cash)"]
    D1 --> D2["Selisih masuk akun:<br>Unreconciled POS Device Loss / Suspense"]
    D2 --> D3["Terbitkan Ad-hoc Stock Opname<br>(Inventory Shrinkage)"]
    D3 --> D4["Batas 60 Hari Kalender:<br>Write-off & Purge Quarantined Batches"]
```

#### Jalur A: Perangkat Sehat
1. **Sinkronisasi Otomatis**: Perangkat melakukan pengiriman antrean FIFO ke server begitu kembali terhubung ke jaringan internet. Transaksi berusia $\le 30\text{ hari}$ dibukukan ke periode terbuka, sedangkan transaksi $> 30\text{ hari}$ dialihkan ke karantina (`OFFLINE_TRANSACTION_STALE_AUDIT_REQUIRED`).
2. **Unggah Cadangan Darurat (`.japra-pos-backup`)**: Tenant Admin mengekspor cadangan terenkripsi dari tablet dan mengunggahnya via portal ERP pada menu `Units & Branches > [Cabang] > tab POS Devices > Import Emergency Offline Backup`. Endpoint `POST /api/pos/import-backup` tetap dibuka saat akun berstatus `Hard Suspended`. Transaksi masuk ke tabel karantina `quarantined_offline_batches` (`status = 'PENDING_REVIEW'`) tanpa membukukan beban kerugian.

#### Jalur B: Perangkat Hilang / Rusak Fisik (*Force Decommission*)
Jika tablet kasir hilang atau rusak permanen saat masih memegang transaksi offline, Tenant Admin mengeksekusi aksi darurat **`Force Decommission Lost POS Device & Close Orphaned Shift`**:
1. **Penyelamatan Uang Fisik**: Modal mewajibkan input uang tunai yang berhasil diselamatkan dari laci kasir (`Recovered Physical Cash`). Transaksi offline yang belum tersinkronisasi **tidak diakui sebagai pendapatan penjualan**.
2. **Akun Penampung Selisih Kas (*Suspense*)**: Sistem menyetorkan uang fisik yang terselamatkan ke kas cabang (`Debit: Kas / Bank`), membandingkannya dengan saldo server, dan mencatat selisihnya ke akun sementara **`Unreconciled POS Device Loss / Suspense`**.
3. **Penyesuaian Persediaan (*Inventory Shrinkage*)**: Sistem otomatis menerbitkan tugas *Ad-hoc Stock Opname* untuk menghitung fisik barang dan membukukan selisih stok ke akun beban **`Inventory Shrinkage / Kerugian Barang Hilang POS`**.
4. **Masa Simpan Akun Suspense (Maksimal 60 Hari)**:  
   Jika perangkat tidak ditemukan dalam 60 hari kalender, saldo suspense ditutup ke beban laba rugi tahun berjalan.
5. **Pelepasan Kuncian Tutup Buku (*Write-off & Purge*)**:  
   Tenant Admin menjalankan aksi **`Write-off & Purge Quarantined Batches`** (wajib verifikasi PIN TA + notifikasi Auditor Email) untuk menetapkan status akhir karantina menjadi **`PURGED_LOST_DEVICE`**, sehingga *Period Lock* dapat disahkan.
6. **Penanganan Perangkat yang Ditemukan Kembali Pasca-Purge**:  
   Jika perangkat ditemukan setelah tutup buku disahkan, server menerima data dengan penanda `reason_code = 'RECOVERED_AFTER_PURGE_AUDIT_ONLY'`. Sistem melarang posting transaksi langsung ke periode lama. Akuntan membuat **Jurnal Penyesuaian Pemulihan (*Recovery Adjustment Journal*) pada periode aktif** untuk menyesuaikan saldo kerugian, lalu menutup status karantina menjadi **`RECONCILE_WITH_ADJUSTMENT`**.

---

## 6.9 Pengendalian Internal & Evaluasi Wewenang (*Controls & SoD*)

Menu *Controls & SoD* tersedia pada seluruh paket langganan dengan tingkat kedalaman konfigurasi berbeda:

| Fitur Antarmuka | Paket Trial, Business, Enterprise & Custom | Paket Basic |
|---|---|---|
| **Overview** | Menampilkan peringatan kombinasi peran, antrean eskalasi, item melewati SLA, anomali harga offline (`ANOMALY_FLAG_NEEDS_AUDIT`), konflik QRIS terlambat (`QRIS_LATE_SETTLEMENT_CONFLICT`), audit PIN dicabut (`REVOKED_MANAGER_PIN_USED_OFFLINE`), review opname konkuren, dan status kunci periode. | Sama dengan paket di sebelah kiri. |
| **Approval Rules** | Menyediakan batas nominal per jenis transaksi dan per peran (PO, Bill, Sales, Void, Opname, Transfer, Jurnal, dan Bank). Menyediakan kolom **Hard cap**, pengaturan SLA per peran (hari kerja), dan SLA eskalasi Tenant Admin. | Format sederhana: satu input SLA umum (`1 business day`), diikuti tabel transaksi modul aktif dengan kolom tunggal **Batas Otorisasi Cabang (Manajer & Akuntan Karantina)** dan kolom **Hard cap** (khusus profil Ringan). |
| **SoD Conflicts & Matrix** | Visualisasi interaktif matriks 9 penanda tugas (*Task Markers*), konfigurasi profil Ketat/Ringan, dan pemetaan konflik peran. | Disembunyikan dari sidebar. Peringatan benturan tugas tetap tampil pada halaman `Overview` dan `Members`. |
| **Audit Export** | Tersedia: ekspor CSV (Trial/Business), XLSX & Terjadwal (Enterprise), serta Streaming SIEM/S3 (Custom). | Tidak tersedia. |

---

### Aturan Pokok Mesin Evaluasi SoD

1. **Larangan Mutlak Menyetujui Transaksi Sendiri (*Self-Approval Blocked*)**: Pengguna tidak dapat menyetujui, memverifikasi, atau membayar transaksi yang dibuatnya sendiri (`SOD_SELF_APPROVAL`).
2. **Ketiadaan Pemeriksa Kedua**: Jika cabang tidak memiliki approver independen yang memenuhi syarat, transaksi otomatis naik ke Tenant Admin (`SOD_NO_INDEPENDENT_CHECKER`).
3. **Penyebab Eskalasi ke Tenant Admin**:
   * Nominal transaksi melampaui Batas Manajer Cabang (`MANAGER_LIMIT_EXCEEDED`).
   * Waktu respon melampaui batas SLA persetujuan cabang.
   * Transaksi telah ditolak atau diminta revisi sebanyak dua kali (`APPROVAL_RESUBMIT_LIMIT_ESCALATED`).
   * Transaksi melibatkan Manajer Cabang secara pribadi (misal selisih kas saat *Cover shift* atau anomali audit kasir).
   * Permohonan pembukaan kembali periode akuntansi tertutup (*Period Reopen*).
   * Persetujuan akhir daftar penggajian eksekutif (*Executive / Officer Payroll*).
4. **Perlindungan Batas Otorisasi & Plafon Keras (*Hard Cap*)**:
   * Hanya Tenant Admin yang berhak menaikkan Batas Manajer dan Hard Cap.
   * Setiap pelonggaran batas wajib memverifikasi ulang PIN online Tenant Admin, mengirimkan **`HIGH PRIORITY SECURITY ALERT`** ke `Secondary Oversight / Auditor Email`, dan tercatat permanen di `Activity Log`.
   * Penurunan batas nominal (memperketat kontrol) tidak memerlukan PIN, tetapi langsung mengevaluasi ulang transaksi berstatus `Pending`. Transaksi yang melampaui batas baru otomatis dieskalasi ke tingkat atas.
5. **Kewajiban Email Pengawas untuk *Single-Owner Override* & *Owner Self-Payroll***:  
   * Pada Profil Ringan, aksi *Single-owner override* (transaksi di atas Batas Manajer hingga $\le \text{Hard Cap}$) dan finalisasi *Owner Self-Payroll* Solo-Admin mewajibkan status `Auditor Email` aktif terverifikasi. Tanpa email pengawas aktif, sistem memblokir masing-masing aksi dengan `SINGLE_OWNER_OVERRIDE_AUDITOR_MISSING` atau `AUDITOR_EMAIL_REQUIRED`.
   * Mengganti alamat `Auditor Email` terverifikasi wajib lolos 2FA aktif, PIN 6 digit TA, berada di luar masa tenang 24 jam, dan dikonfirmasi tautan pencabutan dari email lama (atau menunggu tunda keamanan 72 jam dengan notifikasi prioritas ke alamat lama).

---

### Larangan Pembuatan Transaksi oleh Tenant Admin pada Profil Ketat

Untuk mencegah kebuntuan (*deadlock*) persetujuan di mana *self-approval* diblokir dan fitur *override* tidak aktif, sistem **melarang Tenant Admin membuat transaksi cabang secara langsung pada Profil Ketat**:
* **Perilaku Antarmuka**: Tombol aksi pembuatan transaksi cabang (`Create PO`, `Create Bill`, `New Journal Entry`, `Transfer Stock`) berstatus nonaktif (*disabled*) dengan pesan: *"Tenant Admin cannot create branch transactions in Strict SoD profile. Assign branch operational staff or a Branch Manager to initiate transactions."*
* **Tautan Kontekstual**: Menyediakan tombol pintas ke `Workspace > Members` untuk menugaskan staf operasional cabang atau Manajer Cabang.
* **Respon Backend**: Percobaan mutasi via API ditolak dengan respons HTTP 403 `STRICT_TA_CREATE_BLOCKED`.
* **Pengecualian Uji Coba**: Aturan ini dikecualikan pada mode *Trial Sandbox* (`is_sandbox = true`) untuk memberi ruang eksplorasi mandiri bagi calon pelanggan.

---

## Matriks Pemisahan Wewenang (Maker / Verifier / Approver / Payer)

Tabel berikut merangkum wewenang antar-peran operasional. Rincian permutasi lengkap diatur dalam dokumen kanonik [**`10-tabel-keputusan-sod.md`**](./10-tabel-keputusan-sod.md):

| Modul Transaksi | Pembuat (`Create`) | Verifikator (`Verify` / `Receive`) | Penyetuju (`Approve`) | Pembayar / Eksekutor (`Pay` / `Reconcile`) | Jalur Eskalasi Konflik / Lewat Batas |
|---|---|---|---|---|---|
| **Purchase Order (PO)** | Staf Purchasing / Manajer | Staf Gudang (`Goods Received` / GRN). Fallback: Manajer (jika bukan pembuat PO). | Manajer Cabang ($\le$ Batas Manajer, bukan pembuat). | — | Naik ke Tenant Admin jika dibuat Manajer atau nominal $>$ Batas Manajer. |
| **Supplier Bill & Hutang (AP)** | Staf Purchasing / Akuntan / Manajer | Akuntan (3-way match). Fallback: Manajer Cabang / Tenant Admin. | Manajer Cabang ($\le$ Batas Manajer). Tenant Admin (Profil Ketat jika dibuat Akuntan, Jalur 3 tanpa Akuntan, atau $>$ Limit). | Akuntan (Kas & Bank). Manajer Cabang (Profil Ringan atau Jalur 3 Ketat $\le$ Limit). Tenant Admin (tanpa Akuntan/Manajer independen, pembuat Bill tunggal, atau Jalur 3 $>$ Limit). | Naik ke Tenant Admin jika pembuat Bill adalah Manajer, tidak ada pembayar independen, Jalur 3 pada Profil Ketat, atau nominal $>$ Batas Manajer. |
| **Penjualan (SO) & Piutang (AR)** | Staf Sales / Manajer | Staf Gudang (Pengiriman DO). Akuntan (Verifikasi pelunasan AR). | Manajer Cabang (Persetujuan SO B2B & diskon). | Akuntan (Rekonsiliasi mutasi bank). | Naik ke Tenant Admin jika Manajer merangkap verifikator AR pada Profil Ketat atau nominal $>$ Batas Manajer. |
| **POS Void, Refund & Cover Shift** | Kasir (atau Manajer saat *Cover Shift* $\le 12\text{ jam}$) | — | Manajer Cabang (Otorisasi PIN lokal/online). Force Close Shift pada terminal gantung. | Kasir / Manajer (Pengembalian kas fisik). | Naik ke Tenant Admin untuk refund lintas shift, melampaui kuota offline, atau transaksi saat *Cover Shift* Manajer. |
| **Opname Stok & Penyesuaian** | Staf Gudang. Fallback: Manajer Cabang. | — | Manajer Cabang ($\le$ Batas Manajer, bukan pembuat). | — | Naik ke Tenant Admin jika nominal $>$ Batas Manajer atau opname diinisiasi oleh Manajer Cabang sendiri. |
| **Transfer Cabang (Inter-Branch)** | Staf Gudang Cabang Asal | Staf Gudang Cabang Tujuan (`Receive`). Fallback: Manajer Tujuan. | Manajer Cabang Asal (`Approve & Dispatch`). Fallback: Tenant Admin. | Tenant Admin (Penyelesaian selisih penerimaan & klaim logistik). | Naik ke Tenant Admin jika cabang asal/tujuan tanpa staf gudang, terjadi selisih penerimaan, atau transit $> 7\text{ hari kerja}$. |
| **Penggajian (Payroll 4 Langkah)** | Staf HR (Langkah 1: Draft). Fallback: Akuntan / Manajer. | Akuntan (Langkah 2: Verifikasi perhitungan gaji). | Tenant Admin / Co-Admin (Langkah 3: Persetujuan final). Deputy (khusus staf reguler, dilarang untuk *Executive & Owner*). | Akuntan (Langkah 4: Pencairan dana). Tenant Admin (selalu untuk *Executive & Owner*, setelah verifikasi tantangan Auditor Email bila solo-admin Profil Ketat). | Sub-batch *Executive & Owner* wajib disahkan Co-Admin kedua; jika solo-admin Profil Ketat wajib melewati tantangan kriptografis Auditor Email (`AWAITING_AUDITOR_SIGN_OFF`). |
| **Jurnal Manual & Kunci Periode** | Akuntan. Fallback: Manajer Cabang. | — | Manajer Cabang ($\le$ Batas Manajer untuk Jurnal Manual). Tenant Admin (jika Jurnal Manual $>$ Limit / dibuat Manajer pada Profil Ketat, Lock tanpa Akuntan, atau *Reopen*). | Akuntan mengunci periode langsung (0-override Pre-Lock Guard). Sistem posting jurnal *append-only*. | Naik ke Tenant Admin jika nominal Jurnal $>$ Batas Manajer, permohonan buka periode (*Reopen*), atau Lock pada cabang tanpa Akuntan. |
| **Rekonsiliasi Bank** | Akuntan. Fallback: Manajer Cabang. | — | Manajer Cabang ($\le$ Batas Manajer, bukan pembuat rekonsiliasi). | — | Naik ke Tenant Admin jika selisih bank $>$ Batas Manajer atau rekonsiliasi dibuat oleh Manajer Cabang sendiri. |
| **Proyek & Jam Kerja (Jasa)** | Staf Manajemen Proyek | Manajer Cabang (Verifikasi timesheet & milestone). | Manajer Cabang (Persetujuan tagihan penagihan proyek). | Akuntan (Penerbitan invoice & penagihan piutang). | Naik ke Tenant Admin jika timesheet diubah oleh Manajer atau cabang hanya memiliki 1 Akuntan pada Profil Ketat. |
| **Manufaktur (BOM & Work Order)**| Manajer Cabang / Staf Gudang | Staf Gudang (Penerimaan barang jadi & konsumsi bahan). | Manajer Cabang (Persetujuan revisi formula BOM & scrap $\le$ Limit).| — | Naik ke Tenant Admin jika revisi resep BOM dibuat oleh Manajer atau nilai limbah/scrap $>$ Batas Manajer. |
| **Aset Tetap & Pemeliharaan** | Staf Gudang. Fallback: Manajer Cabang. | Akuntan (Verifikasi nilai buku penyusutan). | Manajer Cabang ($\le$ Batas Manajer). Tenant Admin ($>$ Batas Manajer atau diajukan langsung oleh Manajer Cabang). | — | Naik ke Tenant Admin jika nilai buku penghapusan aset melampaui Batas Manajer atau diajukan langsung oleh Manajer Cabang. |
| **Pesanan Marketplace (Channels)**| Staf Sales. Fallback: Manajer Cabang. | Akuntan (Verifikasi penyelesaian dana kanal). | — (Kecuali pesanan bernilai tinggi diaktifkan manual). | Akuntan (Rekonsiliasi pencairan dana ke rekening bank). | Naik ke Tenant Admin jika cabang tidak memiliki Akuntan aktif (`SOD_NO_INDEPENDENT_CHECKER`). |
| **CRM, Loyalitas & Voucher Diskon** | Staf Sales (Leads & kampanye). Kasir POS (*Redeem* poin/voucher sesuai aturan). | Akuntan (Rekonsiliasi liabilitas poin & promo). | Manajer Cabang (Aturan poin & koreksi manual $\le$ Limit). Tenant Admin ($>$ Limit). | Kasir POS (Potongan poin/voucher saat checkout). | Naik ke Tenant Admin jika koreksi poin manual $>$ Batas Manajer atau cabang tanpa pemeriksa independen (`SOD_NO_INDEPENDENT_CHECKER`). |

---

### Tata Kelola Penyetuju Pengganti (*Deputy Approver*)

Tenant Admin dapat menunjuk satu pengguna aktif sebagai penyetuju pengganti sementara:
* **Penetapan Hak Bertenggat**: Penunjukan mencantumkan tanggal mulai dan berakhir. Hak persetujuan dicabut otomatis oleh sistem saat masa berlaku habis.
* **Jejak Audit Transparan**: Tindakan deputy tercatat di Activity Log dengan keterangan: `"Deputy for [Nama Tenant Admin]"`.
* **Batasan Akses Menu**: Deputy tidak dapat mengelola menu Workspace (`Billing`, `Members`, `Roles`, `Controls & SoD`) maupun `Settings`.
* **Pengamanan Benturan Kepentingan (*Conflict of Interest Guard*)**:
  1. Deputy dilarang menyetujui transaksi yang dibuatnya sendiri atau yang telah ia verifikasi pada tahap sebelumnya (`DEPUTY_CONFLICT_OF_INTEREST`).
  2. **Pencegahan Bypass Batas Manajer (*Manager Limit Bypass Guard*)**: Manajer Cabang yang merangkap sebagai Deputy dilarang menyetujui transaksi eskalasi `MANAGER_LIMIT_EXCEEDED` yang berasal dari cabangnya sendiri.
  3. **Isolasi Privasi Gaji**: Deputy dilarang melihat, menyetujui, atau mencairkan sub-batch gaji eksekutif (`Executive / Officer Payroll`) dan gaji pemilik (`Owner / Tenant Admin Payroll`).
  4. **Pencairan Kas & Bank Terkunci**: Wewenang mutasi kas riil pada `Executive Emergency Settlement` dan pencairan gaji Step 4 terkunci secara bawaan dari Deputy, kecuali Tenant Admin memberikan centang wewenang khusus (*explicit opt-in*).
