"use client";

import type { ReactNode } from "react";
import type { CapabilityDialItem } from "../content/types";
import { DialClosingOverlay, type CapabilitiesDialClosing } from "./DialClosingOverlay";
import { DialMobileReadout } from "./DialMobileReadout";
import { DialReticle } from "./DialReticle";
import { DialTrack } from "./DialTrack";
import { useCapabilitiesScroll } from "./useCapabilitiesScroll";

export function CapabilitiesDial({
  items,
  header,
  closing,
}: {
  items: readonly CapabilityDialItem[];
  header: ReactNode;
  closing?: CapabilitiesDialClosing;
}) {
  const {
    activeIndex,
    pinRef,
    closingRef,
    itemRefs,
    selectIndex,
    handleKeyDown,
  } = useCapabilitiesScroll(items.length);

  const activeItem = items[activeIndex] ?? items[0];
  const hasMultipleItems = items.length > 1;
  const isClosingVisible = !hasMultipleItems || activeIndex === items.length - 1;

  return (
    <div ref={pinRef} className="bp-container py-8 sm:py-10">
      {/* Section Heading — stays fixed in place above the 3D drum stage */}
      <div className="px-4 pb-4 sm:px-8 sm:pb-6">{header}</div>

      {/* 3D Cylindrical Drum Stage */}
      <div
        className="relative h-[380px] select-none sm:h-[440px] lg:h-[480px]"
        onKeyDown={handleKeyDown}
      >

        {/* Closing Summary + Bridge CTA — slides up from below viewport at N of N (bottom half is open) */}
        {closing ? (
          <DialClosingOverlay
            closing={closing}
            closingRef={closingRef}
            isVisible={isClosingVisible}
            hasMultipleItems={hasMultipleItems}
          />
        ) : null}

        {/* Center Reticle / Selection Band */}
        <DialReticle
          activeIndex={activeIndex}
          itemsCount={items.length}
          activeDetail={activeItem.detail}
        />

        {/* Perspective 3D Cylinder Track (memoized so activeIndex readouts never re-render the 3D buttons) */}
        <DialTrack items={items} itemRefs={itemRefs} onSelect={selectIndex} />
      </div>

      {/* Screen-reader live announcement across all viewports */}
      <p className="sr-only" aria-live="polite">
        {activeIndex + 1} of {items.length}: {activeItem.title} — {activeItem.detail}
      </p>

      {/* Mobile active readout (compact, avoids crowding the drum center on narrow viewports) */}
      <DialMobileReadout
        activeIndex={activeIndex}
        itemsCount={items.length}
        activeDetail={activeItem.detail}
      />
    </div>
  );
}
