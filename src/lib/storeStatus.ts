import { useEffect, useState } from 'react';

export type PauseMode = 'NONE' | 'TODAY' | 'UNTIL_RESUMED';

// Mirrors StoreStatus.java. Times are "HH:mm:ss", dates "YYYY-MM-DD", UK time.
export interface StoreStatus {
  acceptingOrders: boolean;
  preOrderOpensAt: string | null;
  paused: boolean;
  label: string;
  todayHoursOpen: string | null;
  todayHoursClose: string | null;
  pauseMode: PauseMode;
  specialOpenDate: string | null;
  specialOpenFrom: string | null;
  specialOpenTo: string | null;
}

const REFRESH_MS = 60_000;

export async function fetchStoreStatus(url = '/api/store/status'): Promise<StoreStatus> {
  const response = await fetch(url, { credentials: 'include' });
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);
  return response.json();
}

/** Live shop status for customer pages; null until the first load. */
export function useStoreStatus(): StoreStatus | null {
  const [status, setStatus] = useState<StoreStatus | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = () =>
      fetchStoreStatus()
        .then((s) => !cancelled && setStatus(s))
        .catch(() => {});
    load();
    const interval = setInterval(load, REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  return status;
}

export function canOrder(status: StoreStatus): boolean {
  return status.acceptingOrders || status.preOrderOpensAt !== null;
}

/** "17:00:00" or "2026-11-27T17:00:00" → "5pm"; "22:30:00" → "10:30pm". */
export function formatTime(value: string): string {
  const time = value.includes('T') ? value.split('T')[1] : value;
  const [h, m] = time.split(':').map(Number);
  const period = h >= 12 ? 'pm' : 'am';
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${hour12}${period}` : `${hour12}:${String(m).padStart(2, '0')}${period}`;
}
