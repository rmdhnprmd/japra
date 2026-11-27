"use client";

import { AppToaster } from "@japra/ui/toast";

export function PosToaster() {
  return (
    <AppToaster
      position="top-center"
      maxVisible={3}
      containerStyle={{ top: 14 }}
    />
  );
}
