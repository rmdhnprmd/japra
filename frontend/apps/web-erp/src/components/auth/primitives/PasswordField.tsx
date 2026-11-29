"use client";

import { useState, type ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { AUTH_INPUT_BASE_CLASS, AuthField } from "./AuthField";
import { AuthButton } from "./AuthButton";

interface PasswordFieldProps {
  id: string;
  name: string;
  label?: string;
  labelAction?: ReactNode;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  disabled?: boolean;
  required?: boolean;
  autoComplete?: string;
  children?: ReactNode;
}

export function PasswordField({
  id,
  name,
  label,
  labelAction,
  value,
  onChange,
  placeholder,
  disabled = false,
  required = false,
  autoComplete = "current-password",
  children,
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);

  const inputControl = (
    <div className="relative">
      <input
        id={id}
        name={name}
        type={visible ? "text" : "password"}
        autoComplete={autoComplete}
        required={required}
        disabled={disabled}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className={cn(AUTH_INPUT_BASE_CLASS, "pr-10 pl-3.5")}
      />
      <AuthButton
        variant="ghost"
        size="icon"
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? "Hide password" : "Show password"}
        className="absolute top-1/2 right-2 size-8 -translate-y-1/2 hover:bg-transparent"
      >
        {visible ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
      </AuthButton>
    </div>
  );

  if (!label) {
    return inputControl;
  }

  return (
    <AuthField htmlFor={id} label={label} hint={labelAction}>
      {inputControl}
      {children}
    </AuthField>
  );
}

