"use client";

import { AlertTriangle, CheckCircle2, FlaskConical } from "lucide-react";
import { useState } from "react";
import {
  ErpButton,
  ErpFormField,
  ErpFormSectionCard,
  ErpInput,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpAsyncAction } from "@/components/erp/shared/hooks/useErpMutation";
import { ErpCallout } from "@/components/erp/shared/ui/ErpCallout";
import { validateVoucherCode } from "@/lib/workspace/client/crmClient";
import { formatIdr } from "@/lib/workspace/formatters";

interface VoucherSimulationResult {
  valid: boolean;
  message: string;
}

/**
 * Interactive dry-run card to test promo voucher eligibility and discount calculation.
 */
export function VoucherSimulatorCard() {
  const [testCode, setTestCode] = useState("");
  const [testAmount, setTestAmount] = useState("250000");
  const [testResult, setTestResult] = useState<VoucherSimulationResult | null>(null);
  const { submitting: testing, runAction } = useErpAsyncAction();

  const handleTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setTestResult(null);
    await runAction(
      () =>
        validateVoucherCode({
          code: testCode,
          order_amount: Number(testAmount) || 0,
        }),
      {
        errorFallback: "Voucher invalid.",
        onSuccess: (res) => {
          setTestResult({
            valid: true,
            message: `Valid! Discount ${formatIdr(res.validation.discount_amount)} → Net ${formatIdr(res.validation.net_amount)}`,
          });
        },
        onError: (message) => {
          setTestResult({ valid: false, message });
        },
      },
    );
  };

  return (
    <ErpFormSectionCard
      icon={FlaskConical}
      title="Simulate Checkout"
      description="Test voucher eligibility and net discount calculation against an order amount."
      className="space-y-3"
    >
      <form onSubmit={handleTest} className="grid grid-cols-1 gap-3 sm:grid-cols-12">
        <ErpFormField
          htmlFor="crm-voucher-test-code"
          label="Voucher Code"
          size="compact"
          required
          className="sm:col-span-5"
        >
          <ErpInput
            id="crm-voucher-test-code"
            name="test_code"
            sizeVariant="compact"
            mono
            required
            placeholder="Enter voucher code"
            value={testCode}
            onChange={(e) => setTestCode(e.target.value)}
            className="uppercase"
          />
        </ErpFormField>

        <ErpFormField
          htmlFor="crm-voucher-test-amount"
          label="Order Amount (IDR)"
          size="compact"
          required
          className="sm:col-span-4"
        >
          <ErpInput
            id="crm-voucher-test-amount"
            name="test_amount"
            type="number"
            min={0}
            sizeVariant="compact"
            mono
            required
            value={testAmount}
            onChange={(e) => setTestAmount(e.target.value)}
          />
        </ErpFormField>

        <div className="flex items-end sm:col-span-3">
          <ErpButton type="submit" variant="secondary" size="sm" fullWidth disabled={testing}>
            {testing ? "Validating..." : "Validate"}
          </ErpButton>
        </div>
      </form>

      {testResult ? (
        <ErpCallout
          tone={testResult.valid ? "success" : "danger"}
          size="sm"
          align="center"
          icon={
            testResult.valid ? (
              <CheckCircle2 className="size-4 shrink-0" aria-hidden />
            ) : (
              <AlertTriangle className="size-4 shrink-0" aria-hidden />
            )
          }
        >
          <span>{testResult.message}</span>
        </ErpCallout>
      ) : null}
    </ErpFormSectionCard>
  );
}
