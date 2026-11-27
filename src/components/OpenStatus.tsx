import { useStoreStatus } from '../lib/storeStatus';

export default function OpenStatus() {
  const status = useStoreStatus();
  if (!status) return null;

  const highlight = status.acceptingOrders || status.preOrderOpensAt !== null;

  return (
    <span
      className={`inline-flex items-center gap-1.5 text-sm rounded-full px-3 py-1.5 ${
        highlight ? 'bg-green-500/20 text-green-100' : 'bg-white/10 text-brand-cream/90'
      }`}
    >
      <span className={`w-2 h-2 rounded-full ${highlight ? 'bg-green-400' : 'bg-brand-cream/50'}`} />
      {status.label}
    </span>
  );
}
