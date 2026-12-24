import { useState, useEffect } from 'react';
import { isChristmasEve } from '../lib/specialDays';

const MESSAGES = [
  '🎁 Free bottle of soft drink & a bag of prawn crackers on orders over £60',
  '🥡 Freshly made to order — Peking, Szechuan & Cantonese',
];

const ROTATE_INTERVAL_MS = 4000;

export default function AnnouncementBar() {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setIndex((current) => (current + 1) % MESSAGES.length);
    }, ROTATE_INTERVAL_MS);
    return () => clearInterval(interval);
  }, []);

  return (
    <>
      {isChristmasEve() && (
        <div role="status" className="bg-red-700 text-white text-center text-sm px-4 py-3 leading-snug">
          <p className="font-bold">🎄 It's Christmas Eve, our busiest night of the year!</p>
          <p>
            Collection may take <strong>at least 30–45 minutes</strong> and delivery{' '}
            <strong>up to 1 hour 30 minutes to 2 hours</strong>.
          </p>
          <p className="text-white/90">
            Rest assured, your food won't be sitting around: it's cooked fresh, and your order is
            simply waiting its turn in the queue. Thank you for your patience!
          </p>
        </div>
      )}
      <div className="bg-brand-gold text-brand-ink text-center text-sm font-medium py-2 px-4">
        {MESSAGES[index]}
      </div>
    </>
  );
}
