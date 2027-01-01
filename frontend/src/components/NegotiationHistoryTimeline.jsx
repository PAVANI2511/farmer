import { ArrowRight, Clock, MessageSquare, Shield, ShoppingBasket, Tractor } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

function RoleIcon({ role }) {
  if (role === 'FARMER') {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-farm-100 text-farm-700">
        <Tractor className="h-4 w-4" aria-hidden="true" />
      </span>
    );
  }
  if (role === 'CONSUMER') {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-earth-100 text-earth-800">
        <ShoppingBasket className="h-4 w-4" aria-hidden="true" />
      </span>
    );
  }
  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-stone-200 text-stone-700">
      <Shield className="h-4 w-4" aria-hidden="true" />
    </span>
  );
}

export default function NegotiationHistoryTimeline({ history = [], unitLabel = 'kg' }) {
  const { t } = useLanguage();
  if (!history || history.length === 0) {
    return (
      <p className="text-sm text-stone-500">{t('neg.emptyHistory')}</p>
    );
  }

  return (
    <ol className="space-y-4">
      {history.map((item) => (
        <li key={item.id} className="flex gap-3">
          <RoleIcon role={item.sender_role} />
          <div className="min-w-0 flex-1 rounded-2xl border border-stone-200/90 bg-white p-3.5 shadow-2xs sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-stone-900">
                  {item.actor_name}{' '}
                  <span className="text-xs font-medium text-stone-500">
                    ({item.sender_role_label})
                  </span>
                </p>
                <p className="text-xs font-semibold text-farm-700">{item.action_label}</p>
              </div>
              <p className="flex items-center gap-1 text-[11px] text-stone-500">
                <Clock className="h-3 w-3" aria-hidden="true" />
                {new Date(item.created_at).toLocaleString()}
              </p>
            </div>

            <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-700">
              <span>
                Price:{' '}
                <strong className="text-stone-900">
                  ₹{item.offered_price} / {unitLabel}
                </strong>
              </span>
              <span>
                Qty:{' '}
                <strong className="text-stone-900">
                  {item.quantity} {unitLabel}
                </strong>
              </span>
              {item.previous_status ? (
                <span className="inline-flex items-center gap-1 text-stone-500">
                  {item.previous_status}
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  <strong className="text-stone-700">{item.new_status}</strong>
                </span>
              ) : (
                <span className="text-stone-500">
                  Status: <strong className="text-stone-700">{item.new_status}</strong>
                </span>
              )}
            </div>

            {item.message && (
              <p className="mt-2.5 flex items-start gap-1.5 rounded-xl bg-stone-50 px-3 py-2 text-xs leading-relaxed text-stone-700">
                <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-stone-400" aria-hidden="true" />
                <span className="whitespace-pre-line">{item.message}</span>
              </p>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
