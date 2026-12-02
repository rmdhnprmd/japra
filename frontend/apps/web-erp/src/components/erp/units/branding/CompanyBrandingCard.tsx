"use client";

import type { WorkspaceContextDto } from "@japra/api-contract";
import { Building2, Lock, Pencil } from "lucide-react";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useOverlayTarget } from "@/components/erp/shared/overlays/ErpOverlay";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { BrandLogoField } from "@/components/erp/units/BrandLogoField";
import { EditLegalNameModal } from "@/components/erp/units/branding/EditLegalNameModal";
import { useCompanyBrandingForm } from "@/components/erp/units/branding/useCompanyBrandingForm";

interface CompanyBrandingCardProps {
  tenant?: WorkspaceContextDto["tenant"] | null;
  onBeforeSubmit: () => void;
  onError: (data: unknown, fallback: string) => void;
  onSaved: (message: string) => Promise<void> | void;
}

export function CompanyBrandingCard({
  tenant,
  onBeforeSubmit,
  onError,
  onSaved,
}: CompanyBrandingCardProps) {
  const legalModal = useOverlayTarget<true>();
  const {
    isPending,
    displayName,
    setDisplayName,
    previewLogo,
    initials,
    localError,
    setLocalError,
    setDraftLogo,
    handleSubmit,
  } = useCompanyBrandingForm({ tenant, onBeforeSubmit, onError, onSaved });

  return (
    <>
      <form onSubmit={handleSubmit}>
        <ErpFormSectionCard
          icon={Building2}
          title="Company Profile & Main Logo"
          headerBorder={false}
          className="space-y-4"
          actions={
            tenant ? (
              <div className="flex flex-wrap items-center gap-2">
                <ErpStatusBadge tone="neutral" className="gap-1.5 text-[10.5px] font-normal text-muted">
                  <Lock className="size-3" aria-hidden />
                  <span>Legal: {tenant.legal_name}</span>
                </ErpStatusBadge>
                <ErpButton
                  size="sm"
                  variant="secondary"
                  onClick={() => legalModal.openWith(true)}
                  className="gap-1 rounded-full px-2.5 py-0.5 text-[10.5px]"
                >
                  <Pencil className="size-2.5 text-muted" aria-hidden />
                  <span>Edit Legal Name</span>
                </ErpButton>
              </div>
            ) : null
          }
        >

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
          <div className="space-y-3">
            <ErpFormField
              htmlFor="company-display-name"
              label="Company Display Name"
              size="compact"
              labelTone="muted"
            >
              <ErpInput
                id="company-display-name"
                type="text"
                required
                maxLength={120}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="PT Japra Nusantara"
              />
            </ErpFormField>

            <BrandLogoField
              inputId="company-logo-upload"
              previewLogo={previewLogo}
              alt={`${displayName || "Company"} logo`}
              fallbackText={initials}
              helperText="PNG, JPG, or WEBP (max 2 MB). Resized proportionally to fit 512x256 for documents & POS."
              disabled={isPending}
              onSelectLogo={(url) => {
                setLocalError(null);
                setDraftLogo(url);
              }}
              onRemoveLogo={() => setDraftLogo(null)}
              onError={setLocalError}
            />
          </div>

          <ErpButton
            type="submit"
            variant="cta"
            disabled={isPending || !tenant}
            className="min-h-9"
          >
            {isPending ? "Saving..." : "Save Changes"}
          </ErpButton>
        </div>

        {localError ? (
          <ErpCallout tone="danger" size="sm" role="alert">
            {localError}
          </ErpCallout>
        ) : null}
        </ErpFormSectionCard>
      </form>

      {legalModal.target && tenant ? (
        <EditLegalNameModal
          key={tenant.legal_name}
          currentLegalName={tenant.legal_name}
          entityType={tenant.entity_type}
          open={legalModal.open}
          onClose={legalModal.close}
          onExited={legalModal.clear}
          onBeforeSubmit={onBeforeSubmit}
          onSaved={onSaved}
        />
      ) : null}
    </>
  );
}
