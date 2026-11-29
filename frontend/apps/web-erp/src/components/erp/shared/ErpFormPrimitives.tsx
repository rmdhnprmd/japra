"use client";

import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export {
  ErpAffixedInput,
  ErpFormField,
  ErpInput,
  ErpPinInput,
  ErpSelect,
  ErpTextarea,
} from "./ErpFormControls";
export {
  ErpButton,
  ErpLinkButton,
  type ErpButtonVariant,
} from "./ErpFormButtons";
export { ErpCheckbox, ErpCheckboxField } from "./ErpFormCheckbox";
export { ErpRadio, ErpRadioField } from "./ErpFormRadio";

interface ErpFormSectionCardProps {
  icon?: LucideIcon;
  iconClassName?: string;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  headerBorder?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * Standardized surface card container with icon header used across ERP create/edit flows.
 */
export function ErpFormSectionCard({
  icon: Icon,
  iconClassName = "text-accent",
  title,
  description,
  actions,
  headerBorder = true,
  className,
  children,
}: ErpFormSectionCardProps) {
  return (
    <section className={cn("rounded-2xl border border-line bg-surface p-5", className)}>
      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-2",
          headerBorder && "border-b border-line pb-3",
        )}
      >
        <div className="flex items-center gap-2">
          {Icon ? <Icon className={cn("size-4 shrink-0", iconClassName)} aria-hidden /> : null}
          <div>
            <h2 className="text-sm font-semibold text-ink">{title}</h2>
            {description ? <p className="text-[11px] text-muted">{description}</p> : null}
          </div>
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}
