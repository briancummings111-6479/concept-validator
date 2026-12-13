import type { FounderDesignation } from "./types";

export interface DesignationMeta {
  value: FounderDesignation;
  label: string;
  shortDescription: string;
  badgeClass: string;
  activeButtonClass: string;
  idleButtonClass: string;
}

export const FOUNDER_DESIGNATIONS: DesignationMeta[] = [
  {
    value: "promising",
    label: "Promising",
    shortDescription: "High promise — evaluate further",
    badgeClass: "border-amber-300 bg-amber-50 text-amber-900",
    activeButtonClass:
      "border-amber-400 bg-amber-100 text-amber-950 font-semibold",
    idleButtonClass:
      "border-slate-200 bg-white text-slate-600 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-900",
  },
  {
    value: "approved",
    label: "Approved",
    shortDescription: "Approved by founder",
    badgeClass: "border-emerald-300 bg-emerald-50 text-emerald-800",
    activeButtonClass:
      "border-emerald-400 bg-emerald-100 text-emerald-900 font-semibold",
    idleButtonClass:
      "border-slate-200 bg-white text-slate-600 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800",
  },
  {
    value: "rejected",
    label: "Rejected",
    shortDescription: "Rejected — kept for reference without deleting",
    badgeClass: "border-red-200 bg-red-50 text-red-800",
    activeButtonClass:
      "border-red-300 bg-red-100 text-red-900 font-semibold",
    idleButtonClass:
      "border-slate-200 bg-white text-slate-600 hover:border-red-200 hover:bg-red-50 hover:text-red-800",
  },
];

const DESIGNATION_MAP = new Map<FounderDesignation, DesignationMeta>(
  FOUNDER_DESIGNATIONS.map((item) => [item.value, item])
);

export function isFounderDesignation(
  value: unknown
): value is FounderDesignation {
  return value === "promising" || value === "approved" || value === "rejected";
}

export function normalizeFounderDesignation(
  value: unknown
): FounderDesignation | null {
  return isFounderDesignation(value) ? value : null;
}

export function getDesignationMeta(
  designation: FounderDesignation | null | undefined
): DesignationMeta | null {
  if (!designation) return null;
  return DESIGNATION_MAP.get(designation) ?? null;
}
