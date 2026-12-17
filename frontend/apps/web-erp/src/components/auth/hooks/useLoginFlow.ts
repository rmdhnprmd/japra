"use client";

import { useRouter } from "next/navigation";
import { useCallback, useMemo, useReducer, useRef, useTransition } from "react";
import { IS_MOCK_AUTH } from "@/lib/auth/authMode";
import {
  activateTwoFactorSetup,
  requestPasswordReset,
  signInWithEmail,
  signInWithSso,
  signInWithStaffId,
  skipTrialTwoFactorSetup,
  verifyTwoFactorChallenge,
} from "@/lib/auth/apiAuthClient";
import {
  isPreviewQueryActive,
  navigateToPostLoginDestination,
  resolveAuthenticatedWorkspaceDestination,
} from "@/lib/auth/postLoginRouting";
import type {
  AuthOutcome,
  AuthPreviewPresetId,
  AuthTab,
  EmailSignInInput,
  MfaVerifyInput,
  SsoProvider,
  StaffSignInInput,
} from "@/lib/auth/types";
import { fetchWorkspaceContext } from "@/lib/workspace/workspaceClient";
import { createInitialState, type LoginFlowAction, loginFlowReducer } from "./loginFlowReducer";
import { useGuestSessionRedirect } from "./useGuestSessionRedirect";
import { useSkeletonTransition } from "./useSkeletonTransition";

export function useLoginFlow(initialTab: AuthTab) {
  const router = useRouter();
  const [state, dispatch] = useReducer(loginFlowReducer, initialTab, createInitialState);
  const [isPending, startTransition] = useTransition();
  const { skeletonPinned, showSkeleton, handleToggleSkeletonPin, handleReplaySkeleton } =
    useSkeletonTransition();

  const resolveGuestDestination = useCallback(async () => {
    const res = await fetchWorkspaceContext();
    if (!res.ok || !res.data?.user) return null;
    const target = await resolveAuthenticatedWorkspaceDestination(res.data);
    return target?.href ?? null;
  }, []);

  const handleSessionRedirect = useCallback(
    (destination: string) => navigateToPostLoginDestination(destination, router),
    [router],
  );

  const { isCheckingSession, isRedirecting, cancelSessionCheck, redirectTo } =
    useGuestSessionRedirect({
      disabled: IS_MOCK_AUTH,
      resolveDestination: resolveGuestDestination,
      onRedirect: handleSessionRedirect,
    });

  /** Guards against stale async outcomes if the user switches tabs, resets, or picks a preset. */
  const requestEpochRef = useRef(0);

  const dispatchAndInvalidate = useCallback(
    (action: LoginFlowAction) => {
      requestEpochRef.current += 1;
      cancelSessionCheck();
      dispatch(action);
    },
    [cancelSessionCheck],
  );

  const runTransitionTask = useCallback(
    <T>(task: () => Promise<T>, onResolved: (result: T) => void) => {
      const epoch = ++requestEpochRef.current;
      startTransition(async () => {
        const result = await task();
        if (epoch !== requestEpochRef.current) return;
        onResolved(result);
      });
    },
    [],
  );

  const runAuthAction = useCallback(
    (task: () => Promise<AuthOutcome>) => {
      runTransitionTask(task, (outcome) => {
        if (
          outcome.status === "authenticated" &&
          !IS_MOCK_AUTH &&
          !isPreviewQueryActive()
        ) {
          redirectTo(outcome.routing.destinationPath);
        }
        dispatch({ type: "APPLY_OUTCOME", outcome });
      });
    },
    [redirectTo, runTransitionTask],
  );

  const handleTabChange = useCallback(
    (nextTab: AuthTab) => {
      if (nextTab === state.tab && !state.error) return;
      dispatchAndInvalidate({ type: "SWITCH_TAB", tab: nextTab });
    },
    [dispatchAndInvalidate, state.tab, state.error],
  );

  const dispatchHandlers = useMemo(
    () => ({
      handleBackToSignIn: () => dispatchAndInvalidate({ type: "BACK_TO_SIGN_IN" }),
      handleSelectPreset: (preset: AuthPreviewPresetId) =>
        dispatchAndInvalidate({ type: "SELECT_PRESET", preset }),
      handleDismissError: () => dispatch({ type: "DISMISS_ERROR" }),
      handleStartMfaSetupFromError: () =>
        dispatchAndInvalidate({ type: "START_MFA_SETUP_FROM_ERROR" }),
      handleOpenForgotPassword: () => dispatchAndInvalidate({ type: "OPEN_FORGOT_PASSWORD" }),
      handleOpenSetupPreview: () => dispatchAndInvalidate({ type: "OPEN_SETUP_PREVIEW" }),
      handleStaffQuery: () => dispatch({ type: "SYNC_STAFF_QUERY" }),
      handleIdleTimeoutNotice: () => dispatch({ type: "SET_IDLE_TIMEOUT_NOTICE" }),
    }),
    [dispatchAndInvalidate],
  );

  const handleEmailSubmit = useCallback(
    (input: EmailSignInInput) => runAuthAction(() => signInWithEmail(input)),
    [runAuthAction],
  );

  const handleSsoSelect = useCallback(
    (provider: SsoProvider) => runAuthAction(() => signInWithSso(provider)),
    [runAuthAction],
  );

  const handleStaffSubmit = useCallback(
    (input: StaffSignInInput) => runAuthAction(() => signInWithStaffId(input)),
    [runAuthAction],
  );

  const handleMfaVerify = useCallback(
    (input: MfaVerifyInput) => runAuthAction(() => verifyTwoFactorChallenge(input)),
    [runAuthAction],
  );

  const handleMfaActivate = useCallback(
    (code: string) =>
      runAuthAction(() => activateTwoFactorSetup(state.setupContext.identifier, code)),
    [runAuthAction, state.setupContext.identifier],
  );

  const handleSkipTrialSetup = useCallback(() => {
    if (IS_MOCK_AUTH) {
      dispatchAndInvalidate({ type: "SKIP_TRIAL_SETUP" });
      return;
    }

    runAuthAction(() => skipTrialTwoFactorSetup());
  }, [dispatchAndInvalidate, runAuthAction]);

  const handlePasswordReset = useCallback(
    (email: string, turnstileToken?: string | null) =>
      runTransitionTask(
        () => requestPasswordReset(email, turnstileToken),
        (result) => {
          if (!result.ok) {
            dispatch({
              type: "APPLY_OUTCOME",
              outcome: { status: "error", error: result.error },
            });
            return;
          }
          dispatch({ type: "PASSWORD_RESET_SENT", sentTo: result.sentTo });
        },
      ),
    [runTransitionTask],
  );

  return {
    ...state,
    isPending,
    isCheckingSession,
    isRedirecting,
    skeletonPinned,
    showSkeleton,
    handleTabChange,
    handleEmailSubmit,
    handleSsoSelect,
    handleStaffSubmit,
    handleMfaVerify,
    handleMfaActivate,
    handleSkipTrialSetup,
    handlePasswordReset,
    handleToggleSkeletonPin,
    handleReplaySkeleton,
    ...dispatchHandlers,
  };
}
