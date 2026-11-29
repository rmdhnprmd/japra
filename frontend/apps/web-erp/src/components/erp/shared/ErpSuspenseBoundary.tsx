"use client";

import { Suspense, type ReactNode } from "react";
import { ErpStatusBox } from "./ErpStatusBox";

interface ErpSuspenseBoundaryProps {
  loadingMessage: string;
  children: ReactNode;
}

/**
 * Standard Suspense wrapper for ERP workspaces reading searchParams.
 */
export function ErpSuspenseBoundary({ loadingMessage, children }: ErpSuspenseBoundaryProps) {
  return <Suspense fallback={<ErpStatusBox message={loadingMessage} />}>{children}</Suspense>;
}
