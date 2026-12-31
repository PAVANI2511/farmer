import { useEffect, useRef, useState } from 'react';
import { Loader2, PackageCheck, X } from 'lucide-react';
import FormInput from './FormInput';
import { parseApiErrors } from '../services/authService';

export default function StockUpdateModal({
  product,
  busy = false,
  onSave,
  onCancel,
}) {
  const [quantity, setQuantity] = useState(
    product?.available_quantity != null ? String(product.available_quantity) : '0'
  );
  const [error, setError] = useState('');
  const submittingRef = useRef(false);

  useEffect(() => {
    setQuantity(
      product?.available_quantity != null ? String(product.available_quantity) : '0'
    );
    setError('');
  }, [product]);

  useEffect(() => {
    if (!product) return;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !busy) {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [product, busy, onCancel]);

  if (!product) return null;

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submittingRef.current || busy) return;
    const raw = String(quantity).trim();
    const num = Number(raw);
    if (raw === '') {
      setError('Available quantity is required.');
      return;
    }
    if (Number.isNaN(num) || num < 0) {
      setError('Available quantity cannot be negative.');
      return;
    }
    setError('');
    submittingRef.current = true;
    try {
      await onSave(product.id, raw);
    } catch (err) {
      const parsed = parseApiErrors(err);
      setError(parsed.fields.available_quantity || parsed.general);
    } finally {
      submittingRef.current = false;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="stock-modal-title"
      onClick={() => !busy && onCancel()}
    >
      <form
        onSubmit={handleSubmit}
        noValidate
        className="surface-card w-full max-w-sm p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-farm-100 text-farm-700">
              <PackageCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 id="stock-modal-title" className="text-base font-bold text-stone-900">
                Update Stock
              </h2>
              <p className="text-xs text-stone-500">{product.name}</p>
            </div>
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

        <div className="mt-4">
          <FormInput
            id="stock-quantity-input"
            name="available_quantity"
            type="number"
            inputMode="decimal"
            label={`Available quantity (${product.unit_label || product.unit})`}
            placeholder="0"
            required
            disabled={busy}
            value={quantity}
            onChange={(e) => {
              setQuantity(e.target.value);
              if (error) setError('');
            }}
            error={error}
            helperText="Set to 0 to mark the item as out of stock."
          />
        </div>

        <div className="mt-5 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="btn-secondary"
          >
            Cancel
          </button>
          <button type="submit" disabled={busy} className="btn-primary">
            {busy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Updating...
              </>
            ) : (
              'Update Stock'
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
