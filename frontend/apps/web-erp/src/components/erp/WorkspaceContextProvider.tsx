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
  refreshContext: () => Promise<boolean>;
  signOut: () => Promise<void>;
}

const SCOPE_STORAGE_PREFIX = "japra:erp:scope:";

function readPersistedScope(tenantId: string): SelectedScope | null {
  if (typeof window === "undefined") return null;
  try { return window.sessionStorage.getItem(`${SCOPE_STORAGE_PREFIX}${tenantId}`); } catch { return null; }
}

function writePersistedScope(tenantId: string, scope: SelectedScope): void {
  if (typeof window === "undefined") return;
  try { window.sessionStorage.setItem(`${SCOPE_STORAGE_PREFIX}${tenantId}`, scope); } catch { /* ignore */ }
}

function clearPersistedScopes(): void {
  if (typeof window === "undefined") return;
  try {
    for (let i = window.sessionStorage.length - 1; i >= 0; i -= 1) {
      const key = window.sessionStorage.key(i);
      if (key?.startsWith(SCOPE_STORAGE_PREFIX)) window.sessionStorage.removeItem(key);
    }
  } catch { /* ignore */ }
}

function resolveRestoredScope(data: WorkspaceContextDto): SelectedScope {
  const tenantId = data.tenant?.id ?? data.user.tenant_id;
  const saved = tenantId ? readPersistedScope(tenantId) : null;
  if (saved === "ALL") return "ALL";
  const isValidBranch = saved !== null && data.organization.business_units.some((u) =>
    u.branches.some((b) => b.id === saved),
  );
  if (isValidBranch) return saved;
  if (saved !== null && tenantId) writePersistedScope(tenantId, "ALL");
  return "ALL";
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

export function WorkspaceContextProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [context, setContext] = useState<WorkspaceContextDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [contextConflict, setContextConflict] = useState<StructuredBlockPayload | null>(null);
  const [selectedScope, setSelectedScopeState] = useState<SelectedScope>("ALL");

  const setSelectedScope = useCallback(
    (scope: SelectedScope) => {
      setSelectedScopeState(scope);
      const tenantId = context?.tenant?.id ?? context?.user.tenant_id;
      if (tenantId) writePersistedScope(tenantId, scope);
    },
    [context],
  );

  const applyWorkspaceResponse = useCallback(
    (res: Awaited<ReturnType<typeof fetchWorkspaceContext>>): boolean => {
      if (res.status === 401) {
        clearPersistedScopes();
        setContext(null);
        const raw = res.data as unknown as Record<string, unknown> | undefined;
        const code = String(raw?.code ?? raw?.error ?? "");
        router.replace(code === "SESSION_IDLE_TIMEOUT" ? "/login?reason=idle_timeout" : "/login");
        return false;
      }

      if (res.status === 409 && isStructuredBlockPayload(res.data)) {
        setContextConflict(res.data);
        return false;
      }

      if (!res.ok) {
        setErrorMessage("Unable to load workspace context from the API server.");
        return false;
      }

      setContext(res.data);
      // Lock branch staff to their single assigned branch (PRD 02 §5.3)
      if (!res.data.user.is_tenant_admin && !res.data.deputy && res.data.user.branch_id) {
        setSelectedScopeState(res.data.user.branch_id);
        return true;
      }

      setSelectedScopeState(resolveRestoredScope(res.data));
      return true;
    },
    [router],
  );

  const refreshContext = useCallback(async (): Promise<boolean> => {
    setLoading(true);
    setErrorMessage(null);
    setContextConflict(null);

    try {
      const res = await fetchWorkspaceContext();
      return applyWorkspaceResponse(res);
    } catch {
      setErrorMessage("Unable to reach the JapraERP API server.");
      return false;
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
      clearPersistedScopes();
      setContext(null);
      router.replace("/login");
    }
  }, [router]);

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      context, loading, errorMessage, contextConflict, selectedScope, setSelectedScope, refreshContext, signOut,
    }),
    [context, loading, errorMessage, contextConflict, selectedScope, setSelectedScope, refreshContext, signOut],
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
