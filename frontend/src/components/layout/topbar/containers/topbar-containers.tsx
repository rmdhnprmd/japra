"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { TopbarLeftProps, TopbarRightProps } from "./types";

export function TopbarLeft({ children, className }: TopbarLeftProps) {
  return (
    <div className={cn("flex-1 flex items-center gap-[6px] min-w-0", className)}>
      {children}
    </div>
  );
}

export function TopbarRight({ children, className }: TopbarRightProps) {
  return (
    <div className={cn("flex items-center gap-[12px] shrink-0", className)}>
      {children}
    </div>
  );
}

