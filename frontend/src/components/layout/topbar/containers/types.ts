import * as React from "react";

export interface TopbarMobileTriggerProps {
  onClick?: () => void;
  className?: string;
  "aria-label"?: string;
}

export interface TopbarLeftProps {
  children?: React.ReactNode;
  className?: string;
}

export interface TopbarRightProps {
  children?: React.ReactNode;
  className?: string;
}

