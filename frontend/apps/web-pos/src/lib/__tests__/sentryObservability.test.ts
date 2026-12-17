import { REDACTED_VALUE, scrubSentryEvent } from "@japra/shared";
import { describe, expect, it } from "vitest";
import { buildPosCsp } from "@/lib/security/csp";

describe("web-pos Sentry PII Scrubber & CSP Observability (L2-OBS-01)", () => {
  it("masks POS PIN, DPoP proof, cookie, and NIK/NPWP in Sentry payloads", () => {
    const scrubbed = scrubSentryEvent({
      tags: {
        app: "web-pos",
        tenant_id: "tenant-pos-01",
        request_id: "req-pos-01",
      },
      request: {
        headers: {
          authorization: "Bearer pos-secret-token",
          dpop: "DPoP pos-dpop-proof-token",
          cookie: "japra_pos_session=secret",
        },
        data: {
          pos_pin: "654321",
          nik: "3174012345678901",
        },
      },
    });

    expect(scrubbed.tags?.tenant_id).toBe("tenant-pos-01");
    expect(scrubbed.tags?.request_id).toBe("req-pos-01");
    expect(scrubbed.request?.headers?.authorization).toBe(REDACTED_VALUE);
    expect(scrubbed.request?.headers?.dpop).toBe(REDACTED_VALUE);
    expect(scrubbed.request?.headers?.cookie).toBe(REDACTED_VALUE);
    expect((scrubbed.request?.data as Record<string, unknown>)?.pos_pin).toBe(REDACTED_VALUE);
    expect((scrubbed.request?.data as Record<string, unknown>)?.nik).toBe(REDACTED_VALUE);
  });

  it("allows Sentry ingest origins in web-pos connect-src CSP", () => {
    const prodCsp = buildPosCsp({ isDev: false });
    expect(prodCsp).toContain("https://*.ingest.sentry.io");
  });
});
