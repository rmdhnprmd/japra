import { cn } from "@/lib/utils";
import { PRICING_ROW_LABELS, PRICING_SECTION, PRICING_TIERS } from "../content/pricingContent";

export function PricingComparisonTable() {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[780px] border-collapse text-left">
        <thead>
          <tr className="border-b border-dotted border-[var(--nc-border)]">
            <th
              scope="col"
              className="font-mono p-4 text-[11px] font-medium tracking-[0.12em] text-[var(--nc-muted)] uppercase sm:p-5"
            >
              {PRICING_SECTION.parameterHeading}
            </th>
            {PRICING_TIERS.map((tier) => (
              <th
                key={tier.id}
                scope="col"
                className={cn(
                  "font-display border-l border-dotted border-[var(--nc-border)] p-4 text-base font-semibold tracking-[-0.015em] text-[var(--nc-strong)] sm:p-5",
                  tier.id === "business" && "bg-[#d591fe]/30",
                )}
              >
                <span>{tier.name}</span>
                {tier.id === "business" ? (
                  <span className="font-mono mt-1 block text-[10px] font-medium tracking-[0.1em] uppercase">
                    {PRICING_SECTION.mostPopular}
                  </span>
                ) : null}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {PRICING_ROW_LABELS.map((label) => (
            <tr
              key={label}
              className="border-b border-dotted border-[var(--nc-border)] last:border-b-0"
            >
              <th
                scope="row"
                className="font-mono p-4 text-xs font-medium text-[var(--nc-strong)] sm:p-5"
              >
                {label}
              </th>
              {PRICING_TIERS.map((tier) => (
                <td
                  key={tier.id}
                  className={cn(
                    "font-mono border-l border-dotted border-[var(--nc-border)] p-4 align-top text-xs leading-relaxed text-[var(--nc-muted)] sm:p-5",
                    tier.id === "business" && "bg-[#d591fe]/16 text-[var(--nc-strong)]",
                  )}
                >
                  {tier.rows[label]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
