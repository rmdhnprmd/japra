"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

interface TabsContextValue {
  value: string;
  onValueChange: (value: string) => void;
  variant?: "line" | "pill";
}

const TabsContext = React.createContext<TabsContextValue | undefined>(undefined);

function useTabs() {
  const context = React.useContext(TabsContext);
  if (!context) {
    throw new Error("Tabs components must be used within a Tabs provider");
  }
  return context;
}

export interface TabsProps extends React.HTMLAttributes<HTMLDivElement> {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  variant?: "line" | "pill";
}

export function Tabs({
  value: controlledValue,
  defaultValue = "",
  onValueChange,
  variant = "line",
  className,
  children,
  ...props
}: TabsProps) {
  const [uncontrolledValue, setUncontrolledValue] = React.useState(defaultValue);
  const isControlled = controlledValue !== undefined;
  const activeValue = isControlled ? controlledValue : uncontrolledValue;

  const handleValueChange = React.useCallback(
    (val: string) => {
      if (!isControlled) {
        setUncontrolledValue(val);
      }
      onValueChange?.(val);
    },
    [isControlled, onValueChange]
  );

  return (
    <TabsContext.Provider
      value={{
        value: activeValue,
        onValueChange: handleValueChange,
        variant,
      }}
    >
      <div className={cn("w-full", className)} {...props}>
        {children}
      </div>
    </TabsContext.Provider>
  );
}

export interface TabsListProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "line" | "pill";
}

export function TabsList({ className, variant: listVariant, ...props }: TabsListProps) {
  const context = useTabs();
  const variant = listVariant || context.variant || "line";

  return (
    <div
      role="tablist"
      className={cn(
        variant === "line" &&
          "flex items-center gap-6 border-b border-border bg-transparent text-muted-foreground",
        variant === "pill" &&
          "inline-flex h-8 items-center justify-center rounded-[6px] bg-secondary p-1 text-muted-foreground",
        className
      )}
      {...props}
    />
  );
}

export interface TabsTriggerProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  value: string;
  badge?: React.ReactNode;
}

export function TabsTrigger({
  value,
  className,
  children,
  badge,
  disabled,
  ...props
}: TabsTriggerProps) {
  const { value: activeValue, onValueChange, variant } = useTabs();
  const isSelected = activeValue === value;

  return (
    <button
      type="button"
      role="tab"
      aria-selected={isSelected}
      disabled={disabled}
      onClick={() => onValueChange(value)}
      className={cn(
        "inline-flex items-center justify-center whitespace-nowrap text-[13px] font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 select-none",
        variant === "line" && [
          "relative h-9 px-1 pb-2 pt-1 font-sans text-muted-foreground hover:text-foreground",
          isSelected &&
            "text-foreground font-semibold border-b-2 border-foreground -mb-[1px]",
        ],
        variant === "pill" && [
          "h-6 rounded-[4px] px-2.5 text-[11.5px] text-muted-foreground hover:text-foreground transition-all",
          isSelected &&
            "bg-background text-foreground font-semibold shadow-xs",
        ],
        className
      )}
      {...props}
    >
      <span>{children}</span>
      {badge !== undefined && (
        <span
          className={cn(
            "ml-1.5 inline-flex items-center justify-center rounded-[4px] px-1.5 py-0.2 text-[10px] font-mono",
            isSelected
              ? "bg-secondary text-foreground font-semibold"
              : "bg-muted/80 text-muted-foreground"
          )}
        >
          {badge}
        </span>
      )}
    </button>
  );
}

export interface TabsContentProps extends React.HTMLAttributes<HTMLDivElement> {
  value: string;
}

export function TabsContent({
  value,
  className,
  children,
  ...props
}: TabsContentProps) {
  const { value: activeValue } = useTabs();
  if (activeValue !== value) return null;

  return (
    <div
      role="tabpanel"
      className={cn("mt-4 focus-visible:outline-none", className)}
      {...props}
    >
      {children}
    </div>
  );
}

