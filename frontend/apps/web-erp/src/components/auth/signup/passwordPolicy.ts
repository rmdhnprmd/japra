export type PasswordScore = 0 | 1 | 2 | 3 | 4;

export interface PasswordPolicyEvaluation {
  minLength: boolean;
  hasUpperAndLower: boolean;
  hasNumber: boolean;
  hasSymbol: boolean;
  score: PasswordScore;
  isValid: boolean;
  label: "Empty" | "Weak" | "Fair" | "Good" | "Strong";
  missingHint: string | null;
}

export const PASSWORD_SCORE_TONES: Record<
  PasswordScore,
  { barClass: string; textClass: string }
> = {
  0: { barClass: "bg-danger", textClass: "text-muted" },
  1: { barClass: "bg-danger", textClass: "text-danger" },
  2: { barClass: "bg-warning", textClass: "text-danger" },
  3: { barClass: "bg-accent", textClass: "text-accent" },
  4: { barClass: "bg-positive", textClass: "text-positive" },
};

export function evaluatePasswordPolicy(password: string): PasswordPolicyEvaluation {
  const minLength = password.length >= 10;
  const hasUpperAndLower = /[A-Z]/.test(password) && /[a-z]/.test(password);
  const hasNumber = /\d/.test(password);
  const hasSymbol = /[^A-Za-z0-9]/.test(password);

  const checks = [minLength, hasUpperAndLower, hasNumber, hasSymbol];
  const score = checks.filter(Boolean).length as PasswordScore;
  const isValid = score === 4;

  let label: PasswordPolicyEvaluation["label"] = "Empty";
  if (password.length > 0) {
    if (score <= 1) label = "Weak";
    else if (score === 2) label = "Fair";
    else if (score === 3) label = "Good";
    else label = "Strong";
  }

  let missingHint: string | null = null;
  if (password.length > 0 && !isValid) {
    if (!minLength) missingHint = `${password.length}/10 chars`;
    else if (!hasUpperAndLower) missingHint = "Add upper & lowercase";
    else if (!hasNumber) missingHint = "Add a number";
    else if (!hasSymbol) missingHint = "Add a symbol";
  }

  return {
    minLength,
    hasUpperAndLower,
    hasNumber,
    hasSymbol,
    score,
    isValid,
    label,
    missingHint,
  };
}
