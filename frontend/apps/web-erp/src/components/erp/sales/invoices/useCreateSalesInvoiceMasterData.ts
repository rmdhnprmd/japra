"use client";

import type {
  CustomerDto,
  DeliveryOrderDto,
  ProductDto,
  SalesOrderDto,
} from "@japra/api-contract";
import { useCallback, useState } from "react";
import { INVOICABLE_SALES_ORDER_STATUSES } from "@/components/erp/sales/invoices/salesInvoiceLineUtils";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import {
  fetchCustomers,
  fetchDeliveryOrders,
  fetchInventoryProducts,
  fetchSalesOrders,
} from "@/lib/workspace/workspaceClient";

interface UseCreateSalesInvoiceMasterDataParams {
  effectiveBranchId: string;
  handleApiError: (payload: unknown, fallback: string) => void;
  onInvoicableOrdersLoaded: (invoicable: SalesOrderDto[]) => void;
}

/**
 * Loads invoicable Sales Orders, dispatched Delivery Orders, customers, and branch-scoped inventory products
 * required by the Create Sales Invoice form.
 */
export function useCreateSalesInvoiceMasterData({
  effectiveBranchId,
  handleApiError,
  onInvoicableOrdersLoaded,
}: UseCreateSalesInvoiceMasterDataParams) {
  const [orders, setOrders] = useState<SalesOrderDto[]>([]);
  const [deliveryOrders, setDeliveryOrders] = useState<DeliveryOrderDto[]>([]);
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);

  const loadMasterData = useCallback(
    async (isCurrent: () => boolean) => {
      const [soRes, doRes, custRes, prodRes] = await Promise.all([
        fetchSalesOrders({ branch_id: effectiveBranchId || undefined }),
        fetchDeliveryOrders({ branch_id: effectiveBranchId || undefined, per_page: 200 }),
        fetchCustomers(),
        fetchInventoryProducts({ branch_id: effectiveBranchId || undefined }),
      ]);
      if (!isCurrent()) return;

      if (soRes.ok && soRes.data) {
        const invoicable = soRes.data.data.filter(
          (so) =>
            (INVOICABLE_SALES_ORDER_STATUSES as readonly string[]).includes(so.status) &&
            (so.remaining_invoicable_amount === undefined ||
              so.remaining_invoicable_amount > 0.01),
        );
        setOrders(invoicable);
        onInvoicableOrdersLoaded(invoicable);
      } else {
        handleApiError(soRes.data, "Failed to load invoicable Sales Orders.");
      }

      if (doRes.ok && doRes.data) {
        setDeliveryOrders(
          doRes.data.data.filter(
            (d) =>
              (d.status === "DISPATCHED" || d.status === "PARTIAL") &&
              d.lines.some(
                (l) =>
                  (l.remaining_to_invoice_qty ??
                    Math.max(0, (l.dispatched_qty ?? 0) - (l.invoiced_qty ?? 0))) >
                  0.0001,
              ),
          ),
        );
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
    deliveryOrders,
    customers,
    products,
    loadingMaster,
  };
}
