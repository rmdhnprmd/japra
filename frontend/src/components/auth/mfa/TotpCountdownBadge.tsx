"use client";

import { useEffect, useState } from "react";

/** Isolates the 1s interval re-render so the 6-digit OTP inputs stay untouched. */
export function TotpCountdownBadge() {
  const [secondsLeft, setSecondsLeft] = useState(18);

  useEffect(() => {
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 30 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <span className="font-mono text-[11px] font-medium text-accent tabular">
      Refreshes in {secondsLeft}s
    </span>
  );
}

