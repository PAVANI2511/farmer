import { useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2, ShoppingBag, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { parseApiErrors } from '../services/authService';
import { fetchConsumerProfile } from '../services/profileService';

export default function PlaceOrderModal({
  isOpen,
  mode = 'LISTED_PRICE',
  product = null,
  negotiation = null,
  onSubmit,
  onCancel,
}) {
  const { user } = useAuth();
  const isNegotiated = mode === 'NEGOTIATED_PRICE' && Boolean(negotiation);

  const [step, setStep] = useState('form'); // 'form' | 'review'
  const [quantity, setQuantity] = useState('1');
  const [recipientName, setRecipientName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [district, setDistrict] = useState('');
  const [stateName, setStateName] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [notes, setNotes] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [generalError, setGeneralError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    if (!isOpen) return;
    setStep('form');
    setFieldErrors({});
    setGeneralError('');
    setNotes('');
    setRecipientName(user?.full_name || '');
    setPhone(user?.mobile_number || '');

    if (isNegotiated) {
      setQuantity(String(negotiation.requested_quantity));
    } else if (product) {
      setQuantity(Number(product.available_quantity) >= 1 ? '1' : String(product.available_quantity));
    }

    fetchConsumerProfile()
      .then((res) => {
        const cp = res?.consumer_profile;
        if (!cp) return;
        const addr = [cp.house_number, cp.street_area, cp.landmark].filter(Boolean).join(', ');
        if (addr) setAddress(addr);
        if (cp.village_city) setCity(cp.village_city);
        if (cp.district) setDistrict(cp.district);
        if (cp.state) setStateName(cp.state);
        if (cp.pin_code) setPinCode(cp.pin_code);
      })
      .catch(() => {
        // User can type delivery details manually
      });
  }, [isOpen, isNegotiated, negotiation, product, user]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape' && !submitting) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, submitting, onCancel]);

  if (!isOpen || (!product && !negotiation)) return null;

  const productName = isNegotiated ? negotiation.product_name_snapshot : product.name;
  const unitLabel = isNegotiated ? negotiation.unit_label_snapshot : product.unit_label;
  const unitPrice = Number(isNegotiated ? negotiation.agreed_price : product.price_per_unit);
  const maxStock = isNegotiated
    ? Number(negotiation.product_current_stock ?? negotiation.requested_quantity)
    : Number(product.available_quantity);
  const qtyNum = Number(quantity);
  const estimatedTotal =
    !Number.isNaN(qtyNum) && qtyNum > 0 && !Number.isNaN(unitPrice)
      ? (qtyNum * unitPrice).toFixed(2)
      : '0.00';

  const validateForm = () => {
    const errors = {};
    if (!isNegotiated) {
      const qRaw = quantity.trim();
      if (qRaw === '') {
        errors.quantity = 'Order quantity is required.';
      } else if (Number.isNaN(qtyNum) || qtyNum <= 0) {
        errors.quantity = 'Order quantity must be greater than zero.';
      } else if (qtyNum > maxStock) {
        errors.quantity = `Cannot exceed available stock (${product.available_quantity} ${unitLabel}).`;
      }
    }
    if (!recipientName.trim()) errors.delivery_recipient_name = 'Recipient name is required.';
    if (!/^[6-9]\d{9}$/.test(phone.trim())) {
      errors.delivery_phone = 'Enter a valid 10-digit Indian mobile number.';
    }
    if (!address.trim()) errors.delivery_address = 'Delivery address is required.';
    if (!city.trim()) errors.delivery_city = 'Village / city is required.';
    if (!stateName.trim()) errors.delivery_state = 'State is required.';
    if (!/^\d{6}$/.test(pinCode.trim())) {
      errors.delivery_pin_code = 'Enter a valid 6-digit PIN code.';
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setGeneralError('Please review the highlighted fields.');
      return false;
    }
    setGeneralError('');
    return true;
  };

  const handleReview = (e) => {
    e.preventDefault();
    if (validateForm()) setStep('review');
  };

  const handleConfirm = async () => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setGeneralError('');
    try {
      const payload = {
        delivery_recipient_name: recipientName.trim(),
        delivery_phone: phone.trim(),
        delivery_address: address.trim(),
        delivery_city: city.trim(),
        delivery_district: district.trim(),
        delivery_state: stateName.trim(),
        delivery_pin_code: pinCode.trim(),
        consumer_notes: notes.trim(),
      };
      if (isNegotiated) {
        payload.negotiation_id = negotiation.id;
      } else {
        payload.product_id = product.id;
        payload.quantity = quantity.trim();
      }
      await onSubmit(payload);
    } catch (err) {
      const parsed = parseApiErrors(err);
      setFieldErrors(parsed.fields || {});
      setGeneralError(err?.response?.data?.detail || parsed.general || 'Could not place order.');
      setStep('form');
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const clearErr = (k) => {
    if (fieldErrors[k]) setFieldErrors((p) => ({ ...p, [k]: '' }));
    if (generalError) setGeneralError('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="place-order-title"
      onClick={() => !submitting && onCancel()}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="surface-card max-h-[90vh] w-full max-w-lg overflow-y-auto p-5 shadow-xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-farm-100 text-farm-700">
              <ShoppingBag className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 id="place-order-title" className="text-base font-bold text-stone-900">
                {step === 'review' ? 'Review Your Order' : 'Place Order'}
              </h2>
              <p className="text-xs text-stone-500">
                {productName} · {isNegotiated ? 'Negotiated Price' : 'Listed Price'}
              </p>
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
          <div className="flex items-center justify-between">
            <span className="text-stone-500">
              {isNegotiated ? 'Agreed Unit Price' : 'Listed Unit Price'}
            </span>
            <span className="font-bold text-farm-800">
              ₹{unitPrice.toFixed(2)} / {unitLabel}
            </span>
          </div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-stone-500">Estimated Total</span>
            <span className="text-base font-bold text-stone-900">₹{estimatedTotal}</span>
          </div>
          <p className="mt-1 text-[11px] text-stone-500">
            Payment Status: Unpaid / Pending (online payments coming in a future phase).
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

        {step === 'form' ? (
          <form onSubmit={handleReview} noValidate className="mt-4 space-y-3">
            <div>
              <label htmlFor="ord-qty" className="form-label text-xs">
                Quantity ({unitLabel}) *
              </label>
              <input
                id="ord-qty"
                type="number"
                inputMode="decimal"
                value={quantity}
                disabled={isNegotiated || submitting}
                onChange={(e) => {
                  setQuantity(e.target.value);
                  clearErr('quantity');
                }}
                className="form-input disabled:bg-stone-100"
              />
              {!isNegotiated && (
                <p className="mt-0.5 text-[11px] text-stone-500">
                  Available stock: {product.available_quantity} {unitLabel}
                </p>
              )}
              {fieldErrors.quantity && (
                <p className="mt-1 text-xs font-medium text-red-600">{fieldErrors.quantity}</p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="ord-recipient" className="form-label text-xs">
                  Recipient name *
                </label>
                <input
                  id="ord-recipient"
                  type="text"
                  value={recipientName}
                  onChange={(e) => {
                    setRecipientName(e.target.value);
                    clearErr('delivery_recipient_name');
                  }}
                  className="form-input"
                />
                {fieldErrors.delivery_recipient_name && (
                  <p className="mt-1 text-xs font-medium text-red-600">{fieldErrors.delivery_recipient_name}</p>
                )}
              </div>
              <div>
                <label htmlFor="ord-phone" className="form-label text-xs">
                  Delivery mobile (10 digits) *
                </label>
                <input
                  id="ord-phone"
                  type="tel"
                  maxLength={10}
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    clearErr('delivery_phone');
                  }}
                  className="form-input"
                />
                {fieldErrors.delivery_phone && (
                  <p className="mt-1 text-xs font-medium text-red-600">{fieldErrors.delivery_phone}</p>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="ord-address" className="form-label text-xs">
                House / Street / Landmark *
              </label>
              <input
                id="ord-address"
                type="text"
                value={address}
                onChange={(e) => {
                  setAddress(e.target.value);
                  clearErr('delivery_address');
                }}
                className="form-input"
              />
              {fieldErrors.delivery_address && (
                <p className="mt-1 text-xs font-medium text-red-600">{fieldErrors.delivery_address}</p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="ord-city" className="form-label text-xs">
                  Village / City *
                </label>
                <input
                  id="ord-city"
                  type="text"
                  value={city}
                  onChange={(e) => {
                    setCity(e.target.value);
                    clearErr('delivery_city');
                  }}
                  className="form-input"
                />
                {fieldErrors.delivery_city && (
                  <p className="mt-1 text-xs font-medium text-red-600">{fieldErrors.delivery_city}</p>
                )}
              </div>
              <div>
                <label htmlFor="ord-state" className="form-label text-xs">
                  State *
                </label>
                <input
                  id="ord-state"
                  type="text"
                  value={stateName}
                  onChange={(e) => {
                    setStateName(e.target.value);
                    clearErr('delivery_state');
                  }}
                  className="form-input"
                />
                {fieldErrors.delivery_state && (
                  <p className="mt-1 text-xs font-medium text-red-600">{fieldErrors.delivery_state}</p>
                )}
              </div>
              <div>
                <label htmlFor="ord-pin" className="form-label text-xs">
                  PIN code *
                </label>
                <input
                  id="ord-pin"
                  type="text"
                  maxLength={6}
                  value={pinCode}
                  onChange={(e) => {
                    setPinCode(e.target.value);
                    clearErr('delivery_pin_code');
                  }}
                  className="form-input"
                />
                {fieldErrors.delivery_pin_code && (
                  <p className="mt-1 text-xs font-medium text-red-600">{fieldErrors.delivery_pin_code}</p>
                )}
              </div>
            </div>

            <div>
              <label htmlFor="ord-notes" className="form-label text-xs">
                Order notes (optional)
              </label>
              <textarea
                id="ord-notes"
                rows={2}
                maxLength={500}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Any delivery instructions..."
                className="form-input text-sm"
              />
            </div>

            <div className="flex flex-wrap justify-end gap-2.5 pt-2">
              <button type="button" onClick={onCancel} className="btn-secondary">
                Cancel
              </button>
              <button type="submit" className="btn-primary">
                Review Order
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-4 space-y-3 text-sm">
            <div className="rounded-xl border border-stone-200 bg-stone-50 p-4 space-y-1.5 text-xs sm:text-sm">
              <p><strong>Product:</strong> {productName}</p>
              <p><strong>Quantity:</strong> {quantity} {unitLabel}</p>
              <p><strong>Unit Price:</strong> ₹{unitPrice.toFixed(2)} / {unitLabel}</p>
              <p><strong>Total Amount:</strong> <strong className="text-farm-800">₹{estimatedTotal}</strong></p>
              <p><strong>Source:</strong> {isNegotiated ? 'Negotiated Price' : 'Listed Price'}</p>
              <hr className="my-2 border-stone-200" />
              <p><strong>Deliver To:</strong> {recipientName} (+91 {phone})</p>
              <p>
                {address}, {city}
                {district && district.toLowerCase() !== city.trim().toLowerCase() ? `, ${district}` : ''}, {stateName} - {pinCode}
              </p>
              {notes && <p><strong>Notes:</strong> {notes}</p>}
            </div>

            <div className="flex flex-wrap justify-between gap-2.5 pt-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setStep('form')}
                className="btn-secondary"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirm}
                className="btn-primary"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Placing Order...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    Confirm Order
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
