> **Bagian dari**: [PRD UI/UX – ERP/POS SaaS Multi-Cabang](./00-index-dan-changelog.md)  
> **Navigasi**: ← [06-alur-admin-controls-dan-matriks-sod.md](./06-alur-admin-controls-dan-matriks-sod.md) | [📋 Indeks Utama PRD](./00-index-dan-changelog.md) | [08-standar-ui-ux-dan-metrik.md](./08-standar-ui-ux-dan-metrik.md) →

## 6.10 Peran & Wewenang (*Roles & Permissions*)

Sistem menyusun izin akses ke dalam peran kerja. Setiap izin terikat pada penanda tugas (*Task Marker*) tertentu guna menjaga integritas pemisahan wewenang (SoD).

### Prinsip Pokok Manajemen Peran
1. **Peran Bawaan Imutabel**: Delapan peran cabang bawaan bersifat kekal dan tidak dapat diubah strukturnya.
2. **Pembuatan Peran Kustom (`Duplicate to Custom Role`)**: Pengguna membuat peran baru melalui fitur duplikasi peran bawaan pada paket Trial, Business, Enterprise, dan Custom. Seluruh izin mewarisi penanda tugas SoD bawaan secara utuh. Fitur ini terkunci pada paket Basic.
3. **Sembilan Penanda Tugas (*Task Markers*)**:  
   Setiap izin diklasifikasikan ke dalam: **`Create`**, **`Verify`**, **`Approve`**, **`Pay`**, **`Receive`**, **`Reconcile`**, **`View`**, **`Configure`**, dan **`Export`**.
   * Mesin aturan mengevaluasi kombinasi penanda tugas secara otomatis saat peran dipasangkan ke pengguna.
   * Sistem menampilkan peringatan (*Role combination warning*) jika seorang pengguna memegang penanda tugas yang berbenturan pada modul yang sama.
4. **Wewenang Eksklusif Pemilik**: Hak kelola `Billing` dan `Roles & Permissions` mutlak milik Tenant Admin dan tidak dapat didelegasikan ke peran cabang.
5. **Cakupan Cabang Tunggal**: Izin berlaku terbatas pada cabang penugasan (1 Akun = 1 Cabang). Pengecualian hak akses lintas cabang sementara hanya diberikan kepada *Deputy Approver* selama masa penugasannya aktif.
6. **Pemeriksaan Prasyarat Mutasi (*Pre-check Guard*)**:  
   Server menolak mutasi cabang, penonaktifan akun, atau pencabutan peran jika pengguna masih memiliki sesi laci kasir terbuka atau sedang menjalankan shift pengganti (*Cover Shift*).

---

### Alur Dialog Mutasi Cabang (*Move User to Another Branch*)

Tenant Admin mengakses fitur ini melalui menu `Workspace > Members` pada aksi baris pengguna:

```mermaid
sequenceDiagram
    autonumber
    actor TA as Tenant Admin
    participant UI as Modal Mutasi Cabang
    participant SRV as Server Laravel
    participant DB as PostgreSQL Database

    TA->>UI: Pilih Cabang Tujuan & Peran Baru
    UI->>SRV: Validasi Pre-check Guard
    SRV->>DB: Cek Sesi Kasir & Cover Shift
    alt Sesi Kasir Masih Terbuka
        SRV-->>UI: Blokir: POS_REGISTER_STILL_OPEN
        UI-->>TA: Tampilkan pesan: Jalankan Force Close Shift terlebih dahulu
    else Sesi Bersih
        SRV-->>UI: Pratinjau Pengalihan Tugas (Reassignment Preview)
        UI-->>TA: Tampilkan daftar draf & antrean yang dialihkan
        TA->>UI: Input PIN Online TA & Konfirmasi
        UI->>SRV: Eksekusi Mutasi Cabang
        SRV->>DB: Alihkan draf, cabut token sesi lama, naikkan context_version
        SRV-->>UI: Sukses: Pengguna berpindah cabang
    end
```

#### Komponen Dialog Mutasi:
1. **Identitas Pengguna**: Menampilkan nama, email/Staff ID, cabang asal, dan peran aktif saat ini.
2. **Pilihan Tujuan**: Memilih cabang tujuan dalam unit bisnis yang sama serta menetapkan peran baru.
3. **Verifikasi Prasyarat Sistem**:
   * Menolak mutasi jika laci kasir masih terbuka (*"Cannot move user: POS Register is currently open"*). Manajer Cabang atau Tenant Admin harus menjalankan **`Force Close Shift`** terlebih dahulu.
   * Menolak mutasi jika pengguna sedang memegang shift pengganti (*"Cannot move user: Active Cover shift in progress"*).
4. **Pratinjau Pengalihan Tugas (*Reassignment Preview*)**:
   * Draf dokumen milik staf reguler otomatis dialihkan ke Manajer Cabang lama.
   * Jika pengguna adalah satu-satunya Manajer Cabang di cabang asal, seluruh draf dan antrean persetujuan yang tidak memiliki pemeriksa lain otomatis dialihkan ke Tenant Admin.
   * Sesi *Stock Opname* aktif dialihkan ke staf gudang lain tanpa menghapus baris hitungan fisik yang telah berstempel `counted_at`.
   * Dokumen *Branch Transfer* yang sedang transit dialihkan wewenang penerimaannya ke Manajer Cabang Tujuan via *In-Flight Re-evaluation*.
5. **Otorisasi & Eksekusi**: Tenant Admin memasukkan PIN online untuk mengonfirmasi mutasi. Sistem mencabut token sesi lama dan menaikkan nilai `context_version` pengguna.

---

## 6.11 Kontrak Integritas Backend, Mesin Status & Amplop Respons SoD

Sistem menyelaraskan penegakan aturan di server dengan antarmuka pengguna melalui objek respons terstruktur standar (*Structured Block Payload*).

### Standar Objek Respons Aturan (*Structured Block Payload*)

Setiap penolakan SoD, eskalasi wewenang, dan peristiwa audit mengembalikan payload JSON 8 atribut standar:

1. **`rule_code`**: Kode enumerasi kanonik (24 kode SoD atau kode error keamanan).
2. **`response_category`**: Kategori penentu tindakan antarmuka:
   * **`BLOCK`**: Aksi ditolak mutlak (HTTP 403/409). Antarmuka menampilkan banner merah dan menonaktifkan tombol aksi.
   * **`ESCALATE`**: Aksi dialihkan ke level otorisasi lebih tinggi (HTTP 403/409). Antarmuka menampilkan banner oranye dan opsi eskalasi atau tombol *Single-owner override*.
   * **`EVENT`**: Aksi sukses diproses (HTTP 200/202) dengan catatan audit khusus. Antarmuka menampilkan lencana status tanpa memblokir alur kerja.
   * **`CONTEXT`**: Konfigurasi sesi kedaluwarsa akibat perubahan peran atau cabang (HTTP 409). Antarmuka memicu pembaruan workspace.
3. **`i18n_key`**: Kunci kamus lokalisasi pesan antarmuka.
4. **`user_message`**: Pesan informatif bawaan yang menerangkan alasan penolakan dan langkah penyelesaian.
5. **`next_step_actor`**: Penindak lanjut berikutnya (enum tunggal: `BRANCH_MANAGER`, `TENANT_ADMIN`, `INDEPENDENT_CHECKER`, atau `NONE`).
6. **`next_step_actor_candidates`** *(opsional)*: Daftar calon approver sah (khusus untuk `SOD_SELF_APPROVAL`, `SOD_NO_INDEPENDENT_CHECKER`, `POS_OFFLINE_QUOTA_EXCEEDED`, dan `ANOMALY_FLAG_NEEDS_AUDIT`).
7. **`override_policy`**: Objek terstruktur penentu hak override & pengawasan: `{ mode: 'NONE' | 'SINGLE_OWNER_ALLOWED' | 'AUDITOR_SIGN_OFF_REQUIRED' | 'HARD_CAP_EXCEEDED', can_override: boolean, requires_pin_and_reason: boolean, notifies_auditor_email: boolean }`.
8. **`audit_metadata`** *(opsional)*: Metadata pendukung audit, status idempotensi, dan sinkronisasi struk POS.

---

### Tabel 24 Kode Aturan Kanonik SoD (`RuleCode`)

> **Catatan Kontrak SSOT**: Ke-24 nilai `rule_code` di bawah merupakan enum tunggal resmi yang dihasilkan Laravel (`App\Enums\RuleCode`) dan dikirim ke Next.js melalui OpenAPI DTO (`packages/api-contract`). Variasi teks pada kolom penjelasan UI tidak mengubah nama enum kanonik di kolom pertama.

| `rule_code` | Kategori | Kunci Pesan & Teks Penjelasan | Aktor Berikutnya | Kebijakan Override |
|---|:---:|---|:---:|:---:|
| `SOD_SELF_APPROVAL` | `BLOCK` | `sod.error.self_approval`: "Anda adalah pembuat transaksi, sehingga tidak dapat menyetujui atau membayarnya." | `INDEPENDENT_CHECKER` | `{ can_override: false }` |
| `SOD_NO_INDEPENDENT_CHECKER` | `ESCALATE` | `sod.error.no_checker`: "Tidak ada pemeriksa independen yang memenuhi syarat di cabang ini. Transaksi dialihkan." | Dinamis (`CHECKER` / `TA`) | `{ can_override: false }` |
| `APPROVAL_RESUBMIT_LIMIT_ESCALATED` | `ESCALATE` | `sod.error.resubmit_limit`: "Transaksi telah ditolak dua kali. Dialihkan ke Tenant Admin untuk putusan akhir." | `TENANT_ADMIN` | `{ can_override: false }` |
| `STRICT_TA_CREATE_BLOCKED` | `BLOCK` | `sod.strict.ta_create_blocked`: "Tenant Admin tidak dapat membuat transaksi cabang langsung pada Profil Ketat." | `BRANCH_MANAGER` | `{ can_override: false }` |
| `MANAGER_LIMIT_EXCEEDED` | `ESCALATE` | `sod.error.manager_limit`: "Nominal transaksi melampaui batas otorisasi Manajer Cabang." | `TENANT_ADMIN` | `{ can_override: true }` *(Ringan)* |
| `HARD_CAP_EXCEEDED` | `BLOCK` | `sod.error.hard_cap`: "Nominal transaksi melampaui plafon keras. Wajib persetujuan approver independen." | `INDEPENDENT_CHECKER` | `{ can_override: false }` |
| `DEPUTY_CONFLICT_OF_INTEREST` | `BLOCK` | `sod.error.deputy_conflict`: "Deputy dilarang menyetujui transaksi buatannya sendiri atau transaksi dari cabangnya." | `TENANT_ADMIN` | `{ can_override: false }` |
| `SUBSCRIPTION_READ_ONLY_TA` | `BLOCK` | `subscription.read_only.ta`: "Langganan ditangguhkan. Selesaikan pembayaran untuk memproses persetujuan." | `TENANT_ADMIN` | `{ can_override: false }` |
| `SUBSCRIPTION_READ_ONLY_BRANCH` | `BLOCK` | `subscription.read_only.branch`: "Workspace dalam mode baca. Hubungi Tenant Admin untuk pelunasan tagihan." | `TENANT_ADMIN` | `{ can_override: false }` |
| `SUBSCRIPTION_TRIAL_ENDED` | `BLOCK` | `subscription.trial_ended`: "Masa uji coba telah berakhir. Pilih paket langganan untuk melanjutkan." | `TENANT_ADMIN` | `{ can_override: false }` |
| `SUBSCRIPTION_HARD_SUSPENDED` | `BLOCK` | `subscription.hard_suspended`: "Akun berstatus Hard Suspended. Akses dibatasi hanya pada menu pemulihan." | `TENANT_ADMIN` | `{ can_override: false }` |
| `MODULE_NOT_IN_PLAN` | `BLOCK` | `subscription.module_not_in_plan`: "Modul ini tidak termasuk dalam paket aktif. Hubungi Tenant Admin untuk upgrade." | `TENANT_ADMIN` | `{ can_override: false }` |
| `AUDITOR_EMAIL_REQUIRED` | `BLOCK` | `sod.error.auditor_email_required`: "Pendaftaran email auditor wajib dilengkapi untuk melanjutkan persetujuan." | `TENANT_ADMIN` | `{ can_override: false }` |
| `APPROVAL_STATE_CONFLICT` | `BLOCK` | `approval.conflict.state_changed`: "Transaksi telah diputuskan atau diubah oleh pengguna lain (HTTP 409)." | `NONE` | `{ can_override: false }` |
| `BRANCH_CONTEXT_CHANGED` | `CONTEXT` | `auth.context_changed`: "Penugasan peran atau cabang Anda telah diperbarui. Silakan muat ulang workspace." | `NONE` | `{ can_override: false }` |
| `PERIOD_LOCKED` | `BLOCK` | `accounting.period_locked`: "Periode akuntansi cabang telah dikunci. Memerlukan persetujuan buka periode." | `TENANT_ADMIN` | `{ can_override: false }` |
| `POS_OFFLINE_QUOTA_EXCEEDED` | `BLOCK` | `pos.offline.quota_exceeded`: "Batas kuota void atau diskon offline terlampaui. Hubungkan tablet ke internet." | `BRANCH_MANAGER` | `{ can_override: false }` |
| `POS_DEVICE_DECOMMISSIONED` | `BLOCK` | `pos.device.decommissioned`: "Perangkat POS ini telah dinonaktifkan. Data sinkronisasi dialihkan ke karantina." | `TENANT_ADMIN` | `{ can_override: false }` |
| `SUPPORT_SESSION_READ_ONLY` | `BLOCK` | `support.read_only`: "Sesi support sedang aktif. Seluruh mutasi data dan persetujuan terkunci." | `NONE` | `{ can_override: false }` |
| `REVOKED_MANAGER_PIN_USED_OFFLINE` | `EVENT` | `pos.pin.revoked_used_offline`: "Transaksi offline diotorisasi memakai PIN Manajer yang telah dicabut." | `TENANT_ADMIN` | `{ can_override: false }` |
| `SINGLE_OWNER_OVERRIDE` | `EVENT` | `sod.override.executed`: "Transaksi disetujui melalui Single-owner override dengan pencatatan jejak audit." | `TENANT_ADMIN` | `{ can_override: true }` |
| `SINGLE_OWNER_OVERRIDE_AUDITOR_MISSING` | `BLOCK` | `sod.override.auditor_email_required`: "Daftarkan email auditor di Controls & SoD untuk mengaktifkan override." | `TENANT_ADMIN` | `{ can_override: false }` |
| `ANOMALY_FLAG_NEEDS_AUDIT` | `EVENT` | `pos.sync.anomaly_flag`: "Selisih harga atau pajak terdeteksi pada transaksi offline. Memerlukan audit." | `BRANCH_MANAGER` | `{ can_override: false }` |
| `POS_SYNC_DUPLICATE_BATCH` | `EVENT` | `pos.sync.duplicate_batch`: "Batch transaksi telah diterima sebelumnya. Mempertahankan status commit saat ini." | `NONE` | `{ can_override: false }` |

---

### Klasifikasi Kode Keamanan & Kuota Non-SoD

Untuk mencegah pencemaran kolom audit SoD, kode penolakan teknis dikelompokkan ke dalam kategori terpisah:

1. **`SecurityErrorCode`** *(11 Kode Keamanan & Validasi Akses)*:
   * `PIN_RESET_COOLING_PERIOD_ACTIVE`: Masa pendinginan 24 jam pasca-reset PIN TA sedang aktif. Membawa metadata `{ cooling_period_ends_at, remaining_seconds }`.
   * `MFA_SETUP_REQUIRED`: Pemicu modal aktivasi 2FA sebelum eksekusi 7 aksi sensitif pemilik akun.
   * `DEVICE_CLOCK_TAMPERED`: Jam lokal tablet kasir berselisih $> 15\text{ menit}$ dari server atau melompat mundur $> 300\text{ detik}$.
   * `POS_DEVICE_NOT_REGISTERED`: Terminal peramban kasir belum di-pairing ke daftar `pos_devices`.
   * `SSO_USER_NOT_PROVISIONED`: Email SSO berhasil terotentikasi di IdP tetapi belum didaftarkan di `Workspace > Members`.
   * `BRANCH_CONTEXT_MISMATCH`: Request mencoba mengakses cabang di luar penugasan pengguna.
   * `COVER_SHIFT_EXPIRED`: Sesi pergantian shift Manajer telah melampaui batas maksimal 12 jam kalender.
   * `PAYROLL_SELF_ACTION_BLOCKED`: Upaya penyusunan/persetujuan/pencairan baris gaji milik akun sendiri atau sub-batch pimpinan yang dilarang.
   * `AUDITOR_SIGN_OFF_REQUIRED`: Percobaan pencairan *Owner Payroll* (Profil Ketat Solo-Admin) sebelum tantangan auditor disahkan (`secondary_oversight_token` belum valid).
   * `AUDITOR_EMAIL_UNVERIFIED`: Alamat `Secondary Oversight / Auditor Email` belum berstatus `VERIFIED` untuk menyetujui aksi berisiko tinggi.
   * `EMAIL_ALREADY_REGISTERED_GLOBALLY`: Penolakan pendaftaran atau undangan user baru (HTTP `409 Conflict`) karena alamat email sudah aktif pada tenant lain di platform (`1 Email = 1 Tenant`).
2. **`PeriodLockErrorCode`** *(Kode Validasi Tutup Buku — 0-Override)*:
   * `PRE_LOCK_POS_OPEN_SHIFT`: Masih terdapat shift kasir POS cabang berstatus `OPEN` pada periode target.
   * `PRE_LOCK_UNSYNCED_OFFLINE_TX`: Perangkat POS aktif belum menyelesaikan sinkronisasi antrean transaksi offline.
   * `PRE_LOCK_PENDING_ANOMALIES`: Masih ada batch `Failed`/`Quarantined`, review opname konkuren, atau baris `pos_order_anomaly_audits` berstatus `PENDING_AUDIT` (termasuk `QRIS_LATE_SETTLEMENT_CONFLICT` dan `FLAG_MANUAL_CLOCK_CALIBRATED`).
   * `REOPEN_WINDOW_EXPIRED`: Jendela pembukaan ulang periode 48 jam telah berakhir.
3. **`ComplianceWorkflowStatus`**:
   * `REOPEN_REJECTED_BY_COMPLIANCE`: Status terminal penolakan permohonan buka periode buku ke-3+ oleh tim kepatuhan platform.
   * `AWAITING_AUDITOR_SIGN_OFF`: Batch penggajian Solo-Admin Profil Ketat menunggu konfirmasi tantangan kriptografis 256-bit dari Auditor Email.
   * `APPROVED_FOR_DISBURSEMENT`: Batch penggajian telah lolos tantangan Auditor Email dan siap dicairkan.
   * `REJECTED_BY_AUDITOR`: Batch penggajian ditolak oleh Auditor Email melalui tautan tantangan satu kali.
4. **`SystemLifecycleStatus`**:
   * `EXPIRED_SANDBOX_DRAFT`: Alasan pembatalan otomatis (*auto-void*) draf transaksi uji coba setelah melewati masa tenggang 7 hari kalender pasca-upgrade berbayar.
5. **`InventorySyncEventCode` & `SecurityAuditEventType`**:
   * `InventorySyncEventCode` (`HTTP 200 OK`, non-blocking): `OPNAME_CONCURRENT_OFFLINE_TX` (penyesuaian baseline opname otomatis atas transaksi POS offline yang terjadi di antara `opname.started_at` dan `line.counted_at`), serta `SHIFT_CLOSED_OFFLINE` (penutupan shift lokal kasir masuk ke `pos_sync_inbox`).
   * `SecurityAuditEventType`: `TAX_RETROACTIVE_AMENDMENT_REQUIRED`, `STAFF_CREDENTIAL_RESET_BY_BM`, `OWNER_PAYROLL_AUDITOR_SIGNED`, `OWNER_PAYROLL_AUDITOR_REJECTED`, `QRIS_OFFLINE_ABORT_FALLBACK`, `QRIS_LATE_SETTLEMENT_CONFLICT`, dan `FLAG_MANUAL_CLOCK_CALIBRATED`.
6. **`SubscriptionQuotaErrorCode`**:
   * `POS_DEVICE_QUOTA_EXCEEDED`, `BRANCH_QUOTA_EXCEEDED`, `UNIT_QUOTA_EXCEEDED`: Penolakan penambahan kuota fisik di atas batas paket aktif.

---

### Contoh Struktur Objek Respons API

#### 1. Respons Penolakan / Eskalasi (`BLOCK` / `ESCALATE` – HTTP 403 / 409)
```json
{
  "error": {
    "code": "SOD_VIOLATION",
    "message": "Action rejected by Segregation of Duties policy."
  },
  "rule_code": "MANAGER_LIMIT_EXCEEDED",
  "response_category": "ESCALATE",
  "i18n_key": "sod.error.manager_limit",
  "user_message": "Nominal transaksi melampaui batas otorisasi Manajer Cabang.",
  "next_step_actor": "TENANT_ADMIN",
  "override_policy": {
    "mode": "SINGLE_OWNER_ALLOWED",
    "can_override": true,
    "requires_pin_and_reason": true,
    "notifies_auditor_email": true
  }
}
```

#### 2. Respons Peristiwa Status / Audit (`EVENT` – HTTP 200 OK)
```json
{
  "success": true,
  "data": {
    "transaction_id": "018f23a1-7d12-7000-8000-123456789abc",
    "transaction_type": "PURCHASE_ORDER",
    "status": "APPROVED",
    "total_amount": "28500000.0000"
  },
  "rule_event": {
    "rule_code": "SINGLE_OWNER_OVERRIDE",
    "response_category": "EVENT",
    "i18n_key": "sod.override.executed",
    "user_message": "Transaksi disetujui melalui Single-owner override dengan pencatatan jejak audit.",
    "next_step_actor": "TENANT_ADMIN",
    "override_policy": {
      "mode": "SINGLE_OWNER_ALLOWED",
      "can_override": true,
      "requires_pin_and_reason": true,
      "notifies_auditor_email": true
    },
    "audit_metadata": {
      "reason": "Pengadaan genset darurat cabang Surabaya pasca pemadaman.",
      "auditor_notified": true,
      "auditor_email": "auditor-eksternal@japra-corp.id"
    }
  }
}
```

#### 3. Respons Sinkronisasi Duplikat POS (`POS_SYNC_DUPLICATE_BATCH` – HTTP 200 OK)
```json
{
  "success": true,
  "data": {
    "batch_idempotency_key": "018f23a1-7d12-7000-8000-123456789abc",
    "status": "COMMITTED",
    "total_receipts": 25
  },
  "rule_event": {
    "rule_code": "POS_SYNC_DUPLICATE_BATCH",
    "response_category": "EVENT",
    "i18n_key": "pos.sync.duplicate_batch",
    "user_message": "Batch transaksi telah diterima sebelumnya. Mempertahankan status commit saat ini.",
    "next_step_actor": "NONE",
    "override_policy": {
      "mode": "NONE",
      "can_override": false,
      "requires_pin_and_reason": false,
      "notifies_auditor_email": false
    },
    "audit_metadata": {
      "duplicate": true,
      "inbox_status": "COMMITTED",
      "committed_client_uuids": [
        "018f23a1-7d12-7000-8000-000000000010"
      ],
      "resolved_client_uuids": [],
      "quarantined_acknowledged_uuids": []
    }
  }
}
```

---

### Kekekalan Transaksi Finansial (*Append-Only*)

Seluruh transaksi finansial (`pos_orders`, `pos_order_lines`), pergerakan persediaan (`stock_movements`), jurnal buku besar (`journal_entries`, `journal_entry_lines`), dan log audit (`activity_logs`) bersifat **imutabel (append-only)**:
* Sistem tidak menyediakan endpoint `DELETE` atau pengubahan langsung atas data yang telah disahkan.
* Pembatalan transaksi wajib melalui penerbitan dokumen pembalik (*Void*, *Credit Note*, atau *Reversal Journal*).
* Siklus hidup shift kasir dicatat secara persisten pada tabel `pos_shift_events`.
* Tindak lanjut audit anomali struk kasir offline dialihkan ke tabel pendamping `pos_order_anomaly_audits` agar baris transaksi `pos_orders` tidak pernah dimutasi.
