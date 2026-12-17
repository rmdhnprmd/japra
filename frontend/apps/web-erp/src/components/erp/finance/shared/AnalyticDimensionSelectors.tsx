"use client";

import type {
  CostCenterDto,
  DepartmentDto,
  ProjectSummaryDto,
} from "@japra/api-contract";
import { useEffect, useState } from "react";
import {
  ErpFormField,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { fetchProjects } from "@/lib/workspace/client/projectsClient";
import {
  fetchCostCenters,
  fetchDepartments,
} from "@/lib/workspace/workspaceClient";

export interface AnalyticDimensionSelection {
  costCenterId: string;
  departmentId: string;
  projectId: string;
}

interface AnalyticDimensionSelectorsProps {
  branchId?: string | null;
  value: AnalyticDimensionSelection;
  onChange: (next: AnalyticDimensionSelection) => void;
  idPrefix?: string;
  compact?: boolean;
}

export function AnalyticDimensionSelectors({
  branchId,
  value,
  onChange,
  idPrefix = "dim",
  compact = false,
}: AnalyticDimensionSelectorsProps) {
  const [costCenters, setCostCenters] = useState<CostCenterDto[]>([]);
  const [departments, setDepartments] = useState<DepartmentDto[]>([]);
  const [projects, setProjects] = useState<ProjectSummaryDto[]>([]);

  useEffect(() => {
    let active = true;
    void Promise.all([
      fetchCostCenters({ branch_id: branchId, active_only: true }),
      fetchDepartments({ branch_id: branchId, active_only: true }),
      fetchProjects({ branch_id: branchId || undefined }),
    ]).then(([ccRes, deptRes, prjRes]) => {
      if (!active) return;
      if (ccRes.ok && ccRes.data) setCostCenters(ccRes.data.data);
      if (deptRes.ok && deptRes.data) setDepartments(deptRes.data.data);
      if (prjRes.ok && prjRes.data) setProjects(prjRes.data.projects);
    });
    return () => {
      active = false;
    };
  }, [branchId]);

  const wrapperClass = compact
    ? "flex flex-wrap items-center gap-2"
    : "grid grid-cols-1 gap-3 sm:grid-cols-3";

  if (compact) {
    return (
      <div className={wrapperClass}>
        <ErpSelect
          aria-label="Filter Cost Center"
          value={value.costCenterId}
          onChange={(e) =>
            onChange({ ...value, costCenterId: e.target.value })
          }
          className="h-8 text-xs w-44"
        >
          <option value="">All Cost Centers</option>
          {costCenters.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code} · {c.name}
            </option>
          ))}
        </ErpSelect>
        <ErpSelect
          aria-label="Filter Department"
          value={value.departmentId}
          onChange={(e) =>
            onChange({ ...value, departmentId: e.target.value })
          }
          className="h-8 text-xs w-44"
        >
          <option value="">All Departments</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.code} · {d.name}
            </option>
          ))}
        </ErpSelect>
        <ErpSelect
          aria-label="Filter Project"
          value={value.projectId}
          onChange={(e) => onChange({ ...value, projectId: e.target.value })}
          className="h-8 text-xs w-44"
        >
          <option value="">All Projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.project_code} · {p.name}
            </option>
          ))}
        </ErpSelect>
      </div>
    );
  }

  return (
    <div className={wrapperClass}>
      <ErpFormField label="Cost / Profit Center" htmlFor={`${idPrefix}-cc`}>
        <ErpSelect
          id={`${idPrefix}-cc`}
          value={value.costCenterId}
          onChange={(e) =>
            onChange({ ...value, costCenterId: e.target.value })
          }
        >
          <option value="">— None —</option>
          {costCenters.map((c) => (
            <option key={c.id} value={c.id}>
              {c.code} · {c.name}
            </option>
          ))}
        </ErpSelect>
      </ErpFormField>
      <ErpFormField label="Department" htmlFor={`${idPrefix}-dept`}>
        <ErpSelect
          id={`${idPrefix}-dept`}
          value={value.departmentId}
          onChange={(e) =>
            onChange({ ...value, departmentId: e.target.value })
          }
        >
          <option value="">— None —</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>
              {d.code} · {d.name}
            </option>
          ))}
        </ErpSelect>
      </ErpFormField>
      <ErpFormField label="Project" htmlFor={`${idPrefix}-prj`}>
        <ErpSelect
          id={`${idPrefix}-prj`}
          value={value.projectId}
          onChange={(e) => onChange({ ...value, projectId: e.target.value })}
        >
          <option value="">— None —</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.project_code} · {p.name}
            </option>
          ))}
        </ErpSelect>
      </ErpFormField>
    </div>
  );
}
