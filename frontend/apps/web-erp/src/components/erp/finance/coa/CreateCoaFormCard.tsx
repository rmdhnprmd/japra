"use client";

import type { CoaAccountType } from "@japra/api-contract";
import { useState, type FormEvent } from "react";
import {
  ErpButton,
  ErpCheckboxField,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";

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
    <form onSubmit={handleSubmit}>
      <ErpFormSectionCard title="Add COA Account / Branch Sub-Account" headerBorder={false}>
        <div className="grid gap-3 sm:grid-cols-2">
        <ErpFormField htmlFor="coa-code" label="Account Code" required>
          <ErpInput
            id="coa-code"
            required
            mono
            placeholder="Code (e.g. 1101-BR01)"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        </ErpFormField>

        <ErpFormField htmlFor="coa-name" label="Account Name" required>
          <ErpInput
            id="coa-name"
            required
            placeholder="Account Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </ErpFormField>

        <ErpFormField htmlFor="coa-type" label="Account Type">
          <ErpSelect
            id="coa-type"
            value={accountType}
            onChange={(e) => setAccountType(e.target.value as CoaAccountType)}
          >
            <option value="ASSET">ASSET</option>
            <option value="LIABILITY">LIABILITY</option>
            <option value="EQUITY">EQUITY</option>
            <option value="REVENUE">REVENUE</option>
            <option value="COGS">COGS</option>
            <option value="EXPENSE">EXPENSE</option>
          </ErpSelect>
        </ErpFormField>

        <div className="flex items-end">
          <ErpCheckboxField
            boxed
            checked={branchScoped}
            onChange={(e) => setBranchScoped(e.target.checked)}
            label="Scope to Active Branch"
            labelClassName="w-full"
          />
        </div>

        <ErpCheckboxField
          boxed
          checked={isClearing}
          onChange={(e) => setIsClearing(e.target.checked)}
          label="Inter-Branch Clearing Account (Auto-eliminated in Consolidated Reports)"
          labelClassName="sm:col-span-2"
        />
      </div>
      <ErpButton type="submit" disabled={submitting} className="mt-4">
        Create Account
      </ErpButton>
      </ErpFormSectionCard>
    </form>
  );
}
