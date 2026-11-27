import { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { playNewOrderChime } from '../../lib/notificationSound';
import { enablePushNotifications } from '../../lib/pushNotifications';
import { FREE_DRINK_LABELS, type Order, type OrderStatus } from '../../types';
import { formatTime } from '../../lib/storeStatus';
import StoreControls from '../../components/StoreControls';
import {
  PRESETS,
  describeRange,
  isSameRange,
  rangeIncludesToday,
  todayRange,
  type DateRange,
} from '../../lib/dateRange';

const STATUS_STYLES: Record<OrderStatus, string> = {
  PENDING: 'bg-amber-100 text-amber-700',
  CONFIRMED: 'bg-green-100 text-green-700',
  CANCELLED: 'bg-red-100 text-red-700',
};

const BASE_TITLE = 'Golden Crown Admin — Orders';
const POLL_INTERVAL_MS = 15_000;

async function fetchOrders(range: DateRange): Promise<Order[]> {
  const params = new URLSearchParams({ from: range.from, to: range.to });
  const response = await fetch(`/api/admin/orders?${params}`, { credentials: 'include' });
  if (!response.ok) throw new Error(`Request failed: ${response.status}`);
  return response.json();
}

function formatMoney(amount: number): string {
  return `£${amount.toFixed(2)}`;
}

export default function AdminOrdersPage() {
  const { username, logout } = useAdminAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [range, setRange] = useState<DateRange>(todayRange);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  // New orders that arrived today while a different date range is on screen.
  const [unseenTodayCount, setUnseenTodayCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [newOrderIds, setNewOrderIds] = useState<Set<number>>(new Set());
  const [pushStatus, setPushStatus] = useState<'unknown' | 'off' | 'enabling' | 'on' | 'error'>('unknown');
  const [pushError, setPushError] = useState<string | null>(null);

  // null until the very first successful fetch — lets us tell "first load"
  // apart from "a real poll", so we don't treat every order as new on open.
  // Always tracks *today's* orders, whatever range is on screen, so the
  // new-order chime keeps working while looking back at older dates.
  const knownOrderIds = useRef<Set<number> | null>(null);
  // Ignores responses from an older request if the range changed meanwhile.
  const latestRequest = useRef(0);

  useEffect(() => {
    loadOrders();
    const interval = setInterval(loadOrders, POLL_INTERVAL_MS);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range.from, range.to]);

  useEffect(() => {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      setPushStatus('error');
      setPushError('Not supported in this browser.');
      return;
    }
    navigator.serviceWorker.ready
      .then((registration) => registration.pushManager.getSubscription())
      .then((subscription) => setPushStatus(subscription ? 'on' : 'off'))
      .catch(() => setPushStatus('off'));
  }, []);

  async function handleEnablePush() {
    setPushStatus('enabling');
    setPushError(null);
    try {
      await enablePushNotifications();
      setPushStatus('on');
    } catch (err) {
      setPushStatus('error');
      setPushError(err instanceof Error ? err.message : 'Something went wrong');
    }
  }

  useEffect(() => {
    function clearBadgeOnFocus() {
      if (document.visibilityState === 'visible') {
        document.title = BASE_TITLE;
      }
    }
    document.addEventListener('visibilitychange', clearBadgeOnFocus);
    return () => document.removeEventListener('visibilitychange', clearBadgeOnFocus);
  }, []);

  async function loadOrders() {
    const requestId = ++latestRequest.current;
    const viewingToday = isSameRange(range, todayRange());
    try {
      const [shown, todays] = await Promise.all([
        fetchOrders(range),
        viewingToday ? null : fetchOrders(todayRange()),
      ]);
      if (requestId !== latestRequest.current) return;

      const todaysOrders = todays ?? shown;
      const currentIds = new Set(todaysOrders.map((o) => o.id));

      if (knownOrderIds.current) {
        const freshlyArrived = todaysOrders.filter((o) => !knownOrderIds.current!.has(o.id));
        if (freshlyArrived.length > 0) {
          playNewOrderChime();
          document.title = `🔔 (${freshlyArrived.length}) New Order${freshlyArrived.length > 1 ? 's' : ''} — ${BASE_TITLE}`;
          setNewOrderIds((current) => {
            const next = new Set(current);
            freshlyArrived.forEach((o) => next.add(o.id));
            return next;
          });
          if (!rangeIncludesToday(range)) {
            setUnseenTodayCount((count) => count + freshlyArrived.length);
          }
        }
      }

      knownOrderIds.current = currentIds;
      setOrders(shown);
      setError(null);
    } catch (err) {
      if (requestId !== latestRequest.current) return;
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      if (requestId === latestRequest.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }

  function changeRange(next: DateRange) {
    if (!next.from || !next.to) return;
    // Keep the range the right way round if someone picks dates backwards.
    const ordered = next.from <= next.to ? next : { from: next.to, to: next.from };
    if (isSameRange(ordered, range)) return;
    setRefreshing(true);
    setRange(ordered);
    if (rangeIncludesToday(ordered)) setUnseenTodayCount(0);
  }

  async function updateStatus(orderId: number, status: OrderStatus) {
    const response = await fetch(`/api/admin/orders/${orderId}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ status }),
    });

    if (response.ok) {
      const updated: Order = await response.json();
      setOrders((current) => current.map((o) => (o.id === updated.id ? updated : o)));
      setNewOrderIds((current) => {
        const next = new Set(current);
        next.delete(orderId);
        return next;
      });
    }
  }

  if (loading) return <p className="text-center text-brand-ink/60 py-20">Loading orders...</p>;

  // Cancelled orders are listed but don't count towards the takings.
  const counted = orders.filter((o) => o.status !== 'CANCELLED');
  const cancelledCount = orders.length - counted.length;
  const sum = (list: Order[]) => list.reduce((total, o) => total + o.totalPrice, 0);
  const totalTakings = sum(counted);
  const cardTakings = sum(counted.filter((o) => o.paymentMethod === 'CARD'));
  const cashTakings = sum(counted.filter((o) => o.paymentMethod === 'CASH'));
  const deliveryCount = counted.filter((o) => o.orderType === 'DELIVERY').length;

  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <h1 className="font-display text-3xl font-bold text-brand-green">Orders</h1>
        <div className="flex items-center gap-4 text-sm">
          {pushStatus === 'on' && <span className="text-brand-green/70">🔔 Notifications on</span>}
          {(pushStatus === 'off' || pushStatus === 'enabling') && (
            <button
              onClick={handleEnablePush}
              disabled={pushStatus === 'enabling'}
              className="text-brand-green font-medium hover:underline disabled:opacity-50"
            >
              {pushStatus === 'enabling' ? 'Enabling…' : 'Enable Notifications'}
            </button>
          )}
          {pushStatus === 'error' && (
            <span className="text-red-600" title={pushError ?? undefined}>
              Notifications unavailable
            </span>
          )}
          <button onClick={() => loadOrders()} className="text-brand-green font-medium hover:underline">
            Refresh
          </button>
          <Link to="/admin/menu" className="text-brand-green font-medium hover:underline">
            Menu Editor
          </Link>
          <span className="text-brand-ink/60">Logged in as {username}</span>
          <button onClick={logout} className="text-brand-green font-medium hover:underline">
            Log out
          </button>
        </div>
      </div>

      <StoreControls />

      {/* Date filter */}
      <div className="bg-white rounded-xl shadow-sm border border-black/5 p-4 mb-4">
        <div className="flex flex-wrap items-center gap-2 mb-3">
          {PRESETS.map((preset) => {
            const presetRange = preset.range();
            const active = isSameRange(presetRange, range);
            return (
              <button
                key={preset.label}
                onClick={() => changeRange(presetRange)}
                className={`text-sm font-medium rounded-full px-3 py-1.5 transition-colors ${
                  active ? 'bg-brand-green text-white' : 'bg-brand-cream text-brand-green hover:bg-brand-green/10'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-end gap-3 text-sm">
          <label className="flex flex-col gap-1">
            <span className="text-brand-ink/60">From</span>
            <input
              type="date"
              value={range.from}
              onChange={(e) => changeRange({ from: e.target.value, to: range.to })}
              className="border border-black/15 rounded-lg px-2 py-1.5"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-brand-ink/60">To</span>
            <input
              type="date"
              value={range.to}
              onChange={(e) => changeRange({ from: range.from, to: e.target.value })}
              className="border border-black/15 rounded-lg px-2 py-1.5"
            />
          </label>
          {refreshing && <span className="text-brand-ink/50 pb-2">Loading…</span>}
        </div>
      </div>

      {unseenTodayCount > 0 && (
        <button
          onClick={() => changeRange(todayRange())}
          className="w-full mb-4 bg-brand-gold text-brand-ink font-semibold rounded-xl px-4 py-3 text-left"
        >
          🔔 {unseenTodayCount} new order{unseenTodayCount > 1 ? 's' : ''} today — tap to view today's orders
        </button>
      )}

      {error && <p className="text-red-600 text-sm mb-4">Couldn't refresh orders: {error}</p>}

      {/* Totals for the selected period */}
      <div className="bg-brand-green text-white rounded-xl shadow-sm p-5 mb-6">
        <p className="text-sm text-white/80">{describeRange(range)}</p>
        <div className="flex flex-wrap items-end justify-between gap-4 mt-1">
          <div>
            <p className="text-sm text-white/80">Total takings</p>
            <p className="font-display text-4xl font-bold">{formatMoney(totalTakings)}</p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-2 text-sm">
            <div>
              <p className="text-white/70">Orders</p>
              <p className="font-semibold text-lg">{counted.length}</p>
            </div>
            <div>
              <p className="text-white/70">Card</p>
              <p className="font-semibold text-lg">{formatMoney(cardTakings)}</p>
            </div>
            <div>
              <p className="text-white/70">Cash</p>
              <p className="font-semibold text-lg">{formatMoney(cashTakings)}</p>
            </div>
            <div>
              <p className="text-white/70">Delivery / Pickup</p>
              <p className="font-semibold text-lg">
                {deliveryCount} / {counted.length - deliveryCount}
              </p>
            </div>
          </div>
        </div>
        {cancelledCount > 0 && (
          <p className="text-xs text-white/70 mt-3">
            {cancelledCount} cancelled order{cancelledCount > 1 ? 's' : ''} not included in the total.
          </p>
        )}
      </div>

      {orders.length === 0 ? (
        <p className="text-brand-ink/60">No orders for this period.</p>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <div
              key={order.id}
              className={`bg-white rounded-xl shadow-sm border p-5 transition-colors ${
                newOrderIds.has(order.id) ? 'border-brand-gold ring-2 ring-brand-gold/40' : 'border-black/5'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
                <div>
                  <p className="font-semibold text-brand-ink flex items-center gap-2">
                    Order #{order.id} — {order.customerName}
                    {newOrderIds.has(order.id) && (
                      <span className="text-xs font-bold text-brand-ink bg-brand-gold rounded-full px-2 py-0.5">
                        NEW
                      </span>
                    )}
                    {order.scheduledFor && (
                      <span className="text-xs font-bold text-white bg-purple-600 rounded-full px-2 py-0.5">
                        PRE-ORDER · {formatTime(order.scheduledFor)}
                      </span>
                    )}
                    {order.paymentMethod === 'CASH' ? (
                      <span className="text-xs font-bold text-white bg-slate-500 rounded-full px-2 py-0.5">
                        CASH
                      </span>
                    ) : (
                      order.paymentStatus !== 'PAID' && (
                        <span className="text-xs font-bold text-white bg-red-600 rounded-full px-2 py-0.5">
                          UNPAID
                        </span>
                      )
                    )}
                  </p>
                  <p className="text-sm text-brand-ink/60">
                    {order.customerPhone} · {new Date(order.createdAt).toLocaleString()}
                  </p>
                  <p className="text-sm text-brand-ink/60">
                    {order.orderType === 'DELIVERY'
                      ? `Delivery to ${order.deliveryAddress}, ${order.deliveryPostcode}`
                      : 'Pickup'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Link
                    to={`/admin/orders/${order.id}/print`}
                    target="_blank"
                    className="text-xs font-medium text-brand-green hover:underline whitespace-nowrap"
                  >
                    Print Receipt
                  </Link>
                  <select
                    value={order.status}
                    onChange={(e) => updateStatus(order.id, e.target.value as OrderStatus)}
                    className={`text-xs font-medium rounded-full px-3 py-1.5 border-0 ${STATUS_STYLES[order.status]}`}
                  >
                    <option value="PENDING">PENDING</option>
                    <option value="CONFIRMED">CONFIRMED</option>
                    <option value="CANCELLED">CANCELLED</option>
                  </select>
                </div>
              </div>

              <ul className="divide-y divide-black/5 border-t border-black/5 pt-2">
                {order.items.map((line) => {
                  const extrasPrice = line.extras.reduce((sum, e) => sum + e.priceAtOrder, 0);
                  const lineTotal = (line.priceAtOrder + extrasPrice) * line.quantity;

                  return (
                    <li key={line.id} className="py-1.5 text-sm">
                      <div className="flex justify-between">
                        <span>
                          {line.menuItem.name} <span className="text-brand-ink/50">x{line.quantity}</span>
                        </span>
                        <span className="font-medium">£{lineTotal.toFixed(2)}</span>
                      </div>
                      {line.extras.length > 0 && (
                        <p className="text-brand-ink/50 text-xs">
                          + {line.extras.map((e) => e.name).join(', ')}
                        </p>
                      )}
                      {line.note && <p className="text-brand-ink/50 text-xs">Note: {line.note}</p>}
                    </li>
                  );
                })}
              </ul>

              {order.freeDrinkChoice && (
                <p className="text-brand-green text-xs font-medium mt-2 pt-2 border-t border-black/5">
                  🎁 Free drink: {FREE_DRINK_LABELS[order.freeDrinkChoice]}
                </p>
              )}

              {order.specialInstructions && (
                <p className="text-brand-ink/60 text-xs mt-2 pt-2 border-t border-black/5">
                  Special instructions: {order.specialInstructions}
                </p>
              )}

              <div className="flex justify-between pt-2 mt-1 border-t border-black/5 font-semibold text-sm">
                <span>Total{order.deliveryFee > 0 && ` (incl. £${order.deliveryFee.toFixed(2)} delivery)`}</span>
                <span>£{order.totalPrice.toFixed(2)}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
