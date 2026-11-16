import {
  Briefcase,
  Calculator,
  Crown,
  Package,
  Shield,
  ShoppingCart,
  Store,
  TrendingUp,
  UserCheck,
  Users,
} from "lucide-react";
import { HERO_VISUAL } from "../../content/heroVisualContent";
import type { HeroRoleId } from "../../content/types";

const { roles, workflows } = HERO_VISUAL;

export type OrbitGeometry = {
  width: number;
  height: number;
  cx: number;
  cy: number;
  rx: number;
  ry: number;
};

export type OrbitCoord = {
  x: number;
  y: number;
  leftPct: string;
  topPct: string;
  angleDeg: number;
  widthPct: string;
  labelPos: "top" | "bottom";
};

export const DESKTOP_ORBIT: OrbitGeometry = {
  width: 460,
  height: 364,
  cx: 230,
  cy: 182,
  rx: 176,
  ry: 126,
};

export const MOBILE_ORBIT: OrbitGeometry = {
  width: 340,
  height: 430,
  cx: 170,
  cy: 215,
  rx: 122,
  ry: 166,
};

export const CYCLE_INTERVAL_MS = 4200;
export const INTERACTION_HOLD_TICKS = 2;

export function createOrbitCoords(
  geometry: OrbitGeometry,
  anglesDeg: Record<HeroRoleId, number>,
): Record<HeroRoleId, OrbitCoord> {
  const entries = (Object.keys(anglesDeg) as HeroRoleId[]).map((roleId) => {
    const rad = (anglesDeg[roleId] * Math.PI) / 180;
    const dx = geometry.rx * Math.cos(rad);
    const dy = geometry.ry * Math.sin(rad);
    const x = Number((geometry.cx + dx).toFixed(2));
    const y = Number((geometry.cy + dy).toFixed(2));
    const spokeDeg = Number(((Math.atan2(dy, dx) * 180) / Math.PI).toFixed(2));
    const spokeDist = Math.hypot(dx, dy);

    return [
      roleId,
      {
        x,
        y,
        leftPct: `${((x / geometry.width) * 100).toFixed(2)}%`,
        topPct: `${((y / geometry.height) * 100).toFixed(2)}%`,
        angleDeg: spokeDeg,
        widthPct: `${((spokeDist / geometry.width) * 100).toFixed(2)}%`,
        labelPos: y < geometry.cy ? "top" : "bottom",
      } satisfies OrbitCoord,
    ] as const;
  });

  return Object.fromEntries(entries) as Record<HeroRoleId, OrbitCoord>;
}

/** Desktop landscape ring: symmetric left/right on the ellipse, opening the 3-o'clock bridge corridor. */
export const DESKTOP_ROLE_COORDS = createOrbitCoords(DESKTOP_ORBIT, {
  tenant_admin: -90,
  branch_manager: -55,
  accountant: -20,
  hr: 20,
  super_admin: 55,
  pos_cashier: 90,
  project: 125,
  warehouse: 160,
  purchasing: -160,
  sales: -125,
});

/** Mobile/tablet vertical portrait ring: 10 roles evenly spaced at 36° intervals along the ellipse. */
export const MOBILE_ROLE_COORDS = createOrbitCoords(MOBILE_ORBIT, {
  tenant_admin: -90,
  branch_manager: -54,
  accountant: -18,
  hr: 18,
  super_admin: 54,
  pos_cashier: 90,
  project: 126,
  warehouse: 162,
  purchasing: -162,
  sales: -126,
});

export const ROLE_ICON_MAP = {
  tenant_admin: Crown,
  branch_manager: UserCheck,
  accountant: Calculator,
  hr: Users,
  pos_cashier: Store,
  warehouse: Package,
  purchasing: ShoppingCart,
  sales: TrendingUp,
  project: Briefcase,
  super_admin: Shield,
} as const;

export const ROLE_TINT_RING: Record<"lavender" | "mint" | "peach" | "sky", string> = {
  lavender: "bg-tint-lavender text-[var(--tint-ink-lavender)] border-[var(--tint-ink-lavender)]/30",
  mint: "bg-tint-mint text-[var(--tint-ink-mint)] border-[var(--tint-ink-mint)]/30",
  peach: "bg-tint-peach text-[var(--tint-ink-peach)] border-[var(--tint-ink-peach)]/30",
  sky: "bg-tint-sky text-[var(--tint-ink-sky)] border-[var(--tint-ink-sky)]/30",
};

export const ROLE_LINE_COLOR: Record<HeroRoleId, string> = {
  tenant_admin: "var(--role-tenant-admin)",
  branch_manager: "var(--role-branch-manager)",
  accountant: "var(--role-accountant)",
  hr: "var(--role-hr)",
  super_admin: "var(--role-super-admin)",
  project: "var(--role-project)",
  warehouse: "var(--role-warehouse)",
  purchasing: "var(--role-purchasing)",
  sales: "var(--role-sales)",
  pos_cashier: "var(--role-pos-cashier)",
};

/** O(1) lookup tables hoisted at module scope. */
export const EMPTY_ROLE_SET = new Set<HeroRoleId>();

const WORKFLOW_INDEX_BY_ID = new Map<string, number>(workflows.map((w, i) => [w.id, i]));

export const DEFAULT_FLOW_INDEX_BY_ROLE = new Map<HeroRoleId, number>(
  roles.flatMap((r) => {
    const idx = r.defaultFlowId ? WORKFLOW_INDEX_BY_ID.get(r.defaultFlowId) : undefined;
    return idx !== undefined ? [[r.id, idx]] : [];
  }),
);

export const WORKFLOW_ROLE_SETS = new Map<string, Set<HeroRoleId>>(
  workflows.map((w) => [w.id, new Set(w.activeRoles)]),
);

export const WORKFLOWS_FOR_ROLE = new Map<HeroRoleId, number[]>(
  roles.map((r) => [
    r.id,
    workflows
      .map((w, idx) => (WORKFLOW_ROLE_SETS.get(w.id)?.has(r.id) ? idx : -1))
      .filter((idx) => idx !== -1),
  ]),
);

