"use client";

import { CheckoutPaymentModal } from "@/components/pos/CheckoutPaymentModal";
import { PosAppShell } from "@/components/pos/PosAppShell";
import { CartSummaryPanel } from "@/components/pos/register/CartSummaryPanel";
import { CatalogCategoryBar } from "@/components/pos/register/CatalogCategoryBar";
import { CatalogProductCard } from "@/components/pos/register/CatalogProductCard";
import { MobileCartDrawer } from "@/components/pos/register/MobileCartDrawer";
import { RegisterOrderTabs } from "@/components/pos/register/RegisterOrderTabs";
import { useRegisterCatalog } from "@/components/pos/register/useRegisterCatalog";
import { PosSessionGate } from "@/components/pos/shell/PosSessionGate";
import { PosAlert, PosEmptyState, PosLinkButton } from "@/components/pos/ui";
import { usePosMessages } from "@/components/pos/usePosLocale";
import { usePosSession } from "@/lib/pos/PosSessionContext";
import { notify } from "@japra/ui/toast";
import { PackageSearch, Store } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";

export default function PosRegisterPage() {
  const pos = usePosSession();
  const m = usePosMessages();
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);

  const isBlocked = !pos.activeShift || pos.guard.leaseExpired || pos.guard.hardExportOnlyLock;
  const checkoutBlocked = pos.cartLines.length === 0 || isBlocked;

  const {
    search,
    selectedCategoryId,
    setSelectedCategoryId,
    filteredCatalog,
    hasUncategorizedProducts,
    categoryCounts,
  } = useRegisterCatalog({
    catalog: pos.catalog,
    isBlocked,
    onAddProduct: pos.addProductToCart,
  });

  const baseCartQtyByProduct = useMemo(() => {
    const map: Record<string, number> = {};
    for (const line of pos.cartLines) {
      if (line.uom_name === line.base_uom) {
        map[line.product_id] = line.qty;
      }
    }
    return map;
  }, [pos.cartLines]);

  const cartItemsQty = useMemo(
    () => pos.cartLines.reduce((sum, l) => sum + l.qty, 0),
    [pos.cartLines],
  );

  const handleHoldBill = useCallback(() => {
    if (pos.cartLines.length === 0 || isBlocked) return;
    void pos.holdCurrentBill().then(() => {
      notify.info("Nota aktif ditahan. Lanjutkan di tab pesanan atau halaman Nota Tertahan.");
    });
  }, [isBlocked, pos]);

  const handleStartNewTab = useCallback(() => {
    void pos.startNewOrderTab().then((created) => {
      if (created) {
        notify.info("Pesanan aktif disimpan sebagai tab & memulai pesanan baru.");
      } else {
        notify.info("Keranjang masih kosong. Tambahkan produk terlebih dahulu.");
      }
      document.getElementById("pos-barcode-search")?.focus();
    });
  }, [pos]);

  const handleCloseActiveTab = useCallback(() => {
    if (pos.cartLines.length > 0) {
      pos.clearCart();
      return;
    }
    if (pos.heldBills.length > 0) {
      void pos.switchToOrderTab(pos.heldBills[0].id);
    }
  }, [pos]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "F2") {
        e.preventDefault();
        document.getElementById("pos-barcode-search")?.focus();
      } else if (e.key === "F4" && !isBlocked && !checkoutOpen && pos.cartLines.length > 0) {
        e.preventDefault();
        handleHoldBill();
      } else if (e.key === "F9" && !checkoutBlocked && !checkoutOpen) {
        e.preventDefault();
        setCheckoutOpen(true);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [checkoutBlocked, checkoutOpen, handleHoldBill, isBlocked, pos.cartLines.length]);

  const activeTabLabel = pos.activeBillLabel ?? (pos.orderLabel.trim() || m.pos.register.activeOrderTab);

  return (
    <PosAppShell>
      <PosSessionGate>
        <div className="pb-20 lg:pb-0">
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_345px] xl:grid-cols-[minmax(0,1fr)_395px]">
            <section className="flex min-w-0 flex-col gap-3.5">
              {!pos.activeShift ? (
                <PosAlert
                  tone="warning"
                  title={m.pos.register.noOpenShiftTitle}
                  action={
                    <PosLinkButton href="/pos/shift" variant="warning" size="sm">
                      <Store className="size-3.5" aria-hidden />
                      {m.pos.register.openShiftCta}
                    </PosLinkButton>
                  }
                >
                  {m.pos.register.noOpenShiftBody}
                </PosAlert>
              ) : null}

              <div className="min-w-0">
                <RegisterOrderTabs
                  activeLabel={activeTabLabel}
                  activeQty={cartItemsQty}
                  heldBills={pos.heldBills}
                  onSwitchTab={(billId) => void pos.switchToOrderTab(billId)}
                  onDiscardTab={(billId) => void pos.discardHeldBill(billId)}
                  onCloseActiveTab={handleCloseActiveTab}
                  onStartNewTab={handleStartNewTab}
                />
                <CatalogCategoryBar
                  categories={pos.bootstrap?.categories ?? []}
                  selectedCategoryId={selectedCategoryId}
                  totalCatalogCount={pos.catalog.length}
                  categoryCounts={categoryCounts}
                  hasUncategorizedProducts={hasUncategorizedProducts}
                  onSelectCategory={setSelectedCategoryId}
                />
              </div>

              {filteredCatalog.length === 0 ? (
                <PosEmptyState
                  icon={<PackageSearch className="size-5" aria-hidden />}
                  title="Produk Tidak Ditemukan"
                  description={
                    search.trim()
                      ? `Tidak ada produk cocok dengan pencarian "${search.trim()}".`
                      : "Belum ada produk aktif pada kategori ini."
                  }
                />
              ) : (
                <div className="grid grid-cols-2 gap-3.5 md:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                  {filteredCatalog.map((product) => (
                    <CatalogProductCard
                      key={product.id}
                      product={product}
                      baseQtyInCart={baseCartQtyByProduct[product.id] ?? 0}
                      disabled={isBlocked}
                      onAdd={pos.addProductToCart}
                      onUpdateQty={pos.updateLineQty}
                    />
                  ))}
                </div>
              )}
            </section>

            <aside className="hidden lg:block">
              <div className="sticky top-20 h-[calc(100svh-10.5rem)] min-h-[460px]">
                <CartSummaryPanel
                  pos={pos}
                  checkoutBlocked={checkoutBlocked}
                  onHold={handleHoldBill}
                  onCheckout={() => setCheckoutOpen(true)}
                />
              </div>
            </aside>
          </div>
        </div>

        <MobileCartDrawer
          pos={pos}
          open={mobileCartOpen}
          checkoutBlocked={checkoutBlocked}
          onOpen={() => setMobileCartOpen(true)}
          onClose={() => setMobileCartOpen(false)}
          onHold={() => {
            setMobileCartOpen(false);
            handleHoldBill();
          }}
          onCheckout={() => {
            setMobileCartOpen(false);
            setCheckoutOpen(true);
          }}
        />

        {checkoutOpen ? <CheckoutPaymentModal onClose={() => setCheckoutOpen(false)} /> : null}
      </PosSessionGate>
    </PosAppShell>
  );
}
