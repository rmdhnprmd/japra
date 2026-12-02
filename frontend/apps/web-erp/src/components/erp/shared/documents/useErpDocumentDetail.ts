"use client";

import { useCallback, useState } from "react";
import { useWorkspaceContext } from "@/components/erp/WorkspaceContextProvider";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import type { ApiResponse } from "@/lib/apiClient";

interface UseErpDocumentDetailOptions<T> {
  documentId: string;
  fetcher: (id: string) => Promise<ApiResponse<{ data: T }>>;
  errorFallback: string;
}

/**
 * Reusable generic loader & mutation scaffold for ERP document detail workspaces.
 */
export function useErpDocumentDetail<T>({
  documentId,
  fetcher,
  errorFallback,
}: UseErpDocumentDetailOptions<T>) {
  const { context } = useWorkspaceContext();
  const feedback = useErpFeedback();
  const { handleApiError } = feedback;
  const {
    submitting,
    errorMessage: modalError,
    setErrorMessage: setModalError,
    runMutation,
  } = useErpMutation(feedback, { errorTarget: "local" });

  const [data, setData] = useState<T | null>(null);
  const [notFound, setNotFound] = useState(false);

  const loadDocument = useCallback(
    async (isCurrent: () => boolean) => {
      setNotFound(false);
      const res = await fetcher(documentId);
      if (!isCurrent()) return;
      if (res.ok && res.data) {
        setData(res.data.data);
      } else if (res.status === 404) {
        setData(null);
        setNotFound(true);
      } else {
        handleApiError(res.data, errorFallback);
      }
    },
    [documentId, fetcher, errorFallback, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadDocument);

  const tenantName =
    context?.tenant?.display_name ?? context?.tenant?.legal_name ?? "Workspace";

  return {
    context,
    tenantName,
    data,
    setData,
    notFound,
    loading,
    reload,
    feedback,
    submitting,
    modalError,
    setModalError,
    runMutation,
  };
}
