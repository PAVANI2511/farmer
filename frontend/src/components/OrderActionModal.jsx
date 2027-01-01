import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, X } from 'lucide-react';

export default function OrderActionModal({
  isOpen,
  title,
  description,
  confirmLabel = 'Confirm',
  reasonLabel = 'Optional note / reason',
  requireReason = false,
  tone = 'farm',
  onConfirm,
  onCancel,
}) {
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  useEffect(() => {
    if (isOpen) {
      setReason('');
      setErr('');
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape' && !busy) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, busy, onCancel]);

  if (!isOpen) return null;

  const handleConfirm = async () => {
    if (busyRef.current) return;
    const trimmed = reason.trim();
    if (requireReason && !trimmed) {
      setErr('Please provide a reason.');
      return;
    }
    setErr('');
    busyRef.current = true;
    setBusy(true);
    try {
      await onConfirm(trimmed);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const isDanger = tone === 'danger';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ord-action-title"
      onClick={() => !busy && onCancel()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="surface-card w-full max-w-md p-5 shadow-xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                isDanger ? 'bg-red-100 text-red-600' : 'bg-farm-100 text-farm-700'
              }`}
            >
              {isDanger ? <AlertTriangle className="h-5 w-5" /> : <CheckCircle2 className="h-5 w-5" />}
            </span>
            <h2 id="ord-action-title" className="text-base font-bold text-stone-900">
              {title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            aria-label="Close dialog"
            className="rounded-lg p-1 text-stone-400 transition hover:bg-stone-100 hover:text-stone-700"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-stone-600">{description}</p>

        <div className="mt-4">
          <label htmlFor="ord-action-reason" className="form-label text-xs">
            {reasonLabel} {requireReason && <span className="text-red-500">*</span>}
          </label>
          <textarea
            id="ord-action-reason"
            rows={2}
            maxLength={500}
            value={reason}
            disabled={busy}
            onChange={(e) => {
              setReason(e.target.value);
              if (err) setErr('');
            }}
            className="form-input text-sm"
          />
          {err && <p className="mt-1 text-xs font-medium text-red-600">{err}</p>}
        </div>

        <div className="mt-5 flex flex-wrap justify-end gap-2.5">
          <button type="button" onClick={onCancel} disabled={busy} className="btn-secondary">
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={busy}
            className={
              isDanger
                ? 'inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-red-700 disabled:opacity-60'
                : 'btn-primary'
            }
          >
            {busy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Processing...
              </>
            ) : (
              confirmLabel
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
