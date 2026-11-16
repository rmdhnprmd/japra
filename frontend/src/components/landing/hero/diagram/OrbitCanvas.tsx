"use client";

import { memo, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { HERO_VISUAL } from "../../content/heroVisualContent";
import type { HeroRoleId } from "../../content/types";
import { LogoMark } from "../../primitives/primitives";
import {
  ROLE_LINE_COLOR,
  type OrbitCoord,
  type OrbitGeometry,
} from "./orbitGeometry";
import { OrbitRoleNode } from "./OrbitRoleNode";

const { roles } = HERO_VISUAL;

const CENTER_HUB = (
  <div
    aria-hidden
    className="pointer-events-none absolute top-1/2 left-1/2 z-10 -translate-x-1/2 -translate-y-1/2 rounded-md border border-dotted border-line-strong bg-[#16181b] p-1.5 shadow-sm"
  >
    <LogoMark className="size-9 sm:size-10" />
  </div>
);

export const DESKTOP_CORE_BRIDGE = (
  <div
    aria-hidden
    className="pointer-events-none absolute top-1/2 -right-20 left-1/2 z-0 h-24 -translate-y-1/2"
  >
    <svg
      viewBox="0 0 100 96"
      preserveAspectRatio="none"
      className="size-full overflow-visible"
      fill="none"
    >
      <path
        d="M 0 44 C 33 44, 67 38, 100 38"
        stroke="var(--accent)"
        strokeOpacity="0.85"
        strokeWidth="1.75"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      <path
        d="M 0 52 C 33 52, 67 58, 100 58"
        stroke="var(--border-strong)"
        strokeWidth="1.5"
        strokeDasharray="4 4"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
    <span className="hero-motion-anim hub-bridge-dot-solid pointer-events-none absolute inset-x-0 top-1/2 -mt-[3px] h-1.5">
      <span className="absolute top-0 left-0 -ml-[3px] block size-1.5 rounded-full bg-accent" />
    </span>
    <span className="hero-motion-anim hub-bridge-dot-dashed pointer-events-none absolute inset-x-0 top-1/2 -mt-[3px] h-1.5">
      <span className="absolute top-0 left-0 -ml-[3px] block size-1.5 rounded-full bg-positive" />
    </span>
  </div>
);

type OrbitCanvasProps = {
  geometry: OrbitGeometry;
  coords: Record<HeroRoleId, OrbitCoord>;
  activeRoleSet: Set<HeroRoleId>;
  primaryRole: HeroRoleId;
  onSelectRole: (roleId: HeroRoleId) => void;
  className: string;
  children?: ReactNode;
};

export const OrbitCanvas = memo(function OrbitCanvas({
  geometry,
  coords,
  activeRoleSet,
  primaryRole,
  onSelectRole,
  className,
  children,
}: OrbitCanvasProps) {
  return (
    <div className={cn("relative", className)}>
      {children}

      {/* Static radial orbit spokes (never mutated per-frame) */}
      <svg
        viewBox={`0 0 ${geometry.width} ${geometry.height}`}
        aria-hidden
        className="pointer-events-none absolute inset-0 z-0 size-full"
        fill="none"
      >
        <ellipse
          cx={geometry.cx}
          cy={geometry.cy}
          rx={geometry.rx}
          ry={geometry.ry}
          stroke="var(--border)"
          strokeDasharray="2 5"
          strokeWidth="1"
        />
        {roles.map((role) => {
          const pt = coords[role.id];
          const isActive = activeRoleSet.has(role.id);
          return (
            <line
              key={role.id}
              x1={geometry.cx}
              y1={geometry.cy}
              x2={pt.x}
              y2={pt.y}
              stroke={
                isActive ? ROLE_LINE_COLOR[role.id] : "var(--border-strong)"
              }
              strokeWidth={isActive ? 1.75 : 1}
              strokeDasharray={isActive ? undefined : "3 4"}
              style={{ opacity: isActive ? 0.9 : 0.45 }}
              className="transition-opacity duration-300"
            />
          );
        })}
      </svg>

      {/* Compositor-only inward spoke dots rendered strictly for active roles */}
      {roles.map((role, idx) => {
        if (!activeRoleSet.has(role.id)) return null;
        const pt = coords[role.id];
        const isPrimary = primaryRole === role.id;

        return (
          <div
            key={`dot-${role.id}`}
            aria-hidden
            style={{
              width: pt.widthPct,
              transform: `rotate(${pt.angleDeg}deg)`,
            }}
            className="orbit-spoke-track"
          >
            <span
              style={{ animationDelay: `${-((idx * 0.31) % 1.6).toFixed(2)}s` }}
              className="hero-motion-anim orbit-spoke-dot pointer-events-none block"
            >
              <span
                style={{ backgroundColor: ROLE_LINE_COLOR[role.id] }}
                className={cn(
                  "absolute top-0 left-0 -ml-[3px] block rounded-full",
                  isPrimary ? "size-[6.5px]" : "size-[5.5px]",
                )}
              />
            </span>
          </div>
        );
      })}

      {CENTER_HUB}

      {/* 10 Interactive Role Nodes */}
      {roles.map((role) => (
        <OrbitRoleNode
          key={role.id}
          role={role}
          coord={coords[role.id]}
          isActive={activeRoleSet.has(role.id)}
          isPrimary={primaryRole === role.id}
          onSelect={onSelectRole}
        />
      ))}
    </div>
  );
});
