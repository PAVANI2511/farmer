import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { STATUS } from '../utils/constants';

const STATUS_CONFIG = {
  [STATUS.CONNECTED]: {
    badgeClass: 'badge-success',
    iconClass: 'bg-farm-100 text-farm-700',
    borderClass: 'border-farm-200',
    label: 'Connected',
    Icon: CheckCircle2,
  },
  [STATUS.DISCONNECTED]: {
    badgeClass: 'badge-error',
    iconClass: 'bg-red-100 text-red-600',
    borderClass: 'border-red-200',
    label: 'Disconnected',
    Icon: XCircle,
  },
  [STATUS.CHECKING]: {
    badgeClass: 'badge-warning',
    iconClass: 'bg-amber-100 text-amber-700',
    borderClass: 'border-amber-200',
    label: 'Checking...',
    Icon: Loader2,
  },
};

export default function StatusCard({
  title,
  subtitle,
  status,
  description,
  icon: ServiceIcon,
  statusLabel,
}) {
  const config = STATUS_CONFIG[status] || STATUS_CONFIG[STATUS.CHECKING];
  const StatusIcon = config.Icon;

  return (
    <article
      className={`surface-card flex flex-col justify-between border p-5 transition hover:shadow-md ${config.borderClass}`}
    >
      <div>
        <div className="flex items-start justify-between gap-3">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${config.iconClass}`}
          >
            <ServiceIcon className="h-5 w-5" aria-hidden="true" />
          </div>

          <span className={config.badgeClass}>
            <StatusIcon
              className={`h-3.5 w-3.5 ${
                status === STATUS.CHECKING ? 'animate-spin' : ''
              }`}
              aria-hidden="true"
            />
            {statusLabel || config.label}
          </span>
        </div>

        <h2 className="mt-4 text-base font-semibold text-stone-900">{title}</h2>
        <p className="mt-0.5 text-xs font-medium text-stone-500">{subtitle}</p>
      </div>

      <p className="mt-4 text-sm leading-relaxed text-stone-600">
        {description}
      </p>
    </article>
  );
}
