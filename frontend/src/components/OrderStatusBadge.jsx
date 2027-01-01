import { useLanguage } from '../context/LanguageContext';

const STATUS_STYLES = {
  PENDING: 'bg-amber-100 text-amber-800 border-amber-200',
  ACCEPTED: 'bg-blue-100 text-blue-800 border-blue-200',
  PACKING: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  SHIPPED: 'bg-purple-100 text-purple-800 border-purple-200',
  DELIVERED: 'bg-farm-100 text-farm-800 border-farm-200',
  REJECTED: 'bg-red-100 text-red-800 border-red-200',
  CANCELLED: 'bg-stone-100 text-stone-700 border-stone-200',
};

export default function OrderStatusBadge({ status, label }) {
  const { t } = useLanguage();
  const style = STATUS_STYLES[status] || STATUS_STYLES.CANCELLED;
  const text = t(`status.${status}`, label || status);
  return (
    <span
      className={`inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style}`}
    >
      {text}
    </span>
  );
}
