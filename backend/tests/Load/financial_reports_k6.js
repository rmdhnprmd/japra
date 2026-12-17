/**
 * Level 2 Load Test (k6) — Heavy Financial Reports (L2-DR-02):
 * Exercises read-replica routed financial statement endpoints under concurrent load:
 * - Trial Balance, Profit & Loss, Balance Sheet, Cash Flow, Account Ledger, AR Aging, AP Aging
 *
 * Usage:
 *   BASE_URL=http://127.0.0.1:8000 FINANCE_TOKEN=... DATE_FROM=2026-01-01 DATE_TO=2026-12-31 \
 *   k6 run backend/tests/Load/financial_reports_k6.js
 */
import http from 'k6/http';
import { check, sleep } from 'k6';
import { buildJsonHeaders, recordServerOrNotFoundError } from './helpers.js';

export const options = {
  scenarios: {
    heavy_financial_reports: {
      executor: 'ramping-vus',
      startVUs: 10,
      stages: [
        { duration: '20s', target: Number(__ENV.REPORT_VUS || 60) },
        { duration: '60s', target: Number(__ENV.REPORT_VUS || 60) },
        { duration: '20s', target: 0 },
      ],
      exec: 'financialReportsFlow',
    },
  },
  thresholds: {
    'http_req_duration{scenario:heavy_financial_reports}': ['p(95)<=1200'],
    'http_req_failed{scenario:heavy_financial_reports}': ['rate<0.01'],
    unexpected_404_or_5xx_rate: ['rate==0'],
  },
};

const BASE_URL = (__ENV.BASE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
const FINANCE_TOKEN = __ENV.FINANCE_TOKEN || '';
const DATE_FROM = __ENV.DATE_FROM || '2026-01-01';
const DATE_TO = __ENV.DATE_TO || new Date().toISOString().slice(0, 10);
const BRANCH_QS = __ENV.BRANCH_ID ? `&branch_id=${__ENV.BRANCH_ID}` : '';

const REPORT_PATHS = [
  `/api/finance/reports/trial-balance?date_from=${DATE_FROM}&date_to=${DATE_TO}${BRANCH_QS}`,
  `/api/finance/reports/profit-loss?date_from=${DATE_FROM}&date_to=${DATE_TO}${BRANCH_QS}`,
  `/api/finance/reports/balance-sheet?date_from=${DATE_FROM}&date_to=${DATE_TO}${BRANCH_QS}`,
  `/api/finance/reports/cash-flow?date_from=${DATE_FROM}&date_to=${DATE_TO}${BRANCH_QS}`,
  `/api/finance/reports/account-ledger?date_from=${DATE_FROM}&date_to=${DATE_TO}${BRANCH_QS}`,
  `/api/finance/reports/ar-aging?as_of=${DATE_TO}${BRANCH_QS}`,
  `/api/finance/reports/ap-aging?as_of=${DATE_TO}${BRANCH_QS}`,
];

export function financialReportsFlow() {
  const path = REPORT_PATHS[(__VU + __ITER) % REPORT_PATHS.length];
  const res = http.get(`${BASE_URL}${path}`, {
    headers: buildJsonHeaders(FINANCE_TOKEN),
    tags: { scenario: 'heavy_financial_reports' },
  });

  recordServerOrNotFoundError(res);

  check(res, {
    'financial report 200': (r) => r.status === 200,
    'financial report no 404/5xx': (r) => r.status !== 404 && r.status < 500,
  });

  sleep(0.4);
}
