"use client";

import Link from "next/link";
import { AuthCheckbox } from "../primitives/AuthCheckbox";
import { FormValidationError } from "../primitives/FormValidationError";

interface UupdpConsentFieldProps {
  checked: boolean;
  disabled?: boolean;
  error: string | null;
  onChange: (checked: boolean) => void;
}

export function UupdpConsentField({
  checked,
  disabled = false,
  error,
  onChange,
}: UupdpConsentFieldProps) {
  return (
    <div className="space-y-1">
      <AuthCheckbox checked={checked} disabled={disabled} onChange={onChange} align="start">
        I accept the{" "}
        <Link href="/about" className="font-medium text-ink underline-offset-2 hover:underline">
          Terms of Service
        </Link>{" "}
        and{" "}
        <Link href="/about" className="font-medium text-ink underline-offset-2 hover:underline">
          Privacy Policy
        </Link>{" "}
        under UU PDP.
      </AuthCheckbox>
      <FormValidationError message={error} className="pl-6.5 text-[11.5px]" />
    </div>
  );
}
