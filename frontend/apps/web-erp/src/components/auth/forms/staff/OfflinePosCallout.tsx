"use client";

import { MonitorSmartphone } from "lucide-react";
import { AuthInfoCallout } from "../../primitives/AuthInfoCallout";

export function OfflinePosCallout() {
  return (
    <AuthInfoCallout
      density="compact"
      icon={<MonitorSmartphone className="size-4" aria-hidden />}
      title="Offline POS Terminal? Use pos.japra.com"
      description="Cashier shifts hand off via 60s ticket (up to 72h offline sync)."
    />
  );
}

