// Busy-night notices that switch themselves on and off by date (UK time),
// so nobody has to remember to remove them afterwards.

export type BusyNight = { headline: string; name: string };

// Keyed by "MM-DD" in UK time. Add a line here to show the notice on another night.
const BUSY_NIGHTS: Record<string, BusyNight> = {
  '12-24': { headline: "🎄 It's Christmas Eve, our busiest night of the year!", name: 'Christmas Eve' },
  '12-31': { headline: "🎆 It's New Year's Eve, one of our busiest nights of the year!", name: "New Year's Eve" },
};

function ukMonthDay(date: Date): string {
  // "12-24" style month-day in UK time, whatever the device's time zone.
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', month: '2-digit', day: '2-digit' })
    .formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('month')}-${get('day')}`;
}

export function getBusyNight(date: Date = new Date()): BusyNight | null {
  return BUSY_NIGHTS[ukMonthDay(date)] ?? null;
}

export function busyNightWaitTime(orderType: 'PICKUP' | 'DELIVERY', night: BusyNight): string {
  return orderType === 'PICKUP'
    ? `30–45 minutes (busy ${night.name})`
    : `1 hour 30 minutes to 2 hours (busy ${night.name})`;
}
