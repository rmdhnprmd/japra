/**
 * Level 2 Load Test (k6) — Webhook Burst (Xendit + Omnichannel Shopee/Tokopedia/TikTok) (L2-DR-02):
 * - POST /api/webhooks/xendit with X-CALLBACK-TOKEN
 * - POST /api/webhooks/channels/{provider} with HMAC-SHA256 signature & replay-window timestamp
 *
 * Usage:
 *   BASE_URL=http://127.0.0.1:8000 XENDIT_CALLBACK_TOKEN=... SHOPEE_WEBHOOK_SECRET=... SHOPEE_SHOP_ID=... \
 *   k6 run backend/tests/Load/webhook_burst_k6.js
 */
import http from 'k6/http';
import crypto from 'k6/crypto';
import { check, sleep } from 'k6';
import { buildJsonHeaders, pseudoUuidV4, recordServerOrNotFoundError } from './helpers.js';

export const options = {
  scenarios: {
    xendit_webhook_burst: {
      executor: 'constant-arrival-rate',
      rate: Number(__ENV.XENDIT_RPS || 50),
      timeUnit: '1s',
      duration: __ENV.DURATION || '45s',
      preAllocatedVUs: 40,
      maxVUs: 150,
      exec: 'xenditWebhookFlow',
    },
    channel_webhook_burst: {
      executor: 'constant-arrival-rate',
      rate: Number(__ENV.CHANNEL_RPS || 50),
      timeUnit: '1s',
      duration: __ENV.DURATION || '45s',
      preAllocatedVUs: 40,
      maxVUs: 150,
      exec: 'channelWebhookFlow',
    },
  },
  thresholds: {
    'http_req_duration{scenario:xendit_webhook_burst}': ['p(95)<=400'],
    'http_req_failed{scenario:xendit_webhook_burst}': ['rate<0.01'],
    'http_req_duration{scenario:channel_webhook_burst}': ['p(95)<=400'],
    'http_req_failed{scenario:channel_webhook_burst}': ['rate<0.01'],
    unexpected_404_or_5xx_rate: ['rate==0'],
  },
};

const BASE_URL = (__ENV.BASE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '');
const XENDIT_CALLBACK_TOKEN = __ENV.XENDIT_CALLBACK_TOKEN || '';
const CHANNEL_PROVIDER = (__ENV.CHANNEL_PROVIDER || 'shopee').toLowerCase();
const CHANNEL_SECRET = __ENV.CHANNEL_WEBHOOK_SECRET || __ENV.SHOPEE_WEBHOOK_SECRET || '';
const CHANNEL_SHOP_ID = __ENV.CHANNEL_SHOP_ID || __ENV.SHOPEE_SHOP_ID || 'shop-k6-01';

function channelSignatureHeader(provider) {
  if (provider === 'tokopedia') return 'X-Tokopedia-Signature';
  if (provider === 'tiktok_shop') return 'X-TikTok-Signature';
  return 'X-Shopee-Signature';
}

export function xenditWebhookFlow() {
  const eventId = `xnd-k6-${pseudoUuidV4()}`;
  const body = JSON.stringify({
    id: eventId,
    event: 'qr.payment',
    data: {
      id: eventId,
      external_id: `k6-ext-${eventId}`,
      status: 'SUCCEEDED',
      amount: 55000,
    },
  });

  const res = http.post(`${BASE_URL}/api/webhooks/xendit`, body, {
    headers: buildJsonHeaders('', {
      'X-CALLBACK-TOKEN': XENDIT_CALLBACK_TOKEN,
    }),
    tags: { scenario: 'xendit_webhook_burst' },
  });

  recordServerOrNotFoundError(res);

  check(res, {
    'xendit webhook accepted (202/200)': (r) => r.status === 202 || r.status === 200,
    'xendit webhook no 404/5xx': (r) => r.status !== 404 && r.status < 500,
  });

  sleep(0.05);
}

export function channelWebhookFlow() {
  const eventId = `chn-k6-${pseudoUuidV4()}`;
  const nowEpoch = Math.floor(Date.now() / 1000);
  const body = JSON.stringify({
    event_id: eventId,
    event_type: 'ORDER_PAID',
    shop_id: CHANNEL_SHOP_ID,
    timestamp: nowEpoch,
    data: {
      external_order_id: `ORD-${eventId.slice(0, 12)}`,
      gross_amount: 120000,
      marketplace_fee_amount: 4500,
      items: [
        {
          external_sku_id: __ENV.CHANNEL_SKU || 'SKU-K6-01',
          qty: 1,
        },
      ],
    },
  });

  const sig = crypto.hmac('sha256', CHANNEL_SECRET, body, 'hex');
  const res = http.post(`${BASE_URL}/api/webhooks/channels/${CHANNEL_PROVIDER}`, body, {
    headers: buildJsonHeaders('', {
      [channelSignatureHeader(CHANNEL_PROVIDER)]: sig,
      'X-Webhook-Timestamp': String(nowEpoch),
    }),
    tags: { scenario: 'channel_webhook_burst' },
  });

  recordServerOrNotFoundError(res);

  check(res, {
    'channel webhook accepted (200/202)': (r) => r.status === 200 || r.status === 202,
    'channel webhook no 404/5xx': (r) => r.status !== 404 && r.status < 500,
  });

  sleep(0.05);
}
