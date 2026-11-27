import { exchangePosHandoff, extractPosApiError } from "@/lib/pos/posApiClient";

export interface PosPairingInfo {
  isTrial: boolean;
  isTa: boolean;
}

export interface PosRoutingPayload {
  tenant_status?: string;
  is_tenant_admin?: boolean;
  handoff_code?: string;
}

export type StaffLoginOutcome =
  | { kind: "redirected" }
  | { kind: "refresh_and_redirect" }
  | { kind: "unpaired_cashier"; errorMessage?: string }
  | { kind: "needs_pairing"; pairingInfo: PosPairingInfo };

export async function performHandoffExchange(params: {
  handoffCode: string;
  deviceId?: string | null;
  sandboxPreview: boolean;
  fallbackToken: string | null;
  onSuccess: (deviceId: string, token: string | null) => Promise<void>;
}): Promise<{ ok: true } | { ok: false; data: unknown }> {
  const ex = await exchangePosHandoff({
    handoff_code: params.handoffCode,
    ...(params.deviceId !== undefined ? { device_id: params.deviceId } : {}),
    sandbox_preview: params.sandboxPreview,
  });

  if (ex.ok && ex.data.device_id) {
    await params.onSuccess(
      ex.data.device_id,
      ex.data.device_bearer_token ?? ex.data.device_token ?? params.fallbackToken,
    );
    return { ok: true };
  }

  return { ok: false, data: ex.data };
}

export async function resolveStaffLoginOutcome(params: {
  routing: PosRoutingPayload;
  savedDeviceId: string | null;
  savedDeviceToken: string | null;
  onPairedSuccess: (deviceId: string, token: string | null) => Promise<void>;
}): Promise<StaffLoginOutcome> {
  const { routing, savedDeviceId, savedDeviceToken, onPairedSuccess } = params;
  const isTrial = routing.tenant_status === "TRIAL";

  if (savedDeviceId) {
    if (!routing.handoff_code) {
      return { kind: "refresh_and_redirect" };
    }

    const ex = await performHandoffExchange({
      handoffCode: routing.handoff_code,
      deviceId: savedDeviceId,
      sandboxPreview: isTrial,
      fallbackToken: savedDeviceToken,
      onSuccess: onPairedSuccess,
    });
    if (ex.ok) return { kind: "redirected" };

    return {
      kind: "unpaired_cashier",
      errorMessage: extractPosApiError(
        ex.data,
        "Perangkat POS yang tersimpan tidak terdaftar di cabang ini atau sudah dinonaktifkan.",
      ),
    };
  }

  if (routing.handoff_code) {
    if (isTrial) {
      const ex = await performHandoffExchange({
        handoffCode: routing.handoff_code,
        sandboxPreview: true,
        fallbackToken: null,
        onSuccess: onPairedSuccess,
      });
      if (ex.ok) return { kind: "redirected" };
    }

    // Pure cashiers do not establish a pairing session and cannot bind a new POS device.
    return { kind: "unpaired_cashier" };
  }

  return {
    kind: "needs_pairing",
    pairingInfo: {
      isTrial,
      isTa: Boolean(routing.is_tenant_admin),
    },
  };
}
