/**
 * Gate 5 Load Readiness Script (k6):
 * - Scenario A: 200 POS tablets syncing offline batches to POST /api/pos/sync (Target: >= 500 TPS, p95 <= 500ms)
 * - Scenario B: 100 concurrent approvers polling GET /api/approvals/inbox
 *
 * Usage:
 *   BASE_URL=http://127.0.0.1:8000 POS_TOKEN=... APPROVER_TOKEN=... BRANCH_ID=... DEVICE_ID=... SHIFT_ID=... PRODUCT_ID=... \
 *   k6 run backend/tests/Load/pos_sync_and_approval_k6.js
 */
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  scenarios: {
    pos_offline_sync_burst: {
      executor: 'constant-vus',
      vus: 200,
      duration: '60s',
      exec: 'posSyncFlow',
    },
    concurrent_approvers: {
      executor: 'constant-vus',
      vus: 100,
      duration: '60s',
      exec: 'approvalInboxFlow',
    },
  },
  thresholds: {
    'http_req_duration{scenario:pos_offline_sync_burst}': ['p(95)<=500'],
    'http_req_failed{scenario:pos_offline_sync_burst}': ['rate<0.01'],
    'http_req_duration{scenario:concurrent_approvers}': ['p(95)<=500'],
    'http_req_failed{scenario:concurrent_approvers}': ['rate<0.01'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://127.0.0.1:8000';
const POS_TOKEN = __ENV.POS_TOKEN || '';
const APPROVER_TOKEN = __ENV.APPROVER_TOKEN || '';

function pseudoUuidV4() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function posSyncFlow() {
  const clientOrderUuid = pseudoUuidV4();
  const payload = JSON.stringify({
    device_id: __ENV.DEVICE_ID,
    branch_id: __ENV.BRANCH_ID,
    items: [
      {
        client_generated_uuid: clientOrderUuid,
        pos_shift_id: __ENV.SHIFT_ID,
        payment_method: 'CASH',
        transaction_timestamp: new Date().toISOString(),
        subtotal_amount: 50000,
        discount_amount: 0,
        tax_amount: 5500,
        service_charge_amount: 0,
        total_amount: 55500,
        lines: [
          {
            product_id: __ENV.PRODUCT_ID,
            uom_name: 'Pcs',
            qty: 1,
            unit_price_snapshot: 50000,
            tax_rate_snapshot: 0.11,
            discount_amount: 0,
            line_total: 50000,
          },
        ],
      },
    ],
  });

  const res = http.post(`${BASE_URL}/api/pos/sync`, payload, {
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${POS_TOKEN}`,
      'Idempotency-Key': `k6-sync-${clientOrderUuid}`,
    },
    tags: { scenario: 'pos_offline_sync_burst' },
  });

  check(res, {
    'pos sync accepted (200/202)': (r) => r.status === 200 || r.status === 202,
  });

  sleep(0.2);
}

export function approvalInboxFlow() {
  const res = http.get(`${BASE_URL}/api/approvals/inbox`, {
    headers: {
      Authorization: `Bearer ${APPROVER_TOKEN}`,
      Accept: 'application/json',
    },
    tags: { scenario: 'concurrent_approvers' },
  });

  check(res, {
    'approval inbox 200': (r) => r.status === 200,
  });

  sleep(0.5);
}
