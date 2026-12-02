"use client";

import { useEffect, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import { writeLocalIdleLockState } from "./idleLockStorage";
import { ensureSingleTabLock, getWindowTabLockState, releaseSingleTabLock } from "./posTabLock";

export function usePosTabChannel(params: {
  isIdleLockedRef: MutableRefObject<boolean>;
  lastActivityAtRef: MutableRefObject<number>;
  setDuplicateTabBlocked: Dispatch<SetStateAction<boolean>>;
}) {
  const { isIdleLockedRef, lastActivityAtRef, setDuplicateTabBlocked } = params;

  useEffect(() => {
    if (typeof window === "undefined") return;
    if ("serviceWorker" in navigator) {
      if (process.env.NODE_ENV === "production") {
        void navigator.serviceWorker.register("/sw.js?env=prod").catch(() => undefined);
      } else {
        void navigator.serviceWorker.getRegistrations().then((regs) => Promise.all(regs.map((r) => r.unregister()))).catch(() => undefined);
      }
    }

    let cancelled = false;
    const isCancelled = () => cancelled;
    const tabState = getWindowTabLockState();
    const bc = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("japra-pos-tab") : null;
    if (bc) {
      bc.postMessage({ type: "POS_TAB_HELLO", tabId: tabState.tabId });
      bc.onmessage = (ev) => {
        const msg = ev.data as { type?: string; tabId?: string } | null;
        if (!msg || msg.tabId === tabState.tabId) return;
        if (msg.type === "POS_TAB_HELLO" && tabState.acquired) bc.postMessage({ type: "POS_TAB_ACTIVE", tabId: tabState.tabId });
        else if (msg.type === "POS_TAB_ACTIVE" && !tabState.acquired) setDuplicateTabBlocked(true);
        else if (msg.type === "POS_TAB_BYE") ensureSingleTabLock(() => setDuplicateTabBlocked(true), () => setDuplicateTabBlocked(false), isCancelled);
      };
    }

    const handlePageHide = () => {
      if (lastActivityAtRef.current > 0 || isIdleLockedRef.current) {
        writeLocalIdleLockState({
          locked: isIdleLockedRef.current,
          lastActivityAt: lastActivityAtRef.current > 0 ? lastActivityAtRef.current : Date.now(),
        });
      }
      releaseSingleTabLock();
      bc?.postMessage({ type: "POS_TAB_BYE", tabId: tabState.tabId });
    };
    window.addEventListener("pagehide", handlePageHide);
    window.addEventListener("beforeunload", handlePageHide);
    ensureSingleTabLock(() => setDuplicateTabBlocked(true), () => setDuplicateTabBlocked(false), isCancelled);

    return () => {
      cancelled = true;
      window.removeEventListener("pagehide", handlePageHide);
      window.removeEventListener("beforeunload", handlePageHide);
      bc?.close();
    };
  }, [isIdleLockedRef, lastActivityAtRef, setDuplicateTabBlocked]);
}
