/**
 * Level 2 Load Readiness Script (k6) — L2-DR-02:
 * - Scenario A: 200 POS tablets syncing offline batches to POST /api/pos/sync (Target: p95 <= 500ms, 0% 404/5xx)
 * - Scenario B: 100 concurrent approvers polling GET /api/approvals (Target: p95 <= 500ms, 0% 404/5xx)
 *
 * Usage:
 *   BASE_URL=http://127.0.0.1:8000 POS_TOKEN=... APPROVER_TOKEN=... BRANCH_ID=... DEVICE_ID=... SHIFT_ID=... PRODUCT_ID=... \
 *   k6 run backend/tests/Load/pos_sync_and_approval_k6.js
 */
import http from 'k6/http';
import { check, sleep } from 'k6';
import { buildJsonHeaders, pseudoUuidV4, recordServerOrNotFoundError } from './helpers.js';

export const options = {
  scenarios: {
    pos_offline_sync_burst: {
      executor: 'constant-vus',
      vus: Number(__ENV.POS_VUS || 200),
      duration: __ENV.DURATION || '60s',
      exec: 'posSyncFlow',
    },
    concurrent_approvers: {
      executor: 'constant-vus',
      vus: Number(__ENV.APPROVAL_VUS || 100),
      duration: __ENV.DURATION || '60s',
      exec: 'approvalInboxFlow',
    },
  },
  thresholds: {
    'http_req_duration{scenario:pos_offline_sync_burst}': ['p(95)<=500'],
    'http_req_failed{scenario:pos_offline_sync_burst}': ['rate<0.01'],
    'http_req_duration{scenario:concurrent_approvers}': ['p(95)<=500'],
    'http_req_failed{scenario:concurrent_approvers}': ['rate<0.01'],
    unexpected_404_or_5xx_rate: ['rate==0'],
  },
};

const BASE_URL = (__ENV.BASE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
const POS_TOKEN = __ENV.POS_TOKEN || '';
const APPROVER_TOKEN = __ENV.APPROVER_TOKEN || '';

export function posSyncFlow() {
  const batchKey = pseudoUuidV4();
  const clientOrderUuid = pseudoUuidV4();
  const payload = JSON.stringify({
    batch_idempotency_key: batchKey,
    client_time_utc: new Date().toISOString(),
    orders: [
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

  const headers = buildJsonHeaders(POS_TOKEN, {
    'Idempotency-Key': batchKey,
  });
  if (__ENV.DEVICE_ID) {
    headers['X-POS-Device-Id'] = __ENV.DEVICE_ID;
  }

  const res = http.post(`${BASE_URL}/api/pos/sync`, payload, {
    headers,
    tags: { scenario: 'pos_offline_sync_burst' },
  });

  recordServerOrNotFoundError(res);

  check(res, {
    'pos sync accepted (200/202)': (r) => r.status === 200 || r.status === 202,
    'pos sync no 404/5xx': (r) => r.status !== 404 && r.status < 500,
  });

  sleep(0.2);
}

export function approvalInboxFlow() {
  const res = http.get(`${BASE_URL}/api/approvals`, {
    headers: {
      Authorization: `Bearer ${APPROVER_TOKEN}`,
      Accept: 'application/json',
    },
    tags: { scenario: 'concurrent_approvers' },
  });

  recordServerOrNotFoundError(res);

  check(res, {
    'approvals list 200': (r) => r.status === 200,
    'approvals no 404/5xx': (r) => r.status !== 404 && r.status < 500,
  });

  sleep(0.5);
}
