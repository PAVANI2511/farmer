import { CheckCircle2, Clock, PackageCheck, ShoppingBag, Truck, XCircle } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

const STEPS = [
  { status: 'PENDING', key: 'ord.stepPlaced', Icon: ShoppingBag },
  { status: 'ACCEPTED', key: 'ord.stepAccepted', Icon: CheckCircle2 },
  { status: 'PACKING', key: 'ord.stepPacking', Icon: PackageCheck },
  { status: 'SHIPPED', key: 'ord.stepShipped', Icon: Truck },
  { status: 'DELIVERED', key: 'ord.stepDelivered', Icon: CheckCircle2 },
];

export default function OrderTrackingTimeline({ status, history = [], reason = '' }) {
  const { t } = useLanguage();

  if (status === 'REJECTED' || status === 'CANCELLED') {
    const label = status === 'REJECTED' ? t('ord.rejectedByFarmer') : t('ord.cancelledByConsumer');
    const terminalEntry = [...history].reverse().find((h) => h.new_status === status);
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-700">
            <XCircle className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold text-red-900">{label}</p>
            <p className="mt-0.5 text-xs text-red-800">{t('ord.stockRestored')}</p>
            {reason && (
              <p className="mt-2 rounded-lg bg-white/80 px-3 py-2 text-xs text-stone-700">
                <strong>{t('common.reason')}:</strong> {reason}
              </p>
            )}
            {terminalEntry && (
              <p className="mt-2 flex items-center gap-1 text-[11px] text-red-700">
                <Clock className="h-3 w-3" aria-hidden="true" />
                {new Date(terminalEntry.created_at).toLocaleString()}
              </p>
            )}
          </div>
        </div>
      </div>
    );
  }

  const orderIndex = STEPS.findIndex((s) => s.status === status);
  const timestampByStatus = {};
  for (const h of history) {
    if (!timestampByStatus[h.new_status]) {
      timestampByStatus[h.new_status] = h.created_at;
    }
  }

  return (
    <ol className="grid grid-cols-1 gap-3 sm:grid-cols-5 sm:gap-2">
      {STEPS.map(({ status: stepStatus, key, Icon }, idx) => {
        const completed = idx <= orderIndex;
        const isCurrent = idx === orderIndex;
        const ts = timestampByStatus[stepStatus];
        return (
          <li
            key={stepStatus}
            className={`flex items-start gap-3 rounded-xl border p-3 sm:flex-col sm:items-center sm:text-center ${
              isCurrent
                ? 'border-farm-600 bg-farm-50 shadow-2xs'
                : completed
                ? 'border-farm-200 bg-white'
                : 'border-stone-200 bg-stone-50/70 opacity-65'
            }`}
          >
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                completed ? 'bg-farm-700 text-white' : 'bg-stone-200 text-stone-500'
              }`}
            >
              <Icon className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p
                className={`text-xs font-semibold ${
                  completed ? 'text-farm-900' : 'text-stone-600'
                }`}
              >
                {t(key)}
              </p>
              {ts ? (
                <p className="mt-0.5 text-[10px] text-stone-500">
                  {new Date(ts).toLocaleString()}
                </p>
              ) : (
                <p className="mt-0.5 text-[10px] text-stone-400">{t('ord.stepPending')}</p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
