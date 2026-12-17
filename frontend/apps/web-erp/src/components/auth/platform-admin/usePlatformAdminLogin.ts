"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState, useTransition } from "react";
import { defaultRouteForPlatformRole } from "@/components/platform/platformNavConfig";
import { useGuestSessionRedirect } from "../hooks/useGuestSessionRedirect";
import {
  type CompletePlatformMfaResult,
  type PlatformLoginChallenge,
  type PlatformMfaSetupChallenge,
  activatePlatformMfa,
  signInPlatformAdmin,
  verifyPlatformMfa,
} from "@/lib/auth/apiAuthClient";
import { isPreviewQueryActive } from "@/lib/auth/postLoginRouting";
import { fetchPlatformMe } from "@/lib/platform/platformApiClient";

export interface PlatformAdminSessionInfo {
  email: string;
  platformRole: string;
  destinationPath: string;
}

/** Manages state and transitions for the isolated platform admin sign-in flow. */
export function usePlatformAdminLogin() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [isBackupCode, setIsBackupCode] = useState(false);
  const [challenge, setChallenge] = useState<PlatformLoginChallenge | null>(null);
  const [mfaSetup, setMfaSetup] = useState<PlatformMfaSetupChallenge | null>(null);
  const [authenticatedInfo, setAuthenticatedInfo] = useState<PlatformAdminSessionInfo | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const resolvePlatformDestination = useCallback(async () => {
    const res = await fetchPlatformMe();
    if (!res.ok || !res.data?.platform_user) return null;
    return defaultRouteForPlatformRole(res.data.platform_user.platform_role);
  }, []);

  const handlePlatformRedirect = useCallback(
    (destination: string) => router.replace(destination),
    [router],
  );

  const { isCheckingSession, isRedirecting, redirectTo } = useGuestSessionRedirect({
    resolveDestination: resolvePlatformDestination,
    onRedirect: handlePlatformRedirect,
  });

  function handleToggleBackupCode(next: boolean) {
    setIsBackupCode(next);
    setMfaCode("");
    setErrorMessage(null);
  }

  function completeAuth(result: CompletePlatformMfaResult) {
    if (!result.ok) {
      setErrorMessage(`[${result.code}] ${result.message}`);
      return;
    }
    const destination = defaultRouteForPlatformRole(result.platformRole);
    setAuthenticatedInfo({
      email: result.email,
      platformRole: result.platformRole,
      destinationPath: destination,
    });
    if (!isPreviewQueryActive()) {
      redirectTo(destination);
    }
  }

  function handleCredentialSubmit(
    cleanEmail: string,
    submittedPassword: string,
    turnstileToken?: string | null,
  ) {
    setErrorMessage(null);
    startTransition(async () => {
      const result = await signInPlatformAdmin(cleanEmail, submittedPassword, turnstileToken);
      if (!result.ok) {
        setErrorMessage(`[${result.code}] ${result.message}`);
        return;
      }
      if (result.mode === "setup") {
        setChallenge(null);
        setMfaCode("");
        setMfaSetup(result.setup);
        return;
      }
      setMfaSetup(null);
      setMfaCode("");
      setChallenge(result.challenge);
    });
  }

  function handleMfaSubmit(normalizedCode: string) {
    setErrorMessage(null);
    startTransition(async () => {
      const result = await verifyPlatformMfa(normalizedCode, isBackupCode);
      completeAuth(result);
    });
  }

  function handleMfaSetupSubmit(normalizedCode: string) {
    setErrorMessage(null);
    startTransition(async () => {
      const result = await activatePlatformMfa(normalizedCode);
      completeAuth(result);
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
    mfaSetup,
    authenticatedInfo,
    errorMessage,
    isCheckingSession,
    isRedirecting,
    isPending,
    handleCredentialSubmit,
    handleMfaSubmit,
    handleMfaSetupSubmit,
  };
}
