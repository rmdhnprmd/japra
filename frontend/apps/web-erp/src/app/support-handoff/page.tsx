import type { Metadata } from "next";
import { Suspense } from "react";
import { SupportHandoffClient } from "./SupportHandoffClient";

export const metadata: Metadata = {
  title: "Read-Only Support Handoff | JapraERP",
  robots: { index: false, follow: false },
};

export default function SupportHandoffPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-svh items-center justify-center bg-canvas p-6 text-xs text-muted">
          Initializing read-only support handoff...
        </div>
      }
    >
      <SupportHandoffClient />
    </Suspense>
  );
}
