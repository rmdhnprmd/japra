/**
 * Level 2 Load Test (k6) — Concurrent General Ledger Journal Posting (L2-DR-02):
 * - Concurrent balanced manual journal submissions (POST /api/finance/journals) with Idempotency-Key
 * - Optional independent checker approval (POST /api/approvals/{id}/approve) when CHECKER_TOKEN is set
 * - Journal ledger listing (GET /api/finance/journals)
 *
 * Usage:
 *   BASE_URL=http://127.0.0.1:8000 MAKER_TOKEN=... CHECKER_TOKEN=... BRANCH_ID=... DEBIT_COA_CODE=1101 CREDIT_COA_CODE=4101 \
 *   k6 run backend/tests/Load/gl_journal_posting_k6.js
 */
import http from 'k6/http';
import { check, sleep } from 'k6';
import { buildJsonHeaders, pseudoUuidV4, recordServerOrNotFoundError } from './helpers.js';

export const options = {
  scenarios: {
    concurrent_gl_posting: {
      executor: 'constant-vus',
      vus: Number(__ENV.GL_VUS || 50),
      duration: __ENV.DURATION || '60s',
      exec: 'postAndApproveJournalFlow',
    },
    concurrent_gl_reads: {
      executor: 'constant-vus',
      vus: Number(__ENV.GL_READ_VUS || 40),
      duration: __ENV.DURATION || '60s',
      exec: 'listJournalsFlow',
    },
  },
  thresholds: {
    'http_req_duration{scenario:concurrent_gl_posting}': ['p(95)<=600'],
    'http_req_failed{scenario:concurrent_gl_posting}': ['rate<0.01'],
    'http_req_duration{scenario:concurrent_gl_reads}': ['p(95)<=400'],
    'http_req_failed{scenario:concurrent_gl_reads}': ['rate<0.01'],
    unexpected_404_or_5xx_rate: ['rate==0'],
  },
};

const BASE_URL = (__ENV.BASE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
const MAKER_TOKEN = __ENV.MAKER_TOKEN || '';
const CHECKER_TOKEN = __ENV.CHECKER_TOKEN || '';
const POSTING_DATE = __ENV.POSTING_DATE || new Date().toISOString().slice(0, 10);

export function postAndApproveJournalFlow() {
  const idempotencyKey = pseudoUuidV4();
  const amount = 100000 + ((__ITER % 50) * 1000);

  const payload = JSON.stringify({
    branch_id: __ENV.BRANCH_ID,
    posting_date: POSTING_DATE,
    description: `k6 load manual journal ${idempotencyKey.slice(0, 8)}`,
    lines: [
      {
        coa_code: __ENV.DEBIT_COA_CODE || '1101',
        debit: amount,
        credit: 0,
        memo: 'k6 debit line',
      },
      {
        coa_code: __ENV.CREDIT_COA_CODE || '4101',
        debit: 0,
        credit: amount,
        memo: 'k6 credit line',
      },
    ],
  });

  const submitRes = http.post(`${BASE_URL}/api/finance/journals`, payload, {
    headers: buildJsonHeaders(MAKER_TOKEN, { 'Idempotency-Key': idempotencyKey }),
    tags: { scenario: 'concurrent_gl_posting' },
  });

  recordServerOrNotFoundError(submitRes);

  const created = check(submitRes, {
    'manual journal created (201/200)': (r) => r.status === 201 || r.status === 200,
    'manual journal no 404/5xx': (r) => r.status !== 404 && r.status < 500,
  });

  if (created && CHECKER_TOKEN && submitRes.status === 201) {
    const body = submitRes.json();
    const approvalId = body && body.approval_item_id;
    if (approvalId) {
      const approveRes = http.post(
        `${BASE_URL}/api/approvals/${approvalId}/approve`,
        JSON.stringify({ comment: 'k6 checker approval' }),
        {
          headers: buildJsonHeaders(CHECKER_TOKEN, { 'Idempotency-Key': pseudoUuidV4() }),
          tags: { scenario: 'concurrent_gl_posting' },
        },
      );

      recordServerOrNotFoundError(approveRes);
      check(approveRes, {
        'approval decision accepted': (r) => r.status === 200 || r.status === 422,
        'approval no 404/5xx': (r) => r.status !== 404 && r.status < 500,
      });
    }
  }

  sleep(0.3);
}

export function listJournalsFlow() {
  const res = http.get(`${BASE_URL}/api/finance/journals`, {
    headers: buildJsonHeaders(MAKER_TOKEN),
    tags: { scenario: 'concurrent_gl_reads' },
  });

  recordServerOrNotFoundError(res);

  check(res, {
    'journals index 200': (r) => r.status === 200,
    'journals index no 404/5xx': (r) => r.status !== 404 && r.status < 500,
  });

  sleep(0.4);
}
