"use client";

import { useCallback, useReducer, useRef, useTransition } from "react";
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
import { createInitialState, loginFlowReducer } from "./loginFlowReducer";
import { useSkeletonTransition } from "./useSkeletonTransition";

export function useLoginFlow(initialTab: AuthTab) {
  const [state, dispatch] = useReducer(loginFlowReducer, initialTab, createInitialState);
  const [isPending, startTransition] = useTransition();
  const { skeletonPinned, showSkeleton, handleToggleSkeletonPin, handleReplaySkeleton } =
    useSkeletonTransition();

  /** Guards against stale async outcomes if the user switches tabs, resets, or picks a preset. */
  const requestEpochRef = useRef(0);

  const runAuthAction = useCallback((task: () => Promise<AuthOutcome>) => {
    const epoch = ++requestEpochRef.current;
    startTransition(async () => {
      const outcome = await task();
      if (epoch !== requestEpochRef.current) return;
      dispatch({ type: "APPLY_OUTCOME", outcome });
    });
  }, []);

  const handleTabChange = useCallback(
    (nextTab: AuthTab) => {
      if (nextTab === state.tab && !state.error) return;
      requestEpochRef.current += 1;
      dispatch({ type: "SWITCH_TAB", tab: nextTab });
    },
    [state.tab, state.error],
  );

  const handleBackToSignIn = useCallback(() => {
    requestEpochRef.current += 1;
    dispatch({ type: "BACK_TO_SIGN_IN" });
  }, []);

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
    if (process.env.NEXT_PUBLIC_AUTH_MODE === "mock") {
      requestEpochRef.current += 1;
      dispatch({ type: "SKIP_TRIAL_SETUP" });
      return;
    }

    runAuthAction(() => skipTrialTwoFactorSetup());
  }, [runAuthAction]);

  const handlePasswordReset = useCallback((email: string) => {
    const epoch = ++requestEpochRef.current;
    startTransition(async () => {
      const result = await requestPasswordReset(email);
      if (epoch !== requestEpochRef.current) return;
      dispatch({ type: "PASSWORD_RESET_SENT", sentTo: result.sentTo });
    });
  }, []);

  const handleSelectPreset = useCallback((preset: AuthPreviewPresetId) => {
    requestEpochRef.current += 1;
    dispatch({ type: "SELECT_PRESET", preset });
  }, []);

  const handleDismissError = useCallback(() => {
    dispatch({ type: "DISMISS_ERROR" });
  }, []);

  const handleStartMfaSetupFromError = useCallback(() => {
    requestEpochRef.current += 1;
    dispatch({ type: "START_MFA_SETUP_FROM_ERROR" });
  }, []);

  const handleOpenForgotPassword = useCallback(() => {
    requestEpochRef.current += 1;
    dispatch({ type: "OPEN_FORGOT_PASSWORD" });
  }, []);

  const handleOpenSetupPreview = useCallback(() => {
    requestEpochRef.current += 1;
    dispatch({ type: "OPEN_SETUP_PREVIEW" });
  }, []);

  const handleStaffQuery = useCallback(() => {
    dispatch({ type: "SYNC_STAFF_QUERY" });
  }, []);

  return {
    ...state,
    isPending,
    skeletonPinned,
    showSkeleton,
    handleTabChange,
    handleBackToSignIn,
    handleEmailSubmit,
    handleSsoSelect,
    handleStaffSubmit,
    handleMfaVerify,
    handleMfaActivate,
    handleSkipTrialSetup,
    handlePasswordReset,
    handleSelectPreset,
    handleDismissError,
    handleStartMfaSetupFromError,
    handleOpenForgotPassword,
    handleOpenSetupPreview,
    handleToggleSkeletonPin,
    handleReplaySkeleton,
    handleStaffQuery,
  };
}
