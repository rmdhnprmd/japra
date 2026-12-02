"use client";

import type { BusinessUnitType, UnitsIndexResponseDto } from "@japra/api-contract";
import { Building2, Plus } from "lucide-react";
import { type FormEvent, useState } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { formatEnumLabel } from "@/lib/workspace/formatters";
import { createBusinessUnit } from "@/lib/workspace/workspaceClient";

const UNIT_TYPES: BusinessUnitType[] = ["RETAIL", "SERVICES", "MANUFACTURING", "AGENCY"];

interface CreateUnitFormProps {
  quotas?: UnitsIndexResponseDto["quotas"];
  onBeforeSubmit: () => void;
  onError: (data: unknown, fallback: string) => void;
  onCreated: () => Promise<void> | void;
}

export function CreateUnitForm({
  quotas,
  onBeforeSubmit,
  onError,
  onCreated,
}: CreateUnitFormProps) {
  const { submitting: isPending, runMutation } = useErpMutation(undefined, {
    onBefore: onBeforeSubmit,
  });
  const [unitName, setUnitName] = useState("");
  const [unitType, setUnitType] = useState<BusinessUnitType>("RETAIL");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    await runMutation(() => createBusinessUnit({ name: unitName, unit_type: unitType }), {
      errorFallback: "Failed to add business unit.",
      onError: (res) => onError(res.data, "Failed to add business unit."),
      onSuccess: async () => {
        setUnitName("");
        await onCreated();
      },
    });
  }

  return (
    <form onSubmit={handleSubmit}>
      <ErpFormSectionCard
        icon={Building2}
        title="Add Business Unit"
        headerBorder={false}
        className="space-y-3"
      >
      <div className="grid gap-3 sm:grid-cols-2">
        <ErpFormField htmlFor="create-bu-name" label="Business Unit Name" size="compact" labelTone="muted" required>
          <ErpInput
            id="create-bu-name"
            type="text"
            required
            value={unitName}
            onChange={(e) => setUnitName(e.target.value)}
            placeholder="e.g., Jakarta Retail"
          />
        </ErpFormField>

        <ErpFormField htmlFor="create-bu-type" label="Business Unit Type" size="compact" labelTone="muted">
          <ErpSelect
            id="create-bu-type"
            value={unitType}
            onChange={(e) => setUnitType(e.target.value as BusinessUnitType)}
          >
            {UNIT_TYPES.map((type) => (
              <option key={type} value={type}>
                {formatEnumLabel(type)}
                {quotas && !quotas.allowed_unit_types.includes(type) ? " (Business+)" : ""}
              </option>
            ))}
          </ErpSelect>
        </ErpFormField>
      </div>
      <ErpButton type="submit" variant="cta" disabled={isPending}>
        <Plus className="size-3.5" aria-hidden />
        <span>Save Business Unit</span>
      </ErpButton>
      </ErpFormSectionCard>
    </form>
  );
}
