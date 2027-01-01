import { useLanguage } from '../context/LanguageContext';

const STATUS_STYLES = {
  PENDING: 'bg-amber-100 text-amber-800 border-amber-200',
  COUNTEROFFER: 'bg-blue-100 text-blue-800 border-blue-200',
  REVISED: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  AGREED: 'bg-farm-100 text-farm-800 border-farm-200',
  REJECTED: 'bg-red-100 text-red-800 border-red-200',
  WITHDRAWN: 'bg-stone-100 text-stone-700 border-stone-200',
  EXPIRED: 'bg-orange-100 text-orange-800 border-orange-200',
};

export default function NegotiationStatusBadge({ status, label, viewerRole }) {
  const { t } = useLanguage();
  const style = STATUS_STYLES[status] || STATUS_STYLES.WITHDRAWN;
  let text = t(`status.${status}`, label || status);
  if (status === 'COUNTEROFFER' && viewerRole === 'FARMER') {
    text = t('status.COUNTEROFFER_SENT', 'Counteroffer Sent');
  }
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style}`}
    >
      {text}
    </span>
  );
}
