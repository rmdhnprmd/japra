"use client";

import type { ProjectSummaryDto } from "@japra/api-contract";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { fetchProjects } from "@/lib/workspace/client/projectsClient";
import { JOURNAL_ROUTES } from "@/components/erp/finance/journals/journalUtils";
import {
  MANUAL_JOURNAL_MIN_LINES,
  buildSubmitManualJournalPayload,
  evaluateManualJournalReadiness,
  validateManualJournalForm,
} from "@/components/erp/finance/journals/manualJournalFormUtils";
import {
  useFinanceCoaOptions,
  useFinanceLedgerLines,
} from "@/components/erp/finance/useFinanceLedgerLines";
import { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import { useErpMutation } from "@/components/erp/shared/hooks/useErpMutation";
import { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";
import {
  fetchJournalDetail,
  submitManualJournal,
} from "@/lib/workspace/workspaceClient";

export function useCreateManualJournal() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const duplicateId = searchParams.get("duplicate");
  const appliedDuplicateRef = useRef<string | null>(null);

  const branchScope = useModuleBranchScope("finance");
  const feedback = useErpFeedback();
  const { setNotice, handleApiError } = feedback;
  const { submitting, executeMutation } = useErpMutation(feedback);

  const [postingDate, setPostingDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [description, setDescription] = useState("");
  const [dimensions, setDimensions] = useState({
    costCenterId: "",
    departmentId: "",
    projectId: "",
  });
  const [projects, setProjects] = useState<ProjectSummaryDto[]>([]);

  const effectiveBranchId =
    branchScope.effectiveBranchId || branchScope.branchParam;

  useEffect(() => {
    let active = true;
    void fetchProjects({ branch_id: effectiveBranchId || undefined }).then((res) => {
      if (active && res.ok && res.data) {
        setProjects(res.data.projects);
      }
    });
    return () => {
      active = false;
    };
  }, [effectiveBranchId]);

  const { coas, loading: loadingMaster } = useFinanceCoaOptions(
    effectiveBranchId,
    handleApiError,
  );

  const ledger = useFinanceLedgerLines({
    initialCount: MANUAL_JOURNAL_MIN_LINES,
    minLines: MANUAL_JOURNAL_MIN_LINES,
    keyPrefix: "line",
  });
  const { replaceLines } = ledger;

  useEffect(() => {
    if (!duplicateId || appliedDuplicateRef.current === duplicateId) {
      return;
    }

    let cancelled = false;
    void fetchJournalDetail(duplicateId).then((res) => {
      if (cancelled) return;
      if (!res.ok || !res.data?.data) {
        handleApiError(res.data, "Failed to load source journal to duplicate.");
        return;
      }

      const source = res.data.data;
      appliedDuplicateRef.current = duplicateId;
      setDescription(source.description ? `Copy of ${source.description}` : "");
      replaceLines(
        source.lines.map((line, idx) => ({
          key: `dup-${idx + 1}`,
          coa_code: line.coa_code ?? "",
          debit: line.debit > 0 ? String(line.debit) : "",
          credit: line.credit > 0 ? String(line.credit) : "",
          memo: line.memo ?? "",
        })),
      );
      setNotice(
        `Prefilled from ${source.journal_number}. Review posting date and amounts before submitting.`,
      );
    });

    return () => {
      cancelled = true;
    };
  }, [duplicateId, handleApiError, replaceLines, setNotice]);

  const selectedBranch = useMemo(
    () =>
      branchScope.activeBranches.find(
        (branch) => branch.id === branchScope.effectiveBranchId,
      ) ?? null,
    [branchScope.activeBranches, branchScope.effectiveBranchId],
  );

  const hasDuplicateSingleCoa =
    ledger.lines.every((line) => Boolean(line.coa_code)) &&
    ledger.totals.distinctCoaCount < 2;

  const readiness = useMemo(
    () =>
      evaluateManualJournalReadiness({
        postingDate,
        description,
        lines: ledger.lines,
        totals: ledger.totals,
        hasDuplicateSingleCoa,
      }),
    [
      postingDate,
      description,
      ledger.lines,
      ledger.totals,
      hasDuplicateSingleCoa,
    ],
  );

  const handleAutoBalanceLine = useCallback(
    (key: string) => {
      if (
        ledger.totals.difference <= 0 ||
        ledger.totals.offsetSide === "BALANCED"
      ) {
        return;
      }

      const amountStr = String(Number(ledger.totals.difference.toFixed(2)));
      if (ledger.totals.offsetSide === "DEBIT") {
        ledger.handleDebitChange(key, amountStr);
      } else if (ledger.totals.offsetSide === "CREDIT") {
        ledger.handleCreditChange(key, amountStr);
      }
    },
    [ledger],
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();

    const validationError = validateManualJournalForm({
      description,
      lines: ledger.lines,
      totals: ledger.totals,
    });
    if (validationError) {
      feedback.setErrorMessage(validationError);
      return;
    }

    const payload = buildSubmitManualJournalPayload({
      branchId: effectiveBranchId,
      postingDate,
      description,
      lines: ledger.lines,
      dimensions,
    });

    await executeMutation(() => submitManualJournal(payload), {
      errorFallback: "Failed to submit manual journal.",
      onSuccess: () => {
        router.push(`${JOURNAL_ROUTES.list}?submitted_manual_journal=1`);
      },
    });
  }

  return {
    branchScope,
    selectedBranch,
    feedback,
    submitting,
    coas,
    projects,
    loadingMaster,
    postingDate,
    setPostingDate,
    description,
    setDescription,
    dimensions,
    setDimensions,
    ledger,
    hasDuplicateSingleCoa,
    readiness,
    handleAutoBalanceLine,
    handleSubmit,
  };
}
