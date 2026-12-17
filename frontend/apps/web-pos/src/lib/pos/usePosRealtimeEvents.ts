"use client";

import type { PosBootstrapDto } from "@japra/api-contract";
import { notify } from "@japra/ui/toast";
import { useEffect, type MutableRefObject } from "react";
import type { PosCredentials } from "./posApiCore";
import { getPosEchoHandle } from "./posEchoClient";
import type { PosBootstrapRefreshResult } from "./posContextTypes";

interface PosDeviceKeyRotatedPayload {
  eoekVersion?: number;
  eoekLast4?: string;
}

interface UsePosRealtimeEventsOptions {
  isOnline: boolean;
  credentials: PosCredentials;
  credentialsRef: MutableRefObject<PosCredentials>;
  bootstrap: PosBootstrapDto | null;
  reloadLocalStores: () => Promise<void>;
  refreshBootstrapWithCreds: (creds: PosCredentials) => Promise<PosBootstrapRefreshResult>;
}

/**
 * Subscribes the paired POS terminal to its tenant-isolated private Reverb device channel
 * for live batch commit confirmations and emergency offline export key rotations.
 */
export function usePosRealtimeEvents({
  isOnline,
  credentials,
  credentialsRef,
  bootstrap,
  reloadLocalStores,
  refreshBootstrapWithCreds,
}: UsePosRealtimeEventsOptions): void {
  const tenantId = bootstrap?.tenant.id ?? null;
  const deviceId = credentials.deviceId;
  const deviceToken = credentials.deviceToken;

  useEffect(() => {
    if (!isOnline || !tenantId || !deviceId || !deviceToken) {
      return;
    }

    const handle = getPosEchoHandle({ deviceId, deviceToken });
    if (!handle) {
      return;
    }

    const channelName = `tenant.${tenantId}.pos-device.${deviceId}`;
    const channel = handle.echo.private(channelName);

    const onBatchCommitted = () => {
      void reloadLocalStores();
      void refreshBootstrapWithCreds(credentialsRef.current);
    };

    const onKeyRotated = (payload: PosDeviceKeyRotatedPayload) => {
      notify.info("Kunci Darurat POS diperbarui.", {
        description: payload?.eoekLast4
          ? `EOEK v${payload.eoekVersion ?? ""} (••••${payload.eoekLast4}) telah disinkronkan.`
          : "Perangkat menerima pembaruan EOEK terbaru.",
      });
      void refreshBootstrapWithCreds(credentialsRef.current);
    };

    channel.listen("Pos.PosBatchCommittedEvent", onBatchCommitted);
    channel.listen("Pos.PosDeviceKeyRotatedEvent", onKeyRotated);

    return () => {
      channel.stopListening("Pos.PosBatchCommittedEvent", onBatchCommitted);
      channel.stopListening("Pos.PosDeviceKeyRotatedEvent", onKeyRotated);
    };
  }, [
    isOnline,
    tenantId,
    deviceId,
    deviceToken,
    credentialsRef,
    reloadLocalStores,
    refreshBootstrapWithCreds,
  ]);
}
