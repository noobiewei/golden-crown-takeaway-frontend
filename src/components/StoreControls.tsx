import { useEffect, useState } from 'react';
import { toDateKey } from '../lib/dateRange';
import { canOrder, fetchStoreStatus, formatTime, type StoreStatus } from '../lib/storeStatus';

const ADMIN_STATUS_URL = '/api/admin/store/status';

function formatDate(key: string): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
}

/** Admin panel to pause online orders or add an extra opening day (e.g. a bank holiday Monday). */
export default function StoreControls() {
  const [status, setStatus] = useState<StoreStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [extraDate, setExtraDate] = useState(() => toDateKey(new Date()));
  const [extraFrom, setExtraFrom] = useState('17:00');
  const [extraTo, setExtraTo] = useState('22:30');

  useEffect(() => {
    const load = () => fetchStoreStatus(ADMIN_STATUS_URL).then(setStatus).catch(() => {});
    load();
    const interval = setInterval(load, 60_000);
    return () => clearInterval(interval);
  }, []);

  async function send(path: string, method: string, body?: unknown) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/store/${path}`, {
        method,
        credentials: 'include',
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(data?.error ?? `Request failed: ${response.status}`);
      }
      setStatus(await response.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  if (!status) return null;

  const taking = canOrder(status);
  const dot = status.paused ? 'bg-red-500' : taking ? 'bg-green-500' : 'bg-slate-400';
  const headline = status.paused
    ? 'Online orders PAUSED'
    : status.acceptingOrders
      ? 'Taking online orders'
      : status.preOrderOpensAt
        ? 'Taking pre-orders'
        : 'Closed (outside opening hours)';

  return (
    <div
      className={`rounded-xl shadow-sm border p-4 mb-4 ${
        status.paused ? 'bg-red-50 border-red-200' : 'bg-white border-black/5'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold text-brand-ink flex items-center gap-2">
            <span className={`w-2.5 h-2.5 rounded-full ${dot}`} />
            {headline}
          </p>
          <p className="text-sm text-brand-ink/60">
            Customers see: “{status.label}”
            {status.pauseMode === 'TODAY' && ' — switches back on automatically tomorrow.'}
            {status.pauseMode === 'UNTIL_RESUMED' && ' — stays paused until you resume.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {status.paused ? (
            <button
              disabled={busy}
              onClick={() => send('resume', 'POST')}
              className="text-sm font-semibold rounded-full px-4 py-2 bg-brand-green text-white hover:bg-brand-green-dark disabled:opacity-50"
            >
              Resume online orders
            </button>
          ) : (
            <>
              <button
                disabled={busy}
                onClick={() => send('pause', 'POST', { untilResumed: false })}
                className="text-sm font-semibold rounded-full px-4 py-2 bg-red-600 text-white hover:bg-red-700 disabled:opacity-50"
              >
                Pause for today
              </button>
              <button
                disabled={busy}
                onClick={() => send('pause', 'POST', { untilResumed: true })}
                className="text-sm font-semibold rounded-full px-4 py-2 border border-red-600 text-red-700 hover:bg-red-50 disabled:opacity-50"
              >
                Pause until I resume
              </button>
            </>
          )}
        </div>
      </div>

      <div className="border-t border-black/5 mt-4 pt-3 text-sm">
        {status.specialOpenDate && status.specialOpenFrom && status.specialOpenTo ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p>
              <span className="font-semibold">Extra opening:</span> {formatDate(status.specialOpenDate)},{' '}
              {formatTime(status.specialOpenFrom)}–{formatTime(status.specialOpenTo)}
            </p>
            <button
              disabled={busy}
              onClick={() => send('special-opening', 'DELETE')}
              className="text-red-700 font-medium hover:underline disabled:opacity-50"
            >
              Remove
            </button>
          </div>
        ) : (
          <div>
            <p className="text-brand-ink/60 mb-2">
              Opening on a day you're normally closed (e.g. a bank holiday Monday)? Set the date and hours:
            </p>
            <div className="flex flex-wrap items-end gap-2">
              <input
                type="date"
                value={extraDate}
                min={toDateKey(new Date())}
                onChange={(e) => setExtraDate(e.target.value)}
                className="border border-black/15 rounded-lg px-2 py-1.5"
                aria-label="Extra opening date"
              />
              <input
                type="time"
                value={extraFrom}
                onChange={(e) => setExtraFrom(e.target.value)}
                className="border border-black/15 rounded-lg px-2 py-1.5"
                aria-label="Opening time"
              />
              <span className="pb-2">to</span>
              <input
                type="time"
                value={extraTo}
                onChange={(e) => setExtraTo(e.target.value)}
                className="border border-black/15 rounded-lg px-2 py-1.5"
                aria-label="Closing time"
              />
              <button
                disabled={busy}
                onClick={() => send('special-opening', 'PUT', { date: extraDate, from: extraFrom, to: extraTo })}
                className="font-semibold rounded-full px-4 py-2 bg-brand-green text-white hover:bg-brand-green-dark disabled:opacity-50"
              >
                Open on this day
              </button>
            </div>
          </div>
        )}
        {error && <p className="text-red-600 mt-2">{error}</p>}
      </div>
    </div>
  );
}
