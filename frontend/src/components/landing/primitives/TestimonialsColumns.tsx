import { cn } from "@/lib/utils";
import type { Testimonial } from "../content/types";
import { PixelXMarker } from "./BlueprintGrid";
import { tintClass } from "./primitives";

const COLUMN_CONFIG = [
  { duration: 24, offset: 0, direction: "up", visibilityClass: "block" },
  { duration: 30, offset: 0.34, direction: "down", visibilityClass: "hidden md:block" },
  { duration: 27, offset: 0.67, direction: "up", visibilityClass: "hidden lg:block" },
] as const;

function getInitials(name: string) {
  return name
    .split(" ")
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

function TestimonialCard({ item }: { item: Testimonial }) {
  return (
    <article className="relative border border-dotted border-line bg-[#16181b]/90 p-6 transition-[border-color,background-color] duration-200 hover:border-accent/55 hover:bg-[#191c20] sm:p-7">
      <PixelXMarker corner="tl" />
      <PixelXMarker corner="tr" />
      <PixelXMarker corner="bl" />
      <PixelXMarker corner="br" />
      <blockquote className="font-mono text-[0.84375rem] leading-[1.68] text-ink/90">
        &ldquo;{item.quote}&rdquo;
      </blockquote>
      <footer className="mt-5 flex items-center gap-3 border-t border-dotted border-line pt-4">
        <span
          aria-hidden
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-sm border border-dotted border-line-strong font-mono text-xs font-semibold uppercase tracking-tight",
            tintClass[item.tint],
          )}
        >
          {getInitials(item.name)}
        </span>
        <div className="min-w-0">
          <p className="truncate font-display text-sm font-medium uppercase tracking-[0.02em] text-ink">
            {item.name}
          </p>
          <p className="truncate font-mono text-[0.75rem] uppercase tracking-[0.03em] text-muted">
            {item.role} {"//"} {item.company}
          </p>
        </div>
      </footer>
    </article>
  );
}

function TestimonialGroup({
  items,
  clone = false,
}: {
  items: Testimonial[];
  clone?: boolean;
}) {
  return (
    <div
      className="flex flex-col gap-4 pb-4"
      aria-hidden={clone || undefined}
      data-testimonial-clone={clone || undefined}
    >
      {items.map((item) => (
        <TestimonialCard key={`${item.name}-${clone ? "clone" : "main"}`} item={item} />
      ))}
    </div>
  );
}

/**
 * Infinite vertical testimonial columns inspired by @efferd/testimonials-6,
 * rendered as a Server Component and animated purely on the CSS compositor
 * thread with hover/focus pause and `prefers-reduced-motion` fallback.
 */
export function TestimonialsColumns({ testimonials }: { testimonials: Testimonial[] }) {
  const columns: Testimonial[][] = [[], [], []];
  testimonials.forEach((item, index) => {
    columns[index % 3].push(item);
  });

  return (
    <div
      data-reveal
      data-pause-offscreen
      className="testimonial-viewport bp-border-b bp-border-l bp-border-r relative grid max-h-[640px] grid-cols-1 gap-4 overflow-hidden px-4 py-6 sm:px-6 md:grid-cols-2 lg:grid-cols-3"
    >
      <PixelXMarker corner="bl" />
      <PixelXMarker corner="br" />
      {columns.map((items, index) => {
        const config = COLUMN_CONFIG[index] ?? COLUMN_CONFIG[0];
        return (
          <div
            key={index}
            data-testimonial-col
            className={cn("min-w-0", config.visibilityClass)}
          >
            <div
              data-testimonial-track
              data-direction={config.direction}
              style={{
                animationDuration: `${config.duration}s`,
                animationDelay: `${-(config.duration * config.offset).toFixed(2)}s`,
              }}
              className="testimonial-track flex flex-col"
            >
              <TestimonialGroup items={items} />
              <TestimonialGroup items={items} clone />
            </div>
          </div>
        );
      })}
      {/* Static edge fade overlays replace CSS mask-image to avoid per-frame alpha-mask compositing */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[14%] bg-gradient-to-b from-[#121314] to-transparent motion-reduce:hidden"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-[14%] bg-gradient-to-t from-[#121314] to-transparent motion-reduce:hidden"
      />
    </div>
  );
}

