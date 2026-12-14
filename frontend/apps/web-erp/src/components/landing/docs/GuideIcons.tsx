import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

export function ArrowRightIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="square"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M2.5 8h10.5M9 4l4 4-4 4" />
    </svg>
  );
}

export function ArrowLeftIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="square"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M13.5 8H3M7 4L3 8l4 4" />
    </svg>
  );
}

export function SearchIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      aria-hidden="true"
      className={className}
      {...props}
    >
      <circle cx="7" cy="7" r="4.5" />
      <path d="M10.5 10.5L14 14" strokeLinecap="square" />
    </svg>
  );
}

export function CloseIcon({ className = "h-4 w-4", ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="square"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
    </svg>
  );
}

export function ChevronDownIcon({
  className = "h-4 w-4",
  ...props
}: IconProps) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="square"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <path d="M4 6l4 4 4-4" />
    </svg>
  );
}

export function CalloutBadgeIcon({
  variant,
  className = "h-3.5 w-3.5",
}: {
  variant: "tip" | "important" | "warning" | "note" | "quote";
  className?: string;
}) {
  if (variant === "tip") {
    return (
      <svg
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        aria-hidden="true"
        className={className}
      >
        <path d="M8 2v2M8 12v2M3.5 8H2M14 8h-1.5M4.8 4.8L3.7 3.7M12.3 12.3l-1.1-1.1" />
        <circle cx="8" cy="8" r="2.75" />
      </svg>
    );
  }
  if (variant === "warning" || variant === "important") {
    return (
      <svg
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        aria-hidden="true"
        className={className}
      >
        <path d="M8 2L14.5 13.5H1.5L8 2z" />
        <path d="M8 6.5v3.2M8 11.7v.3" strokeLinecap="square" />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      aria-hidden="true"
      className={className}
    >
      <rect x="2.5" y="2.5" width="11" height="11" />
      <path d="M8 7.2v4M8 4.8v.4" strokeLinecap="square" />
    </svg>
  );
}
