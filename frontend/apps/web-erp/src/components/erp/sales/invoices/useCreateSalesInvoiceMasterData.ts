"use client";

import type { CustomerDto, ProductDto, SalesOrderDto } from "@japra/api-contract";
import { useCallback, useState } from "react";
import { INVOICABLE_SALES_ORDER_STATUSES } from "@/components/erp/sales/invoices/salesInvoiceLineUtils";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import {
  fetchCustomers,
  fetchInventoryProducts,
  fetchSalesOrders,
} from "@/lib/workspace/workspaceClient";

interface UseCreateSalesInvoiceMasterDataParams {
  effectiveBranchId: string;
  handleApiError: (payload: unknown, fallback: string) => void;
  onInvoicableOrdersLoaded: (invoicable: SalesOrderDto[]) => void;
}

/**
 * Loads invoicable Sales Orders, customers, and branch-scoped inventory products
 * required by the Create Sales Invoice form.
 */
export function useCreateSalesInvoiceMasterData({
  effectiveBranchId,
  handleApiError,
  onInvoicableOrdersLoaded,
}: UseCreateSalesInvoiceMasterDataParams) {
  const [orders, setOrders] = useState<SalesOrderDto[]>([]);
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);

  const loadMasterData = useCallback(
    async (isCurrent: () => boolean) => {
      const [soRes, custRes, prodRes] = await Promise.all([
        fetchSalesOrders({ branch_id: effectiveBranchId || undefined }),
        fetchCustomers(),
        fetchInventoryProducts({ branch_id: effectiveBranchId || undefined }),
      ]);
      if (!isCurrent()) return;

      if (soRes.ok && soRes.data) {
        const invoicable = soRes.data.data.filter((so) =>
          (INVOICABLE_SALES_ORDER_STATUSES as readonly string[]).includes(so.status),
        );
        setOrders(invoicable);
        onInvoicableOrdersLoaded(invoicable);
      } else {
        handleApiError(soRes.data, "Failed to load invoicable Sales Orders.");
      }

      if (custRes.ok && custRes.data) {
        setCustomers(custRes.data.data);
      } else {
        handleApiError(custRes.data, "Failed to load customers.");
      }

      if (prodRes.ok && prodRes.data) {
        setProducts(prodRes.data.data);
      } else {
        handleApiError(prodRes.data, "Failed to load product catalog.");
      }
    },
    [effectiveBranchId, handleApiError, onInvoicableOrdersLoaded],
  );

  const { loading: loadingMaster } = useErpAsyncLoad(loadMasterData);

  return {
    orders,
    customers,
    products,
    loadingMaster,
  };
}
