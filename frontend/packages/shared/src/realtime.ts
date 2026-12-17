import Echo from "laravel-echo";
import Pusher from "pusher-js";

export type ReverbConnectionState =
  | "disabled"
  | "connecting"
  | "connected"
  | "disconnected"
  | "unavailable";

export interface ReverbAuthPayload {
  socket_id: string;
  channel_name: string;
}

export interface ReverbChannelAuthResult {
  auth: string;
  channel_data?: string;
  shared_secret?: string;
}

export type ReverbChannelAuthorizer = (
  payload: ReverbAuthPayload,
) => Promise<ReverbChannelAuthResult>;

export interface ReverbClientOptions {
  appKey: string | undefined | null;
  wsHost?: string | null;
  wsPort?: number | null;
  scheme?: string | null;
  authorize: ReverbChannelAuthorizer;
  onConnectionStateChange?: (state: ReverbConnectionState) => void;
}

export interface ReverbEchoHandle {
  echo: Echo<"reverb">;
  getState: () => ReverbConnectionState;
  subscribeState: (listener: (state: ReverbConnectionState) => void) => () => void;
  disconnect: () => void;
}

function getBrowserLocation(): { hostname?: string; protocol?: string } | undefined {
  return (globalThis as unknown as { location?: { hostname?: string; protocol?: string } }).location;
}

function isBrowserRuntime(): boolean {
  return typeof (globalThis as unknown as { window?: unknown }).window !== "undefined";
}

function mapPusherState(raw: string): ReverbConnectionState {
  switch (raw) {
    case "connected":
      return "connected";
    case "connecting":
    case "initialized":
      return "connecting";
    case "unavailable":
    case "failed":
      return "unavailable";
    default:
      return "disconnected";
  }
}

export function resolveReverbEnvConfig(env: {
  appKey?: string;
  host?: string;
  port?: string;
  scheme?: string;
}): {
  appKey: string;
  wsHost: string;
  wsPort: number;
  scheme: "http" | "https";
} | null {
  const appKey = env.appKey?.trim();
  if (!appKey) {
    return null;
  }

  const loc = getBrowserLocation();
  const rawScheme = env.scheme?.trim().toLowerCase();
  const scheme: "http" | "https" =
    rawScheme === "https" || rawScheme === "http"
      ? rawScheme
      : loc?.protocol === "https:"
        ? "https"
        : "http";

  const wsHost = env.host?.trim() || loc?.hostname || "127.0.0.1";
  const parsedPort = Number(env.port?.trim() || (scheme === "https" ? "443" : "8080"));
  const wsPort = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : scheme === "https" ? 443 : 8080;

  return { appKey, wsHost, wsPort, scheme };
}

/**
 * Creates a Laravel Echo client configured for Laravel Reverb with a custom
 * credentialed/DPoP authorizer. Returns null on SSR or when appKey is unset.
 */
export function createReverbEchoClient(options: ReverbClientOptions): ReverbEchoHandle | null {
  if (!isBrowserRuntime()) {
    return null;
  }

  const appKey = options.appKey?.trim();
  if (!appKey) {
    return null;
  }

  const globalRef = globalThis as unknown as { Pusher?: typeof Pusher };
  if (!globalRef.Pusher) {
    globalRef.Pusher = Pusher;
  }

  const loc = getBrowserLocation();
  const scheme = (options.scheme?.trim().toLowerCase() || (loc?.protocol === "https:" ? "https" : "http")) === "https"
    ? "https"
    : "http";
  const forceTLS = scheme === "https";
  const wsHost = options.wsHost?.trim() || loc?.hostname || "127.0.0.1";
  const wsPort = options.wsPort && options.wsPort > 0 ? options.wsPort : forceTLS ? 443 : 8080;

  const echo = new Echo<"reverb">({
    broadcaster: "reverb",
    key: appKey,
    wsHost,
    wsPort,
    wssPort: wsPort,
    forceTLS,
    enabledTransports: forceTLS ? ["ws", "wss"] : ["ws"],
    authorizer: (channel) => ({
      authorize: (socketId, callback) => {
        void options
          .authorize({ socket_id: socketId, channel_name: channel.name })
          .then((result) => {
            callback(null, result);
          })
          .catch((error: unknown) => {
            callback(error instanceof Error ? error : new Error("Broadcast channel authorization failed."), null);
          });
      },
    }),
  });

  const pusher = (echo.connector as unknown as {
    pusher?: {
      connection?: {
        state?: string;
        bind?: (event: string, cb: (payload: { current?: string }) => void) => void;
      };
    };
  }).pusher;

  let currentState: ReverbConnectionState = mapPusherState(pusher?.connection?.state ?? "connecting");
  const stateListeners = new Set<(state: ReverbConnectionState) => void>();
  if (options.onConnectionStateChange) {
    stateListeners.add(options.onConnectionStateChange);
  }

  const emitState = (next: ReverbConnectionState) => {
    if (next === currentState) return;
    currentState = next;
    for (const listener of stateListeners) {
      listener(next);
    }
  };

  pusher?.connection?.bind?.("state_change", (payload) => {
    if (payload?.current) {
      emitState(mapPusherState(payload.current));
    }
  });
  pusher?.connection?.bind?.("connected", () => emitState("connected"));
  pusher?.connection?.bind?.("disconnected", () => emitState("disconnected"));
  pusher?.connection?.bind?.("unavailable", () => emitState("unavailable"));

  return {
    echo,
    getState: () => currentState,
    subscribeState: (listener) => {
      stateListeners.add(listener);
      listener(currentState);
      return () => {
        stateListeners.delete(listener);
      };
    },
    disconnect: () => {
      stateListeners.clear();
      echo.disconnect();
    },
  };
}
