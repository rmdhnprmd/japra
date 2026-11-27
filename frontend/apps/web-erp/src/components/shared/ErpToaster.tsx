"use client";

import { AppToaster } from "@japra/ui/toast";

export function ErpToaster() {
  return (
    <AppToaster
      position="top-right"
      maxVisible={3}
      containerStyle={{ top: 16, right: 16 }}
    />
  );
}
