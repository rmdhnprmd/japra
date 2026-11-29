"use client";

import type { StructuredBlockPayload, WorkspaceContextDto } from "@japra/api-contract";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import {
  fetchWorkspaceContext,
  isStructuredBlockPayload,
  logoutWorkspaceSession,
} from "@/lib/workspace/workspaceClient";

export type SelectedScope = "ALL" | string;

interface WorkspaceContextValue {
  context: WorkspaceContextDto | null;
  loading: boolean;
  errorMessage: string | null;
  contextConflict: StructuredBlockPayload | null;
  selectedScope: SelectedScope;
  setSelectedScope: (scope: SelectedScope) => void;
  refreshContext: () => Promise<void>;
  signOut: () => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceContextProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [context, setContext] = useState<WorkspaceContextDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [contextConflict, setContextConflict] = useState<StructuredBlockPayload | null>(null);
  const [selectedScope, setSelectedScope] = useState<SelectedScope>("ALL");

  const applyWorkspaceResponse = useCallback(
    (res: Awaited<ReturnType<typeof fetchWorkspaceContext>>) => {
      if (res.status === 401) {
        setContext(null);
        router.replace("/login");
        return;
      }

      if (res.status === 409 && isStructuredBlockPayload(res.data)) {
        setContextConflict(res.data);
        return;
      }

      if (!res.ok) {
        setErrorMessage("Unable to load workspace context from the API server.");
        return;
      }

      setContext(res.data);
      // Lock branch staff to their single assigned branch (PRD 02 §5.3)
      if (!res.data.user.is_tenant_admin && !res.data.deputy && res.data.user.branch_id) {
        setSelectedScope(res.data.user.branch_id);
      }
    },
    [router],
  );

  const refreshContext = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    setContextConflict(null);

    try {
      const res = await fetchWorkspaceContext();
      applyWorkspaceResponse(res);
    } catch {
      setErrorMessage("Unable to reach the JapraERP API server.");
    } finally {
      setLoading(false);
    }
  }, [applyWorkspaceResponse]);

  useEffect(() => {
    let active = true;
    void fetchWorkspaceContext()
      .then((res) => {
        if (active) applyWorkspaceResponse(res);
      })
      .catch(() => {
        if (active) setErrorMessage("Unable to reach the JapraERP API server.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [applyWorkspaceResponse]);

  const signOut = useCallback(async () => {
    try {
      await logoutWorkspaceSession();
    } finally {
      setContext(null);
      router.replace("/login");
    }
  }, [router]);

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      context,
      loading,
      errorMessage,
      contextConflict,
      selectedScope,
      setSelectedScope,
      refreshContext,
      signOut,
    }),
    [context, loading, errorMessage, contextConflict, selectedScope, refreshContext, signOut],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspaceContext(): WorkspaceContextValue {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) {
    throw new Error("useWorkspaceContext must be used inside WorkspaceContextProvider");
  }
  return ctx;
}

export function useOptionalWorkspaceContext(): WorkspaceContextValue | null {
  return useContext(WorkspaceContext);
}
