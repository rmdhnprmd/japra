/**
 * Level 2 Load Test (k6) — 2-Hour Endurance Soak Test (L2-DR-02):
 * Detects memory leaks, Octane worker state drift, DB pool exhaustion, or Redis growth
 * over sustained mixed ERP + POS + Approvals + Financial Reporting traffic.
 *
 * Usage:
 *   BASE_URL=http://127.0.0.1:8000 API_TOKEN=... POS_TOKEN=... DEVICE_ID=... SHIFT_ID=... PRODUCT_ID=... \
 *   SOAK_DURATION=2h k6 run backend/tests/Load/soak_test_k6.js
 */
import http from 'k6/http';
import { check, sleep } from 'k6';
import { buildJsonHeaders, pseudoUuidV4, recordServerOrNotFoundError } from './helpers.js';

const SOAK_DURATION = __ENV.SOAK_DURATION || '2h';
const SOAK_VUS = Number(__ENV.SOAK_VUS || 30);

export const options = {
  scenarios: {
    endurance_soak: {
      executor: 'ramping-vus',
      startVUs: 5,
      stages: [
        { duration: __ENV.RAMP_UP || '2m', target: SOAK_VUS },
        { duration: SOAK_DURATION, target: SOAK_VUS },
        { duration: __ENV.RAMP_DOWN || '2m', target: 0 },
      ],
      exec: 'mixedErpSoakFlow',
    },
  },
  thresholds: {
    http_req_duration: ['p(95)<=600', 'p(99)<=1500'],
    http_req_failed: ['rate<0.01'],
    unexpected_404_or_5xx_rate: ['rate==0'],
  },
};

const BASE_URL = (__ENV.BASE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
const API_TOKEN = __ENV.API_TOKEN || '';
const POS_TOKEN = __ENV.POS_TOKEN || API_TOKEN;
const DATE_FROM = __ENV.DATE_FROM || '2026-01-01';
const DATE_TO = __ENV.DATE_TO || new Date().toISOString().slice(0, 10);

export function mixedErpSoakFlow() {
  const step = __ITER % 5;

  if (step === 0) {
    const res = http.get(`${BASE_URL}/api/health`, {
      headers: { Accept: 'application/json' },
    });
    recordServerOrNotFoundError(res);
    check(res, { 'soak health 200': (r) => r.status === 200 });
  } else if (step === 1) {
    const res = http.get(`${BASE_URL}/api/approvals`, {
      headers: buildJsonHeaders(API_TOKEN),
    });
    recordServerOrNotFoundError(res);
    check(res, { 'soak approvals 200': (r) => r.status === 200 });
  } else if (step === 2) {
    const res = http.get(
      `${BASE_URL}/api/finance/reports/trial-balance?date_from=${DATE_FROM}&date_to=${DATE_TO}`,
      { headers: buildJsonHeaders(API_TOKEN) },
    );
    recordServerOrNotFoundError(res);
    check(res, { 'soak trial-balance 200': (r) => r.status === 200 });
  } else if (step === 3) {
    const res = http.get(`${BASE_URL}/api/finance/journals`, {
      headers: buildJsonHeaders(API_TOKEN),
    });
    recordServerOrNotFoundError(res);
    check(res, { 'soak journals 200': (r) => r.status === 200 });
  } else if (__ENV.DEVICE_ID && __ENV.SHIFT_ID && __ENV.PRODUCT_ID) {
    const batchKey = pseudoUuidV4();
    const orderUuid = pseudoUuidV4();
    const res = http.post(
      `${BASE_URL}/api/pos/sync`,
      JSON.stringify({
        batch_idempotency_key: batchKey,
        client_time_utc: new Date().toISOString(),
        orders: [
          {
            client_generated_uuid: orderUuid,
            pos_shift_id: __ENV.SHIFT_ID,
            payment_method: 'CASH',
            transaction_timestamp: new Date().toISOString(),
            subtotal_amount: 25000,
            discount_amount: 0,
            tax_amount: 2750,
            service_charge_amount: 0,
            total_amount: 27750,
            lines: [
              {
                product_id: __ENV.PRODUCT_ID,
                uom_name: 'Pcs',
                qty: 1,
                unit_price_snapshot: 25000,
                tax_rate_snapshot: 0.11,
                discount_amount: 0,
                line_total: 25000,
              },
            ],
          },
        ],
      }),
      {
        headers: buildJsonHeaders(POS_TOKEN, {
          'Idempotency-Key': batchKey,
          'X-POS-Device-Id': __ENV.DEVICE_ID,
        }),
      },
    );
    recordServerOrNotFoundError(res);
    check(res, { 'soak pos sync 200/202': (r) => r.status === 200 || r.status === 202 });
  }

  sleep(1);
}
