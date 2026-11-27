// Dates are handled as plain local "YYYY-MM-DD" strings (the admin screen
// runs in the shop, on UK time), matching the backend's ?from=&to= filter.

export interface DateRange {
  from: string;
  to: string;
}

export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function fromDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function todayRange(): DateRange {
  const today = toDateKey(new Date());
  return { from: today, to: today };
}

export const PRESETS: { label: string; range: () => DateRange }[] = [
  { label: 'Today', range: todayRange },
  {
    label: 'Yesterday',
    range: () => {
      const y = toDateKey(addDays(new Date(), -1));
      return { from: y, to: y };
    },
  },
  {
    label: 'Last 7 days',
    range: () => ({ from: toDateKey(addDays(new Date(), -6)), to: toDateKey(new Date()) }),
  },
  {
    label: 'This month',
    range: () => {
      const now = new Date();
      return { from: toDateKey(new Date(now.getFullYear(), now.getMonth(), 1)), to: toDateKey(now) };
    },
  },
];

export function isSameRange(a: DateRange, b: DateRange): boolean {
  return a.from === b.from && a.to === b.to;
}

export function rangeIncludesToday(range: DateRange): boolean {
  const today = toDateKey(new Date());
  return range.from <= today && today <= range.to;
}

export function describeRange(range: DateRange): string {
  const today = toDateKey(new Date());
  const fmt = (key: string) =>
    fromDateKey(key).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  if (range.from === range.to) {
    return range.from === today ? `Today, ${fmt(range.from)}` : fmt(range.from);
  }
  return `${fmt(range.from)} – ${fmt(range.to)}`;
}
