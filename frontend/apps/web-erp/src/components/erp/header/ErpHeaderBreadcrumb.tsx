"use client";

import Link from "next/link";
import type { resolveErpBreadcrumb } from "@/lib/workspace/ddnsNav";
import { ErpSolidIcon } from "../shared/ui/ErpSolidIcon";

interface ErpHeaderBreadcrumbProps {
  breadcrumb: ReturnType<typeof resolveErpBreadcrumb>;
}

/**
 * Desktop breadcrumb navigation trail rendered in the ERP top header.
 */
export function ErpHeaderBreadcrumb({ breadcrumb }: ErpHeaderBreadcrumbProps) {
  return (
    <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-2 text-[12.5px] sm:flex">
      <Link
        href="/dashboard"
        aria-label="Dashboard home"
        className="inline-flex items-center text-ink transition hover:opacity-75"
      >
        <ErpSolidIcon name="home" solid className="size-3.5" />
      </Link>
      <span className="text-muted/60" aria-hidden>
        /
      </span>
      <span className="truncate text-muted">{breadcrumb.parentLabel}</span>
      <span className="text-muted/60" aria-hidden>
        /
      </span>
      {breadcrumb.leafLabel && breadcrumb.parentHref ? (
        <>
          <Link
            href={breadcrumb.parentHref}
            className="truncate text-muted transition hover:text-ink hover:underline"
          >
            {breadcrumb.currentLabel}
          </Link>
          <span className="text-muted/60" aria-hidden>
            /
          </span>
          <span className="truncate font-medium text-ink">
            {breadcrumb.leafLabel}
          </span>
        </>
      ) : (
        <span className="truncate font-medium text-ink">
          {breadcrumb.currentLabel}
        </span>
      )}
    </nav>
  );
}
