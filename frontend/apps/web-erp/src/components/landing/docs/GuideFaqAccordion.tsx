"use client";

import { useEffect, useState, type ReactNode } from "react";

import { ChevronDownIcon } from "./GuideIcons";

export interface FaqAccordionItem {
  id: string;
  question: string;
  body: ReactNode;
}

interface GuideFaqAccordionProps {
  items: readonly FaqAccordionItem[];
  defaultOpenFirst?: boolean;
}

export function GuideFaqAccordion({
  items,
  defaultOpenFirst = false,
}: GuideFaqAccordionProps) {
  const [openIds, setOpenIds] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    if (defaultOpenFirst && items[0]) {
      initial[items[0].id] = true;
    }
    return initial;
  });

  useEffect(() => {
    const syncFromHash = () => {
      const hash = window.location.hash.replace(/^#/, "");
      if (!hash) return;
      if (items.some((item) => item.id === hash)) {
        setOpenIds((prev) => ({ ...prev, [hash]: true }));
      }
    };
    syncFromHash();
    window.addEventListener("hashchange", syncFromHash);
    return () => window.removeEventListener("hashchange", syncFromHash);
  }, [items]);

  const toggleItem = (id: string) => {
    setOpenIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="my-5 border border-[#121314]/25 bg-[#f8fcfd]/30 divide-y divide-[#121314]/15">
      {items.map((item) => {
        const isOpen = Boolean(openIds[item.id]);
        return (
          <div key={item.id} id={item.id} className="scroll-mt-28">
            <button
              type="button"
              aria-expanded={isOpen}
              aria-controls={`${item.id}-panel`}
              onClick={() => toggleItem(item.id)}
              className="flex w-full items-start justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-[#121314]/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#121314]"
            >
              <span className="text-[15px] font-medium leading-[1.45] text-[#121314] sm:text-base">
                {item.question}
              </span>
              <ChevronDownIcon
                className={`mt-0.5 h-4 w-4 shrink-0 text-[#121314] transition-transform duration-200 ${
                  isOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            <div
              id={`${item.id}-panel`}
              hidden={!isOpen}
              className="border-t border-dashed border-[#121314]/15 bg-[#f8fcfd]/45 px-5 py-4"
            >
              <div className="space-y-3">{item.body}</div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
