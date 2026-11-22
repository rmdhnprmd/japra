import { PixelXMarker } from "./BlueprintGrid";

const SEAM_EDGES = [
  {
    edge: "top",
    className:
      "absolute top-0 left-0 h-px w-full border-t border-dotted border-[var(--nc-border)]",
  },
  {
    edge: "bottom",
    className:
      "absolute top-0 left-0 h-px w-full border-t border-dotted border-[var(--nc-border)]",
  },
  // 200% height anchored at -100% so Phase 1 top clearance above chromeEl connects cleanly
  {
    edge: "left",
    className:
      "absolute -top-full left-0 h-[200%] w-px border-l border-dotted border-[var(--nc-border)]",
  },
  {
    edge: "right",
    className:
      "absolute -top-full left-0 h-[200%] w-px border-l border-dotted border-[var(--nc-border)]",
  },
] as const;

const SEAM_BLADES = [
  { edge: "top", className: "inset-x-0 bottom-full h-full" },
  { edge: "bottom", className: "inset-x-0 top-0 h-full" },
  { edge: "left", className: "inset-y-0 right-full w-full" },
  { edge: "right", className: "inset-y-0 left-0 w-full" },
] as const;

const SEAM_NODES = ["tl", "tr", "bl", "br"] as const;

/**
 * GPU-composited blueprint shutter & border overlay for `#modules` -> `#architecture`:
 * - Four opaque `var(--nc-bg)` shutter blades driven purely via `translate3d(...)` replace
 *   heavy `clip-path: inset(...)` passes on multi-viewport `#modules` / `#architecture` layers.
 * - Four 1px dotted lines and four 11x11 corner PixelXMarker nodes render crisp above the shutters.
 */
export function BlueprintSeamChrome() {
  return (
    <div
      aria-hidden="true"
      data-seam-chrome=""
      style={{ visibility: "hidden" }}
      className="pointer-events-none absolute inset-x-0 top-0 z-30 h-[100svh] overflow-visible"
    >
      {SEAM_BLADES.map(({ edge, className }) => (
        <div
          key={edge}
          data-seam-blade={edge}
          className={`absolute bg-[var(--nc-bg)] ${className}`}
        />
      ))}

      <div data-seam-lines="" className="absolute inset-0 opacity-0">
        {SEAM_EDGES.map(({ edge, className }) => (
          <div key={edge} data-seam-edge={edge} className={className} />
        ))}

        {SEAM_NODES.map((node) => (
          <span
            key={node}
            data-seam-node={node}
            className="absolute top-0 left-0 grid size-[11px] place-items-center bg-[var(--nc-bg)] text-[var(--nc-fg)]"
          >
            <PixelXMarker />
          </span>
        ))}
      </div>
    </div>
  );
}
