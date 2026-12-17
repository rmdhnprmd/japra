"use client";

import {
  createReverbEchoClient,
  resolveReverbEnvConfig,
  type ReverbChannelAuthResult,
  type ReverbConnectionState,
  type ReverbEchoHandle,
} from "@japra/shared";
import { useEffect, useState } from "react";
import { posApiRequest, type PosCredentials } from "./posApiCore";

let cachedKey: string | null = null;
let cachedHandle: ReverbEchoHandle | null = null;

function buildCredentialsKey(creds: PosCredentials): string {
  return `${creds.deviceId ?? ""}:${creds.deviceToken ?? ""}`;
}

/**
 * Returns a POS Reverb Echo handle authorized with DPoP + Sanctum device token.
 * Automatically recreates the connection when device credentials change.
 */
export function getPosEchoHandle(creds: PosCredentials): ReverbEchoHandle | null {
  if (typeof window === "undefined") {
    return null;
  }

  if (!creds.deviceId || !creds.deviceToken) {
    if (cachedHandle) {
      cachedHandle.disconnect();
      cachedHandle = null;
      cachedKey = null;
    }
    return null;
  }

  const nextKey = buildCredentialsKey(creds);
  if (cachedKey === nextKey && cachedHandle) {
    return cachedHandle;
  }

  if (cachedHandle) {
    cachedHandle.disconnect();
    cachedHandle = null;
  }

  const envCfg = resolveReverbEnvConfig({
    appKey: process.env.NEXT_PUBLIC_REVERB_APP_KEY,
    host: process.env.NEXT_PUBLIC_REVERB_HOST,
    port: process.env.NEXT_PUBLIC_REVERB_PORT,
    scheme: process.env.NEXT_PUBLIC_REVERB_SCHEME,
  });

  if (!envCfg) {
    cachedKey = nextKey;
    cachedHandle = null;
    return null;
  }

  const snapshotCreds: PosCredentials = {
    deviceId: creds.deviceId,
    deviceToken: creds.deviceToken,
  };

  cachedKey = nextKey;
  cachedHandle = createReverbEchoClient({
    appKey: envCfg.appKey,
    wsHost: envCfg.wsHost,
    wsPort: envCfg.wsPort,
    scheme: envCfg.scheme,
    authorize: async (payload) => {
      const res = await posApiRequest<ReverbChannelAuthResult>(
        "/broadcasting/auth",
        {
          method: "POST",
          body: JSON.stringify(payload),
        },
        snapshotCreds,
      );
      if (!res.ok || !res.data?.auth) {
        throw new Error(`POS broadcast auth failed (${res.status})`);
      }
      return res.data;
    },
  });

  return cachedHandle;
}

export function usePosRealtimeState(creds: PosCredentials, enabled: boolean): ReverbConnectionState {
  const [state, setState] = useState<ReverbConnectionState>(() => {
    if (!enabled) return "disabled";
    const handle = getPosEchoHandle(creds);
    return handle ? handle.getState() : "disabled";
  });

  useEffect(() => {
    if (!enabled) {
      return;
    }
    const handle = getPosEchoHandle(creds);
    if (!handle) {
      return;
    }
    return handle.subscribeState(setState);
  }, [creds, enabled]);

  return enabled ? state : "disabled";
}
