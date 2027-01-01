import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Handshake, Loader2, X } from 'lucide-react';
import { parseApiErrors } from '../services/authService';

export default function NegotiatePriceModal({
  isOpen,
  product,
  onSubmit,
  onCancel,
}) {
  const [offeredPrice, setOfferedPrice] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [message, setMessage] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [generalError, setGeneralError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    if (isOpen && product) {
      setOfferedPrice('');
      setQuantity(Number(product.available_quantity) >= 1 ? '1' : String(product.available_quantity));
      setMessage('');
      setFieldErrors({});
      setGeneralError('');
    }
  }, [isOpen, product]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape' && !submitting) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, submitting, onCancel]);

  if (!isOpen || !product) return null;

  const priceNum = Number(offeredPrice);
  const qtyNum = Number(quantity);
  const maxQty = Number(product.available_quantity);
  const estimatedTotal =
    !Number.isNaN(priceNum) && priceNum > 0 && !Number.isNaN(qtyNum) && qtyNum > 0
      ? (priceNum * qtyNum).toFixed(2)
      : '0.00';

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submittingRef.current) return;

    const errors = {};
    const pRaw = offeredPrice.trim();
    const qRaw = quantity.trim();
    if (pRaw === '') {
      errors.offered_price = 'Offered price is required.';
    } else if (Number.isNaN(priceNum) || priceNum <= 0) {
      errors.offered_price = 'Offered price must be greater than zero.';
    }
    if (qRaw === '') {
      errors.requested_quantity = 'Requested quantity is required.';
    } else if (Number.isNaN(qtyNum) || qtyNum <= 0) {
      errors.requested_quantity = 'Quantity must be greater than zero.';
    } else if (qtyNum > maxQty) {
      errors.requested_quantity = `Cannot exceed available stock (${product.available_quantity} ${product.unit_label}).`;
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setGeneralError('Please review the highlighted fields.');
      return;
    }

    setFieldErrors({});
    setGeneralError('');
    submittingRef.current = true;
    setSubmitting(true);
    try {
      await onSubmit({
        product_id: product.id,
        offered_price: pRaw,
        requested_quantity: qRaw,
        message: message.trim(),
      });
    } catch (err) {
      const parsed = parseApiErrors(err);
      setFieldErrors(parsed.fields || {});
      setGeneralError(
        err?.response?.data?.detail || parsed.general || 'Could not submit negotiation offer.'
      );
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="neg-modal-title"
      onClick={() => !submitting && onCancel()}
    >
      <form
        onSubmit={handleSubmit}
        noValidate
        onClick={(e) => e.stopPropagation()}
        className="surface-card max-h-[90vh] w-full max-w-md overflow-y-auto p-5 shadow-xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-farm-100 text-farm-700">
              <Handshake className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 id="neg-modal-title" className="text-base font-bold text-stone-900">
                Negotiate Price
              </h2>
              <p className="text-xs text-stone-500">{product.name}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            aria-label="Close dialog"
            className="rounded-lg p-1 text-stone-400 transition hover:bg-stone-100 hover:text-stone-700"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 rounded-xl bg-cream-50 px-4 py-3 text-xs text-stone-700 ring-1 ring-farm-200/70 sm:text-sm">
          <p className="flex items-center justify-between">
            <span className="text-stone-500">Original Price</span>
            <span className="font-bold text-farm-800">
              ₹{product.price_per_unit} / {product.unit_label}
            </span>
          </p>
          <p className="mt-1 flex items-center justify-between">
            <span className="text-stone-500">Available Stock</span>
            <span className="font-semibold text-stone-900">
              {product.available_quantity} {product.unit_label}
            </span>
          </p>
        </div>

        {generalError && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
            <span>{generalError}</span>
          </div>
        )}

        <div className="mt-4 space-y-3.5">
          <div>
            <label htmlFor="neg-offered-price" className="form-label text-xs sm:text-sm">
              Your offered price (₹ / {product.unit_label}) <span className="text-red-500">*</span>
            </label>
            <input
              id="neg-offered-price"
              type="number"
              inputMode="decimal"
              placeholder="e.g. 100.00"
              value={offeredPrice}
              disabled={submitting}
              onChange={(e) => {
                setOfferedPrice(e.target.value);
                if (fieldErrors.offered_price) setFieldErrors((p) => ({ ...p, offered_price: '' }));
                if (generalError) setGeneralError('');
              }}
              className="form-input"
            />
            {fieldErrors.offered_price && (
              <p className="mt-1 text-xs font-medium text-red-600">{fieldErrors.offered_price}</p>
            )}
          </div>

          <div>
            <label htmlFor="neg-quantity" className="form-label text-xs sm:text-sm">
              Required quantity ({product.unit_label}) <span className="text-red-500">*</span>
            </label>
            <input
              id="neg-quantity"
              type="number"
              inputMode="decimal"
              placeholder="e.g. 10"
              value={quantity}
              disabled={submitting}
              onChange={(e) => {
                setQuantity(e.target.value);
                if (fieldErrors.requested_quantity) {
                  setFieldErrors((p) => ({ ...p, requested_quantity: '' }));
                }
                if (generalError) setGeneralError('');
              }}
              className="form-input"
            />
            {fieldErrors.requested_quantity && (
              <p className="mt-1 text-xs font-medium text-red-600">
                {fieldErrors.requested_quantity}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="neg-message" className="form-label text-xs sm:text-sm">
              Message to farmer (optional)
            </label>
            <textarea
              id="neg-message"
              rows={3}
              maxLength={500}
              placeholder="e.g. Looking to buy 10 kg fresh stock for my family."
              value={message}
              disabled={submitting}
              onChange={(e) => setMessage(e.target.value)}
              className="form-input"
            />
            <p className="mt-1 text-right text-[11px] text-stone-400">{message.length}/500</p>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-stone-200 bg-stone-50 px-4 py-3 text-sm">
            <span className="font-medium text-stone-600">Estimated Total</span>
            <span className="text-lg font-bold text-stone-900">₹{estimatedTotal}</span>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={submitting}
            className="btn-secondary"
          >
            Cancel
          </button>
          <button type="submit" disabled={submitting} className="btn-primary">
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Submitting...
              </>
            ) : (
              <>
                <Handshake className="h-4 w-4" aria-hidden="true" />
                Submit Offer
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
