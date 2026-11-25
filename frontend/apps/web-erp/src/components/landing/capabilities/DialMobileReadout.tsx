"use client";

export function DialMobileReadout({
  activeIndex,
  itemsCount,
  activeDetail,
}: {
  activeIndex: number;
  itemsCount: number;
  activeDetail: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 bg-[#16181b]/70 px-4 py-2.5 text-xs uppercase md:hidden">
      <span className="mono-tag tracking-[0.06em] tabular-nums">
        <span className="font-semibold text-accent">{activeIndex + 1}</span>
        <span className="text-muted"> of {itemsCount}</span>
      </span>
      <span className="mono-tag truncate font-medium tracking-[0.04em] text-ink">
        {activeDetail}
      </span>
    </div>
  );
}

