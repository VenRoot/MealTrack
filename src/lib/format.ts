import { MacroSummary } from "../types/meal-plan";

export const dayOrder = [
  "Montag",
  "Dienstag",
  "Mittwoch",
  "Donnerstag",
  "Freitag",
  "Samstag",
  "Sonntag",
];

export function formatQuantity(quantity: number | null, unit: string) {
  if (quantity === null) {
    return unit ? `0 ${unit}` : "0";
  }

  const hasDecimals = Math.abs(quantity % 1) > 0.001;
  const value = hasDecimals ? quantity.toFixed(1) : quantity.toFixed(0);

  return unit ? `${value} ${unit}` : value;
}

export function formatShortDate(isoString: string) {
  return new Intl.DateTimeFormat("de-DE", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(isoString));
}

export function formatTodayName() {
  const day = new Intl.DateTimeFormat("de-DE", { weekday: "long" }).format(new Date());
  return day.charAt(0).toUpperCase() + day.slice(1);
}

export function formatMacroLine(summary: MacroSummary | null) {
  if (!summary) {
    return "Keine Makrodaten";
  }

  return `${nullable(summary.kcal)} kcal  ·  P ${nullable(summary.proteinG)}  ·  C ${nullable(summary.carbsG)}  ·  F ${nullable(summary.fatG)}`;
}

export function nullable(value: number | null) {
  if (value === null) {
    return "-";
  }

  const hasDecimals = Math.abs(value % 1) > 0.05;
  return hasDecimals ? value.toFixed(1) : value.toFixed(0);
}

export function dayIndex(day: string) {
  const index = dayOrder.indexOf(day);
  return index === -1 ? 99 : index;
}
