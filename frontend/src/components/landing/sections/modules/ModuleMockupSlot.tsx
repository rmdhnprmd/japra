import Image from "next/image";
import type { ModuleItem } from "../../content/types";

/** Renders a supplied product mockup image or a 16:10 Swiss blueprint placeholder. */
export function ModuleMockupSlot({ item }: { item: ModuleItem }) {
  if (item.imageSrc) {
    return (
      <Image
        src={item.imageSrc}
        alt={item.imageAlt}
        fill
        sizes="(min-width: 1024px) 33vw, (min-width: 768px) 42vw, 100vw"
        className="object-cover object-top"
      />
    );
  }

  return (
    <div
      aria-label={item.imageAlt}
      className="relative flex h-full w-full flex-col justify-between bg-[#121314] p-3.5 text-[#f8fcfd] sm:p-4"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(248, 252, 253, 0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(248, 252, 253, 0.14) 1px, transparent 1px)",
          backgroundSize: "24px 24px",
        }}
      />

      <div className="relative flex items-center justify-between border-b border-dotted border-white/20 pb-2">
        <div className="flex items-center gap-2">
          <span className="inline-block size-1.5 bg-[#d591fe]" />
          <span className="font-mono text-[0.625rem] tracking-[0.12em] text-[#afb8c2] uppercase">
            {item.slotLabel}
          </span>
        </div>
        <span className="font-mono bg-white/10 px-1.5 py-0.5 text-[0.5625rem] tracking-[0.1em] text-[#d591fe] uppercase">
          {item.code}
        </span>
      </div>

      <div className="relative my-auto flex flex-col items-center justify-center border border-dashed border-white/20 px-4 py-5 text-center sm:py-6">
        <div aria-hidden="true" className="mb-2.5 flex items-center gap-1.5">
          <span className="h-1 w-8 bg-[#d591fe]" />
          <span className="h-1 w-4 bg-white/25" />
          <span className="h-1 w-3 bg-white/15" />
        </div>
        <p className="font-mono text-[0.6875rem] tracking-[0.1em] text-[#f8fcfd] uppercase">
          UI Mockup Placeholder
        </p>
        <p className="font-mono mt-1 text-[0.625rem] tracking-[0.06em] text-[#afb8c2]">
          Add <code className="text-[#d591fe]">imageSrc</code> in modulesContent.ts
        </p>
      </div>

      <div className="relative flex items-center justify-between border-t border-dotted border-white/20 pt-2 font-mono text-[0.5625rem] tracking-[0.12em] text-[#afb8c2] uppercase">
        <span>RATIO 16:10</span>
        <span className="text-[#d591fe]">{item.tint} LAYER</span>
      </div>
    </div>
  );
}

