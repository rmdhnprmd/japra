import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type CornerNode = "tl" | "tr" | "bl" | "br";

const CORNER_POSITION: Record<CornerNode, string> = {
  tl: "-top-[5.5px] -left-[5.5px]",
  tr: "-top-[5.5px] -right-[5.5px]",
  bl: "-bottom-[5.5px] -left-[5.5px]",
  br: "-bottom-[5.5px] -right-[5.5px]",
};

/** Hoisted static 7×7 pixel-block diagonal `×` inside an 11×11 viewBox (single path). */
const PIXEL_CROSS_PATH = (
  <path
    d="M2 2h2v2H2zm5 0h2v2H7zM4 4h1v1H4zm2 0h1v1H6zM5 5h1v1H5zM4 6h1v1H4zm2 0h1v1H6zM2 7h2v2H2zm5 0h2v2H7z"
    fill="currentColor"
  />
);

/** Hoisted static 7×1 pixel `−` bar inside an 11×11 viewBox. */
const PIXEL_MINUS_RECT = <rect x="2" y="5" width="7" height="1" fill="currentColor" />;

export function PixelXMarker({
  corner,
  mode = "cross",
  className,
}: {
  corner?: CornerNode;
  mode?: "cross" | "minus";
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
      {mode === "minus" ? PIXEL_MINUS_RECT : PIXEL_CROSS_PATH}
    </svg>
  );

  if (corner) {
    return (
      <span
        aria-hidden="true"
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
  className,
  children,
}: {
  as?: "div" | "section" | "article" | "li";
  borders?: BlueprintBorders;
  nodes?: readonly CornerNode[];
  className?: string;
  children: ReactNode;
}) {
  return (
    <Tag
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

