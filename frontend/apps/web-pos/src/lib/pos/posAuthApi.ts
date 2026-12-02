import type { PosBootstrapDto, PosPairDeviceResultDto } from "@japra/api-contract";
import { posApiRequest, type PosCredentials } from "./posApiCore";

export function exchangePosHandoff(payload: {
  handoff_code: string;
  device_id?: string | null;
  sandbox_preview?: boolean;
}) {
  return posApiRequest<{
    status: string;
    code?: string;
    message?: string;
    device_token?: string;
    device_bearer_token?: string;
    device_id?: string | null;
    is_sandbox?: boolean;
    requires_device_pairing?: boolean;
    tenant?: { id: string; slug: string; status: string };
    actor?: { id: string; full_name: string; branch_id: string | null };
  }>(
    "/api/pos/auth/exchange-handoff",
    { method: "POST", body: JSON.stringify(payload) },
    payload.device_id ? { deviceId: payload.device_id, deviceToken: null } : undefined,
  );
}

export function loginStaffToPos(payload: {
  tenant_slug: string;
  staff_id: string;
  credential_mode: "password" | "pos_pin";
  credential: string;
}) {
  return posApiRequest<Record<string, unknown>>("/api/auth/login/staff", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function loginEmailToPos(payload: { email: string; password: string }) {
  return posApiRequest<Record<string, unknown>>("/api/auth/login/email", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function verifyPosMfa(payload: {
  code: string;
  is_backup_code?: boolean;
  trust_browser_30d?: boolean;
}) {
  return posApiRequest<Record<string, unknown>>("/api/auth/mfa/verify", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function pairHardwareDevice(payload: {
  device_name: string;
  device_fingerprint: string;
  device_public_key: string;
  manager_pin?: string;
  online_pin?: string;
}) {
  return posApiRequest<{ data: PosPairDeviceResultDto; error?: string; message?: string; user_message?: string }>(
    "/api/pos/devices/pair",
    { method: "POST", body: JSON.stringify(payload) },
  );
}

export function provisionSandboxDevice() {
  return posApiRequest<{ data: { device: { id: string } }; error?: string; message?: string; user_message?: string }>(
    "/api/pos/devices/sandbox",
    { method: "POST", body: JSON.stringify({}) },
  );
}

export function fetchPosBootstrap(creds: PosCredentials, deviceIdQuery?: string | null) {
  const qs = deviceIdQuery ? `?device_id=${encodeURIComponent(deviceIdQuery)}` : "";
  return posApiRequest<{
    data?: PosBootstrapDto;
    rule_code?: string;
    code?: string;
    user_message?: string;
    error?: string;
    message?: string;
  }>(
    `/api/pos/bootstrap${qs}`,
    { method: "GET" },
    creds,
  );
}
