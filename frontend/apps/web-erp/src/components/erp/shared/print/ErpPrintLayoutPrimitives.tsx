"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function PrintDocumentShell({
  watermark,
  footerLeft,
  footerRight,
  children,
}: {
  watermark?: string | null;
  footerLeft: ReactNode;
  footerRight: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="relative overflow-hidden rounded-xl border border-zinc-300 bg-white text-zinc-900 shadow-sm print:rounded-none print:border-0 print:shadow-none">
      <div className="h-2 w-full bg-[#29215c]" />
      <div className="h-0.5 w-full bg-[#6354c7]" />
      {watermark ? (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 flex items-center justify-center select-none"
        >
          <span className="rotate-[-28deg] font-display text-6xl font-bold tracking-[0.2em] text-zinc-200/80 uppercase">
            {watermark}
          </span>
        </div>
      ) : null}

      <div className="relative space-y-5 p-8 print:px-[14mm] print:pt-[10mm] print:pb-[12mm]">
        {children}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-zinc-200 pt-3 font-mono text-[10px] text-zinc-400">
          <span>{footerLeft}</span>
          <span>{footerRight}</span>
        </div>
      </div>
    </div>
  );
}

export type PrintStatusTone = "emerald" | "indigo" | "amber" | "rose" | "zinc";

const PRINT_STATUS_TONES: Record<PrintStatusTone, { badge: string; dot: string }> = {
  emerald: {
    badge: "border-emerald-300 bg-emerald-50 text-emerald-800",
    dot: "bg-emerald-600",
  },
  indigo: {
    badge: "border-indigo-300 bg-indigo-50 text-indigo-800",
    dot: "bg-indigo-600",
  },
  amber: {
    badge: "border-amber-300 bg-amber-50 text-amber-800",
    dot: "bg-amber-600",
  },
  rose: {
    badge: "border-rose-300 bg-rose-50 text-rose-800",
    dot: "bg-rose-600",
  },
  zinc: {
    badge: "border-zinc-300 bg-zinc-100 text-zinc-800",
    dot: "bg-zinc-600",
  },
};

export function PrintStatusBadge({
  label,
  tone = "zinc",
  badgeClassName,
  dotClassName,
}: {
  label: string;
  tone?: PrintStatusTone;
  badgeClassName?: string;
  dotClassName?: string;
}) {
  const classes = PRINT_STATUS_TONES[tone];

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold",
        badgeClassName ?? classes.badge,
      )}
    >
      <span className={cn("size-1.5 rounded-full", dotClassName ?? classes.dot)} />
      <span>Status: {label}</span>
    </span>
  );
}

export interface PrintMetaItem {
  label: string;
  value: string;
  mono?: boolean;
}

export function PrintMetaStrip({ items }: { items: readonly PrintMetaItem[] }) {
  return (
    <div className="grid grid-cols-2 divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-zinc-100/80 sm:grid-cols-4 sm:divide-x sm:divide-y-0 print:break-inside-avoid print:grid-cols-4 print:divide-x print:divide-y-0">
      {items.map((meta) => (
        <div key={meta.label} className="px-3.5 py-2">
          <p className="font-mono text-[9.5px] font-bold tracking-wider text-zinc-500 uppercase">
            {meta.label}
          </p>
          <p
            className={cn(
              "mt-0.5 text-xs text-zinc-900",
              meta.mono ? "font-mono font-bold" : "font-semibold",
            )}
          >
            {meta.value}
          </p>
        </div>
      ))}
    </div>
  );
}

export function PrintInfoCard({
  title,
  tone = "subtle",
  children,
}: {
  title: ReactNode;
  tone?: "subtle" | "white";
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-lg border border-zinc-200",
        tone === "white" ? "bg-white" : "bg-zinc-50/60",
      )}
    >
      <div className="flex items-center gap-2 border-b border-zinc-200 bg-zinc-100/90 px-3.5 py-1.5">
        <span className="h-2.5 w-1 rounded-xs bg-[#6354c7]" />
        <p className="font-mono text-[10px] font-bold tracking-wider text-zinc-700 uppercase">
          {title}
        </p>
      </div>
      {children}
    </div>
  );
}

export interface PrintPartyField {
  label: string;
  value?: string | null;
  mono?: boolean;
}

/**
 * Shared customer/supplier counterparty info card for printable documents.
 */
export function PrintPartyCard({
  title,
  name,
  code,
  picName,
  address,
  fields,
}: {
  title: ReactNode;
  name: string;
  code?: string | null;
  picName?: string | null;
  address?: string | null;
  fields: readonly PrintPartyField[];
}) {
  const trimmedPic = picName?.trim() || null;

  return (
    <PrintInfoCard title={title}>
      <div className="space-y-1 p-3.5 text-xs text-zinc-700">
        <p className="text-sm font-bold text-zinc-950">
          {name}
          {code ? ` [${code}]` : ""}
        </p>
        {trimmedPic ? <p className="font-medium text-zinc-800">PIC / Attn: {trimmedPic}</p> : null}
        {address ? <p className="whitespace-pre-line">{address}</p> : null}
        {fields.map((field) => (
          <p key={field.label} className={field.mono ? "font-mono" : undefined}>
            {field.label}: {field.value || "-"}
          </p>
        ))}
      </div>
    </PrintInfoCard>
  );
}

/**
 * Shared white-background notes & terms card for printable documents.
 */
export function PrintNotesCard({ title, notes }: { title: ReactNode; notes: string }) {
  return (
    <PrintInfoCard title={title} tone="white">
      <div className="p-3.5">
        <p className="text-xs whitespace-pre-wrap text-zinc-700">{notes}</p>
      </div>
    </PrintInfoCard>
  );
}
