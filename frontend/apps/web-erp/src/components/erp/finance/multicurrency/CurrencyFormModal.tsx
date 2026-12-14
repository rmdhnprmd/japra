"use client";

import type { TenantCurrencyRecord } from "@japra/api-contract";
import { Check, Coins, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import type { SaveCurrencyInput } from "@/components/erp/finance/multicurrency/useMultiCurrencyWorkspace";
import {
  ERP_SPLIT_INPUT_CLASS,
  ErpSplitFormCanvas,
} from "@/components/erp/shared/documents/ErpSplitCreateShell";
import {
  ErpFormField,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { ErpSheetModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import { ErpGovernanceNote } from "@/components/erp/shared/ui/ErpGovernanceNote";

interface CurrencyFormModalProps {
  open: boolean;
  editingCurrency?: TenantCurrencyRecord | null;
  onClose: () => void;
  submitting: boolean;
  onSubmit: (
    input: SaveCurrencyInput,
    editingId?: string,
  ) => Promise<boolean>;
}

/**
 * Quiet-luxury sheet modal to add or update an ISO 4217 workspace currency.
 */
export function CurrencyFormModal({
  open,
  editingCurrency = null,
  onClose,
  submitting,
  onSubmit,
}: CurrencyFormModalProps) {
  const [code, setCode] = useState("USD");
  const [name, setName] = useState("US Dollar");
  const [symbol, setSymbol] = useState("$");
  const [prevEditing, setPrevEditing] = useState<TenantCurrencyRecord | null>(null);
  const [prevOpen, setPrevOpen] = useState(false);

  if (open !== prevOpen || editingCurrency !== prevEditing) {
    setPrevOpen(open);
    setPrevEditing(editingCurrency);
    if (open) {
      if (editingCurrency) {
        setCode(editingCurrency.currency_code);
        setName(editingCurrency.name);
        setSymbol(editingCurrency.symbol);
      } else {
        setCode("USD");
        setName("US Dollar");
        setSymbol("$");
      }
    }
  }

  const isEditing = Boolean(editingCurrency);
  const normalizedCode = code.trim().toUpperCase();
  const isValid = normalizedCode.length === 3 && name.trim().length > 0;

  function resetForm() {
    setCode("USD");
    setName("US Dollar");
    setSymbol("$");
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!isValid || submitting) return;
    const ok = await onSubmit(
      {
        currency_code: normalizedCode,
        name: name.trim(),
        symbol: symbol.trim() || undefined,
      },
      editingCurrency?.id,
    );
    if (ok) {
      onClose();
    }
  }

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      onExited={resetForm}
      title={isEditing ? `Edit Currency · ${normalizedCode}` : "Add Currency"}
      titleId="mc-currency-modal-title"
      subtitle={
        isEditing
          ? "Update display name or symbol without altering historical FX postings."
          : "Register an ISO 4217 currency for foreign-currency posting."
      }
      panelClassName="w-full max-w-lg"
      onSubmit={handleSubmit}
      submitting={submitting}
      submitDisabled={!isValid}
      submitVariant="cta"
      submitIcon={
        isEditing ? (
          <Check className="size-3.5" aria-hidden />
        ) : (
          <Plus className="size-3.5" aria-hidden />
        )
      }
      submitLabel={
        submitting
          ? "Saving..."
          : isEditing
            ? "Save Changes"
            : "Save Currency"
      }
      footerLeading="2 decimal places · ISO 4217"
    >
      <ErpSplitFormCanvas className="px-5 py-5 sm:px-7 sm:py-6 lg:px-7 lg:py-6">
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <ErpFormField
              htmlFor="mc-currency-code"
              label="ISO Code"
              required
              labelAction={
                <span className="font-mono text-[11px] text-muted">
                  {isEditing ? "Locked" : "3 letters"}
                </span>
              }
            >
              <ErpInput
                id="mc-currency-code"
                name="currency_code"
                required
                noMargin
                mono
                maxLength={3}
                placeholder="USD"
                value={code}
                disabled={submitting || isEditing}
                onChange={(e) => setCode(e.target.value)}
                className={`${ERP_SPLIT_INPUT_CLASS} uppercase`}
              />
            </ErpFormField>

            <ErpFormField htmlFor="mc-currency-symbol" label="Symbol">
              <ErpInput
                id="mc-currency-symbol"
                name="symbol"
                noMargin
                mono
                placeholder="$"
                value={symbol}
                disabled={submitting}
                onChange={(e) => setSymbol(e.target.value)}
                className={ERP_SPLIT_INPUT_CLASS}
              />
            </ErpFormField>
          </div>

          <ErpFormField htmlFor="mc-currency-name" label="Currency Name" required>
            <ErpInput
              id="mc-currency-name"
              name="name"
              required
              noMargin
              placeholder="US Dollar"
              value={name}
              disabled={submitting}
              onChange={(e) => setName(e.target.value)}
              className={ERP_SPLIT_INPUT_CLASS}
            />
          </ErpFormField>

          <ErpGovernanceNote
            icon={Coins}
            tone="muted"
            title="Idempotent by ISO Code"
          >
            Saving an existing ISO code updates its display name and symbol without
            affecting historical posted exchange rates or FX ledgers.
          </ErpGovernanceNote>
        </div>
      </ErpSplitFormCanvas>
    </ErpSheetModal>
  );
}
