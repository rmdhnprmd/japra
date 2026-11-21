"use client";

import { useMemo } from "react";
import { cn } from "@/lib/utils";
import { splitTextToWordChars } from "../motion/splitTextChars";
import { useWordReveal } from "./useWordReveal";

export function MaskedWordHeading({
  id,
  text,
  as = "h2",
  className,
  staggerMs = 45,
}: {
  id?: string;
  text: string;
  as?: "h1" | "h2" | "h3";
  className?: string;
  staggerMs?: number;
}) {
  const words = useMemo(() => splitTextToWordChars(text), [text]);
  const headingRef = useWordReveal(words.length, staggerMs);

  const Tag = as;

  return (
    <Tag
      id={id}
      ref={headingRef}
      aria-label={text}
      className={cn(className)}
    >
      {words.map((token, idx) => (
        <span key={token.id}>
          <span
            aria-hidden="true"
            className="inline-block overflow-hidden py-[0.08em] -my-[0.08em] align-top"
          >
            <span
              className="word-reveal-inner inline-block"
              style={
                {
                  "--word-delay": `${idx * staggerMs}ms`,
                } as React.CSSProperties
              }
            >
              {token.word}
            </span>
          </span>
          {idx < words.length - 1 ? " " : null}
        </span>
      ))}
    </Tag>
  );
}
