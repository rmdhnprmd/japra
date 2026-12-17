import type { WorkspaceContextDto } from "@japra/api-contract";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AccountIdentityCard } from "@/components/erp/security/AccountIdentityCard";

type TenantContext = NonNullable<WorkspaceContextDto["tenant"]>;

const BASE_USER: WorkspaceContextDto["user"] = {
  id: "user-1",
  tenant_id: "tenant-1",
  branch_id: null,
  full_name: "QA Tenant Admin",
  email: "qa.ta@japra.test",
  phone_number: null,
  staff_id: null,
  username: null,
  is_mfa_enabled: true,
  is_tenant_admin: true,
  has_export_permission: true,
  has_online_pin: true,
  has_pos_pin: false,
  force_change_credentials: false,
  acting_as_bm_branch_id: null,
  context_version: 1,
  roles: ["TENANT_ADMIN"],
  permissions: [],
  task_markers: [],
  branch: null,
};

function makeTenant(overrides: Partial<TenantContext> = {}): TenantContext {
  return {
    id: "tenant-1",
    legal_name: "PT Japra Nusantara Sejahtera",
    display_name: "Japra Nusantara",
    slug: "japra-nusantara",
    entity_type: "PT",
    sod_profile: "STRICT",
    status: "ACTIVE",
    subscription_tier: "BUSINESS",
    default_timezone: "Asia/Jakarta",
    onboarding_step: 7,
    total_onboarding_steps: 7,
    onboarding_completed_at: "2026-01-01T00:00:00Z",
    trial_ends_at: null,
    trial_days_left: null,
    auditor_email: null,
    auditor_email_status: "UNSET",
    pin_cooling_ends_at: null,
    is_pin_cooling_active: false,
    has_sample_data: false,
    quotas: null,
    ...overrides,
  };
}

describe("AccountIdentityCard", () => {
  it("renders Business plan with Active status badge", () => {
    render(
      <AccountIdentityCard
        user={BASE_USER}
        tenant={makeTenant({ subscription_tier: "BUSINESS", status: "ACTIVE" })}
      />,
    );

    expect(screen.getByText("Subscription Plan")).toBeInTheDocument();
    expect(screen.getByText("Business")).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
  });

  it("renders Enterprise plan with Active status badge", () => {
    render(
      <AccountIdentityCard
        user={BASE_USER}
        tenant={makeTenant({ subscription_tier: "ENTERPRISE", status: "ACTIVE" })}
      />,
    );

    expect(screen.getByText("Enterprise")).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
  });

  it("renders Basic plan with Active status badge", () => {
    render(
      <AccountIdentityCard
        user={BASE_USER}
        tenant={makeTenant({ subscription_tier: "BASIC", status: "ACTIVE" })}
      />,
    );

    expect(screen.getByText("Basic")).toBeInTheDocument();
    expect(screen.getByText("Active")).toBeInTheDocument();
  });

  it("renders Trial plan with remaining days badge when trial_days_left is present", () => {
    render(
      <AccountIdentityCard
        user={BASE_USER}
        tenant={makeTenant({
          subscription_tier: "TRIAL",
          status: "TRIAL",
          trial_days_left: 14,
        })}
      />,
    );

    expect(screen.getByText("Trial")).toBeInTheDocument();
    expect(screen.getByText("14d left")).toBeInTheDocument();
  });

  it("renders Trial once without duplicate status badge when trial_days_left is null", () => {
    render(
      <AccountIdentityCard
        user={BASE_USER}
        tenant={makeTenant({
          subscription_tier: "TRIAL",
          status: "TRIAL",
          trial_days_left: null,
        })}
      />,
    );

    expect(screen.getAllByText("Trial")).toHaveLength(1);
  });

  it("renders '-' for Subscription Plan when tenant is null", () => {
    render(<AccountIdentityCard user={BASE_USER} tenant={null} />);

    const planTerm = screen.getByText("Subscription Plan");
    const planValue = planTerm.nextElementSibling;
    expect(planValue).toHaveTextContent("-");
  });
});
