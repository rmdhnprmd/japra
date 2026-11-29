"use client";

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
import type {
  AuthOutcome,
  AuthPreviewPresetId,
  AuthTab,
  EmailSignInInput,
  MfaVerifyInput,
  SsoProvider,
  StaffSignInInput,
} from "@/lib/auth/types";
import { createInitialState, type LoginFlowAction, loginFlowReducer } from "./loginFlowReducer";
import { useSkeletonTransition } from "./useSkeletonTransition";

export function useLoginFlow(initialTab: AuthTab) {
  const [state, dispatch] = useReducer(loginFlowReducer, initialTab, createInitialState);
  const [isPending, startTransition] = useTransition();
  const { skeletonPinned, showSkeleton, handleToggleSkeletonPin, handleReplaySkeleton } =
    useSkeletonTransition();

  /** Guards against stale async outcomes if the user switches tabs, resets, or picks a preset. */
  const requestEpochRef = useRef(0);

  const dispatchAndInvalidate = useCallback((action: LoginFlowAction) => {
    requestEpochRef.current += 1;
    dispatch(action);
  }, []);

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
      runTransitionTask(task, (outcome) => dispatch({ type: "APPLY_OUTCOME", outcome }));
    },
    [runTransitionTask],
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
    (email: string) =>
      runTransitionTask(
        () => requestPasswordReset(email),
        (result) => dispatch({ type: "PASSWORD_RESET_SENT", sentTo: result.sentTo }),
      ),
    [runTransitionTask],
  );

  return {
    ...state,
    isPending,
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
