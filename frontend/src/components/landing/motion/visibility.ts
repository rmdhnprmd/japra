type VisibilityListener = (visible: boolean) => void;

const listeners = new Set<VisibilityListener>();

function handleVisibilityChange() {
  const visible = !document.hidden;
  listeners.forEach((listener) => listener(visible));
}

/**
 * Shares a single `document` `visibilitychange` listener across motion islands
 * and detaches it automatically when the last subscriber unmounts.
 */
export function subscribeTabVisibility(listener: VisibilityListener): () => void {
  if (listeners.size === 0) {
    document.addEventListener("visibilitychange", handleVisibilityChange);
  }
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    }
  };
}

