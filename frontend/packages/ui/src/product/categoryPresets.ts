export type ProductCategoryIconKey =
  | "food"
  | "drink"
  | "coffee"
  | "bakery"
  | "grocery"
  | "retail"
  | "service"
  | "general";

export interface ProductCategoryPreset {
  key: ProductCategoryIconKey;
  labelId: string;
  labelEn: string;
  gradient: string;
  accentColor: string;
  pillBg: string;
}

export const PRODUCT_CATEGORY_PRESETS: ReadonlyArray<ProductCategoryPreset> = [
  {
    key: "food",
    labelId: "Makanan",
    labelEn: "Food",
    gradient: "linear-gradient(135deg, #fff1eb 0%, #fde0d4 100%)",
    accentColor: "#d14b2a",
    pillBg: "rgba(255, 255, 255, 0.82)",
  },
  {
    key: "drink",
    labelId: "Minuman",
    labelEn: "Drinks",
    gradient: "linear-gradient(135deg, #eef6ff 0%, #dbeafe 100%)",
    accentColor: "#1d4ed8",
    pillBg: "rgba(255, 255, 255, 0.82)",
  },
  {
    key: "coffee",
    labelId: "Kopi & Teh",
    labelEn: "Coffee & Tea",
    gradient: "linear-gradient(135deg, #f8f1eb 0%, #ead8c7 100%)",
    accentColor: "#7c4a2d",
    pillBg: "rgba(255, 255, 255, 0.82)",
  },
  {
    key: "bakery",
    labelId: "Roti & Kue",
    labelEn: "Bakery",
    gradient: "linear-gradient(135deg, #fff8eb 0%, #fde6bd 100%)",
    accentColor: "#b45309",
    pillBg: "rgba(255, 255, 255, 0.82)",
  },
  {
    key: "grocery",
    labelId: "Sembako",
    labelEn: "Grocery",
    gradient: "linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%)",
    accentColor: "#047857",
    pillBg: "rgba(255, 255, 255, 0.82)",
  },
  {
    key: "retail",
    labelId: "Ritel & Barang",
    labelEn: "Retail",
    gradient: "linear-gradient(135deg, #f5f3ff 0%, #e9e4ff 100%)",
    accentColor: "#6d28d9",
    pillBg: "rgba(255, 255, 255, 0.82)",
  },
  {
    key: "service",
    labelId: "Jasa",
    labelEn: "Services",
    gradient: "linear-gradient(135deg, #f0f9ff 0%, #d8f1fe 100%)",
    accentColor: "#0369a1",
    pillBg: "rgba(255, 255, 255, 0.82)",
  },
  {
    key: "general",
    labelId: "Umum",
    labelEn: "General",
    gradient: "linear-gradient(135deg, #faf2ee 0%, #f1e3dc 100%)",
    accentColor: "#574d48",
    pillBg: "rgba(255, 255, 255, 0.82)",
  },
];

const PRESET_MAP = new Map<ProductCategoryIconKey, ProductCategoryPreset>(
  PRODUCT_CATEGORY_PRESETS.map((preset) => [preset.key, preset]),
);

export function getCategoryPreset(iconKey?: string | null): ProductCategoryPreset {
  if (iconKey && PRESET_MAP.has(iconKey as ProductCategoryIconKey)) {
    return PRESET_MAP.get(iconKey as ProductCategoryIconKey)!;
  }
  return PRESET_MAP.get("general")!;
}

export function extractProductInitials(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0);
  if (words.length === 0) return "JP";
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return `${words[0][0] ?? ""}${words[1][0] ?? ""}`.toUpperCase();
}
