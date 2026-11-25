"use client";

import { ChangePasswordCard } from "@/components/erp/security/ChangePasswordCard";
import { MfaTotpCard } from "@/components/erp/security/MfaTotpCard";
import { OnlinePinCard } from "@/components/erp/security/OnlinePinCard";
import { PosPinRotationCard } from "@/components/erp/security/PosPinRotationCard";
import { ErpFeedbackAlerts } from "@/components/erp/shared/ErpFeedbackAlerts";
import { ErpPageHeader } from "@/components/erp/shared/ErpPageHeader";
import { useErpFeedback } from "@/components/erp/shared/useErpFeedback";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";

export default function ProfileSecurityPage() {
  const { context, refreshContext } = useWorkspaceContext();
  const feedback = useErpFeedback();

  if (!context) return null;
  const { user, tenant } = context;

  async function handleSuccess(message: string) {
    feedback.setNotice(message);
    await refreshContext();
  }

  return (
    <div className="space-y-6">
      <ErpPageHeader
        eyebrow="Profile > Security"
        title="Keamanan Kredensial & 2FA"
        description="Tersedia untuk seluruh pengguna web ERP (terpisah dari menu System eksklusif Tenant Admin — PRD 02 §5.2)."
      />

      <ErpFeedbackAlerts
        blockPayload={feedback.blockPayload}
        onDismissBlock={() => feedback.setBlockPayload(null)}
        errorMessage={feedback.errorMessage}
        notice={feedback.notice}
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <ChangePasswordCard
          isTenantAdmin={user.is_tenant_admin}
          onBeforeSubmit={feedback.clearFeedback}
          onError={feedback.handleApiError}
          onSuccess={handleSuccess}
        />

        <MfaTotpCard
          isMfaEnabled={user.is_mfa_enabled}
          onBeforeSubmit={feedback.clearFeedback}
          onError={feedback.handleApiError}
          onSuccess={handleSuccess}
        />

        <PosPinRotationCard
          onBeforeSubmit={feedback.clearFeedback}
          onError={feedback.handleApiError}
          onSuccess={handleSuccess}
        />

        {user.is_tenant_admin ? (
          <OnlinePinCard
            isPinCoolingActive={Boolean(tenant?.is_pin_cooling_active)}
            pinCoolingEndsAt={tenant?.pin_cooling_ends_at}
            onBeforeSubmit={feedback.clearFeedback}
            onError={feedback.handleApiError}
            onSuccess={handleSuccess}
          />
        ) : null}
      </div>
    </div>
  );
}
