"use client";

import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export { ErpFormField } from "./ErpFormField";
export {
  ErpAffixedInput,
  ErpInput,
  ErpPinInput,
} from "./ErpFormInputs";
export {
  ErpSelect,
  ErpTextarea,
} from "./ErpFormSelectControls";
export {
  ErpButton,
  ErpExternalLinkButton,
  ErpLinkButton,
  type ErpButtonVariant,
} from "./ErpFormButtons";
export { ErpCheckbox, ErpCheckboxField } from "./ErpFormCheckbox";
export { ErpRadio, ErpRadioField } from "./ErpFormRadio";

interface ErpFormSectionCardProps {
  icon?: LucideIcon;
  iconClassName?: string;
  title: ReactNode;
  titleAs?: "h2" | "h3";
  titleClassName?: string;
  description?: ReactNode;
  descriptionClassName?: string;
  actions?: ReactNode;
  headerBorder?: boolean;
  headerClassName?: string;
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
  titleAs = "h2",
  titleClassName,
  description,
  descriptionClassName,
  actions,
  headerBorder = true,
  headerClassName,
  className,
  children,
}: ErpFormSectionCardProps) {
  const HeadingTag = titleAs;

  return (
    <section className={cn("rounded-2xl border border-line bg-surface p-5", className)}>
      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-2",
          headerBorder && "border-b border-line pb-3",
          headerClassName,
        )}
      >
        <div className="flex items-center gap-2">
          {Icon ? <Icon className={cn("size-4 shrink-0", iconClassName)} aria-hidden /> : null}
          <div>
            <HeadingTag className={cn("text-sm font-semibold text-ink", titleClassName)}>
              {title}
            </HeadingTag>
            {description ? (
              <p className={cn("text-[11px] text-muted", descriptionClassName)}>{description}</p>
            ) : null}
          </div>
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}
