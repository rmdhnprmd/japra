"use client";

import type { ApprovalItemDto, DocumentTraceDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import {
  isApprovalQueueStatus,
  resolveApprovalSourceHref,
} from "@/components/erp/approvals/approvalDisplayUtils";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { resolveApprovalAccess } from "@/lib/workspace/ddnsNav";
import { fetchApprovalItem } from "@/lib/workspace/workspaceClient";

export function useApprovalDetail(approvalId: string) {
  const { context } = useWorkspaceContext();
  const access = resolveApprovalAccess(context);
  const { isTa, isApprover } = access;
  const feedback = useErpFeedback();
  const { handleApiError, clearFeedback } = feedback;
  const [item, setItem] = useState<ApprovalItemDto | null>(null);
  const [trace, setTrace] = useState<DocumentTraceDto | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [subscriptionReadOnly, setSubscriptionReadOnly] = useState(false);
  const [devAuditorToken, setDevAuditorToken] = useState<string | null>(null);

  const { submitting: isPending, runMutation } = useErpMutation(undefined, {
    onBefore: () => {
      clearFeedback();
      setDevAuditorToken(null);
    },
  });

  const loadItem = useCallback(
    async (isCurrent: () => boolean) => {
      setNotFound(false);
      const res = await fetchApprovalItem(approvalId);
      if (!isCurrent()) return;
      if (res.ok && res.data?.item) {
        setItem(res.data.item);
        setTrace(res.data.trace ?? null);
        setSubscriptionReadOnly(Boolean(res.data.subscription_read_only));
      } else if (res.status === 404) {
        setItem(null);
        setTrace(null);
        setNotFound(true);
      } else {
        handleApiError(res.data, "Failed to load approval details.");
      }
    },
    [approvalId, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadItem);

  const sourceHref = item ? resolveApprovalSourceHref(item) : null;
  const canDecide = isApprover && item ? isApprovalQueueStatus(item.status) : false;

  return {
    isTa,
    isApprover,
    backHref: access.defaultHref,
    backLabel: `Back to ${access.navLabel}`,
    feedback,
    item,
    trace,
    loading,
    reload,
    notFound,
    subscriptionReadOnly,
    devAuditorToken,
    setDevAuditorToken,
    isPending,
    runMutation,
    sourceHref,
    canDecide,
  };
}
