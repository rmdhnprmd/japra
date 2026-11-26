"use client";

import type { PosCrmCustomerDto } from "@japra/api-contract";
import { CheckoutPaymentModal } from "@/components/pos/CheckoutPaymentModal";
import { PosAppShell } from "@/components/pos/PosAppShell";
import { usePosMessages } from "@/components/pos/usePosLocale";
import { lookupPosCrmCustomers } from "@/lib/pos/posApiClient";
import { usePosSession } from "@/lib/pos/PosSessionContext";
import { formatIdr } from "@japra/shared";
import { Minus, Pause, Plus, Search, ShoppingCart, Trash2, User } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";

export default function PosRegisterPage() {
  const pos = usePosSession();
  const m = usePosMessages();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [crmQuery, setCrmQuery] = useState("");
  const [crmResults, setCrmResults] = useState<PosCrmCustomerDto[]>([]);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return pos.catalog;
    return pos.catalog.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode && p.barcode.toLowerCase().includes(q)) ||
        p.uoms.some((u) => u.barcode && u.barcode.toLowerCase().includes(q)),
    );
  }, [pos.catalog, search]);

  useEffect(() => {
    const handleKeys = (e: globalThis.KeyboardEvent) => {
      if (e.key === "F2") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "F4" && pos.cartLines.length > 0) {
        e.preventDefault();
        void pos.holdCurrentBill();
      } else if (e.key === "F9" && pos.cartLines.length > 0 && pos.activeShift) {
        e.preventDefault();
        setCheckoutOpen(true);
      } else if (e.key === "Escape") {
        setCheckoutOpen(false);
        setMobileCartOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeys);
    return () => window.removeEventListener("keydown", handleKeys);
  }, [pos]);

  function handleBarcodeEnter(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== "Enter") return;
    const q = search.trim().toLowerCase();
    if (!q) return;
    for (const p of pos.catalog) {
      if (p.sku.toLowerCase() === q || p.barcode?.toLowerCase() === q) {
        pos.addProductToCart(p);
        setSearch("");
        return;
      }
      const matchedUom = p.uoms.find((u) => u.barcode?.toLowerCase() === q);
      if (matchedUom) {
        pos.addProductToCart(p, matchedUom.uom_name);
        setSearch("");
        return;
      }
    }
    if (filteredCatalog.length === 1 && filteredCatalog[0]) {
      pos.addProductToCart(filteredCatalog[0]);
      setSearch("");
    }
  }

  async function handleSearchCrm(q: string) {
    setCrmQuery(q);
    if (!pos.isOnline || q.trim().length < 2) {
      setCrmResults([]);
      return;
    }
    const res = await lookupPosCrmCustomers(pos.credentials, q.trim());
    if (res.ok) setCrmResults(res.data.data ?? []);
  }

  const checkoutBlocked =
    !pos.activeShift ||
    pos.guard.leaseExpired ||
    pos.guard.hardExportOnlyLock ||
    pos.decommissionedNotice ||
    pos.hardSuspendedNotice ||
    pos.cartLines.length === 0;

  return (
    <PosAppShell>
      {!pos.ready ? (
        <div className="rounded-2xl border border-[var(--pos-border)] bg-[var(--pos-surface)] p-10 text-center text-sm text-[var(--pos-muted)]">
          {m.pos.common.loading}
        </div>
      ) : !pos.bootstrap ? (
        <div className="mx-auto max-w-md rounded-2xl border border-[var(--pos-border)] bg-[var(--pos-surface)] p-8 text-center">
          <p className="text-base font-semibold text-[var(--pos-ink)]">Terminal Belum Masuk / Terpairing</p>
          <p className="mt-1 text-xs text-[var(--pos-muted)]">
            Silakan login menggunakan Staff ID atau Email Manajer untuk mengaktifkan terminal kasir.
          </p>
          <Link
            href="/login"
            className="mt-4 inline-flex h-11 items-center rounded-xl bg-[var(--pos-accent)] px-5 text-sm font-semibold text-[var(--pos-accent-ink)]"
          >
            Masuk Terminal POS
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[3fr_2fr]">
          {/* Left 60%: Product Search + Grid */}
          <section className="space-y-3">
            {!pos.activeShift ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4">
                <div>
                  <p className="text-sm font-semibold text-amber-200">{m.pos.register.noOpenShiftTitle}</p>
                  <p className="text-xs text-amber-100/80">{m.pos.register.noOpenShiftBody}</p>
                </div>
                <Link
                  href="/pos/shift"
                  className="inline-flex h-11 items-center rounded-xl bg-amber-500 px-4 text-xs font-semibold text-black"
                >
                  {m.pos.register.openShiftCta}
                </Link>
              </div>
            ) : null}

            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-3.5 size-4 text-[var(--pos-muted)]" aria-hidden />
              <input
                ref={searchInputRef}
                autoFocus
                placeholder={m.pos.register.searchPlaceholder}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={handleBarcodeEnter}
                className="h-11 w-full rounded-xl border border-[var(--pos-border-strong)] bg-[var(--pos-surface)] pl-10 pr-4 text-sm text-[var(--pos-ink)] focus:border-[var(--pos-accent)] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-4">
              {filteredCatalog.map((product) => (
                <div
                  key={product.id}
                  className="flex min-h-[112px] flex-col justify-between rounded-2xl border border-[var(--pos-border)] bg-[var(--pos-surface)] p-3 transition hover:border-[var(--pos-accent)]"
                >
                  <button
                    type="button"
                    onClick={() => pos.addProductToCart(product)}
                    className="text-left"
                  >
                    <p className="font-mono text-[10.5px] text-[var(--pos-muted)]">{product.sku}</p>
                    <p className="mt-0.5 line-clamp-2 text-sm font-semibold text-[var(--pos-ink)]">{product.name}</p>
                    <p className="mt-2 font-mono text-sm font-bold text-[var(--pos-accent)] tabular-nums">
                      {formatIdr(product.sell_price)}{" "}
                      <span className="text-[10.5px] font-normal text-[var(--pos-muted)]">/{product.base_uom}</span>
                    </p>
                  </button>

                  <div className="mt-2 flex flex-wrap items-center justify-between gap-1 border-t border-[var(--pos-border)] pt-1.5">
                    <span
                      className={`font-mono text-[10px] ${
                        product.is_stock_tracked && product.available_qty <= 0 ? "text-amber-300" : "text-[var(--pos-muted)]"
                      }`}
                    >
                      {product.is_stock_tracked ? `Stok ${product.available_qty}` : "Jasa"}
                    </span>
                    {product.uoms.length > 0 ? (
                      <div className="flex gap-1">
                        {product.uoms.slice(0, 2).map((u) => (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => pos.addProductToCart(product, u.uom_name)}
                            className="rounded border border-[var(--pos-border-strong)] bg-[var(--pos-bg)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--pos-ink)] hover:border-[var(--pos-accent)]"
                          >
                            +{u.uom_name}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Right 40%: Cart & Checkout Drawer */}
          <aside
            className={`flex-col justify-between rounded-2xl border border-[var(--pos-border)] bg-[var(--pos-surface)] p-4 lg:sticky lg:top-20 lg:flex lg:max-h-[calc(100vh-6rem)] ${
              mobileCartOpen ? "fixed inset-x-3 bottom-3 top-20 z-30 flex shadow-2xl" : "hidden"
            }`}
          >
            <div className="flex-1 space-y-3 overflow-y-auto">
              {pos.bootstrap.branch.crm_enabled ? (
                <div className="relative">
                  <div className="flex items-center gap-2 rounded-xl border border-[var(--pos-border)] bg-[var(--pos-bg)] px-3 py-2 text-xs">
                    <User className="size-4 text-[var(--pos-muted)]" aria-hidden />
                    {pos.selectedCustomer ? (
                      <div className="flex flex-1 items-center justify-between">
                        <span>
                          {pos.selectedCustomer.name} ({pos.selectedCustomer.loyalty_points} pts)
                        </span>
                        <button type="button" onClick={() => pos.setSelectedCustomer(null)} className="text-red-300">
                          Hapus
                        </button>
                      </div>
                    ) : (
                      <input
                        disabled={!pos.isOnline}
                        placeholder={pos.isOnline ? m.pos.register.customerOnlineOnly : m.pos.register.customerOfflineDisabled}
                        value={crmQuery}
                        onChange={(e) => void handleSearchCrm(e.target.value)}
                        className="w-full bg-transparent text-xs text-[var(--pos-ink)] focus:outline-none disabled:opacity-50"
                      />
                    )}
                  </div>
                  {crmResults.length > 0 ? (
                    <div className="absolute z-10 mt-1 w-full rounded-xl border border-[var(--pos-border-strong)] bg-[var(--pos-surface-2)] p-1 shadow-xl">
                      {crmResults.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            pos.setSelectedCustomer(c);
                            setCrmResults([]);
                            setCrmQuery("");
                          }}
                          className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs hover:bg-[var(--pos-surface)]"
                        >
                          <span>{c.name}</span>
                          <span className="font-mono text-[10px] text-[var(--pos-accent)]">{c.loyalty_points} pts</span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}

              {pos.cartLines.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--pos-border)] p-8 text-center text-xs text-[var(--pos-muted)]">
                  {m.pos.register.emptyCart}
                </div>
              ) : (
                <div className="divide-y divide-[var(--pos-border)]">
                  {pos.cartLines.map((line) => (
                    <div key={`${line.product_id}-${line.uom_name}`} className="py-2.5 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-[var(--pos-ink)]">{line.product_name}</p>
                          <p className="font-mono text-[11px] text-[var(--pos-muted)] tabular-nums">
                            {formatIdr(line.unit_price)} · {line.uom_name}
                          </p>
                        </div>
                        <span className="font-mono text-sm font-semibold text-[var(--pos-ink)] tabular-nums">
                          {formatIdr(Math.round(line.qty * line.unit_price - line.discount_amount))}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => pos.updateLineQty(line.product_id, line.uom_name, -1)}
                            className="flex size-9 items-center justify-center rounded-lg border border-[var(--pos-border-strong)] bg-[var(--pos-bg)]"
                            aria-label="Kurangi"
                          >
                            <Minus className="size-3.5" aria-hidden />
                          </button>
                          <span className="w-8 text-center font-mono text-sm font-semibold tabular-nums">{line.qty}</span>
                          <button
                            type="button"
                            onClick={() => pos.updateLineQty(line.product_id, line.uom_name, 1)}
                            className="flex size-9 items-center justify-center rounded-lg border border-[var(--pos-border-strong)] bg-[var(--pos-bg)]"
                            aria-label="Tambah"
                          >
                            <Plus className="size-3.5" aria-hidden />
                          </button>
                          {line.uoms.length > 0 ? (
                            <select
                              value={line.uom_name}
                              onChange={(e) => pos.changeLineUom(line.product_id, line.uom_name, e.target.value)}
                              className="h-9 rounded-lg border border-[var(--pos-border-strong)] bg-[var(--pos-bg)] px-2 font-mono text-[11px]"
                            >
                              <option value={line.base_uom}>{line.base_uom}</option>
                              {line.uoms.map((u) => (
                                <option key={u.id} value={u.uom_name}>
                                  {u.uom_name}
                                </option>
                              ))}
                            </select>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          onClick={() => pos.updateLineQty(line.product_id, line.uom_name, 0, true)}
                          className="flex size-9 items-center justify-center rounded-lg text-red-400 hover:bg-red-500/10"
                          aria-label="Hapus item"
                        >
                          <Trash2 className="size-4" aria-hidden />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-3 space-y-2 border-t border-[var(--pos-border)] pt-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <label className="text-[var(--pos-muted)]">{m.pos.register.discountCart}</label>
                <input
                  type="number"
                  min={0}
                  value={pos.cartDiscountAmount || ""}
                  placeholder="0"
                  onChange={(e) => pos.setCartDiscountAmount(Number(e.target.value || 0))}
                  className="h-8 w-32 rounded-lg border border-[var(--pos-border-strong)] bg-[var(--pos-bg)] px-2 text-right font-mono text-xs tabular-nums"
                />
              </div>
              <div className="flex justify-between text-[var(--pos-muted)] tabular-nums">
                <span>{m.pos.register.subtotalLabel}</span>
                <span className="font-mono">{formatIdr(pos.cartTotals.netSubtotal)}</span>
              </div>
              <div className="flex justify-between text-[var(--pos-muted)] tabular-nums">
                <span>
                  {m.pos.register.taxLabel} ({pos.bootstrap.branch.tax_scheme}) &amp; {m.pos.register.serviceChargeLabel}
                </span>
                <span className="font-mono">
                  {formatIdr(pos.cartTotals.taxAmount + pos.cartTotals.serviceChargeAmount)}
                </span>
              </div>
              <div className="flex justify-between text-base font-bold text-[var(--pos-ink)] tabular-nums">
                <span>{m.pos.register.totalLabel}</span>
                <span className="font-mono text-[var(--pos-accent)]">{formatIdr(pos.cartTotals.grandTotal)}</span>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2">
                <button
                  type="button"
                  disabled={pos.cartLines.length === 0}
                  onClick={() => void pos.holdCurrentBill()}
                  className="flex h-12 items-center justify-center gap-1.5 rounded-xl border border-[var(--pos-border-strong)] text-xs font-semibold text-[var(--pos-ink)] disabled:opacity-40"
                >
                  <Pause className="size-4" aria-hidden />
                  <span>{m.pos.register.holdBill}</span>
                </button>
                <button
                  type="button"
                  disabled={checkoutBlocked}
                  onClick={() => setCheckoutOpen(true)}
                  className="h-12 rounded-xl bg-[var(--pos-accent)] text-sm font-semibold text-[var(--pos-accent-ink)] disabled:opacity-40"
                >
                  {m.pos.register.payNow}
                </button>
              </div>
            </div>
          </aside>

          {/* Mobile Sticky Cart Trigger */}
          <div className="fixed inset-x-3 bottom-3 z-20 lg:hidden">
            <button
              type="button"
              onClick={() => setMobileCartOpen((v) => !v)}
              className="flex h-12 w-full items-center justify-between rounded-xl bg-[var(--pos-accent)] px-4 text-sm font-semibold text-[var(--pos-accent-ink)] shadow-lg"
            >
              <span className="flex items-center gap-2">
                <ShoppingCart className="size-4" aria-hidden />
                <span>{pos.cartLines.length} Item</span>
              </span>
              <span className="font-mono tabular-nums">{formatIdr(pos.cartTotals.grandTotal)}</span>
            </button>
          </div>
        </div>
      )}

      {checkoutOpen ? <CheckoutPaymentModal onClose={() => setCheckoutOpen(false)} /> : null}
    </PosAppShell>
  );
}
