"use client";

import type { ReactNode, Ref } from "react";
import { ErpFileTrigger } from "./ErpFileTrigger";

interface ErpImageFileTriggerProps {
  id?: string;
  inputRef?: Ref<HTMLInputElement>;
  label: ReactNode;
  icon?: ReactNode;
  accept?: string;
  disabled?: boolean;
  size?: "compact" | "md";
  tone?: "bg" | "surface";
  onFileSelect: (file: File) => void | Promise<void>;
  className?: string;
}

/**
 * Accessible image-upload file trigger wrapping `ErpFileTrigger` with standard image MIME defaults.
 */
export function ErpImageFileTrigger({
  accept = "image/png,image/jpeg,image/webp",
  ...props
}: ErpImageFileTriggerProps) {
  return <ErpFileTrigger accept={accept} {...props} />;
}
