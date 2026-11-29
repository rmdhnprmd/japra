import { isValidEmailAddress, normalizeEmailAddress } from "../emailValidation";
import type { ValidationResult } from "../forms/loginValidation";
import { validateMfaToken } from "../mfa/mfaVerifyValidation";

/** Validates step 1 platform operator email and master password inputs. */
export function validatePlatformCredentials(
  email: string,
  password: string,
): ValidationResult<{ email: string; password: string }> {
  const cleanEmail = normalizeEmailAddress(email);
  if (!isValidEmailAddress(cleanEmail)) {
    return { ok: false, error: "Enter a valid corporate email address." };
  }
  if (!password) {
    return { ok: false, error: "Enter your master password." };
  }
  return { ok: true, payload: { email: cleanEmail, password } };
}

/** Validates step 2 platform operator TOTP or backup recovery code. */
export function validatePlatformMfaCode(
  mfaCode: string,
  isBackupCode: boolean,
): ValidationResult<string> {
  const result = validateMfaToken({ rawCode: mfaCode, isBackupCode });
  if (!result.ok) {
    return result;
  }
  return { ok: true, payload: result.code };
}
