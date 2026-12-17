"use client";

import type { WorkspaceContextDto } from "@japra/api-contract";
import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { apiRequest } from "@/lib/apiClient";

interface PricingCheckoutButtonProps {
  tierId: string;
  fallbackHref: string;
  billingCycle: "MONTHLY" | "ANNUAL";
  label: string;
  className?: string;
  dataCursorMode?: "morph" | "link" | "ignore" | "native";
  dataPricingCta?: "featured" | "standard";
}

/**
 * Routes authenticated Tenant Admins directly to `/workspace/billing` Xendit checkout,
 * while routing new visitors to `/signup?plan=...&cycle=...` (L2-PUB-02).
 */
export function PricingCheckoutButton({
  tierId,
  fallbackHref,
  billingCycle,
  label,
  className,
  dataCursorMode,
  dataPricingCta,
}: PricingCheckoutButtonProps) {
  const router = useRouter();
  const [checking, setChecking] = useState(false);
  const normalizedPlan = tierId.toLowerCase();
  const isPaidSelfServe = normalizedPlan === "basic" || normalizedPlan === "business";

  async function handleClick(e: React.MouseEvent<HTMLAnchorElement>) {
    if (!isPaidSelfServe) {
      return;
    }

    e.preventDefault();
    if (checking) return;
    setChecking(true);

    try {
      const me = await apiRequest<WorkspaceContextDto>("/api/auth/me", { method: "GET" });
      if (me.ok && me.data?.user?.is_tenant_admin) {
        router.push(
          `/workspace/billing?plan=${encodeURIComponent(normalizedPlan)}&cycle=${encodeURIComponent(
            billingCycle.toLowerCase(),
          )}&intent=checkout`,
        );
        return;
      }
    } catch {
      // Unauthenticated visitors proceed to trial signup with selected plan intent
    } finally {
      setChecking(false);
    }

    router.push(
      `/signup?plan=${encodeURIComponent(normalizedPlan)}&cycle=${encodeURIComponent(
        billingCycle.toLowerCase(),
      )}`,
    );
  }

  return (
    <a
      href={
        isPaidSelfServe
          ? `/signup?plan=${encodeURIComponent(normalizedPlan)}&cycle=${encodeURIComponent(
              billingCycle.toLowerCase(),
            )}`
          : fallbackHref
      }
      onClick={(e) => void handleClick(e)}
      data-cursor-mode={dataCursorMode}
      data-pricing-cta={dataPricingCta}
      className={className}
    >
      <span>{checking ? "Opening checkout..." : label}</span>
      <ArrowRight className="btn-arrow size-4 shrink-0" aria-hidden />
    </a>
  );
}
