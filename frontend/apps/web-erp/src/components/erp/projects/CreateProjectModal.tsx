"use client";

import type { ProjectsOverviewResponse } from "@japra/api-contract";
import { useState } from "react";
import {
  ErpFormField,
  ErpInput,
  ErpSelect,
  ErpTextarea,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { ErpSheetModal } from "@/components/erp/shared/overlays/ErpSheetModal";
import { createProject } from "@/lib/workspace/client/projectsClient";

interface CreateProjectModalProps {
  open: boolean;
  onClose: () => void;
  lookups: ProjectsOverviewResponse["lookups"];
  branches: Array<{ id: string; name: string }>;
  defaultBranchId: string;
  showBranchSelect: boolean;
  onCreated: (projectId: string, code: string) => Promise<void>;
}

export function CreateProjectModal({
  open,
  onClose,
  lookups,
  branches,
  defaultBranchId,
  showBranchSelect,
  onCreated,
}: CreateProjectModalProps) {
  const [branchId, setBranchId] = useState(defaultBranchId);
  const [name, setName] = useState("");
  const [projectCode, setProjectCode] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [salesOrderId, setSalesOrderId] = useState("");
  const [contractRef, setContractRef] = useState("");
  const [budgetHours, setBudgetHours] = useState("120");
  const [costBudgetAmount, setCostBudgetAmount] = useState("15000000");
  const [contractValue, setContractValue] = useState("25000000");
  const [hourlyRate, setHourlyRate] = useState("250000");
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState("");
  const [description, setDescription] = useState("");
  const { submitting, errorMessage, runMutation } = useErpMutation();

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    await runMutation(
      () =>
        createProject({
          branch_id: branchId || defaultBranchId || undefined,
          name: name.trim(),
          project_code: projectCode.trim() || undefined,
          customer_id: customerId || null,
          sales_order_id: salesOrderId || null,
          contract_reference: contractRef.trim() || undefined,
          budget_hours: Number(budgetHours) || 0,
          cost_budget_amount: Number(costBudgetAmount) || 0,
          contract_value: Number(contractValue) || 0,
          default_hourly_rate: Number(hourlyRate) || 0,
          start_date: startDate || undefined,
          due_date: dueDate || undefined,
          description: description.trim() || undefined,
        }),
      {
        errorFallback: "Failed to create project.",
        onSuccess: async (res) => {
          setName("");
          setProjectCode("");
          setDescription("");
          await onCreated(res.data.project.id, res.data.project.project_code);
          onClose();
        },
      },
    );
  }

  return (
    <ErpSheetModal
      open={open}
      onClose={onClose}
      titleId="create-project-modal-title"
      title="New Client Project"
      subtitle="Initialize project budget, contract reference, and billing baseline."
      closeDisabled={submitting}
      panelClassName="w-full max-w-2xl"
      bodyClassName="px-5 py-5 sm:px-7 sm:py-6"
      errorMessage={errorMessage}
      onSubmit={handleSubmit}
      submitting={submitting}
      submitLabel="Create Project"
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <ErpFormField label="Project Name" required>
            <ErpInput
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              placeholder="e.g. ERP Implementation Phase 1"
            />
          </ErpFormField>
          <ErpFormField label="Project Code (optional)">
            <ErpInput
              mono
              value={projectCode}
              onChange={(e) => setProjectCode(e.target.value)}
              placeholder="Auto PRJ-YYYYMM-XXXX"
            />
          </ErpFormField>
          {showBranchSelect && branches.length > 1 ? (
            <ErpFormField label="Branch">
              <ErpSelect value={branchId || defaultBranchId} onChange={(e) => setBranchId(e.target.value)}>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </ErpSelect>
            </ErpFormField>
          ) : null}
          <ErpFormField label="Client / Customer">
            <ErpSelect value={customerId} onChange={(e) => setCustomerId(e.target.value)}>
              <option value="">No linked customer</option>
              {lookups.customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.name}
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>
          <ErpFormField label="Sales Order Reference">
            <ErpSelect value={salesOrderId} onChange={(e) => setSalesOrderId(e.target.value)}>
              <option value="">No linked SO</option>
              {lookups.sales_orders.map((so) => (
                <option key={so.id} value={so.id}>
                  {so.so_number} ({so.status})
                </option>
              ))}
            </ErpSelect>
          </ErpFormField>
          <ErpFormField label="Contract Reference">
            <ErpInput
              value={contractRef}
              onChange={(e) => setContractRef(e.target.value)}
              placeholder="e.g. CTR-2026-009"
            />
          </ErpFormField>
          <ErpFormField label="Budget Hours">
            <ErpInput
              mono
              type="number"
              step="0.5"
              min="0"
              value={budgetHours}
              onChange={(e) => setBudgetHours(e.target.value)}
            />
          </ErpFormField>
          <ErpFormField label="Cost Budget (IDR)">
            <ErpInput
              mono
              type="number"
              step="1000"
              min="0"
              value={costBudgetAmount}
              onChange={(e) => setCostBudgetAmount(e.target.value)}
            />
          </ErpFormField>
          <ErpFormField label="Contract Value (IDR)">
            <ErpInput
              mono
              type="number"
              step="1000"
              min="0"
              value={contractValue}
              onChange={(e) => setContractValue(e.target.value)}
            />
          </ErpFormField>
          <ErpFormField label="Default Hourly Rate (IDR)">
            <ErpInput
              mono
              type="number"
              step="1000"
              min="0"
              value={hourlyRate}
              onChange={(e) => setHourlyRate(e.target.value)}
            />
          </ErpFormField>
          <ErpFormField label="Start Date">
            <ErpInput type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </ErpFormField>
          <ErpFormField label="Target Due Date">
            <ErpInput type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </ErpFormField>
        </div>
        <ErpFormField label="Scope & Notes">
          <ErpTextarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Deliverables overview, SLA commitments..."
          />
        </ErpFormField>
      </div>
    </ErpSheetModal>
  );
}
