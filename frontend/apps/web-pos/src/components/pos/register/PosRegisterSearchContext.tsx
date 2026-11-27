"use client";

import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";

interface PosRegisterSearchContextValue {
  searchQuery: string;
  setSearchQuery: (value: string) => void;
  submitBarcode: () => void;
  registerSubmitHandler: (handler: (() => void) | null) => void;
}

const PosRegisterSearchContext = createContext<PosRegisterSearchContextValue | null>(null);

export function PosRegisterSearchProvider({ children }: { children: ReactNode }) {
  const [searchQuery, setSearchQuery] = useState("");
  const submitHandlerRef = useRef<(() => void) | null>(null);

  const registerSubmitHandler = useCallback((handler: (() => void) | null) => {
    submitHandlerRef.current = handler;
  }, []);

  const submitBarcode = useCallback(() => {
    submitHandlerRef.current?.();
  }, []);

  const value = useMemo(
    () => ({
      searchQuery,
      setSearchQuery,
      submitBarcode,
      registerSubmitHandler,
    }),
    [searchQuery, submitBarcode, registerSubmitHandler],
  );

  return (
    <PosRegisterSearchContext.Provider value={value}>
      {children}
    </PosRegisterSearchContext.Provider>
  );
}

export function usePosRegisterSearch(): PosRegisterSearchContextValue | null {
  return useContext(PosRegisterSearchContext);
}
