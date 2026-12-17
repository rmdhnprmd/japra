import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { ApprovalDetailVariant } from "./ApprovalSubjectLayout";

export function SubjectMetaGrid({
  items,
  variant = "card",
}: {
  items: Array<{ label: string; value: ReactNode; mono?: boolean }>;
  variant?: ApprovalDetailVariant;
}) {
  const isSheet = variant === "sheet";
  return (
    <dl
      className={cn(
        "grid grid-cols-2",
        isSheet
          ? "gap-x-6 gap-y-3 text-xs sm:grid-cols-4"
          : "mt-2 gap-x-3 gap-y-1.5 text-[11px]",
      )}
    >
      {items.map((item) => (
        <div key={item.label} className="min-w-0">
          <dt className={cn("text-muted", isSheet && "text-[11px]")}>
            {item.label}
          </dt>
          <dd
            className={cn(
              "break-words text-ink",
              isSheet && "mt-0.5 font-medium",
              item.mono !== false && "font-mono tabular-nums",
            )}
          >
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
