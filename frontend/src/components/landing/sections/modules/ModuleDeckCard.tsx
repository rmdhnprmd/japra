import type { ModuleItem } from "../../content/types";
import { BlueprintCell } from "../../primitives/BlueprintGrid";
import { ModuleMockupSlot } from "./ModuleMockupSlot";

export function ModuleDeckCard({
  item,
  index,
  isLast,
  itemRef,
}: {
  item: ModuleItem;
  index: number;
  isLast: boolean;
  itemRef: (el: HTMLLIElement | null) => void;
}) {
  return (
    <li
      ref={itemRef}
      style={{ zIndex: index + 1 }}
      className="relative -mt-px list-none"
    >
      <BlueprintCell
        borders={{ top: true, right: true, bottom: true, left: true }}
        nodes={isLast ? ["tl", "tr", "bl", "br"] : ["tl", "tr"]}
        className="pointer-events-auto bg-[var(--nc-bg)] bp-edge-bleed"
      >
        <div className="grid grid-cols-1 px-4 py-3.5 sm:px-7 sm:py-5 md:grid-cols-12 md:items-stretch lg:px-8 lg:py-6">
          {/* Left column: module code pill */}
          <div className="flex items-center justify-between gap-3 md:col-span-3 md:flex-col md:items-start md:justify-between md:pr-5 lg:pr-6">
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="inline-block size-2 shrink-0 rounded-full bg-[#d591fe] ring-1 ring-[#121314]"
              />
              <span className="font-mono bg-[#121314] px-2 py-0.5 text-[0.6875rem] tracking-[0.06em] text-[#d591fe] sm:px-2.5 sm:py-1">
                {item.code}
              </span>
            </div>
          </div>

          {/* Center column: display heading cleanly separated above description & metric */}
          <div className="mt-2 flex flex-col justify-between md:col-span-5 md:mt-0 md:border-l md:border-dotted md:border-[var(--nc-border)] md:px-6 lg:px-7">
            <h3 className="font-display text-[1.125rem] font-semibold tracking-[-0.025em] leading-[1.12] text-[var(--nc-strong)] sm:text-[1.4375rem] lg:text-[1.75rem]">
              <span className="sr-only">{item.code}: </span>
              {item.title}
            </h3>

            <div className="mt-6 sm:mt-8 md:mt-10 lg:mt-12">
              <p className="font-mono max-w-[46ch] text-[0.8125rem] leading-[1.68] text-[var(--nc-muted)] sm:text-[0.875rem]">
                {item.body}
              </p>
              <div className="mt-4 flex items-center justify-between gap-4 border-t border-dotted border-[var(--nc-border)] pt-3 sm:mt-5">
                <span className="font-mono text-[0.6875rem] font-medium tracking-[0.06em] text-[var(--nc-strong)] uppercase">
                  {item.metric}
                </span>
              </div>
            </div>
          </div>

          {/* Right column: 16:10 UI mockup space */}
          <div className="mt-5 md:col-span-4 md:mt-0 md:border-l md:border-dotted md:border-[var(--nc-border)] md:pl-6 lg:pl-7">
            <div className="bp-grid-box relative w-full overflow-hidden bg-[#121314]">
              <div className="relative aspect-[16/10] w-full">
                <ModuleMockupSlot item={item} />
              </div>
            </div>
          </div>
        </div>
      </BlueprintCell>
    </li>
  );
}

