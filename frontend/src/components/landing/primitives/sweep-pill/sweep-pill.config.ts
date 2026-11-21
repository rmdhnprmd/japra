import { cn } from "@/lib/utils";

export const OVAL_TILT_DEG = 20;

export const CIRCLE_SWEEP_COLORS = [
  "var(--cta-sweep-1)",
  "var(--cta-sweep-2)",
  "var(--cta-sweep-final)",
] as const;

export const PILL_SWEEP_COLORS = [
  "var(--cta-sweep-1)",
  "var(--cta-sweep-2)",
  "var(--cta-sweep-3)",
  "var(--cta-sweep-final)",
] as const;

export const SIZE_CLASSES = {
  md: {
    root: "h-10 min-h-10",
    circle: "size-10",
    pill: "h-10 px-5 text-[0.9375rem]",
    iconBox: "size-4",
    icon: "size-4",
  },
  base: {
    root: "h-11 min-h-11",
    circle: "size-11",
    pill: "h-11 px-5 text-[0.9375rem]",
    iconBox: "size-4",
    icon: "size-4",
  },
  lg: {
    root: "h-[52px] min-h-[52px]",
    circle: "size-[52px]",
    pill: "h-[52px] px-[1.625rem] text-base",
    iconBox: "size-[18px]",
    icon: "size-[18px]",
  },
} as const;

export type SweepPillSize = keyof typeof SIZE_CLASSES;

type CommonProps = {
  label: string;
  size?: SweepPillSize;
  className?: string;
};

type LinkCtaProps = CommonProps & {
  href: string;
  type?: never;
  disabled?: never;
  busy?: never;
  busyLabel?: never;
  onClick?: never;
};

type ButtonCtaProps = CommonProps & {
  href?: undefined;
  type?: "button" | "submit" | "reset";
  disabled?: boolean;
  busy?: boolean;
  busyLabel?: string;
  onClick?: () => void;
};

export type SweepPillCtaProps = LinkCtaProps | ButtonCtaProps;

export function getSurfaceInkAndShadow(isDisabled: boolean) {
  return cn(
    "bg-[var(--cta-bg)] text-[var(--cta-ink)] shadow-[inset_0_1px_0_rgba(255,255,255,0.22),var(--shadow-cta)] transition-[color,box-shadow,background-color] duration-200 delay-75",
    !isDisabled &&
      "group-hover:text-[var(--cta-sweep-ink)] group-hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.45),var(--cta-sweep-glow)] group-focus-visible:text-[var(--cta-sweep-ink)] group-focus-visible:shadow-[inset_0_1px_0_rgba(255,255,255,0.45),var(--cta-sweep-glow)] motion-reduce:group-hover:bg-[var(--cta-sweep-final)] motion-reduce:group-focus-visible:bg-[var(--cta-sweep-final)]",
  );
}

