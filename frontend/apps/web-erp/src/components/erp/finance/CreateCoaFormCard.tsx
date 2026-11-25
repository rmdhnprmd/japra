"use client";

import type { CoaAccountType } from "@japra/api-contract";
import { useState, type FormEvent } from "react";

interface CreateCoaFormCardProps {
  submitting: boolean;
  onCreate: (payload: {
    code: string;
    name: string;
    account_type: CoaAccountType;
    branchScoped: boolean;
    is_interbranch_clearing: boolean;
  }) => Promise<boolean>;
}

export function CreateCoaFormCard({ submitting, onCreate }: CreateCoaFormCardProps) {
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [accountType, setAccountType] = useState<CoaAccountType>("ASSET");
  const [branchScoped, setBranchScoped] = useState(false);
  const [isClearing, setIsClearing] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const ok = await onCreate({
      code: code.trim(),
      name: name.trim(),
      account_type: accountType,
      branchScoped,
      is_interbranch_clearing: isClearing,
    });
    if (ok) {
      setCode("");
      setName("");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl border border-line bg-surface p-4">
      <h2 className="text-sm font-semibold text-ink">Add COA Account / Branch Sub-Account</h2>
      <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
        <input
          required
          placeholder="Code (e.g. 1101-BR01)"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <input
          required
          placeholder="Account Name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <select
          value={accountType}
          onChange={(e) => setAccountType(e.target.value as CoaAccountType)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        >
          <option value="ASSET">ASSET</option>
          <option value="LIABILITY">LIABILITY</option>
          <option value="EQUITY">EQUITY</option>
          <option value="REVENUE">REVENUE</option>
          <option value="COGS">COGS</option>
          <option value="EXPENSE">EXPENSE</option>
        </select>
        <label className="flex items-center gap-2 rounded-lg border border-line bg-bg px-3 py-2 text-xs text-ink">
          <input
            type="checkbox"
            checked={branchScoped}
            onChange={(e) => setBranchScoped(e.target.checked)}
          />
          <span>Scope to Active Branch</span>
        </label>
        <label className="flex items-center gap-2 rounded-lg border border-line bg-bg px-3 py-2 text-xs text-ink sm:col-span-2">
          <input
            type="checkbox"
            checked={isClearing}
            onChange={(e) => setIsClearing(e.target.checked)}
          />
          <span>Inter-Branch Clearing Account (Auto-eliminated in Consolidated Reports)</span>
        </label>
      </div>
      <button
        type="submit"
        disabled={submitting}
        className="mt-3 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink disabled:opacity-50"
      >
        Create Account
      </button>
    </form>
  );
}
