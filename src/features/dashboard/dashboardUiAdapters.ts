const MONTH_LABELS = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

export interface MonthRange {
  year: number;
  month: number; // 1-12
  startIso: string; // YYYY-MM-DD, inclusive
  endIso: string; // YYYY-MM-DD, inclusive
}

// Local calendar month (not UTC) - route_date/dispatch_date are plain dates
// with no timezone component, so comparisons must use the same civil month
// the user is actually in.
export function currentMonthRange(now: Date = new Date()): MonthRange {
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const lastDay = new Date(year, month, 0).getDate();
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    year,
    month,
    startIso: `${year}-${pad(month)}-01`,
    endIso: `${year}-${pad(month)}-${pad(lastDay)}`,
  };
}

export function currentMonthLabel(now: Date = new Date()): string {
  return MONTH_LABELS[now.getMonth()];
}

export function formatKilometers(value: number): string {
  return `${value.toLocaleString("es-PE", { maximumFractionDigits: 0 })} km`;
}

export function formatLiters(value: number): string {
  return `${value.toLocaleString("es-PE", { maximumFractionDigits: 0 })} L`;
}

export function formatCount(value: number): string {
  return value.toLocaleString("es-PE");
}
