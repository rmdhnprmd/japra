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
  ErpCreatableSelect,
  type ErpCreatableSelectProps,
} from "./ErpCreatableSelect";
export {
  ErpAvatarUploadStrip,
  type ErpAvatarUploadStripProps,
} from "./ErpAvatarUploadStrip";
export {
  ErpCodeStatusBadge,
  type ErpCodeStatusBadgeProps,
} from "./ErpCodeStatusBadge";
export {
  DEFAULT_PAYMENT_TERM_PRESETS,
  ErpPaymentTermsField,
  type ErpPaymentTermPreset,
  type ErpPaymentTermsFieldProps,
} from "./ErpPaymentTermsField";
export {
  ErpImageUploadDropzone,
  type ErpImageUploadDropzoneProps,
} from "./ErpImageUploadDropzone";
export {
  ErpSelect,
  ErpTextarea,
} from "./ErpFormSelectControls";
export {
  ErpButton,
  ErpCtaPillButton,
  ErpCtaPillLink,
  ErpDashedAddButton,
  ErpExternalLinkButton,
  ErpLinkButton,
  ErpTextActionButton,
  ErpToolbarPillButton,
  type ErpButtonVariant,
  type ErpTextActionTone,
} from "./ErpFormButtons";
export { ErpCheckbox, ErpCheckboxField } from "./ErpFormCheckbox";
export { ErpRadio, ErpRadioField } from "./ErpFormRadio";
export { ErpSwitch, type ErpSwitchProps } from "./ErpFormSwitch";
export { ErpSwitchField, type ErpSwitchFieldProps } from "./ErpSwitchField";
export {
  ErpSegmentedControl,
  type ErpSegmentedControlProps,
  type ErpSegmentedOption,
} from "./ErpSegmentedControl";
export { ErpFileTrigger, type ErpFileTriggerProps } from "./ErpFileTrigger";
export {
  ErpSelectableChip,
  type ErpSelectableChipProps,
} from "./ErpSelectableChip";

interface ErpFormSectionCardProps {
  icon?: LucideIcon;
  iconClassName?: string;
  title?: ReactNode;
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

  const hasHeader = Boolean(title || Icon || description || actions);

  return (
    <section className={cn("rounded-2xl border border-line bg-surface p-5", className)}>
      {hasHeader ? (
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
              {title ? (
                <HeadingTag className={cn("text-sm font-semibold text-ink", titleClassName)}>
                  {title}
                </HeadingTag>
              ) : null}
              {description ? (
                <p className={cn("text-[11px] text-muted", descriptionClassName)}>{description}</p>
              ) : null}
            </div>
          </div>
          {actions}
        </div>
      ) : null}
      {children}
    </section>
  );
}
