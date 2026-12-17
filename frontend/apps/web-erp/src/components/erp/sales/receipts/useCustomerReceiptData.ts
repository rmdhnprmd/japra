"use client";

import type {
  CashBankAccountDto,
  CustomerDto,
  CustomerReceiptContextOpenInvoiceDto,
  CustomerReceiptContextOrderDto,
} from "@japra/api-contract";
import { useEffect, useState } from "react";
import type { useErpFeedback } from "@/components/erp/shared/hooks/useErpFeedback";
import {
  fetchCashBankOverview,
  fetchCustomerReceiptContext,
  fetchCustomers,
} from "@/lib/workspace/workspaceClient";

interface UseCustomerReceiptDataParams {
  effectiveBranchId: string;
  customerId: string;
  initialSoId: string;
  handleApiError: ReturnType<typeof useErpFeedback>["handleApiError"];
  onResetAllocations: () => void;
}

export function useCustomerReceiptData({
  effectiveBranchId,
  customerId,
  initialSoId,
  handleApiError,
  onResetAllocations,
}: UseCustomerReceiptDataParams) {
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [accounts, setAccounts] = useState<CashBankAccountDto[]>([]);
  const [cashBankAccountId, setCashBankAccountId] = useState("");
  const [loadingMaster, setLoadingMaster] = useState(true);

  const [loadingContext, setLoadingContext] = useState(false);
  const [openInvoices, setOpenInvoices] = useState<
    CustomerReceiptContextOpenInvoiceDto[]
  >([]);
  const [activeOrders, setActiveOrders] = useState<
    CustomerReceiptContextOrderDto[]
  >([]);
  const [salesOrderId, setSalesOrderId] = useState(initialSoId);

  useEffect(() => {
    let active = true;
    async function loadMaster() {
      setLoadingMaster(true);
      const [custRes, cbRes] = await Promise.all([
        fetchCustomers({ status: "active" }),
        effectiveBranchId
          ? fetchCashBankOverview(effectiveBranchId)
          : Promise.resolve(null),
      ]);
      if (!active) return;

      if (custRes.ok && custRes.data) {
        setCustomers(custRes.data.data);
      } else {
        handleApiError(custRes.data, "Failed to load customers.");
      }

      if (cbRes && cbRes.ok && cbRes.data) {
        const activeAccounts = cbRes.data.accounts.filter(
          (a) => a.is_active !== false,
        );
        setAccounts(activeAccounts);
        setCashBankAccountId((prev) =>
          activeAccounts.some((a) => a.id === prev)
            ? prev
            : (activeAccounts[0]?.id ?? ""),
        );
      } else {
        setAccounts([]);
        setCashBankAccountId("");
      }

      setLoadingMaster(false);
    }

    void loadMaster();
    return () => {
      active = false;
    };
  }, [effectiveBranchId, handleApiError]);

  useEffect(() => {
    let active = true;
    async function loadCustomerContext() {
      if (!customerId || !effectiveBranchId) {
        setOpenInvoices([]);
        setActiveOrders([]);
        onResetAllocations();
        return;
      }

      setLoadingContext(true);
      const res = await fetchCustomerReceiptContext(
        customerId,
        effectiveBranchId,
      );
      if (!active) return;

      if (res.ok && res.data) {
        setOpenInvoices(res.data.data.open_invoices);
        setActiveOrders(res.data.data.active_sales_orders);
        onResetAllocations();
        setSalesOrderId((prev) =>
          res.data?.data.active_sales_orders.some((so) => so.id === prev)
            ? prev
            : "",
        );
      } else {
        setOpenInvoices([]);
        setActiveOrders([]);
        handleApiError(
          res.data,
          "Failed to load customer open invoices and sales orders.",
        );
      }
      setLoadingContext(false);
    }

    void loadCustomerContext();
    return () => {
      active = false;
    };
  }, [customerId, effectiveBranchId, handleApiError, onResetAllocations]);

  return {
    customers,
    accounts,
    cashBankAccountId,
    setCashBankAccountId,
    loadingMaster,
    loadingContext,
    openInvoices,
    activeOrders,
    salesOrderId,
    setSalesOrderId,
  };
}
