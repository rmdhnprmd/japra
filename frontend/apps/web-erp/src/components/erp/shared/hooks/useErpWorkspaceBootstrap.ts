"use client";

import { useCallback } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { resolveBranchParam } from "../utils/erpPermissions";
import { useErpFeedback } from "./useErpFeedback";
import { useErpMutation } from "./useErpMutation";
import { useErpRedirectBanner } from "./useErpRedirectBanner";

interface UseErpWorkspaceBootstrapOptions {
  feedback?: Parameters<typeof useErpFeedback>[0];
  mutation?: Parameters<typeof useErpMutation>[1];
}

interface UseErpWorkspaceWithRedirectOptions extends UseErpWorkspaceBootstrapOptions {
  redirect: {
    buildBanner: Parameters<typeof useErpRedirectBanner>[0];
    keysToStrip: Parameters<typeof useErpRedirectBanner>[1];
    resolveCleanHref: Parameters<typeof useErpRedirectBanner>[2];
  };
}

/**
 * Shared bootstrap hook for ERP workspace modules: composes workspace context,
 * resolved branch parameter, feedback state, and mutation runner without invoking `useSearchParams`.
 */
export function useErpWorkspaceBootstrap(options: UseErpWorkspaceBootstrapOptions = {}) {
  const { context, selectedScope, refreshContext } = useWorkspaceContext();
  const branchParam = resolveBranchParam(selectedScope);
  const feedback = useErpFeedback(options.feedback);
  const mutation = useErpMutation(feedback, options.mutation);

  return {
    context,
    selectedScope,
    refreshContext,
    branchParam,
    feedback,
    submitting: mutation.submitting,
    runMutation: mutation.runMutation,
    executeMutation: mutation.executeMutation,
    mutation,
  };
}

/**
 * Shared bootstrap hook for ERP workspaces wrapped in Suspense that display
 * one-time query-string redirect banners cleaned before mutations run.
 */
export function useErpWorkspaceWithRedirect(options: UseErpWorkspaceWithRedirectOptions) {
  const { redirectBanner, clearRedirectBanner } = useErpRedirectBanner(
    options.redirect.buildBanner,
    options.redirect.keysToStrip,
    options.redirect.resolveCleanHref,
  );

  const customOnBefore = options.mutation?.onBefore;
  const handleBeforeMutation = useCallback(() => {
    clearRedirectBanner();
    customOnBefore?.();
  }, [clearRedirectBanner, customOnBefore]);

  const bootstrap = useErpWorkspaceBootstrap({
    feedback: options.feedback,
    mutation: {
      ...options.mutation,
      onBefore: handleBeforeMutation,
    },
  });

  return {
    ...bootstrap,
    redirectBanner,
    clearRedirectBanner,
  };
}
