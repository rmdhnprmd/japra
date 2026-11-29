"use client";

import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

interface ErpPrintPortalProps {
  active: boolean;
  rootId?: string;
  bodyClassName?: string;
  children: ReactNode;
}

/**
 * Mounts printable A4 document content into a body-level portal while active
 * so browser print dialogs isolate only the document sheet.
 */
export function ErpPrintPortal({
  active,
  rootId = "erp-print-root",
  bodyClassName = "erp-printing",
  children,
}: ErpPrintPortalProps) {
  const [portalRoot] = useState<HTMLDivElement | null>(() => {
    if (typeof document === "undefined") return null;
    const node = document.createElement("div");
    node.id = rootId;
    return node;
  });

  useEffect(() => {
    if (!active || !portalRoot) return;
    document.body.appendChild(portalRoot);
    document.body.classList.add(bodyClassName);

    return () => {
      document.body.classList.remove(bodyClassName);
      portalRoot.remove();
    };
  }, [active, bodyClassName, portalRoot]);

  if (!active || !portalRoot) return null;
  return createPortal(children, portalRoot);
}
