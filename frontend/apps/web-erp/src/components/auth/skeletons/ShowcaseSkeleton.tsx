import type { ReactNode } from "react";
import { ShowcasePanelShell } from "@/components/shared/ShowcasePanelShell";
import type { ShowcaseVariant } from "../showcase/showcaseData";
import {
  SHOWCASE_TRIPLE_ROWS,
  SkeletonBlock,
  SkeletonCard,
  SkeletonSummaryList,
} from "./SkeletonBase";

interface ShowcaseSkeletonShellProps {
  ariaLabel: string;
  statusPillWidthClass?: string;
  statusBarWidthClass?: string;
  bottomHeaderWidthClass?: string;
  bottomBadgeWidthClass?: string;
  bottomCardExtra?: ReactNode;
  children: ReactNode;
}

function ShowcaseSkeletonShell({
  ariaLabel,
  statusPillWidthClass = "w-72",
  statusBarWidthClass = "w-52",
  bottomHeaderWidthClass = "w-44",
  bottomBadgeWidthClass = "w-20",
  bottomCardExtra,
  children,
}: ShowcaseSkeletonShellProps) {
  return (
    <ShowcasePanelShell
      ariaLabel={ariaLabel}
      contentClassName="animate-pulse"
      statusSlot={
        <div
          className={`relative z-10 inline-flex h-8 ${statusPillWidthClass} animate-pulse items-center gap-2 rounded-full border border-line bg-surface px-3.5 shadow-xs`}
        >
          <SkeletonBlock className="size-2 shrink-0 rounded-full bg-positive/40" />
          <SkeletonBlock className={`h-3 ${statusBarWidthClass}`} />
        </div>
      }
      quoteSlot={
        <div className="relative z-10 animate-pulse space-y-3">
          <SkeletonBlock className="size-5 rounded" />
          <div className="space-y-2">
            <SkeletonBlock className="h-4 w-full" />
            <SkeletonBlock className="h-4 w-4/5" />
          </div>
          <div className="flex items-center gap-3 pt-1">
            <SkeletonBlock className="size-8 rounded-full border border-line bg-surface-2" />
            <div className="space-y-1.5">
              <SkeletonBlock className="h-3.5 w-28" />
              <SkeletonBlock className="h-3 w-44" />
            </div>
          </div>
        </div>
      }
    >
      {children}

      <SkeletonCard animate={false} className="relative z-10 ml-auto w-[86%]">
        <div className="flex items-center justify-between gap-3 border-b border-line pb-3">
          <SkeletonBlock className={`h-4 ${bottomHeaderWidthClass}`} />
          <div className={`h-5 ${bottomBadgeWidthClass} rounded-full bg-tint-mint/60`} />
        </div>
        <SkeletonSummaryList
          rows={4}
          leftWidthClass="w-24"
          rightWidthClass="w-44"
          extraTop={bottomCardExtra}
          className="mt-3 rounded-none border-0 bg-transparent p-0"
        />
      </SkeletonCard>
    </ShowcasePanelShell>
  );
}

function StepListSkeletonCard({
  cardWidthClass,
  eyebrowWidthClass,
  badgeWidthClass,
  rowLeftWidthClass,
  rowRightWidthClass,
}: {
  cardWidthClass: string;
  eyebrowWidthClass: string;
  badgeWidthClass: string;
  rowLeftWidthClass: string;
  rowRightWidthClass: string;
}) {
  return (
    <SkeletonCard animate={false} className={`${cardWidthClass} shadow-sm`}>
      <div className="flex items-center justify-between gap-3">
        <SkeletonBlock className={`h-3 ${eyebrowWidthClass}`} />
        <SkeletonBlock className={`h-3.5 ${badgeWidthClass}`} />
      </div>
      <div className="mt-3 space-y-2">
        {SHOWCASE_TRIPLE_ROWS.map((row) => (
          <div
            key={row}
            className="flex h-9 items-center justify-between gap-2 rounded-lg border border-line bg-bg/60 px-3"
          >
            <SkeletonBlock className={`h-3 ${rowLeftWidthClass}`} />
            <SkeletonBlock className={`h-3 ${rowRightWidthClass}`} />
          </div>
        ))}
      </div>
    </SkeletonCard>
  );
}

function ShowcaseMetricCardSkeleton({
  badgeWidthClass,
  children,
}: {
  badgeWidthClass: string;
  children: ReactNode;
}) {
  return (
    <SkeletonCard animate={false} className="w-[82%] shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <SkeletonBlock className="h-3 w-40" />
        <SkeletonBlock className="h-3 w-16" />
      </div>
      <div className="mt-2.5 flex items-center gap-2.5">
        <SkeletonBlock className="h-7 w-28" />
        <div className={`h-5 ${badgeWidthClass} rounded-full bg-tint-mint/60`} />
      </div>
      {children}
    </SkeletonCard>
  );
}

function RevenueCardSkeleton() {
  return (
    <ShowcaseMetricCardSkeleton badgeWidthClass="w-14">
      <SkeletonBlock className="mt-3 h-14 w-full rounded-lg" />
    </ShowcaseMetricCardSkeleton>
  );
}

function InventoryCardSkeleton() {
  return (
    <ShowcaseMetricCardSkeleton badgeWidthClass="w-28">
      <div className="mt-3 space-y-2 border-t border-line pt-3">
        {SHOWCASE_TRIPLE_ROWS.map((row) => (
          <div key={row} className="flex items-center justify-between gap-2">
            <SkeletonBlock className="h-3 w-36" />
            <SkeletonBlock className="h-3 w-16" />
          </div>
        ))}
      </div>
    </ShowcaseMetricCardSkeleton>
  );
}

export function AuthShowcasePanelSkeleton({ variant }: { variant: ShowcaseVariant }) {
  return (
    <ShowcaseSkeletonShell ariaLabel="Loading operational highlights">
      {variant === "auth-03" ? (
        <StepListSkeletonCard
          cardWidthClass="w-[82%]"
          eyebrowWidthClass="w-40"
          badgeWidthClass="w-16"
          rowLeftWidthClass="w-44"
          rowRightWidthClass="w-14"
        />
      ) : variant === "auth-01" ? (
        <RevenueCardSkeleton />
      ) : (
        <InventoryCardSkeleton />
      )}
    </ShowcaseSkeletonShell>
  );
}

export function SignupShowcasePanelSkeleton() {
  return (
    <ShowcaseSkeletonShell
      ariaLabel="Loading signup highlights"
      statusPillWidthClass="w-80"
      statusBarWidthClass="w-64"
      bottomHeaderWidthClass="w-48"
      bottomBadgeWidthClass="w-24"
      bottomCardExtra={
        <div className="border-b border-line pb-2">
          <SkeletonBlock className="h-3 w-44" />
        </div>
      }
    >
      <StepListSkeletonCard
        cardWidthClass="w-[84%]"
        eyebrowWidthClass="w-44"
        badgeWidthClass="w-20"
        rowLeftWidthClass="w-48"
        rowRightWidthClass="w-16"
      />
    </ShowcaseSkeletonShell>
  );
}
