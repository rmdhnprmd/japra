"use client";

import { TurnstileWidget } from "@/components/shared/TurnstileWidget";
import { AuthLinkButton } from "../primitives/AuthButton";
import { AuthFormFooterNote, AuthFormHeader } from "../primitives/AuthFormHeader";
import { AuthTextField } from "../primitives/AuthTextField";
import { FormValidationError } from "../primitives/FormValidationError";
import { PasswordField } from "../primitives/PasswordField";
import { SubmitButton } from "../primitives/SubmitButton";
import { PasswordStrengthLabel, PasswordStrengthMeter } from "./PasswordStrengthMeter";
import { SignupErrorBanner } from "./SignupErrorBanner";
import { SignupPlanEyebrow } from "./SignupPlanEyebrow";
import type { useSignupFlow } from "./useSignupFlow";
import { UupdpConsentField } from "./UupdpConsentField";

export type SignupFlow = ReturnType<typeof useSignupFlow>;

export function SignupForm({ flow }: { flow: SignupFlow }) {
  return (
    <div className="space-y-5">
      <AuthFormHeader
        eyebrow={<SignupPlanEyebrow planIntent={flow.planIntent} />}
        title="Create your JapraERP workspace"
        description="Run multi-branch ERP, POS, and approval controls in minutes."
      />

      {flow.serverError ? (
        <SignupErrorBanner error={flow.serverError} onDismiss={flow.handleDismissError} />
      ) : null}

      <form onSubmit={flow.handleSubmit} className="space-y-3.5" noValidate>
        <AuthTextField
          id="signup-full-name"
          name="full_name"
          type="text"
          label="Full name"
          autoComplete="name"
          required
          disabled={flow.isPending}
          value={flow.fullName}
          onChange={flow.handleFullNameChange}
          placeholder="Budi Santoso"
          inputClassName="font-sans"
        />

        <AuthTextField
          id="signup-work-email"
          name="email"
          type="email"
          label="Work email"
          hint="1 Email = 1 Tenant"
          autoComplete="email"
          required
          disabled={flow.isPending}
          value={flow.email}
          onChange={flow.handleEmailChange}
          placeholder="budi@kopinusantara.co.id"
        />

        <AuthTextField
          id="signup-phone"
          name="phone_number"
          type="tel"
          inputMode="tel"
          prefix="+62"
          label="WhatsApp or phone"
          autoComplete="tel-national"
          required
          disabled={flow.isPending}
          value={flow.phoneInput}
          onChange={flow.handlePhoneChange}
          placeholder="812-3456-7890"
        />

        <PasswordField
          id="signup-password"
          name="password"
          label="Password"
          labelAction={
            <PasswordStrengthLabel
              passwordLength={flow.password.length}
              evaluation={flow.passwordEval}
            />
          }
          autoComplete="new-password"
          required
          disabled={flow.isPending}
          value={flow.password}
          onChange={flow.handlePasswordChange}
          placeholder="At least 10 characters"
        >
          <PasswordStrengthMeter
            evaluation={flow.passwordEval}
            showChecklist={flow.showPasswordChecklist}
          />
        </PasswordField>

        <TurnstileWidget disabled={flow.isPending} onTokenChange={flow.handleTurnstileToken} />

        <UupdpConsentField
          checked={flow.uupdpAccepted}
          disabled={flow.isPending}
          error={flow.consentError}
          onChange={flow.handleConsentChange}
        />

        <FormValidationError message={flow.validationError} />

        <SubmitButton
          isPending={flow.isPending}
          label="Start 14-Day Free Trial"
          pendingLabel="Creating workspace..."
        />
      </form>

      <AuthFormFooterNote>
        Already have a workspace?{" "}
        <AuthLinkButton href="/login" variant="link" size="xs" className="text-[12.5px]">
          Sign in
        </AuthLinkButton>
      </AuthFormFooterNote>
    </div>
  );
}
