/**
 * Level 2 Load Test (k6) — Auth & Login Paths (L2-DR-02):
 * - Email login (POST /api/auth/login/email)
 * - Staff PIN/Password login (POST /api/auth/login/staff)
 * - Authenticated profile probe (GET /api/auth/me)
 *
 * Usage:
 *   BASE_URL=http://127.0.0.1:8000 AUTH_EMAIL=... AUTH_PASSWORD=... TENANT_SLUG=... STAFF_ID=... STAFF_PIN=... AUTH_TOKEN=... \
 *   k6 run backend/tests/Load/auth_login_k6.js
 */
import http from 'k6/http';
import { check, sleep } from 'k6';
import { buildJsonHeaders, recordServerOrNotFoundError } from './helpers.js';

export const options = {
  scenarios: {
    auth_email_login: {
      executor: 'ramping-vus',
      startVUs: 2,
      stages: [
        { duration: '15s', target: Number(__ENV.AUTH_VUS || 20) },
        { duration: '30s', target: Number(__ENV.AUTH_VUS || 20) },
        { duration: '15s', target: 0 },
      ],
      exec: 'emailLoginFlow',
    },
    auth_staff_login: {
      executor: 'constant-vus',
      vus: Number(__ENV.STAFF_VUS || 15),
      duration: __ENV.DURATION || '45s',
      exec: 'staffLoginFlow',
    },
    auth_me_session_read: {
      executor: 'constant-vus',
      vus: Number(__ENV.ME_VUS || 30),
      duration: __ENV.DURATION || '45s',
      exec: 'authMeFlow',
    },
  },
  thresholds: {
    'http_req_duration{scenario:auth_email_login}': ['p(95)<=800'],
    'http_req_duration{scenario:auth_staff_login}': ['p(95)<=800'],
    'http_req_duration{scenario:auth_me_session_read}': ['p(95)<=300'],
    unexpected_404_or_5xx_rate: ['rate==0'],
  },
};

const BASE_URL = (__ENV.BASE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');

export function emailLoginFlow() {
  const payload = JSON.stringify({
    email: __ENV.AUTH_EMAIL || 'admin@example.test',
    password: __ENV.AUTH_PASSWORD || 'Password123!',
    cf_turnstile_response: __ENV.TURNSTILE_TEST_TOKEN || '',
  });

  const res = http.post(`${BASE_URL}/api/auth/login/email`, payload, {
    headers: buildJsonHeaders(''),
    tags: { scenario: 'auth_email_login' },
  });

  recordServerOrNotFoundError(res);

  check(res, {
    'email login non-404/5xx': (r) => r.status !== 404 && r.status < 500,
  });

  sleep(0.5);
}

export function staffLoginFlow() {
  const payload = JSON.stringify({
    tenant_slug: __ENV.TENANT_SLUG || 'demo-tenant',
    staff_id: __ENV.STAFF_ID || 'STF-001',
    credential_mode: __ENV.STAFF_CREDENTIAL_MODE || 'pos_pin',
    credential: __ENV.STAFF_PIN || '123456',
    cf_turnstile_response: __ENV.TURNSTILE_TEST_TOKEN || '',
  });

  const res = http.post(`${BASE_URL}/api/auth/login/staff`, payload, {
    headers: buildJsonHeaders(''),
    tags: { scenario: 'auth_staff_login' },
  });

  recordServerOrNotFoundError(res);

  check(res, {
    'staff login non-404/5xx': (r) => r.status !== 404 && r.status < 500,
  });

  sleep(0.5);
}

export function authMeFlow() {
  const res = http.get(`${BASE_URL}/api/auth/me`, {
    headers: buildJsonHeaders(__ENV.AUTH_TOKEN || ''),
    tags: { scenario: 'auth_me_session_read' },
  });

  recordServerOrNotFoundError(res);

  check(res, {
    'auth/me 200 or 401': (r) => r.status === 200 || r.status === 401,
    'auth/me no 404/5xx': (r) => r.status !== 404 && r.status < 500,
  });

  sleep(0.3);
}
