# JapraERP k6 Load & Endurance Testing Suite (`L2-DR-02`)

Suite pengujian beban k6 di `backend/tests/Load/` memvalidasi kesiapan skalabilitas, isolasi worker Octane, dan zero-regression HTTP `404`/`5xx` sebelum rilis produksi.

## Daftar Skenario

| Skrip | Skenario | Endpoint Target | Thresholds Utama |
| :--- | :--- | :--- | :--- |
| `pos_sync_and_approval_k6.js` | 200 POS offline sync burst + 100 approvers | `POST /api/pos/sync`, `GET /api/approvals` | `p(95) <= 500ms`, `rate<0.01`, `0%` 404/5xx |
| `auth_login_k6.js` | Login email, login staff PIN/password, `/auth/me` | `POST /api/auth/login/email`, `/login/staff`, `GET /api/auth/me` | `p(95) <= 800ms` (login), `<= 300ms` (`/me`), `0%` 404/5xx |
| `gl_journal_posting_k6.js` | Submit jurnal GL konkuren + approve checker + read | `POST /api/finance/journals`, `POST /api/approvals/{id}/approve`, `GET /api/finance/journals` | `p(95) <= 600ms` (write), `<= 400ms` (read), `0%` 404/5xx |
| `financial_reports_k6.js` | Laporan keuangan berat (read-replica) | `trial-balance`, `profit-loss`, `balance-sheet`, `cash-flow`, `account-ledger`, `ar-aging`, `ap-aging` | `p(95) <= 1200ms`, `0%` 404/5xx |
| `webhook_burst_k6.js` | Lonjakan webhook Xendit & Omnichannel HMAC | `POST /api/webhooks/xendit`, `POST /api/webhooks/channels/{provider}` | `p(95) <= 400ms`, `0%` 404/5xx |
| `soak_test_k6.js` | Soak test ketahanan 2 jam (Octane/DB/Redis) | Campuran health, approvals, reports, journals, POS sync | `p(95) <= 600ms`, `p(99) <= 1500ms`, `0%` 404/5xx |

## Cara Menjalankan

> Pastikan dijalankan terhadap environment **staging** atau **local load-test** yang sudah dibootstrap (`00_bootstrap_roles.sql` + seeder). Jangan pernah menaruh kredensial nyata ke repositori.

```bash
# 1. POS Sync & Approvals (perbaikan /api/approvals)
BASE_URL=https://staging-api.japra.example \
POS_TOKEN="<sanctum_pos_token>" \
APPROVER_TOKEN="<sanctum_approver_token>" \
DEVICE_ID="<pos_device_uuid>" \
SHIFT_ID="<open_shift_uuid>" \
PRODUCT_ID="<product_uuid>" \
k6 run backend/tests/Load/pos_sync_and_approval_k6.js

# 2. Auth & Login
BASE_URL=https://staging-api.japra.example \
AUTH_EMAIL="user@example.test" AUTH_PASSWORD="<password>" \
TENANT_SLUG="demo" STAFF_ID="STF-001" STAFF_PIN="<pin>" \
AUTH_TOKEN="<sanctum_token>" \
k6 run backend/tests/Load/auth_login_k6.js

# 3. Concurrent GL Journal Posting
BASE_URL=https://staging-api.japra.example \
MAKER_TOKEN="<maker_token>" CHECKER_TOKEN="<checker_token>" \
BRANCH_ID="<branch_uuid>" DEBIT_COA_CODE="1101" CREDIT_COA_CODE="4101" \
k6 run backend/tests/Load/gl_journal_posting_k6.js

# 4. Heavy Financial Reports
BASE_URL=https://staging-api.japra.example \
FINANCE_TOKEN="<finance_token>" DATE_FROM="2026-01-01" DATE_TO="2026-12-31" \
k6 run backend/tests/Load/financial_reports_k6.js

# 5. Webhook Burst
BASE_URL=https://staging-api.japra.example \
XENDIT_CALLBACK_TOKEN="<token>" \
CHANNEL_PROVIDER="shopee" CHANNEL_WEBHOOK_SECRET="<secret>" CHANNEL_SHOP_ID="shop-01" \
k6 run backend/tests/Load/webhook_burst_k6.js

# 6. 2-Hour Soak Test (atau override SOAK_DURATION=5m untuk smoke soak di CI)
BASE_URL=https://staging-api.japra.example \
API_TOKEN="<erp_token>" POS_TOKEN="<pos_token>" \
DEVICE_ID="<pos_device_uuid>" SHIFT_ID="<open_shift_uuid>" PRODUCT_ID="<product_uuid>" \
SOAK_DURATION="2h" \
k6 run backend/tests/Load/soak_test_k6.js
```

## Validasi Sintaks Lokal

Jika `k6` terpasang secara lokal:

```bash
for f in backend/tests/Load/*_k6.js; do k6 inspect "$f" >/dev/null; done
```
