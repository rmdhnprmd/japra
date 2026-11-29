"use client";

import { createContext, useContext } from "react";

interface ErpShellActionsValue {
  openCommandPalette: () => void;
  isHeaderCompact: boolean;
}

const DEFAULT_SHELL_ACTIONS: ErpShellActionsValue = {
  openCommandPalette: () => {},
  isHeaderCompact: false,
};

const ErpShellActionsContext = createContext<ErpShellActionsValue>(DEFAULT_SHELL_ACTIONS);

export function ErpShellActionsProvider({
  value,
  children,
}: {
  value: ErpShellActionsValue;
  children: React.ReactNode;
}) {
  return (
    <ErpShellActionsContext.Provider value={value}>
      {children}
    </ErpShellActionsContext.Provider>
  );
}

export function useErpShellActions(): ErpShellActionsValue {
  return useContext(ErpShellActionsContext);
}
