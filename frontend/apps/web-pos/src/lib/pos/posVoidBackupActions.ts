import type { PosBootstrapDto } from "@japra/api-contract";
import { generateUuidV7 } from "@japra/shared";
import { encryptAndSignBackupEnvelope, sha256Hex, verifyPinPbkdf2Offline } from "./crypto";
import {
  idbGetAll,
  idbPut,
  type OfflineOrderRecord,
  type OfflineShiftRecord,
  type PosStoredLeaseState,
  type StoredPinVerifierRecord,
} from "./indexedDb";
import { canOfflineVoidOrder } from "./leaseGuard";
import { voidSameShiftOrderOnline, type PosCredentials } from "./posApiClient";

export async function performSameShiftVoid(params: {
  creds: PosCredentials;
  order: OfflineOrderRecord;
  managerPin: string;
  reason: string;
  actorUserId?: string | null;
  isOnline: boolean;
  verifiers: readonly StoredPinVerifierRecord[];
  shiftOrders: readonly OfflineOrderRecord[];
  leaseState: PosStoredLeaseState;
  effectiveNowIso: string;
}): Promise<{ ok: true; offlineFallback?: boolean; needsSync: boolean } | { ok: false; message: string }> {
  let offlineFallback = false;
  if (
    params.isOnline &&
    params.order.sync_status === "SYNCED_COMMITTED" &&
    params.order.offline_void_sync_status !== "PENDING_SYNC"
  ) {
    const res = await voidSameShiftOrderOnline(params.creds, params.order.id, {
      manager_pin: params.managerPin,
      reason: params.reason,
      client_generated_uuid: generateUuidV7(),
    });
    if (res.ok) {
      await idbPut<OfflineOrderRecord>("offline_orders", {
        ...params.order,
        is_voided: true,
        void_reason: params.reason,
        sale_synced: true,
        offline_void_sync_status: "SYNCED_COMMITTED",
        sync_status: "SYNCED_COMMITTED",
      });
      return { ok: true, needsSync: false };
    }
    if (!res.networkError) {
      return { ok: false, message: res.data.user_message ?? res.data.message ?? "Gagal melakukan void." };
    }
    offlineFallback = true;
  }

  const quota = canOfflineVoidOrder(params.shiftOrders, params.order.total_amount, params.leaseState);
  if (!quota.allowed) {
    return { ok: false, message: quota.reason };
  }

  const managers = params.verifiers.filter((v) => v.pin_role === "MANAGER" && !v.is_revoked);
  if (managers.length === 0) {
    return {
      ok: false,
      message: "Verifier PIN Manajer belum tersimpan di perangkat ini. Hubungkan ke server terlebih dahulu.",
    };
  }
  let matched: StoredPinVerifierRecord | null = null;
  for (const m of managers) {
    if (await verifyPinPbkdf2Offline(params.managerPin, m)) {
      matched = m;
      break;
    }
  }
  if (!matched) {
    return { ok: false, message: "PIN Manajer tidak valid atau telah dicabut." };
  }

  const saleAlreadyCommitted =
    params.order.sync_status === "SYNCED_COMMITTED" || Boolean(params.order.sale_synced);

  await idbPut<OfflineOrderRecord>("offline_orders", {
    ...params.order,
    is_voided: true,
    void_reason: params.reason,
    sale_synced: saleAlreadyCommitted,
    offline_void_uuid: params.order.offline_void_uuid ?? generateUuidV7(),
    offline_voided_at: params.effectiveNowIso,
    offline_void_reason: params.reason,
    offline_void_authorizer_id: matched.user_id,
    offline_void_authorizer_pin_version: matched.pin_verifiers_version,
    offline_void_requested_by_user_id: params.actorUserId ?? params.order.cashier_user_id ?? null,
    offline_void_sync_status: "PENDING_SYNC",
    sync_status: "PENDING_SYNC",
  });
  return { ok: true, offlineFallback, needsSync: true };
}

export async function buildEncryptedBackupFile(params: {
  bootstrap: PosBootstrapDto;
  eoek: string;
  leaseState: PosStoredLeaseState;
}): Promise<{ ok: true; filename: string; content: string } | { ok: false; message: string }> {
  const cleanEoek = params.eoek.trim().toUpperCase();
  if (cleanEoek.length !== 16) {
    return { ok: false, message: "Masukkan tepat 16 karakter EOEK perangkat." };
  }
  if (params.leaseState.eoek_hash_sha256) {
    const digest = await sha256Hex(cleanEoek);
    if (digest !== params.leaseState.eoek_hash_sha256) {
      return { ok: false, message: "EOEK tidak sesuai dengan perangkat ini." };
    }
  }

  const pendingOrders = await idbGetAll<OfflineOrderRecord>("offline_orders");
  const pendingShifts = await idbGetAll<OfflineShiftRecord>("offline_shifts");

  const payload = {
    backup_id: generateUuidV7(),
    exported_at: new Date().toISOString(),
    device_id: params.bootstrap.device.id,
    device_name: params.bootstrap.device.device_name,
    branch_id: params.bootstrap.branch.id,
    shifts: pendingShifts,
    orders: pendingOrders,
  };

  const envelope = await encryptAndSignBackupEnvelope(
    payload,
    params.bootstrap.device.server_rsa_public_key,
  );

  return {
    ok: true,
    filename: `${params.bootstrap.device.device_name.toLowerCase().replace(/\s+/g, "-")}-${Date.now()}.japra-pos-backup`,
    content: envelope,
  };
}
