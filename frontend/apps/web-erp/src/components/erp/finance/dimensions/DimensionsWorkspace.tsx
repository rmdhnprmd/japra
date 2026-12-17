"use client";

import type {
  CostCenterDto,
  CostCenterType,
  DepartmentDto,
} from "@japra/api-contract";
import { Archive, Building2, FolderKanban, Plus, Trash2 } from "lucide-react";
import { type FormEvent, useCallback, useState } from "react";
import { FinanceSubNav } from "@/components/erp/finance/FinanceSubNav";
import {
  ErpButton,
  ErpCtaPillButton,
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpRefreshButton } from "@/components/erp/shared/ui/ErpRefreshButton";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import {
  createCostCenter,
  createDepartment,
  deleteCostCenter,
  deleteDepartment,
  fetchCostCenters,
  fetchDepartments,
  updateCostCenter,
  updateDepartment,
} from "@/lib/workspace/workspaceClient";

type DimensionTab = "cost_centers" | "departments";

function DimensionsWorkspaceContent() {
  const { context, branchParam, feedback } = useErpWorkspaceBootstrap();
  const { handleApiError, setErrorMessage, setNotice } = feedback;

  const [activeTab, setActiveTab] = useState<DimensionTab>("cost_centers");
  const [costCenters, setCostCenters] = useState<CostCenterDto[]>([]);
  const [departments, setDepartments] = useState<DepartmentDto[]>([]);
  const [saving, setSaving] = useState(false);

  const [ccCode, setCcCode] = useState("");
  const [ccName, setCcName] = useState("");
  const [ccType, setCcType] = useState<CostCenterType>("COST_CENTER");
  const [ccDesc, setCcDesc] = useState("");

  const [deptCode, setDeptCode] = useState("");
  const [deptName, setDeptName] = useState("");
  const [deptDesc, setDeptDesc] = useState("");

  const perms = context?.user.permissions ?? [];
  const canManage =
    Boolean(context?.user.is_tenant_admin) ||
    perms.includes("finance.journal_create") ||
    perms.includes("finance.period_lock");

  const loadDimensions = useCallback(
    async (isCurrent: () => boolean) => {
      const [ccRes, deptRes] = await Promise.all([
        fetchCostCenters({ branch_id: branchParam }),
        fetchDepartments({ branch_id: branchParam }),
      ]);
      if (!isCurrent()) return;
      if (ccRes.ok && ccRes.data) {
        setCostCenters(ccRes.data.data);
      } else {
        handleApiError(ccRes, "Failed to load cost centers.");
      }
      if (deptRes.ok && deptRes.data) {
        setDepartments(deptRes.data.data);
      } else {
        handleApiError(deptRes, "Failed to load departments.");
      }
    },
    [branchParam, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadDimensions);

  async function handleCreateCostCenter(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!ccCode.trim() || !ccName.trim() || saving) return;
    setSaving(true);
    setErrorMessage(null);
    try {
      const res = await createCostCenter({
        branch_id: branchParam ?? undefined,
        code: ccCode.trim().toUpperCase(),
        name: ccName.trim(),
        center_type: ccType,
        description: ccDesc.trim() || undefined,
      });
      if (!res.ok) {
        handleApiError(res, "Failed to create cost center.");
        return;
      }
      setCcCode("");
      setCcName("");
      setCcDesc("");
      setNotice("Cost/Profit center created.");
      await reload();
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateDepartment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!deptCode.trim() || !deptName.trim() || saving) return;
    setSaving(true);
    setErrorMessage(null);
    try {
      const res = await createDepartment({
        branch_id: branchParam ?? undefined,
        code: deptCode.trim().toUpperCase(),
        name: deptName.trim(),
        description: deptDesc.trim() || undefined,
      });
      if (!res.ok) {
        handleApiError(res, "Failed to create department.");
        return;
      }
      setDeptCode("");
      setDeptName("");
      setDeptDesc("");
      setNotice("Department created.");
      await reload();
    } finally {
      setSaving(false);
    }
  }

  async function toggleCostCenterActive(item: CostCenterDto) {
    const res = await updateCostCenter(item.id, { is_active: !item.is_active });
    if (!res.ok) {
      handleApiError(res, "Failed to update cost center status.");
      return;
    }
    setNotice(
      `${item.code} ${item.is_active ? "archived" : "activated"}.`,
    );
    await reload();
  }

  async function removeCostCenter(item: CostCenterDto) {
    const res = await deleteCostCenter(item.id);
    if (!res.ok) {
      handleApiError(res, "Failed to delete cost center.");
      return;
    }
    setNotice(`Cost center ${item.code} deleted.`);
    await reload();
  }

  async function toggleDepartmentActive(item: DepartmentDto) {
    const res = await updateDepartment(item.id, { is_active: !item.is_active });
    if (!res.ok) {
      handleApiError(res, "Failed to update department status.");
      return;
    }
    setNotice(
      `${item.code} ${item.is_active ? "archived" : "activated"}.`,
    );
    await reload();
  }

  async function removeDepartment(item: DepartmentDto) {
    const res = await deleteDepartment(item.id);
    if (!res.ok) {
      handleApiError(res, "Failed to delete department.");
      return;
    }
    setNotice(`Department ${item.code} deleted.`);
    await reload();
  }

  return (
    <ErpListWorkspaceShell<DimensionTab>
      title="Analytic Dimensions (Cost Centers & Departments)"
      description="Configure Cost Centers, Profit Centers, and Departments for GL journal tagging and filtered P&L / Account Ledger reporting."
      subNav={<FinanceSubNav />}
      headerActions={
        <ErpRefreshButton
          onClick={() => void reload()}
          refreshing={loading}
        />
      }
      tabs={{
        ariaLabel: "Analytic dimension tabs",
        activeKey: activeTab,
        onChange: setActiveTab,
        items: [
          {
            key: "cost_centers",
            label: "Cost & Profit Centers",
            count: costCenters.length,
          },
          {
            key: "departments",
            label: "Departments",
            count: departments.length,
          },
        ],
      }}
      feedback={feedback}
      loading={loading}
      loadingMessage="Loading analytic dimensions..."
      className="space-y-6"
    >
      {activeTab === "cost_centers" ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {canManage ? (
            <form
              onSubmit={(e) => void handleCreateCostCenter(e)}
              className="lg:col-span-4 rounded-xl border border-border/70 bg-card p-5 space-y-4 h-fit"
            >
              <div className="flex items-center gap-2 text-sm font-semibold">
                <FolderKanban className="h-4 w-4 text-primary" />
                <span>New Cost / Profit Center</span>
              </div>
              <ErpFormField label="Code" htmlFor="cc-code" required>
                <ErpInput
                  id="cc-code"
                  value={ccCode}
                  onChange={(e) => setCcCode(e.target.value)}
                  placeholder="e.g. CC-OPS-01"
                  maxLength={32}
                  required
                />
              </ErpFormField>
              <ErpFormField label="Name" htmlFor="cc-name" required>
                <ErpInput
                  id="cc-name"
                  value={ccName}
                  onChange={(e) => setCcName(e.target.value)}
                  placeholder="e.g. Operations Jakarta"
                  maxLength={120}
                  required
                />
              </ErpFormField>
              <ErpFormField label="Center Type" htmlFor="cc-type" required>
                <ErpSelect
                  id="cc-type"
                  value={ccType}
                  onChange={(e) => setCcType(e.target.value as CostCenterType)}
                >
                  <option value="COST_CENTER">Cost Center</option>
                  <option value="PROFIT_CENTER">Profit Center</option>
                </ErpSelect>
              </ErpFormField>
              <ErpFormField label="Description" htmlFor="cc-desc">
                <ErpInput
                  id="cc-desc"
                  value={ccDesc}
                  onChange={(e) => setCcDesc(e.target.value)}
                  placeholder="Optional note..."
                  maxLength={500}
                />
              </ErpFormField>
              <ErpCtaPillButton
                type="submit"
                disabled={saving || !ccCode.trim() || !ccName.trim()}
                className="w-full justify-center"
              >
                <Plus className="h-4 w-4" />
                <span>{saving ? "Saving..." : "Add Center"}</span>
              </ErpCtaPillButton>
            </form>
          ) : null}

          <div
            className={
              canManage
                ? "lg:col-span-8 rounded-xl border border-border/70 bg-card overflow-hidden"
                : "lg:col-span-12 rounded-xl border border-border/70 bg-card overflow-hidden"
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-border/60 bg-muted/30 text-left text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Name</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Branch</th>
                    <th className="px-4 py-3">Status</th>
                    {canManage ? <th className="px-4 py-3 text-right">Actions</th> : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {costCenters.length === 0 ? (
                    <tr>
                      <td
                        colSpan={canManage ? 6 : 5}
                        className="px-4 py-8 text-center text-muted-foreground"
                      >
                        No cost centers or profit centers configured yet.
                      </td>
                    </tr>
                  ) : (
                    costCenters.map((cc) => (
                      <tr key={cc.id} className="hover:bg-muted/20">
                        <td className="px-4 py-3 font-mono text-xs font-semibold">
                          {cc.code}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium">{cc.name}</div>
                          {cc.description ? (
                            <div className="text-xs text-muted-foreground">
                              {cc.description}
                            </div>
                          ) : null}
                        </td>
                        <td className="px-4 py-3">
                          <ErpStatusBadge
                            tone={
                              cc.center_type === "PROFIT_CENTER"
                                ? "mint"
                                : "sky"
                            }
                          >
                            {cc.center_type === "PROFIT_CENTER"
                              ? "PROFIT CENTER"
                              : "COST CENTER"}
                          </ErpStatusBadge>
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {cc.branch_name ?? "All Branches"}
                        </td>
                        <td className="px-4 py-3">
                          <ErpStatusBadge tone={cc.is_active ? "mint" : "neutral"}>
                            {cc.is_active ? "ACTIVE" : "ARCHIVED"}
                          </ErpStatusBadge>
                        </td>
                        {canManage ? (
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <ErpButton
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => void toggleCostCenterActive(cc)}
                              >
                                <Archive className="h-3.5 w-3.5" />
                                <span>{cc.is_active ? "Archive" : "Activate"}</span>
                              </ErpButton>
                              <ErpButton
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => void removeCostCenter(cc)}
                              >
                                <Trash2 className="h-3.5 w-3.5 text-destructive" />
                              </ErpButton>
                            </div>
                          </td>
                        ) : null}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {canManage ? (
            <form
              onSubmit={(e) => void handleCreateDepartment(e)}
              className="lg:col-span-4 rounded-xl border border-border/70 bg-card p-5 space-y-4 h-fit"
            >
              <div className="flex items-center gap-2 text-sm font-semibold">
                <Building2 className="h-4 w-4 text-primary" />
                <span>New Department</span>
              </div>
              <ErpFormField label="Code" htmlFor="dept-code" required>
                <ErpInput
                  id="dept-code"
                  value={deptCode}
                  onChange={(e) => setDeptCode(e.target.value)}
                  placeholder="e.g. DEPT-FIN"
                  maxLength={32}
                  required
                />
              </ErpFormField>
              <ErpFormField label="Name" htmlFor="dept-name" required>
                <ErpInput
                  id="dept-name"
                  value={deptName}
                  onChange={(e) => setDeptName(e.target.value)}
                  placeholder="e.g. Finance & Accounting"
                  maxLength={120}
                  required
                />
              </ErpFormField>
              <ErpFormField label="Description" htmlFor="dept-desc">
                <ErpInput
                  id="dept-desc"
                  value={deptDesc}
                  onChange={(e) => setDeptDesc(e.target.value)}
                  placeholder="Optional note..."
                  maxLength={500}
                />
              </ErpFormField>
              <ErpCtaPillButton
                type="submit"
                disabled={saving || !deptCode.trim() || !deptName.trim()}
                className="w-full justify-center"
              >
                <Plus className="h-4 w-4" />
                <span>{saving ? "Saving..." : "Add Department"}</span>
              </ErpCtaPillButton>
            </form>
          ) : null}

          <div
            className={
              canManage
                ? "lg:col-span-8 rounded-xl border border-border/70 bg-card overflow-hidden"
                : "lg:col-span-12 rounded-xl border border-border/70 bg-card overflow-hidden"
            }
          >
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-border/60 bg-muted/30 text-left text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Name</th>
                    <th className="px-4 py-3">Branch</th>
                    <th className="px-4 py-3">Status</th>
                    {canManage ? <th className="px-4 py-3 text-right">Actions</th> : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {departments.length === 0 ? (
                    <tr>
                      <td
                        colSpan={canManage ? 5 : 4}
                        className="px-4 py-8 text-center text-muted-foreground"
                      >
                        No departments configured yet.
                      </td>
                    </tr>
                  ) : (
                    departments.map((dept) => (
                      <tr key={dept.id} className="hover:bg-muted/20">
                        <td className="px-4 py-3 font-mono text-xs font-semibold">
                          {dept.code}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium">{dept.name}</div>
                          {dept.description ? (
                            <div className="text-xs text-muted-foreground">
                              {dept.description}
                            </div>
                          ) : null}
                        </td>
                        <td className="px-4 py-3 text-xs text-muted-foreground">
                          {dept.branch_name ?? "All Branches"}
                        </td>
                        <td className="px-4 py-3">
                          <ErpStatusBadge tone={dept.is_active ? "mint" : "neutral"}>
                            {dept.is_active ? "ACTIVE" : "ARCHIVED"}
                          </ErpStatusBadge>
                        </td>
                        {canManage ? (
                          <td className="px-4 py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <ErpButton
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => void toggleDepartmentActive(dept)}
                              >
                                <Archive className="h-3.5 w-3.5" />
                                <span>{dept.is_active ? "Archive" : "Activate"}</span>
                              </ErpButton>
                              <ErpButton
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => void removeDepartment(dept)}
                              >
                                <Trash2 className="h-3.5 w-3.5 text-destructive" />
                              </ErpButton>
                            </div>
                          </td>
                        ) : null}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </ErpListWorkspaceShell>
  );
}

export function DimensionsWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading analytic dimensions...">
      <DimensionsWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
