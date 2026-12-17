import { REDACTED_VALUE, scrubSensitiveString, scrubSentryEvent } from "@japra/shared";
import { describe, expect, it } from "vitest";
import { buildErpCsp } from "@/lib/security/csp";

describe("web-erp Sentry PII Scrubber & CSP Observability (L2-OBS-01)", () => {
  it("masks NIK, NPWP, passwords, PINs, auth/DPoP/CSRF tokens, cookies, and payroll payloads while preserving tenant_id and request_id", () => {
    const scrubbed = scrubSentryEvent({
      message:
        "Error for nik=3174012345678901 npwp=01.234.567.8-901.000 Authorization Bearer jwtTokenSecret123",
      user: {
        id: "user-uuid-1",
        email: "hr@japra.test",
        ip_address: "203.0.113.5",
        username: "hr.admin",
      },
      tags: {
        tenant_id: "tenant-uuid-99",
        request_id: "req-uuid-77",
        api_key: "secret-key-val",
      },
      request: {
        headers: {
          authorization: "Bearer secret-jwt",
          dpop: "DPoP secret-dpop-proof",
          "x-csrf-token": "csrf-val",
          cookie: "japra_erp_session=abc; XSRF-TOKEN=def",
          "x-request-id": "req-uuid-77",
        },
        cookies: {
          japra_erp_session: "abc",
        },
        query_string: "nik=3174012345678901&token=xyz123",
        data: {
          nik: "3174012345678901",
          npwp: "01.234.567.8-901.000",
          password: "Password123!",
          pos_pin: "112233",
          payroll: {
            gaji_pokok: 10000000,
            take_home_pay: 9500000,
          },
          tenant_id: "tenant-uuid-99",
        },
      },
      extra: {
        salary: 12000000,
        request_id: "req-uuid-77",
      },
      exception: {
        values: [
          {
            value: 'Rejected payload {"pin":"998877","npwp":"01.234.567.8-901.000"}',
          },
        ],
      },
    });

    expect(scrubbed.user).toEqual({ id: "user-uuid-1" });
    expect(scrubbed.tags?.tenant_id).toBe("tenant-uuid-99");
    expect(scrubbed.tags?.request_id).toBe("req-uuid-77");
    expect(scrubbed.tags?.api_key).toBe(REDACTED_VALUE);
    expect(scrubbed.request?.headers?.authorization).toBe(REDACTED_VALUE);
    expect(scrubbed.request?.headers?.dpop).toBe(REDACTED_VALUE);
    expect(scrubbed.request?.headers?.["x-csrf-token"]).toBe(REDACTED_VALUE);
    expect(scrubbed.request?.headers?.cookie).toBe(REDACTED_VALUE);
    expect(scrubbed.request?.headers?.["x-request-id"]).toBe("req-uuid-77");
    expect((scrubbed.request?.cookies as Record<string, unknown>)?.japra_erp_session).toBe(
      REDACTED_VALUE,
    );
    expect(scrubbed.request?.query_string).not.toContain("3174012345678901");
    expect((scrubbed.request?.data as Record<string, unknown>)?.nik).toBe(REDACTED_VALUE);
    expect((scrubbed.request?.data as Record<string, unknown>)?.npwp).toBe(REDACTED_VALUE);
    expect((scrubbed.request?.data as Record<string, unknown>)?.password).toBe(REDACTED_VALUE);
    expect((scrubbed.request?.data as Record<string, unknown>)?.pos_pin).toBe(REDACTED_VALUE);
    expect((scrubbed.request?.data as Record<string, unknown>)?.payroll).toBe(REDACTED_VALUE);
    expect((scrubbed.request?.data as Record<string, unknown>)?.tenant_id).toBe("tenant-uuid-99");
    expect(scrubbed.extra?.salary).toBe(REDACTED_VALUE);
    expect(scrubbed.extra?.request_id).toBe("req-uuid-77");
    expect(scrubbed.message).not.toContain("3174012345678901");
    expect(scrubbed.message).not.toContain("01.234.567.8-901.000");
    expect(scrubbed.message).not.toContain("jwtTokenSecret123");
    expect(scrubbed.exception?.values?.[0]?.value).not.toContain("998877");
    expect(scrubSensitiveString("DPoP eyJhbGciOiJFUzI1NiJ9.payload123.sigpart12")).toBe(
      `DPoP ${REDACTED_VALUE}`,
    );
  });

  it("allows Sentry ingest origins in connect-src CSP", () => {
    const prodCsp = buildErpCsp({ isDev: false });
    expect(prodCsp).toContain("https://*.ingest.sentry.io");
  });
});
