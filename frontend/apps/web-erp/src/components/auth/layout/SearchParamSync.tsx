"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef } from "react";

interface SearchParamSyncProps {
  paramName: string;
  onResolve: (value: string | null) => void;
}

function SearchParamReader({ paramName, onResolve }: SearchParamSyncProps) {
  const searchParams = useSearchParams();
  const value = searchParams.get(paramName);
  const onResolveRef = useRef(onResolve);

  useEffect(() => {
    onResolveRef.current = onResolve;
  }, [onResolve]);

  useEffect(() => {
    onResolveRef.current(value);
  }, [value]);

  return null;
}

/** Isolated query-string reader wrapped in Suspense so auth routes stay statically pre-rendered. */
export function SearchParamSync({ paramName, onResolve }: SearchParamSyncProps) {
  return (
    <Suspense fallback={null}>
      <SearchParamReader paramName={paramName} onResolve={onResolve} />
    </Suspense>
  );
}
