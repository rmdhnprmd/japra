"use client";

import { useState, useTransition } from "react";
import {
  type PlatformLoginChallenge,
  signInPlatformAdmin,
  verifyPlatformMfa,
} from "@/lib/auth/apiAuthClient";

export interface PlatformAdminSessionInfo {
  email: string;
  platformRole: string;
  destinationPath: string;
}

/** Manages state and transitions for the isolated platform admin sign-in flow. */
export function usePlatformAdminLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [isBackupCode, setIsBackupCode] = useState(false);
  const [challenge, setChallenge] = useState<PlatformLoginChallenge | null>(null);
  const [authenticatedInfo, setAuthenticatedInfo] = useState<PlatformAdminSessionInfo | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleToggleBackupCode(next: boolean) {
    setIsBackupCode(next);
    setMfaCode("");
    setErrorMessage(null);
  }

  function handleCredentialSubmit(cleanEmail: string, submittedPassword: string) {
    setErrorMessage(null);
    startTransition(async () => {
      const result = await signInPlatformAdmin(cleanEmail, submittedPassword);
      if (!result.ok) {
        setErrorMessage(`[${result.code}] ${result.message}`);
        return;
      }
      setChallenge(result.challenge);
    });
  }

  function handleMfaSubmit(normalizedCode: string) {
    setErrorMessage(null);
    startTransition(async () => {
      const result = await verifyPlatformMfa(normalizedCode, isBackupCode);
      if (!result.ok) {
        setErrorMessage(`[${result.code}] ${result.message}`);
        return;
      }
      setAuthenticatedInfo({
        email: result.email,
        platformRole: result.platformRole,
        destinationPath: result.destinationPath,
      });
    });
  }

  return {
    email,
    setEmail,
    password,
    setPassword,
    mfaCode,
    setMfaCode,
    isBackupCode,
    handleToggleBackupCode,
    challenge,
    authenticatedInfo,
    errorMessage,
    isPending,
    handleCredentialSubmit,
    handleMfaSubmit,
  };
}
