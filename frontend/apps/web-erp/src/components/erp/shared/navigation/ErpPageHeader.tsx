"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { useOptionalWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { cn } from "@/lib/utils";
import { resolveScopeMeta } from "@/lib/workspace/ddnsNav";
import { useErpShellActions } from "../../ErpShellActionsContext";
import { ErpButton } from "../forms/ErpFormPrimitives";
import { ErpSolidIcon, type ErpIconKey } from "../ui/ErpSolidIcon";
import { TimezoneClockBadge } from "./TimezoneClockBadge";

interface ErpPageHeaderProps {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  icon?: ErpIconKey;
  iconClassName?: string;
  showSearch?: boolean;
  showClock?: boolean;
}

export function ErpPageHeader({
  title,
  description,
  actions,
  icon,
  iconClassName = "border border-line bg-surface-2 text-accent shadow-sm",
  showSearch = false,
  showClock = false,
}: ErpPageHeaderProps) {
  const headerRef = useRef<HTMLElement | null>(null);
  const { openCommandPalette, isHeaderCompact } = useErpShellActions();
  const workspace = useOptionalWorkspaceContext();
  const scopeMeta =
    showClock && workspace?.context
      ? resolveScopeMeta(workspace.context, workspace.selectedScope)
      : null;
  const hasClock = scopeMeta !== null;
  const sodProfile = workspace?.context?.tenant?.sod_profile ?? "STRICT";

  useLayoutEffect(() => {
    const el = headerRef.current;
    if (!el) return;
    const target = el.closest("main") ?? el.parentElement;
    if (!target) return;

    const syncHeight = () => {
      const h = el.getBoundingClientRect().height;
      target.style.setProperty("--erp-page-header-h", `${h.toFixed(2)}px`);
    };

    syncHeight();

    const ro = new ResizeObserver(syncHeight);
    ro.observe(el, { box: "border-box" });

    // Keep --erp-page-header-h locked to border-box height on every frame while CSS transitions run.
    let rafId = 0;
    const start = performance.now();
    const pump = (now: number) => {
      syncHeight();
      if (now - start < 260) {
        rafId = window.requestAnimationFrame(pump);
      } else {
        rafId = 0;
      }
    };
    rafId = window.requestAnimationFrame(pump);

    el.addEventListener("transitionend", syncHeight);

    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      ro.disconnect();
      el.removeEventListener("transitionend", syncHeight);
    };
  }, [isHeaderCompact]);

  useLayoutEffect(() => {
    const el = headerRef.current;
    const target = el?.closest("main") ?? el?.parentElement;
    return () => {
      target?.style.removeProperty("--erp-page-header-h");
    };
  }, []);

  return (
    <section
      ref={headerRef}
      data-compact={isHeaderCompact ? "true" : "false"}
      className={cn(
        "erp-page-header erp-hero-surface -mx-[var(--erp-frame-px)] px-[var(--erp-frame-px)] transition-[padding,box-shadow] duration-200 ease-out lg:sticky lg:top-[var(--erp-banner-h,0px)] lg:z-20",
        isHeaderCompact ? "pt-5 pb-5 lg:py-3" : "pt-5 pb-5 lg:pt-6 lg:pb-6",
      )}
    >
      <div
        className={cn(
          "flex flex-wrap justify-between gap-x-6 gap-y-4",
          isHeaderCompact ? "items-end lg:items-center" : "items-end",
        )}
      >
        <div
          className={cn(
            "flex min-w-0 grow basis-64 gap-4",
            description && !isHeaderCompact ? "items-start" : description ? "items-start lg:items-center" : "items-center",
          )}
        >
          {icon ? (
            <span
              className={cn(
                "hidden shrink-0 items-center justify-center transition-[width,height,border-radius] duration-200 ease-out sm:inline-flex",
                isHeaderCompact
                  ? "size-11 rounded-[13px] lg:size-9 lg:rounded-[10px]"
                  : "size-11 rounded-[13px]",
                description && (isHeaderCompact ? "mt-0.5 lg:mt-0" : "mt-0.5"),
                iconClassName,
              )}
            >
              <ErpSolidIcon
                name={icon}
                solid
                className={cn(
                  "transition-[width,height] duration-200 ease-out",
                  isHeaderCompact ? "size-5 lg:size-4" : "size-5",
                )}
              />
            </span>
          ) : null}
          <div className="min-w-0">
            <h1
              className={cn(
                "font-display leading-[1.15] tracking-[-0.025em] text-ink transition-[font-size] duration-200 ease-out",
                isHeaderCompact
                  ? "text-[24px] font-light lg:text-[20px] lg:font-normal lg:leading-[1.2]"
                  : "text-[24px] font-light lg:text-[30px]",
              )}
            >
              {title}
            </h1>
            {description ? (
              <div
                className={cn(
                  "grid transition-[grid-template-rows,opacity,margin] duration-200 ease-out",
                  isHeaderCompact
                    ? "mt-1.5 grid-rows-[1fr] opacity-100 lg:mt-0 lg:grid-rows-[0fr] lg:opacity-0"
                    : "mt-1.5 grid-rows-[1fr] opacity-100",
                )}
              >
                <p className="min-h-0 overflow-hidden text-xs leading-relaxed text-muted">
                  {description}
                </p>
              </div>
            ) : null}
          </div>
        </div>

        {showSearch || hasClock || actions ? (
          <div className="ml-auto flex flex-wrap items-center justify-end gap-4">
            {scopeMeta ? (
              <TimezoneClockBadge
                timezone={scopeMeta.timezone}
                timezoneAbbr={scopeMeta.timezoneAbbr}
                compact={isHeaderCompact}
                title={`${scopeMeta.scopeLabel} · ${scopeMeta.timezone} · SoD: ${sodProfile}`}
                className="lg:hidden"
              />
            ) : null}
            {showSearch ? (
              <ErpButton
                variant="ghost"
                onClick={openCommandPalette}
                aria-label="Quick search"
                className="hidden h-9 w-48 justify-between gap-2 rounded-none border-b border-line-strong/70 bg-transparent px-1 py-0 text-[13px] font-normal text-muted hover:border-ink/60 hover:bg-transparent hover:text-ink md:inline-flex lg:w-56"
              >
                <span className="flex items-center gap-2">
                  <ErpSolidIcon name="search" solid={false} className="size-3.5" />
                  <span>Search...</span>
                </span>
                <kbd className="font-mono text-[10px] text-muted/80">⌘K</kbd>
              </ErpButton>
            ) : null}
            {actions ? (
              <div className="flex flex-wrap items-center justify-end gap-2">
                {actions}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
