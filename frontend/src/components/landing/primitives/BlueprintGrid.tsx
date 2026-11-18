import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type CornerNode = "tl" | "tr" | "bl" | "br";

const CORNER_POSITION: Record<CornerNode, string> = {
  tl: "-top-[5.5px] -left-[5.5px]",
  tr: "-top-[5.5px] -right-[5.5px]",
  bl: "-bottom-[5.5px] -left-[5.5px]",
  br: "-bottom-[5.5px] -right-[5.5px]",
};

/** Hoisted static 7×7 pixel-block square inside an 11×11 viewBox (single rect). */
const PIXEL_SQUARE_RECT = <rect x="2" y="2" width="7" height="7" fill="currentColor" />;

/** Hoisted static 7×1 pixel `−` bar inside an 11×11 viewBox. */
const PIXEL_MINUS_RECT = <rect x="2" y="5" width="7" height="1" fill="currentColor" />;

export function PixelXMarker({
  corner,
  mode = "square",
  className,
}: {
  corner?: CornerNode;
  mode?: "square" | "cross" | "minus";
  className?: string;
}) {
  const svg = (
    <svg
      viewBox="0 0 11 11"
      width="11"
      height="11"
      aria-hidden="true"
      shapeRendering="crispEdges"
      className={cn("block shrink-0", !corner && className)}
    >
      {mode === "minus" ? PIXEL_MINUS_RECT : PIXEL_SQUARE_RECT}
    </svg>
  );

  if (corner) {
    return (
      <span
        aria-hidden="true"
        data-hero-marker="true"
        className={cn(
          "pointer-events-none absolute z-10 grid size-[11px] place-items-center bg-[var(--nc-bg)] text-[var(--nc-fg)]",
          CORNER_POSITION[corner],
          className,
        )}
      >
        {svg}
      </span>
    );
  }

  return svg;
}

type BlueprintBorders = {
  top?: boolean;
  right?: boolean;
  bottom?: boolean;
  left?: boolean;
  dashedLeft?: boolean;
};

export function BlueprintCell({
  as: Tag = "div",
  borders,
  nodes,
  dataWipe,
  dataHeroCell,
  className,
  children,
}: {
  as?: "div" | "section" | "article" | "li";
  borders?: BlueprintBorders;
  nodes?: readonly CornerNode[];
  dataWipe?: string;
  dataHeroCell?: "eyebrow" | "headline" | "subhead" | "cta";
  className?: string;
  children: ReactNode;
}) {
  return (
    <Tag
      data-px-wipe={dataWipe}
      data-hero-cell={dataHeroCell}
      className={cn(
        "relative",
        borders?.top && "bp-border-t",
        borders?.right && "bp-border-r",
        borders?.bottom && "bp-border-b",
        borders?.left && "bp-border-l",
        borders?.dashedLeft && "bp-border-l-dashed",
        className,
      )}
    >
      {nodes?.map((corner) => (
        <PixelXMarker key={corner} corner={corner} />
      ))}
      {children}
    </Tag>
  );
}

