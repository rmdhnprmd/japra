"use client";

import {
  createReverbEchoClient,
  resolveReverbEnvConfig,
  type ReverbChannelAuthResult,
  type ReverbConnectionState,
  type ReverbEchoHandle,
} from "@japra/shared";
import { useEffect, useState } from "react";
import { apiRequest } from "@/lib/apiClient";

let cachedHandle: ReverbEchoHandle | null = null;
let initialized = false;

export function getErpEchoHandle(): ReverbEchoHandle | null {
  if (typeof window === "undefined") {
    return null;
  }

  if (initialized) {
    return cachedHandle;
  }

  initialized = true;
  const envCfg = resolveReverbEnvConfig({
    appKey: process.env.NEXT_PUBLIC_REVERB_APP_KEY,
    host: process.env.NEXT_PUBLIC_REVERB_HOST,
    port: process.env.NEXT_PUBLIC_REVERB_PORT,
    scheme: process.env.NEXT_PUBLIC_REVERB_SCHEME,
  });

  if (!envCfg) {
    cachedHandle = null;
    return null;
  }

  cachedHandle = createReverbEchoClient({
    appKey: envCfg.appKey,
    wsHost: envCfg.wsHost,
    wsPort: envCfg.wsPort,
    scheme: envCfg.scheme,
    authorize: async (payload) => {
      const res = await apiRequest<ReverbChannelAuthResult>("/broadcasting/auth", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      if (!res.ok || !res.data?.auth) {
        throw new Error(`Broadcast auth failed (${res.status})`);
      }
      return res.data;
    },
  });

  return cachedHandle;
}

export function resetErpEchoHandle(): void {
  if (cachedHandle) {
    cachedHandle.disconnect();
    cachedHandle = null;
  }
  initialized = false;
}

export function useErpRealtimeState(): ReverbConnectionState {
  const [state, setState] = useState<ReverbConnectionState>(() => {
    const handle = getErpEchoHandle();
    return handle ? handle.getState() : "disabled";
  });

  useEffect(() => {
    const handle = getErpEchoHandle();
    if (!handle) {
      return;
    }

    return handle.subscribeState(setState);
  }, []);

  return state;
}
