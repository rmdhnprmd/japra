import type { HTMLAttributes, HTMLInputTypeAttribute } from "react";
import type { BlueprintNodeSpec } from "../primitives/BlueprintGrid";

export const LEFT_CELL_BORDERS = "bp-border-b bp-border-r max-sm:border-r-0";
export const RIGHT_CELL_BORDERS = "bp-border-b";

const LEFT_ROW_NODES: readonly BlueprintNodeSpec[] = [
  { corner: "bl", mode: "tee-right" },
  { corner: "br", mode: "tee-left", className: "sm:hidden" },
  { corner: "br", mode: "cross", className: "hidden sm:grid" },
];

export const RIGHT_CELL_NODES: readonly BlueprintNodeSpec[] = [
  { corner: "bl", mode: "tee-right", className: "sm:hidden" },
  { corner: "br", mode: "tee-left" },
];

export const BRANCH_COUNT_NODES: readonly BlueprintNodeSpec[] = [
  { corner: "bl", mode: "tee-right", className: "lg:hidden" },
  { corner: "br", mode: "tee-left", className: "sm:hidden" },
  { corner: "br", mode: "tee-up", className: "hidden sm:grid" },
];

export type DemoTextFieldConfig = {
  id: "full_name" | "company_name" | "email" | "whatsapp";
  label: string;
  placeholder: string;
  autoComplete: string;
  type?: HTMLInputTypeAttribute;
  inputMode?: HTMLAttributes<HTMLInputElement>["inputMode"];
  cellClassName: string;
  nodes: readonly BlueprintNodeSpec[];
};

export const DEMO_TEXT_FIELDS: readonly DemoTextFieldConfig[] = [
  {
    id: "full_name",
    label: "Full name",
    autoComplete: "name",
    placeholder: "Your full name",
    cellClassName: LEFT_CELL_BORDERS,
    nodes: [
      { corner: "tr", mode: "tee-down", className: "hidden sm:grid" },
      ...LEFT_ROW_NODES,
    ],
  },
  {
    id: "company_name",
    label: "Company name",
    autoComplete: "organization",
    placeholder: "PT / Brand name",
    cellClassName: RIGHT_CELL_BORDERS,
    nodes: RIGHT_CELL_NODES,
  },
  {
    id: "email",
    label: "Email",
    type: "email",
    autoComplete: "email",
    placeholder: "you@company.com",
    cellClassName: LEFT_CELL_BORDERS,
    nodes: LEFT_ROW_NODES,
  },
  {
    id: "whatsapp",
    label: "WhatsApp / Phone",
    type: "tel",
    inputMode: "tel",
    autoComplete: "tel",
    placeholder: "+62 812-xxxx-xxxx",
    cellClassName: RIGHT_CELL_BORDERS,
    nodes: RIGHT_CELL_NODES,
  },
];

