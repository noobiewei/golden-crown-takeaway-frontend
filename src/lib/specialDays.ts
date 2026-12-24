// Busy-night notices that switch themselves on and off by date (UK time),
// so nobody has to remember to remove them afterwards.

function ukMonthDay(date: Date = new Date()): string {
  // "12-24" style month-day in UK time, whatever the device's time zone.
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', month: '2-digit', day: '2-digit' })
    .formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('month')}-${get('day')}`;
}

export function isChristmasEve(date: Date = new Date()): boolean {
  return ukMonthDay(date) === '12-24';
}

export const CHRISTMAS_EVE_TIMES = {
  PICKUP: '30–45 minutes (busy Christmas Eve)',
  DELIVERY: '1 hour 30 minutes to 2 hours (busy Christmas Eve)',
} as const;
