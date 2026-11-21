"use client";

import type { ModuleItem } from "../content/types";
import { ModuleDeckCard } from "./modules/ModuleDeckCard";
import { useModulesStickyDeck } from "./modules/useModulesStickyDeck";

/**
 * pxpush.com-style sticky stacked blueprint deck for MOD_01-MOD_06.
 * Uses native compositor-locked CSS `position: sticky` so mobile touch swipes
 * never suffer JS scroll-transform jitter.
 */
export function ModulesAccordion({ modules }: { modules: readonly ModuleItem[] }) {
  const { listRef, itemRefs } = useModulesStickyDeck(modules.length);

  return (
    <ul ref={listRef} data-modules-stack className="relative z-[2] pt-px">
      {modules.map((m, i) => (
        <ModuleDeckCard
          key={m.code}
          item={m}
          index={i}
          isLast={i === modules.length - 1}
          itemRef={(el) => {
            itemRefs.current[i] = el;
          }}
        />
      ))}
    </ul>
  );
}
