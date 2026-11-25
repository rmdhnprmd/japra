"use client";

import { useState, type FormEvent } from "react";

interface ProductFormCardProps {
  submitting: boolean;
  onCreate: (payload: {
    sku: string;
    barcode?: string;
    name: string;
    base_uom: string;
    default_sell_price: number;
    min_reorder_level: number;
    rack_location?: string;
    uoms?: Array<{ uom_name: string; conversion_to_base: number }>;
  }) => Promise<boolean>;
}

export function ProductFormCard({ submitting, onCreate }: ProductFormCardProps) {
  const [sku, setSku] = useState("");
  const [name, setName] = useState("");
  const [barcode, setBarcode] = useState("");
  const [baseUom, setBaseUom] = useState("Pcs");
  const [sellPrice, setSellPrice] = useState("0");
  const [reorderLevel, setReorderLevel] = useState("5");
  const [rackLocation, setRackLocation] = useState("");
  const [packUom, setPackUom] = useState("");
  const [packConversion, setPackConversion] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const uoms =
      packUom.trim() && Number(packConversion) > 0
        ? [{ uom_name: packUom.trim(), conversion_to_base: Number(packConversion) }]
        : undefined;

    const ok = await onCreate({
      sku: sku.trim(),
      name: name.trim(),
      barcode: barcode.trim() || undefined,
      base_uom: baseUom.trim() || "Pcs",
      default_sell_price: Number(sellPrice) || 0,
      min_reorder_level: Number(reorderLevel) || 0,
      rack_location: rackLocation.trim() || undefined,
      uoms,
    });

    if (ok) {
      setSku("");
      setName("");
      setBarcode("");
      setSellPrice("0");
      setRackLocation("");
      setPackUom("");
      setPackConversion("");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl border border-line bg-surface p-4">
      <h2 className="text-sm font-semibold text-ink">Add SKU to Inventory Catalog</h2>
      <p className="mt-0.5 text-xs text-muted">
        Configure base UoM, optional multi-UoM conversion (e.g. Box = 12 Pcs), reorder level, and rack bin.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <input
          required
          placeholder="SKU (e.g. SKU-KOPI-01)"
          value={sku}
          onChange={(e) => setSku(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <input
          required
          placeholder="Product name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <input
          placeholder="Barcode (optional)"
          value={barcode}
          onChange={(e) => setBarcode(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <input
          placeholder="Base UoM (Pcs)"
          value={baseUom}
          onChange={(e) => setBaseUom(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <input
          type="number"
          min="0"
          step="100"
          placeholder="Default sell price (IDR)"
          value={sellPrice}
          onChange={(e) => setSellPrice(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <input
          type="number"
          min="0"
          step="1"
          placeholder="Min reorder level"
          value={reorderLevel}
          onChange={(e) => setReorderLevel(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <input
          placeholder="Rack location (e.g. A-01)"
          value={rackLocation}
          onChange={(e) => setRackLocation(e.target.value)}
          className="rounded-lg border border-line-strong bg-bg px-3 py-2 text-xs text-ink"
        />
        <div className="grid grid-cols-2 gap-2">
          <input
            placeholder="Alt UoM (Box)"
            value={packUom}
            onChange={(e) => setPackUom(e.target.value)}
            className="rounded-lg border border-line-strong bg-bg px-2.5 py-2 text-xs text-ink"
          />
          <input
            type="number"
            min="1"
            step="1"
            placeholder="x Base"
            value={packConversion}
            onChange={(e) => setPackConversion(e.target.value)}
            className="rounded-lg border border-line-strong bg-bg px-2.5 py-2 text-xs text-ink"
          />
        </div>
      </div>
      <div className="mt-3 flex justify-end">
        <button
          type="submit"
          disabled={submitting}
          className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition hover:opacity-90 disabled:opacity-50"
        >
          {submitting ? "Saving..." : "Create Product"}
        </button>
      </div>
    </form>
  );
}
