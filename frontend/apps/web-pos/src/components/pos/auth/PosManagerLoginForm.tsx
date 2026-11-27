"use client";

import { PosButton, PosInput } from "@/components/pos/ui";
import { ShieldCheck } from "lucide-react";
import { useState, type FormEvent } from "react";

interface PosManagerLoginFormProps {
  busy: boolean;
  disabled?: boolean;
  onSubmit: (payload: { email: string; password: string }) => Promise<void>;
}

export function PosManagerLoginForm({ busy, disabled = false, onSubmit }: PosManagerLoginFormProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await onSubmit({ email: email.trim(), password });
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3.5">
      <PosInput
        label="Email Kerja Manajer / Admin"
        required
        type="email"
        autoComplete="email"
        placeholder="manajer@perusahaan.co.id"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />

      <PosInput
        label="Kata Sandi"
        required
        type="password"
        autoComplete="current-password"
        placeholder="Masukkan kata sandi"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />

      <PosButton
        type="submit"
        variant="primary"
        size="lg"
        loading={busy}
        disabled={disabled}
        leftIcon={<ShieldCheck className="size-4" aria-hidden />}
        className="w-full"
      >
        Masuk sebagai Manajer / Admin
      </PosButton>
    </form>
  );
}
