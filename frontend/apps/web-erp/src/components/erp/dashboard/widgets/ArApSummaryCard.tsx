import { formatIdr } from "@/lib/workspace/formatters";
import { ErpLinkButton } from "../../shared/forms/ErpFormPrimitives";
import { ErpSegmentedHealthBar } from "./ErpSegmentedHealthBar";

interface ArApSummaryCardProps {
  title: string;
  icon: "finance" | "hr";
  iconToneClass: string;
  badgeText: string;
  heroMetric: string;
  heroCaption: string;
  openAr: number;
  openAp: number;
  openShortageClaimsCount: number;
  href: string;
}

/**
 * Shared receivables vs payables health widget used on executive and branch manager dashboards.
 */
export function ArApSummaryCard({
  title,
  icon,
  iconToneClass,
  badgeText,
  heroMetric,
  heroCaption,
  openAr,
  openAp,
  openShortageClaimsCount,
  href,
}: ArApSummaryCardProps) {
  return (
    <ErpSegmentedHealthBar
      title={title}
      icon={icon}
      iconToneClass={iconToneClass}
      badgeText={badgeText}
      heroMetric={heroMetric}
      heroCaption={heroCaption}
      segments={[
        {
          key: "ar",
          label: "Open AR",
          value: openAr,
          displayValue: formatIdr(openAr),
          colorVar: "var(--erp-lime)",
        },
        {
          key: "ap",
          label: "Open AP",
          value: openAp,
          displayValue: formatIdr(openAp),
          colorVar: "var(--erp-tangerine)",
        },
      ]}
      footer={
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-mono text-[11px] text-muted">
            Shortage claims: {openShortageClaimsCount}
          </span>
          <ErpLinkButton
            href={href}
            variant="surface"
            size="xs"
            rounded="full"
            className="shrink-0 whitespace-nowrap"
          >
            Open
          </ErpLinkButton>
        </div>
      }
    />
  );
}
