import { JAPRA_SENTRY_DATA_COLLECTION, scrubSentryEvent } from "@japra/shared";
import * as Sentry from "@sentry/nextjs";

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN || undefined;
const tracesSampleRateRaw = Number(process.env.NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE ?? "0.1");

Sentry.init({
  dsn,
  enabled: Boolean(dsn),
  environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT || process.env.NODE_ENV,
  release: process.env.NEXT_PUBLIC_SENTRY_RELEASE || undefined,
  dataCollection: { ...JAPRA_SENTRY_DATA_COLLECTION },
  tracesSampleRate: Number.isFinite(tracesSampleRateRaw) ? tracesSampleRateRaw : 0.1,
  initialScope: {
    tags: {
      app: "web-erp",
      runtime: "browser",
    },
  },
  beforeSend(event) {
    return scrubSentryEvent(event);
  },
  beforeSendTransaction(event) {
    return scrubSentryEvent(event);
  },
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
