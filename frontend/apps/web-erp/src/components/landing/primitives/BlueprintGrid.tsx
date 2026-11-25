import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type CornerNode = "tl" | "tr" | "bl" | "br";

export type MarkerMode =
  | "cross"
  | "square"
  | "minus"
  | "corner-tl"
  | "corner-tr"
  | "corner-bl"
  | "corner-br"
  | "tee-down"
  | "tee-up"
  | "tee-right"
  | "tee-left";

export type BlueprintNodeSpec =
  | CornerNode
  | {
      corner: CornerNode;
      mode?: MarkerMode;
      className?: string;
    };

const CORNER_POSITION: Record<CornerNode, string> = {
  tl: "-top-[6px] -left-[6px]",
  tr: "-top-[6px] -right-[6px]",
  bl: "-bottom-[6px] -left-[6px]",
  br: "-bottom-[6px] -right-[6px]",
};

const CORNER_DEFAULT_MODE: Record<CornerNode, MarkerMode> = {
  tl: "corner-tl",
  tr: "corner-tr",
  bl: "corner-bl",
  br: "corner-br",
};

/** Hoisted crisp 1px SVG glyphs inside an 11×11 viewBox (single non-overlapping paths). */
const MARKER_GLYPHS: Record<MarkerMode, ReactNode> = {
  cross: <path d="M5 0h1v5h5v1H6v5H5V6H0V5h5z" fill="currentColor" />,
  square: <rect x="2" y="2" width="7" height="7" fill="currentColor" />,
  minus: <rect x="2" y="5" width="7" height="1" fill="currentColor" />,
  "corner-tl": <path d="M5 5h6v1H6v5H5z" fill="currentColor" />,
  "corner-tr": <path d="M0 5h6v6H5V6H0z" fill="currentColor" />,
  "corner-bl": <path d="M5 0h1v5h5v1H5z" fill="currentColor" />,
  "corner-br": <path d="M5 0h1v6H0V5h5z" fill="currentColor" />,
  "tee-down": <path d="M0 5h11v1H6v5H5V6H0z" fill="currentColor" />,
  "tee-up": <path d="M5 0h1v5h5v1H0V5h5z" fill="currentColor" />,
  "tee-right": <path d="M5 0h1v5h5v1H6v5H5z" fill="currentColor" />,
  "tee-left": <path d="M5 0h1v11H5V6H0V5h5z" fill="currentColor" />,
};

export function PixelXMarker({
  corner,
  mode,
  className,
}: {
  corner?: CornerNode;
  mode?: MarkerMode;
  className?: string;
}) {
  const resolvedMode: MarkerMode = mode ?? (corner ? CORNER_DEFAULT_MODE[corner] : "cross");
  const glyph = MARKER_GLYPHS[resolvedMode];

  const svg = (
    <svg
      viewBox="0 0 11 11"
      width="11"
      height="11"
      aria-hidden="true"
      shapeRendering="crispEdges"
      className={cn("block shrink-0", !corner && className)}
    >
      {glyph}
    </svg>
  );

  if (corner) {
    return (
      <span
        aria-hidden="true"
        data-hero-marker="true"
        data-bp-corner={corner}
        className={cn(
          "pointer-events-none absolute z-10 grid size-[11px] place-items-center text-[var(--nc-crosshair,var(--nc-fg))]",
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

export function BlueprintMarkers({
  nodes,
}: {
  nodes?: readonly BlueprintNodeSpec[];
}) {
  if (!nodes?.length) return null;

  return (
    <>
      {nodes.map((node, index) => {
        if (typeof node === "string") {
          return <PixelXMarker key={node} corner={node} />;
        }
        return (
          <PixelXMarker
            key={`${node.corner}-${node.mode ?? "default"}-${index}`}
            corner={node.corner}
            mode={node.mode}
            className={node.className}
          />
        );
      })}
    </>
  );
}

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
  nodes?: readonly BlueprintNodeSpec[];
  dataWipe?: string;
  dataHeroCell?: "headline" | "subhead" | "cta";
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
      <BlueprintMarkers nodes={nodes} />
      {children}
    </Tag>
  );
}

