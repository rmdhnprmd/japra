"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Runs an async data loader on mount/dependency changes and exposes `reload`,
 * guarding state updates against unmounts and superseded in-flight requests.
 */
export function useErpAsyncLoad(
  load: (isCurrent: () => boolean) => Promise<void>,
) {
  const [loading, setLoading] = useState(true);
  const requestIdRef = useRef(0);
  const mountedRef = useRef(true);

  const reload = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    const isCurrent = () => mountedRef.current && reqId === requestIdRef.current;
    try {
      await load(isCurrent);
    } finally {
      if (isCurrent()) {
        setLoading(false);
      }
    }
  }, [load]);

  useEffect(() => {
    mountedRef.current = true;
    const reqId = ++requestIdRef.current;
    const isCurrent = () => mountedRef.current && reqId === requestIdRef.current;
    void load(isCurrent).finally(() => {
      if (isCurrent()) {
        setLoading(false);
      }
    });
    return () => {
      mountedRef.current = false;
    };
  }, [load]);

  return { loading, reload };
}
