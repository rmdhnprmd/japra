import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Wraps the SVG spinner in an HTML span so CSS rotation runs on a
 * hardware-accelerated layer rather than directly on the SVG element.
 */
export function Spinner({ className = "size-4" }: { className?: string }) {
  return (
    <span className="inline-flex animate-spin" aria-hidden>
      <Loader2 className={cn(className)} />
    </span>
  );
}

