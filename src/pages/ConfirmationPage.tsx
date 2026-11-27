import { useState, useEffect } from 'react';
import { useSearchParams, Navigate, Link } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { getEstimatedWaitTime } from '../lib/estimatedWaitTime';
import { formatTime } from '../lib/storeStatus';
import { GOOGLE_REVIEW_URL } from '../lib/reviewLink';
import { FREE_DRINK_LABELS, type Order } from '../types';

const MAX_POLL_ATTEMPTS = 5;
const POLL_INTERVAL_MS = 1500;

export default function ConfirmationPage() {
  const [searchParams] = useSearchParams();
  const sessionId = searchParams.get('session_id');
  const orderToken = searchParams.get('order_token');
  const { clearCart } = useCart();

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!sessionId && !orderToken) return;

    let attempts = 0;
    let cancelled = false;

    function poll() {
      const url = sessionId
        ? `/api/orders/by-session/${sessionId}`
        : `/api/orders/by-token/${orderToken}`;

      fetch(url)
        .then((response) => {
          if (!response.ok) throw new Error(`Request failed: ${response.status}`);
          return response.json();
        })
        .then((data: Order) => {
          if (cancelled) return;
          attempts += 1;

          // Card orders: Stripe already sent us here via its success_url, so
          // payment did succeed — but our webhook (the actual source of truth)
          // might take a moment to arrive and flip paymentStatus to PAID. Poll
          // briefly rather than showing a stale "unpaid" state. Cash orders have
          // no async payment step to wait for, so one fetch is enough.
          if (data.paymentMethod === 'CASH' || data.paymentStatus === 'PAID' || attempts >= MAX_POLL_ATTEMPTS) {
            setOrder(data);
            setLoading(false);
            clearCart();
          } else {
            setTimeout(poll, POLL_INTERVAL_MS);
          }
        })
        .catch((err: Error) => {
          if (cancelled) return;
          setError(err.message);
          setLoading(false);
        });
    }

    poll();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, orderToken]);

  if (!sessionId && !orderToken) {
    return <Navigate to="/" replace />;
  }

  if (loading) {
    return <p className="text-center text-brand-ink/60 py-20">Confirming your order...</p>;
  }

  if (error || !order) {
    return (
      <p className="text-center text-red-600 py-20">
        We couldn't find that order. If you were charged, please contact us with your payment reference.
      </p>
    );
  }

  return (
    <div className="max-w-xl mx-auto text-center">
      <div className="w-16 h-16 rounded-full bg-green-100 text-green-600 flex items-center justify-center text-3xl mx-auto mb-4">
        ✓
      </div>
      <h1 className="font-display text-3xl font-bold text-brand-green mb-2">Order Confirmed!</h1>
      <p className="text-brand-ink/70 mb-1">
        Thanks, {order.customerName} — your order <span className="font-semibold">#{order.id}</span> has been received.
      </p>
      {order.paymentMethod === 'CASH' ? (
        <p className="text-amber-700 text-sm mb-1">
          Please have £{order.totalPrice.toFixed(2)} ready to pay by cash on {order.orderType === 'DELIVERY' ? 'delivery' : 'collection'}.
        </p>
      ) : (
        order.paymentStatus !== 'PAID' && (
          <p className="text-amber-700 text-sm mb-1">Finalizing your payment confirmation — this can take a moment.</p>
        )
      )}
      <p className="text-brand-ink/70 mb-1">
        {order.orderType === 'DELIVERY'
          ? `We'll deliver to: ${order.deliveryAddress}`
          : "We'll have it ready for pickup."}
      </p>
      {order.scheduledFor ? (
        <p className="text-brand-ink/70 mb-6">
          <span className="font-medium">Pre-order:</span> we open at {formatTime(order.scheduledFor)} —{' '}
          {order.orderType === 'DELIVERY'
            ? `we'll deliver it soon after we open.`
            : `ready to collect from ${formatTime(order.scheduledFor)}.`}
        </p>
      ) : (
        <p className="text-brand-ink/70 mb-6">
          Estimated {order.orderType === 'DELIVERY' ? 'delivery' : 'ready'} time:{' '}
          <span className="font-medium">{getEstimatedWaitTime(order.orderType, order.createdAt)}</span>
        </p>
      )}

      <div className="bg-white rounded-xl shadow-sm border border-black/5 p-5 text-left">
        <ul className="divide-y divide-black/5">
          {order.items.map((line) => {
            const extrasPrice = line.extras.reduce((sum, e) => sum + e.priceAtOrder, 0);
            const lineTotal = (line.priceAtOrder + extrasPrice) * line.quantity;

            return (
              <li key={line.id} className="py-2 text-sm">
                <div className="flex justify-between">
                  <span>
                    {line.menuItem.name} <span className="text-brand-ink/50">x{line.quantity}</span>
                  </span>
                  <span className="font-medium">£{lineTotal.toFixed(2)}</span>
                </div>
                {line.extras.length > 0 && (
                  <p className="text-brand-ink/50 text-xs mt-0.5">
                    + {line.extras.map((e) => e.name).join(', ')}
                  </p>
                )}
                {line.note && <p className="text-brand-ink/50 text-xs mt-0.5">Note: {line.note}</p>}
              </li>
            );
          })}
        </ul>
        {order.freeDrinkChoice && (
          <p className="text-brand-green text-xs font-medium pt-2 mt-1 border-t border-black/5">
            🎁 Free drink: {FREE_DRINK_LABELS[order.freeDrinkChoice]}
          </p>
        )}
        {order.specialInstructions && (
          <p className="text-brand-ink/60 text-xs pt-2 mt-1 border-t border-black/5">
            Special instructions: {order.specialInstructions}
          </p>
        )}
        {order.deliveryFee > 0 && (
          <>
            <div className="flex justify-between pt-3 mt-1 border-t border-black/5 text-sm">
              <span className="text-brand-ink/70">Subtotal</span>
              <span>£{(order.totalPrice - order.deliveryFee).toFixed(2)}</span>
            </div>
            <div className="flex justify-between pt-1 text-sm">
              <span className="text-brand-ink/70">Delivery fee</span>
              <span>£{order.deliveryFee.toFixed(2)}</span>
            </div>
          </>
        )}
        <div className="flex justify-between pt-2 mt-1 border-t border-black/5 font-display font-bold text-lg">
          <span>Total</span>
          <span>£{order.totalPrice.toFixed(2)}</span>
        </div>
      </div>

      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mt-6">
        <p className="text-brand-ink/80 text-sm mb-2">Enjoyed your order? A quick review helps us a lot.</p>
        <a
          href={GOOGLE_REVIEW_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-block bg-brand-green text-white font-medium text-sm px-5 py-2 rounded-full hover:bg-brand-green-dark transition-colors"
        >
          ⭐ Leave us a review on Google
        </a>
      </div>

      <Link to="/" className="inline-block mt-6 text-brand-green font-medium hover:underline">
        Back to menu
      </Link>
    </div>
  );
}
