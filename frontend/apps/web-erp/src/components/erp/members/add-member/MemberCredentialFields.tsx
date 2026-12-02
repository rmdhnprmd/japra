"use client";

import {
  ErpFormField,
  ErpInput,
  ErpPinInput,
  ErpRadioField,
} from "@/components/erp/shared/forms/ErpFormPrimitives";

interface MemberCredentialFieldsProps {
  credentialMethod: "EMAIL" | "DIRECT_STAFF_ID";
  directStaffIdEligible: boolean;
  requiresPosPin: boolean;
  email: string;
  staffId: string;
  password: string;
  posPin: string;
  onCredentialMethodChange: (method: "EMAIL" | "DIRECT_STAFF_ID") => void;
  onEmailChange: (value: string) => void;
  onStaffIdChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onPosPinChange: (value: string) => void;
}

export function MemberCredentialFields({
  credentialMethod,
  directStaffIdEligible,
  requiresPosPin,
  email,
  staffId,
  password,
  posPin,
  onCredentialMethodChange,
  onEmailChange,
  onStaffIdChange,
  onPasswordChange,
  onPosPinChange,
}: MemberCredentialFieldsProps) {
  return (
    <div className="space-y-3 rounded-xl border border-line bg-bg/50 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-[11px] font-medium text-muted">4. Credential Method:</span>
        <ErpRadioField
          name="cred_method"
          checked={credentialMethod === "EMAIL"}
          onChange={() => onCredentialMethodChange("EMAIL")}
          label="Work Email"
        />
        <ErpRadioField
          name="cred_method"
          disabled={!directStaffIdEligible}
          checked={credentialMethod === "DIRECT_STAFF_ID"}
          onChange={() => onCredentialMethodChange("DIRECT_STAFF_ID")}
          label="Direct Staff ID (Cashier & Warehouse Staff Only)"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {credentialMethod === "EMAIL" ? (
          <ErpFormField
            htmlFor="member-cred-email"
            label="Work Email (Globally Unique)"
            size="compact"
            labelTone="muted"
          >
            <ErpInput
              id="member-cred-email"
              type="email"
              required
              value={email}
              onChange={(e) => onEmailChange(e.target.value)}
              placeholder="staff@company.co.id"
            />
          </ErpFormField>
        ) : (
          <ErpFormField
            htmlFor="member-cred-staff-id"
            label="Staff ID (Unique per Tenant)"
            size="compact"
            labelTone="muted"
          >
            <ErpInput
              id="member-cred-staff-id"
              type="text"
              required
              mono
              value={staffId}
              onChange={(e) => onStaffIdChange(e.target.value)}
              placeholder="KSR-01"
            />
          </ErpFormField>
        )}
        <ErpFormField
          htmlFor="member-cred-password"
          label="Initial Password (min. 8 alphanumeric characters)"
          size="compact"
          labelTone="muted"
        >
          <ErpInput
            id="member-cred-password"
            type="password"
            required
            value={password}
            onChange={(e) => onPasswordChange(e.target.value)}
            placeholder="Staff1234"
          />
        </ErpFormField>
        {requiresPosPin ? (
          <ErpFormField
            htmlFor="member-cred-pos-pin"
            label="6-Digit POS PIN"
            size="compact"
            labelTone="muted"
          >
            <ErpPinInput
              id="member-cred-pos-pin"
              maxLength={6}
              value={posPin}
              onValueChange={onPosPinChange}
              placeholder="482910"
            />
          </ErpFormField>
        ) : null}
      </div>
    </div>
  );
}
