import { AlertCircle, CheckCircle2 } from 'lucide-react';

export default function ProfileCompletionCard({
  completion,
  title = 'Profile Completion',
  action = null,
  compact = false,
}) {
  const percentage = completion?.percentage ?? 0;
  const completedCount = completion?.completed_count ?? 0;
  const totalRequired = completion?.total_required ?? 0;
  const isComplete = Boolean(completion?.is_complete);
  const missingFields = completion?.missing_fields || [];

  const barColor = isComplete
    ? 'bg-farm-600'
    : percentage >= 60
    ? 'bg-farm-500'
    : 'bg-amber-500';

  return (
    <section
      aria-label={title}
      className={`surface-card ${compact ? 'p-5' : 'p-5 sm:p-6'}`}
    >
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            {isComplete ? (
              <CheckCircle2 className="h-4.5 w-4.5 text-farm-700" aria-hidden="true" />
            ) : (
              <AlertCircle className="h-4.5 w-4.5 text-amber-600" aria-hidden="true" />
            )}
            <h2 className="text-sm font-semibold text-stone-900 sm:text-base">
              {title}: {percentage}%
            </h2>
          </div>
          <p className="mt-1 text-xs text-stone-500 sm:text-sm">
            {isComplete
              ? 'All required details are complete.'
              : `Completed ${completedCount} of ${totalRequired} required details. Complete the remaining fields to reach 100%.`}
          </p>
        </div>

        {action && <div className="shrink-0">{action}</div>}
      </div>

      {/* Progress Bar */}
      <div
        role="progressbar"
        aria-valuenow={percentage}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${title} progress`}
        className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-stone-200/80"
      >
        <div
          className={`h-full rounded-full transition-all duration-500 ${barColor}`}
          style={{ width: `${percentage}%` }}
        />
      </div>

      {!isComplete && missingFields.length > 0 && (
        <div className="mt-4">
          <p className="text-xs font-medium text-stone-600">
            Missing required details:
          </p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {missingFields.slice(0, compact ? 5 : missingFields.length).map((item) => (
              <span
                key={item.field}
                className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 ring-1 ring-amber-200/80"
              >
                {item.label}
              </span>
            ))}
            {compact && missingFields.length > 5 && (
              <span className="rounded-full bg-stone-100 px-2.5 py-1 text-xs font-medium text-stone-600">
                +{missingFields.length - 5} more
              </span>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
