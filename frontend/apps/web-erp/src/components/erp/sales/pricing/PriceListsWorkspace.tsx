"use client";

import type {
  CustomerDto,
  CustomerGroupDto,
  PriceListDto,
  PriceListScopeType,
  PriceResolutionResultDto,
  ProductDto,
} from "@japra/api-contract";
import { formatIdr } from "@japra/shared";
import { Plus, Sparkles, Tag, Trash2, Users } from "lucide-react";
import { useCallback, useState, type FormEvent } from "react";
import { SalesSubNav } from "@/components/erp/sales/SalesSubNav";
import {
  ErpButton,
  ErpFormField,
  ErpInput,
  ErpSelect,
} from "@/components/erp/shared/forms/ErpFormPrimitives";
import { useErpAsyncLoad } from "@/components/erp/shared/hooks/useErpAsyncLoad";
import { useErpWorkspaceBootstrap } from "@/components/erp/shared/hooks/useErpWorkspaceBootstrap";
import { useModuleBranchScope } from "@/components/erp/shared/utils/moduleBranchScope";
import { ErpListWorkspaceShell } from "@/components/erp/shared/ui/ErpListWorkspaceShell";
import { ErpStatusBadge } from "@/components/erp/shared/ui/ErpStatusBadge";
import { ErpSuspenseBoundary } from "@/components/erp/shared/ui/ErpSuspenseBoundary";
import { ErpTableShell } from "@/components/erp/shared/ui/ErpTableShell";
import { canOperationalMutate } from "@/components/erp/shared/utils/erpPermissions";
import {
  createCustomerGroup,
  createPriceList,
  deleteCustomerGroup,
  deletePriceList,
  fetchCustomerGroups,
  fetchCustomers,
  fetchInventoryProducts,
  fetchPriceLists,
  resolveSalesPrices,
} from "@/lib/workspace/workspaceClient";

type PricingTab = "price-lists" | "customer-groups" | "simulator";

interface DraftItemRow {
  product_id: string;
  min_qty: string;
  unit_price: string;
  discount_percent: string;
}

function PriceListsWorkspaceContent() {
  const { context, branchParam, feedback, submitting, runMutation } =
    useErpWorkspaceBootstrap();
  const { activeBranches: branches } = useModuleBranchScope();
  const { handleApiError } = feedback;

  const [tab, setTab] = useState<PricingTab>("price-lists");
  const [search, setSearch] = useState("");
  const [priceLists, setPriceLists] = useState<PriceListDto[]>([]);
  const [customerGroups, setCustomerGroups] = useState<CustomerGroupDto[]>([]);
  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [products, setProducts] = useState<ProductDto[]>([]);

  // Create Price List form
  const [showPlForm, setShowPlForm] = useState(false);
  const [plCode, setPlCode] = useState("");
  const [plName, setPlName] = useState("");
  const [plScope, setPlScope] = useState<PriceListScopeType>("GENERAL");
  const [plCustomerId, setPlCustomerId] = useState("");
  const [plGroupId, setPlGroupId] = useState("");
  const [plBranchId, setPlBranchId] = useState("");
  const [plCurrency, setPlCurrency] = useState("IDR");
  const [plValidFrom, setPlValidFrom] = useState("");
  const [plValidTo, setPlValidTo] = useState("");
  const [plPriority, setPlPriority] = useState("10");
  const [plItems, setPlItems] = useState<DraftItemRow[]>([
    { product_id: "", min_qty: "1", unit_price: "", discount_percent: "0" },
  ]);

  // Create Customer Group form
  const [grpCode, setGrpCode] = useState("");
  const [grpName, setGrpName] = useState("");
  const [grpDiscount, setGrpDiscount] = useState("0");
  const [grpDesc, setGrpDesc] = useState("");

  // Simulator
  const [simCustomerId, setSimCustomerId] = useState("");
  const [simProductId, setSimProductId] = useState("");
  const [simQty, setSimQty] = useState("1");
  const [simCurrency, setSimCurrency] = useState("IDR");
  const [simResult, setSimResult] = useState<PriceResolutionResultDto | null>(null);

  const canManage =
    canOperationalMutate(context, "sales.create_order") ||
    canOperationalMutate(context, "sales.create_invoice");

  const loadData = useCallback(
    async (isCurrent: () => boolean) => {
      const [plRes, grpRes, custRes, prodRes] = await Promise.all([
        fetchPriceLists({ q: search }),
        fetchCustomerGroups(),
        fetchCustomers({ per_page: 100 }),
        fetchInventoryProducts({ branch_id: branchParam || undefined }),
      ]);
      if (!isCurrent()) return;
      if (plRes.ok && plRes.data) setPriceLists(plRes.data.data);
      else handleApiError(plRes.data, "Failed to load price lists.");
      if (grpRes.ok && grpRes.data) setCustomerGroups(grpRes.data.data);
      if (custRes.ok && custRes.data) setCustomers(custRes.data.data);
      if (prodRes.ok && prodRes.data) setProducts(prodRes.data.data);
    },
    [search, branchParam, handleApiError],
  );

  const { loading, reload } = useErpAsyncLoad(loadData);

  async function handleCreatePriceList(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();
    const validItems = plItems
      .filter((i) => i.product_id && i.unit_price !== "")
      .map((i) => ({
        product_id: i.product_id,
        min_qty: Number(i.min_qty) || 1,
        unit_price: Number(i.unit_price) || 0,
        discount_percent: Number(i.discount_percent) || 0,
      }));

    await runMutation(
      () =>
        createPriceList({
          code: plCode.trim().toUpperCase(),
          name: plName.trim(),
          scope_type: plScope,
          customer_id: plScope === "CUSTOMER_CONTRACT" ? plCustomerId || null : null,
          customer_group_id: plScope === "CUSTOMER_GROUP" ? plGroupId || null : null,
          branch_id: plScope === "BRANCH" ? plBranchId || branchParam || null : null,
          currency_code: plCurrency.trim().toUpperCase() || "IDR",
          valid_from: plValidFrom || null,
          valid_to: plValidTo || null,
          priority: Number(plPriority) || 100,
          items: validItems,
        }),
      {
        errorTarget: "feedback",
        errorFallback: "Failed to create price list.",
        onSuccess: async () => {
          setShowPlForm(false);
          setPlCode("");
          setPlName("");
          setPlItems([{ product_id: "", min_qty: "1", unit_price: "", discount_percent: "0" }]);
          feedback.setNotice("Price list created.");
          await reload();
        },
      },
    );
  }

  async function handleCreateGroup(e: FormEvent) {
    e.preventDefault();
    feedback.clearFeedback();
    await runMutation(
      () =>
        createCustomerGroup({
          code: grpCode.trim().toUpperCase(),
          name: grpName.trim(),
          default_discount_percent: Number(grpDiscount) || 0,
          description: grpDesc.trim() || null,
        }),
      {
        errorTarget: "feedback",
        errorFallback: "Failed to create customer group.",
        onSuccess: async () => {
          setGrpCode("");
          setGrpName("");
          setGrpDiscount("0");
          setGrpDesc("");
          feedback.setNotice("Customer group created.");
          await reload();
        },
      },
    );
  }

  async function handleSimulatePrice(e: FormEvent) {
    e.preventDefault();
    if (!simProductId) return;
    feedback.clearFeedback();
    await runMutation(
      () =>
        resolveSalesPrices({
          branch_id: branchParam || undefined,
          customer_id: simCustomerId || undefined,
          currency_code: simCurrency || "IDR",
          lines: [{ product_id: simProductId, qty: Number(simQty) || 1 }],
        }),
      {
        errorTarget: "feedback",
        errorFallback: "Failed to resolve price.",
        onSuccess: (res) => {
          setSimResult(res.data?.data[0] ?? null);
        },
      },
    );
  }

  return (
    <ErpListWorkspaceShell<PricingTab>
      title="Price Lists & Customer Groups"
      description="Configure customer contracts, group tiers, volume discounts, branch price lists, and test deterministic price resolution."
      subNav={<SalesSubNav />}
      search={{
        id: "price-list-search",
        name: "price_list_search",
        ariaLabel: "Search price lists",
        value: search,
        onChange: setSearch,
        placeholder: "Search price list code or name...",
      }}
      refreshAction={{
        refreshing: loading,
        disabled: loading || submitting,
        onClick: () => void reload(),
        ariaLabel: "Refresh price lists",
      }}
      tabs={{
        ariaLabel: "Pricing workspace tabs",
        activeKey: tab,
        onChange: setTab,
        items: [
          { key: "price-lists", label: "Price Lists", count: priceLists.length },
          { key: "customer-groups", label: "Customer Groups", count: customerGroups.length },
          { key: "simulator", label: "Price Resolution Tester" },
        ],
      }}
      feedback={feedback}
      loading={loading}
      loadingMessage="Loading pricing rules and customer groups..."
      beforeContent={
        canManage && tab === "price-lists" ? (
          <div className="mb-4 flex justify-end">
            <ErpButton
              type="button"
              variant="primary"
              size="sm"
              className="gap-1.5"
              onClick={() => setShowPlForm((prev) => !prev)}
            >
              <Plus className="size-3.5" aria-hidden />
              <span>{showPlForm ? "Hide Form" : "New Price List"}</span>
            </ErpButton>
          </div>
        ) : undefined
      }
    >
      {tab === "price-lists" ? (
        <div className="space-y-5">
          {showPlForm && canManage ? (
            <form
              onSubmit={handleCreatePriceList}
              className="rounded-xl border border-line bg-surface p-5 space-y-4"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                <Tag className="size-4 text-accent" aria-hidden />
                <span>Create Price List</span>
              </div>
              <div className="grid gap-4 sm:grid-cols-4">
                <ErpFormField htmlFor="pl-code" label="Code" required>
                  <ErpInput
                    id="pl-code"
                    value={plCode}
                    onChange={(e) => setPlCode(e.target.value)}
                    placeholder="PL-VIP-2026"
                    required
                  />
                </ErpFormField>
                <ErpFormField htmlFor="pl-name" label="Name" required>
                  <ErpInput
                    id="pl-name"
                    value={plName}
                    onChange={(e) => setPlName(e.target.value)}
                    placeholder="VIP Contract Pricing"
                    required
                  />
                </ErpFormField>
                <ErpFormField htmlFor="pl-scope" label="Scope" required>
                  <ErpSelect
                    id="pl-scope"
                    value={plScope}
                    onChange={(e) => setPlScope(e.target.value as PriceListScopeType)}
                  >
                    <option value="CUSTOMER_CONTRACT">Customer Contract / Promo</option>
                    <option value="CUSTOMER_GROUP">Customer Group</option>
                    <option value="BRANCH">Branch Price List</option>
                    <option value="GENERAL">General / Volume Tier</option>
                  </ErpSelect>
                </ErpFormField>
                <ErpFormField htmlFor="pl-currency" label="Currency">
                  <ErpInput
                    id="pl-currency"
                    maxLength={3}
                    value={plCurrency}
                    onChange={(e) => setPlCurrency(e.target.value.toUpperCase())}
                  />
                </ErpFormField>
                {plScope === "CUSTOMER_CONTRACT" ? (
                  <ErpFormField htmlFor="pl-customer" label="Customer" required>
                    <ErpSelect
                      id="pl-customer"
                      value={plCustomerId}
                      onChange={(e) => setPlCustomerId(e.target.value)}
                      required
                    >
                      <option value="">Select customer...</option>
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.code} — {c.name}
                        </option>
                      ))}
                    </ErpSelect>
                  </ErpFormField>
                ) : null}
                {plScope === "CUSTOMER_GROUP" ? (
                  <ErpFormField htmlFor="pl-group" label="Customer Group" required>
                    <ErpSelect
                      id="pl-group"
                      value={plGroupId}
                      onChange={(e) => setPlGroupId(e.target.value)}
                      required
                    >
                      <option value="">Select group...</option>
                      {customerGroups.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.code} — {g.name}
                        </option>
                      ))}
                    </ErpSelect>
                  </ErpFormField>
                ) : null}
                {plScope === "BRANCH" ? (
                  <ErpFormField htmlFor="pl-branch" label="Branch" required>
                    <ErpSelect
                      id="pl-branch"
                      value={plBranchId}
                      onChange={(e) => setPlBranchId(e.target.value)}
                      required
                    >
                      <option value="">Select branch...</option>
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.code} — {b.name}
                        </option>
                      ))}
                    </ErpSelect>
                  </ErpFormField>
                ) : null}
                <ErpFormField htmlFor="pl-valid-from" label="Valid From">
                  <ErpInput
                    id="pl-valid-from"
                    type="date"
                    value={plValidFrom}
                    onChange={(e) => setPlValidFrom(e.target.value)}
                  />
                </ErpFormField>
                <ErpFormField htmlFor="pl-valid-to" label="Valid To">
                  <ErpInput
                    id="pl-valid-to"
                    type="date"
                    value={plValidTo}
                    onChange={(e) => setPlValidTo(e.target.value)}
                  />
                </ErpFormField>
                <ErpFormField htmlFor="pl-priority" label="Priority">
                  <ErpInput
                    id="pl-priority"
                    type="number"
                    min={1}
                    value={plPriority}
                    onChange={(e) => setPlPriority(e.target.value)}
                  />
                </ErpFormField>
              </div>

              <div className="space-y-2 border-t border-line pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted">
                    Price Rules (Product & Tiered Min Qty)
                  </span>
                  <ErpButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      setPlItems((prev) => [
                        ...prev,
                        { product_id: "", min_qty: "1", unit_price: "", discount_percent: "0" },
                      ])
                    }
                  >
                    + Add Item Row
                  </ErpButton>
                </div>
                {plItems.map((row, idx) => (
                  <div key={idx} className="grid gap-2 sm:grid-cols-5 items-end">
                    <div className="sm:col-span-2">
                      <ErpSelect
                        aria-label="Product"
                        value={row.product_id}
                        onChange={(e) =>
                          setPlItems((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, product_id: e.target.value } : item,
                            ),
                          )
                        }
                      >
                        <option value="">Select product...</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.sku} — {p.name}
                          </option>
                        ))}
                      </ErpSelect>
                    </div>
                    <ErpInput
                      type="number"
                      min="0.0001"
                      step="any"
                      placeholder="Min Qty"
                      value={row.min_qty}
                      onChange={(e) =>
                        setPlItems((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, min_qty: e.target.value } : item,
                          ),
                        )
                      }
                    />
                    <ErpInput
                      type="number"
                      min="0"
                      step="any"
                      placeholder="Unit Price"
                      value={row.unit_price}
                      onChange={(e) =>
                        setPlItems((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, unit_price: e.target.value } : item,
                          ),
                        )
                      }
                    />
                    <div className="flex items-center gap-2">
                      <ErpInput
                        type="number"
                        min="0"
                        max="100"
                        step="any"
                        placeholder="Disc %"
                        value={row.discount_percent}
                        onChange={(e) =>
                          setPlItems((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, discount_percent: e.target.value } : item,
                            ),
                          )
                        }
                      />
                      {plItems.length > 1 ? (
                        <button
                          type="button"
                          onClick={() =>
                            setPlItems((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="p-2 text-muted hover:text-danger"
                          aria-label="Remove item row"
                        >
                          <Trash2 className="size-4" />
                        </button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-2">
                <ErpButton
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowPlForm(false)}
                >
                  Cancel
                </ErpButton>
                <ErpButton type="submit" variant="primary" size="sm" disabled={submitting}>
                  {submitting ? "Saving..." : "Save Price List"}
                </ErpButton>
              </div>
            </form>
          ) : null}

          <ErpTableShell>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-line bg-bg/50 text-[11px] uppercase tracking-wider text-muted">
                  <th className="px-4 py-3">Code / Name</th>
                  <th className="px-4 py-3">Scope & Target</th>
                  <th className="px-4 py-3">Currency</th>
                  <th className="px-4 py-3">Validity</th>
                  <th className="px-4 py-3 text-right">Items</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {priceLists.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-muted">
                      No price lists configured yet.
                    </td>
                  </tr>
                ) : (
                  priceLists.map((pl) => (
                    <tr key={pl.id} className="hover:bg-bg/30">
                      <td className="px-4 py-3">
                        <div className="font-mono font-semibold text-ink">{pl.code}</div>
                        <div className="text-muted">{pl.name}</div>
                      </td>
                      <td className="px-4 py-3">
                        <ErpStatusBadge tone="surface">{pl.scope_type}</ErpStatusBadge>
                        <div className="mt-1 text-muted">
                          {pl.customer_name ?? pl.customer_group_name ?? pl.branch_name ?? "All Branches"}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono">{pl.currency_code}</td>
                      <td className="px-4 py-3 font-mono text-muted">
                        {pl.valid_from || pl.valid_to
                          ? `${pl.valid_from ?? "…"} → ${pl.valid_to ?? "…"}`
                          : "Always Active"}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {pl.items_count}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canManage ? (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() =>
                              void runMutation(() => deletePriceList(pl.id), {
                                errorTarget: "feedback",
                                errorFallback: "Failed to delete price list.",
                                onSuccess: () => reload(),
                              })
                            }
                            className="inline-flex items-center gap-1 rounded px-2 py-1 text-danger hover:bg-danger/10"
                          >
                            <Trash2 className="size-3.5" />
                            <span>Delete</span>
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </ErpTableShell>
        </div>
      ) : null}

      {tab === "customer-groups" ? (
        <div className="space-y-5">
          {canManage ? (
            <form
              onSubmit={handleCreateGroup}
              className="rounded-xl border border-line bg-surface p-5 space-y-4"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-ink">
                <Users className="size-4 text-accent" aria-hidden />
                <span>Add Customer Group</span>
              </div>
              <div className="grid gap-4 sm:grid-cols-4">
                <ErpFormField htmlFor="grp-code" label="Group Code" required>
                  <ErpInput
                    id="grp-code"
                    value={grpCode}
                    onChange={(e) => setGrpCode(e.target.value)}
                    placeholder="DISTRIBUTOR"
                    required
                  />
                </ErpFormField>
                <ErpFormField htmlFor="grp-name" label="Group Name" required>
                  <ErpInput
                    id="grp-name"
                    value={grpName}
                    onChange={(e) => setGrpName(e.target.value)}
                    placeholder="Authorized Distributors"
                    required
                  />
                </ErpFormField>
                <ErpFormField htmlFor="grp-disc" label="Default Discount (%)">
                  <ErpInput
                    id="grp-disc"
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    value={grpDiscount}
                    onChange={(e) => setGrpDiscount(e.target.value)}
                  />
                </ErpFormField>
                <ErpFormField htmlFor="grp-desc" label="Description">
                  <ErpInput
                    id="grp-desc"
                    value={grpDesc}
                    onChange={(e) => setGrpDesc(e.target.value)}
                    placeholder="Optional segment notes"
                  />
                </ErpFormField>
              </div>
              <div className="flex justify-end">
                <ErpButton type="submit" variant="primary" size="sm" disabled={submitting}>
                  {submitting ? "Creating..." : "Create Group"}
                </ErpButton>
              </div>
            </form>
          ) : null}

          <ErpTableShell>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-line bg-bg/50 text-[11px] uppercase tracking-wider text-muted">
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3 text-right">Default Discount</th>
                  <th className="px-4 py-3 text-right">Customers</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {customerGroups.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-muted">
                      No customer groups created yet.
                    </td>
                  </tr>
                ) : (
                  customerGroups.map((g) => (
                    <tr key={g.id} className="hover:bg-bg/30">
                      <td className="px-4 py-3 font-mono font-semibold text-ink">{g.code}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-ink">{g.name}</div>
                        {g.description ? <div className="text-muted">{g.description}</div> : null}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {g.default_discount_percent}%
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        {g.customers_count ?? 0}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canManage ? (
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() =>
                              void runMutation(() => deleteCustomerGroup(g.id), {
                                errorTarget: "feedback",
                                errorFallback: "Failed to delete group.",
                                onSuccess: () => reload(),
                              })
                            }
                            className="inline-flex items-center gap-1 rounded px-2 py-1 text-danger hover:bg-danger/10"
                          >
                            <Trash2 className="size-3.5" />
                            <span>Delete</span>
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </ErpTableShell>
        </div>
      ) : null}

      {tab === "simulator" ? (
        <form
          onSubmit={handleSimulatePrice}
          className="rounded-xl border border-line bg-surface p-5 space-y-4"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Sparkles className="size-4 text-accent" aria-hidden />
            <span>Test Deterministic Price Resolution Engine</span>
          </div>
          <div className="grid gap-4 sm:grid-cols-4">
            <ErpFormField htmlFor="sim-cust" label="Customer">
              <ErpSelect
                id="sim-cust"
                value={simCustomerId}
                onChange={(e) => setSimCustomerId(e.target.value)}
              >
                <option value="">Walk-in / General</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </ErpSelect>
            </ErpFormField>
            <ErpFormField htmlFor="sim-prod" label="Product" required>
              <ErpSelect
                id="sim-prod"
                value={simProductId}
                onChange={(e) => setSimProductId(e.target.value)}
                required
              >
                <option value="">Select product...</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.sku} — {p.name}
                  </option>
                ))}
              </ErpSelect>
            </ErpFormField>
            <ErpFormField htmlFor="sim-qty" label="Quantity" required>
              <ErpInput
                id="sim-qty"
                type="number"
                min="0.0001"
                step="any"
                value={simQty}
                onChange={(e) => setSimQty(e.target.value)}
                required
              />
            </ErpFormField>
            <ErpFormField htmlFor="sim-curr" label="Currency">
              <ErpInput
                id="sim-curr"
                maxLength={3}
                value={simCurrency}
                onChange={(e) => setSimCurrency(e.target.value.toUpperCase())}
              />
            </ErpFormField>
          </div>
          <div className="flex justify-end">
            <ErpButton type="submit" variant="primary" size="sm" disabled={submitting || !simProductId}>
              Resolve Best Price
            </ErpButton>
          </div>
          {simResult ? (
            <div className="rounded-lg border border-line bg-bg/50 p-4 text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-muted">Resolved Unit Price</span>
                <span className="font-mono text-base font-bold text-ink tabular-nums">
                  {simResult.currency_code === "IDR"
                    ? formatIdr(simResult.unit_price)
                    : `${simResult.currency_code} ${simResult.unit_price.toLocaleString("en-US", { minimumFractionDigits: 2 })}`}
                </span>
              </div>
              <div className="flex items-center justify-between text-muted">
                <span>Source Tier</span>
                <ErpStatusBadge tone="mint">{simResult.source_tier}</ErpStatusBadge>
              </div>
              <div className="flex items-center justify-between text-muted">
                <span>Matched Rule</span>
                <span className="font-mono text-ink">
                  {simResult.price_list_name ?? "Default Product Price"} (Min Qty{" "}
                  {simResult.min_qty_applied})
                </span>
              </div>
            </div>
          ) : null}
        </form>
      ) : null}
    </ErpListWorkspaceShell>
  );
}

export function PriceListsWorkspace() {
  return (
    <ErpSuspenseBoundary loadingMessage="Loading price lists...">
      <PriceListsWorkspaceContent />
    </ErpSuspenseBoundary>
  );
}
