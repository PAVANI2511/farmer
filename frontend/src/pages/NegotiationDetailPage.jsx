import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Handshake,
  Languages,
  Loader2,
  MessageSquareReply,
  Package,
  ShoppingBag,
  User,
  XCircle,
} from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import LoadingSpinner from '../components/LoadingSpinner';
import NegotiationConfirmModal from '../components/NegotiationConfirmModal';
import NegotiationHistoryTimeline from '../components/NegotiationHistoryTimeline';
import NegotiationStatusBadge from '../components/NegotiationStatusBadge';
import PlaceOrderModal from '../components/PlaceOrderModal';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { parseApiErrors } from '../services/authService';
import {
  acceptNegotiation,
  fetchNegotiationDetail,
  rejectNegotiation,
  sendCounteroffer,
  submitRevisedOffer,
  withdrawNegotiation,
} from '../services/negotiationService';
import { createOrder } from '../services/orderService';
import { translateNegotiationMessages } from '../services/translationService';

export default function NegotiationDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { language, t } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();

  const isFarmer = user?.role === 'FARMER';
  const backPath = isFarmer ? '/farmer/negotiations' : '/consumer/negotiations';

  const [negotiation, setNegotiation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState(location.state?.notice || '');

  // Counteroffer / Revise form
  const [offerPrice, setOfferPrice] = useState('');
  const [offerQty, setOfferQty] = useState('');
  const [offerMessage, setOfferMessage] = useState('');
  const [offerError, setOfferError] = useState('');
  const [offerBusy, setOfferBusy] = useState(false);
  const offerBusyRef = useRef(false);

  // Confirm modal ('accept' | 'reject' | 'withdraw' | null)
  const [confirmMode, setConfirmMode] = useState(null);
  const [placeOrderOpen, setPlaceOrderOpen] = useState(false);
  const [translatedMap, setTranslatedMap] = useState(null);
  const [showOriginalMsgs, setShowOriginalMsgs] = useState(true);
  const [translatingMsgs, setTranslatingMsgs] = useState(false);
  const [msgTransError, setMsgTransError] = useState('');

  const handleToggleTranslateMessages = async () => {
    if (!showOriginalMsgs) {
      setShowOriginalMsgs(true);
      return;
    }
    if (language === 'en-IN') return;
    setTranslatingMsgs(true);
    setMsgTransError('');
    try {
      const res = await translateNegotiationMessages(id, language);
      setTranslatedMap(res.messages || {});
      setShowOriginalMsgs(false);
    } catch {
      setMsgTransError(t('common.translationUnavailable'));
    } finally {
      setTranslatingMsgs(false);
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await fetchNegotiationDetail(id);
      setNegotiation(data.negotiation);
      setOfferQty(String(data.negotiation.requested_quantity));
    } catch (err) {
      setLoadError(
        err?.response?.status === 404
          ? 'Negotiation not found or you do not have permission to view it.'
          : parseApiErrors(err).general
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (location.state?.notice) {
      setNotice(location.state.notice);
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.state, location.pathname, navigate]);

  const handleConfirmAction = async (message) => {
    setActionError('');
    setNotice('');
    try {
      let data;
      if (confirmMode === 'accept') {
        data = await acceptNegotiation(id, message);
      } else if (confirmMode === 'reject') {
        data = await rejectNegotiation(id, message);
      } else if (confirmMode === 'withdraw') {
        data = await withdrawNegotiation(id, message);
      }
      if (data?.negotiation) setNegotiation(data.negotiation);
      setNotice(data?.message || 'Updated successfully.');
      setConfirmMode(null);
    } catch (err) {
      setActionError(err?.response?.data?.detail || parseApiErrors(err).general);
      setConfirmMode(null);
      load();
    }
  };

  const handleOfferSubmit = async (event) => {
    event.preventDefault();
    if (offerBusyRef.current) return;

    const pRaw = offerPrice.trim();
    const qRaw = offerQty.trim();
    const pNum = Number(pRaw);
    const qNum = Number(qRaw);

    if (pRaw === '' || Number.isNaN(pNum) || pNum <= 0) {
      setOfferError('Please enter an offered price greater than zero.');
      return;
    }
    if (qRaw !== '' && (Number.isNaN(qNum) || qNum <= 0)) {
      setOfferError('Quantity must be greater than zero.');
      return;
    }

    setOfferError('');
    setActionError('');
    setNotice('');
    offerBusyRef.current = true;
    setOfferBusy(true);
    try {
      const payload = {
        offered_price: pRaw,
        message: offerMessage.trim(),
      };
      if (qRaw !== '') payload.requested_quantity = qRaw;

      const data = isFarmer
        ? await sendCounteroffer(id, payload)
        : await submitRevisedOffer(id, payload);

      setNegotiation(data.negotiation);
      setNotice(data.message);
      setOfferPrice('');
      setOfferMessage('');
      setOfferQty(String(data.negotiation.requested_quantity));
    } catch (err) {
      const parsed = parseApiErrors(err);
      setOfferError(
        err?.response?.data?.detail ||
          parsed.fields?.offered_price ||
          parsed.fields?.requested_quantity ||
          parsed.general
      );
    } finally {
      offerBusyRef.current = false;
      setOfferBusy(false);
    }
  };

  if (loading) {
    return <LoadingSpinner fullScreen label="Loading negotiation details..." />;
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <div role="alert" className="surface-card border-red-200 bg-red-50 p-6 text-red-800">
          <p className="font-semibold">Unable to view negotiation</p>
          <p className="mt-1 text-sm">{loadError}</p>
          <Link to={backPath} className="btn-secondary mt-4">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Negotiations
          </Link>
        </div>
      </div>
    );
  }

  const actions = negotiation.allowed_actions || [];
  const canAccept = actions.includes('accept');
  const canReject = actions.includes('reject');
  const canCounterOrRevise = actions.includes('counteroffer') || actions.includes('revise');
  const canWithdraw = actions.includes('withdraw');
  const unit = negotiation.unit_label_snapshot;

  return (
    <div className="mx-auto max-w-5xl px-3 py-6 sm:px-6 sm:py-10">
      <div className="mb-5">
        <Link
          to={backPath}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 transition hover:text-farm-800"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to {isFarmer ? 'Incoming Negotiations' : 'My Negotiations'}
        </Link>
      </div>

      {notice && (
        <div
          role="status"
          className="mb-5 flex items-center gap-2.5 rounded-xl border border-farm-200 bg-farm-50 px-4 py-3 text-sm font-medium text-farm-900"
        >
          <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-farm-700" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="mb-5 flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
        >
          <AlertCircle className="h-4.5 w-4.5 shrink-0 text-red-600" aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Main Summary Card */}
      <div className="surface-card overflow-hidden p-5 sm:p-7">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-cream-100">
            {negotiation.product_image_url ? (
              <img
                src={negotiation.product_image_url}
                alt={negotiation.product_name_snapshot}
                className="h-full w-full object-cover"
              />
            ) : (
              <Package className="h-10 w-10 text-stone-300" aria-hidden="true" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <NegotiationStatusBadge
                status={negotiation.status}
                label={negotiation.status_label}
                viewerRole={isFarmer ? 'FARMER' : 'CONSUMER'}
              />
              {negotiation.category_name_snapshot && (
                <span className="badge-neutral">{negotiation.category_name_snapshot}</span>
              )}
              <span className="text-xs text-stone-500">Negotiation #{negotiation.id}</span>
            </div>

            <h1 className="mt-2 text-2xl font-bold tracking-tight text-stone-900">
              {negotiation.product_name_snapshot}
            </h1>

            <p className="mt-1 flex items-center gap-1.5 text-sm text-stone-600">
              <User className="h-4 w-4 text-farm-700" aria-hidden="true" />
              {isFarmer ? (
                <>
                  Consumer:{' '}
                  <strong className="text-stone-900">{negotiation.consumer_name}</strong>
                </>
              ) : (
                <>
                  Farmer:{' '}
                  <strong className="text-stone-900">{negotiation.farmer_name}</strong>
                  {negotiation.farm_name ? ` (${negotiation.farm_name})` : ''}
                  {negotiation.farmer_location ? ` · ${negotiation.farmer_location}` : ''}
                </>
              )}
            </p>

            <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl bg-stone-50 px-3.5 py-2.5">
                <dt className="text-[11px] font-medium text-stone-500">Original Price</dt>
                <dd className="text-sm font-semibold text-stone-900">
                  ₹{negotiation.original_price} / {unit}
                </dd>
              </div>
              <div className="rounded-xl bg-farm-50 px-3.5 py-2.5">
                <dt className="text-[11px] font-medium text-farm-700">
                  {negotiation.agreed_price ? 'Final Agreed Price' : 'Current Offer'}
                </dt>
                <dd className="text-sm font-bold text-farm-900">
                  ₹{negotiation.agreed_price || negotiation.current_offered_price} / {unit}
                </dd>
              </div>
              <div className="rounded-xl bg-stone-50 px-3.5 py-2.5">
                <dt className="text-[11px] font-medium text-stone-500">Quantity</dt>
                <dd className="text-sm font-semibold text-stone-900">
                  {negotiation.requested_quantity} {unit}
                </dd>
              </div>
              <div className="rounded-xl bg-stone-50 px-3.5 py-2.5">
                <dt className="text-[11px] font-medium text-stone-500">Estimated Total</dt>
                <dd className="text-sm font-bold text-stone-900">
                  ₹{negotiation.estimated_total}
                </dd>
              </div>
            </dl>

            <p className="mt-3 flex items-center gap-1.5 text-xs text-stone-500">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {negotiation.is_active
                ? `Offer expires: ${new Date(negotiation.expires_at).toLocaleString()}`
                : `Last updated: ${new Date(negotiation.updated_at).toLocaleString()}`}
            </p>
          </div>
        </div>

        {/* Notice when Farmer disabled negotiation after offer was already open */}
        {negotiation.is_active && negotiation.product_is_negotiable === false && (
          <div
            role="status"
            className="mt-5 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 sm:text-sm"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <span>
              <strong>Price negotiation is currently disabled</strong> for this product. No new
              offers can be submitted while it is set to Fixed Price, though existing offers and
              history are preserved and can still be accepted, rejected, or withdrawn.
            </span>
          </div>
        )}

        {/* Agreed Banner — allows Consumer to place order at agreed price */}
        {negotiation.status === 'AGREED' && (
          <div className="mt-6 flex flex-col justify-between gap-4 rounded-2xl border border-farm-200 bg-farm-50 p-4 text-sm text-farm-900 sm:flex-row sm:items-center">
            <div>
              <p className="flex items-center gap-2 font-bold">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-farm-700" aria-hidden="true" />
                Deal Agreed at ₹{negotiation.agreed_price} / {unit} for{' '}
                {negotiation.requested_quantity} {unit} (Total: ₹{negotiation.estimated_total})
              </p>
              <p className="mt-1 text-xs text-farm-800">
                {negotiation.linked_order_id
                  ? `Order ${negotiation.linked_order_number} has been placed from this agreement.`
                  : 'Stock is reserved only when the order is placed (online payments are not enabled in Phase 7).'}
              </p>
            </div>
            {negotiation.linked_order_id ? (
              <Link
                to={`${isFarmer ? '/farmer/orders' : '/consumer/orders'}/${negotiation.linked_order_id}`}
                className="btn-secondary shrink-0"
              >
                <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                View Order {negotiation.linked_order_number}
              </Link>
            ) : !isFarmer && negotiation.product_available ? (
              <button
                type="button"
                onClick={() => setPlaceOrderOpen(true)}
                className="btn-primary shrink-0"
              >
                <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                Place Order
              </button>
            ) : null}
          </div>
        )}

        {/* Quick Actions */}
        {(canAccept || canReject || canWithdraw) && (
          <div className="mt-6 flex flex-wrap gap-2.5 border-t border-stone-200/80 pt-5">
            {canAccept && (
              <button
                type="button"
                onClick={() => setConfirmMode('accept')}
                className="btn-primary"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                {isFarmer ? 'Accept Offer' : 'Accept Counteroffer'}
              </button>
            )}
            {canReject && (
              <button
                type="button"
                onClick={() => setConfirmMode('reject')}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-2.5 text-sm font-semibold text-red-700 transition hover:bg-red-50"
              >
                <XCircle className="h-4 w-4" aria-hidden="true" />
                {isFarmer ? 'Reject Offer' : 'Reject Counteroffer'}
              </button>
            )}
            {canWithdraw && (
              <button
                type="button"
                onClick={() => setConfirmMode('withdraw')}
                className="btn-secondary text-stone-700"
              >
                Withdraw Negotiation
              </button>
            )}
          </div>
        )}

        {/* Counteroffer / Revised Offer Form */}
        {canCounterOrRevise && (
          <form
            onSubmit={handleOfferSubmit}
            noValidate
            className="mt-6 rounded-2xl border border-stone-200 bg-cream-50/70 p-4 sm:p-5"
          >
            <h2 className="flex items-center gap-2 text-sm font-bold text-stone-900 sm:text-base">
              <MessageSquareReply className="h-4.5 w-4.5 text-farm-700" aria-hidden="true" />
              {isFarmer ? 'Send Counteroffer' : 'Submit Revised Offer'}
            </h2>

            {offerError && (
              <p
                role="alert"
                className="mt-3 flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
              >
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                {offerError}
              </p>
            )}

            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="counter-price" className="form-label text-xs">
                  {isFarmer ? 'Counteroffer price' : 'Revised price'} (₹ / {unit}) *
                </label>
                <input
                  id="counter-price"
                  type="number"
                  inputMode="decimal"
                  placeholder="e.g. 110.00"
                  value={offerPrice}
                  disabled={offerBusy}
                  onChange={(e) => {
                    setOfferPrice(e.target.value);
                    if (offerError) setOfferError('');
                  }}
                  className="form-input bg-white py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="counter-qty" className="form-label text-xs">
                  Quantity ({unit})
                </label>
                <input
                  id="counter-qty"
                  type="number"
                  inputMode="decimal"
                  value={offerQty}
                  disabled={offerBusy}
                  onChange={(e) => {
                    setOfferQty(e.target.value);
                    if (offerError) setOfferError('');
                  }}
                  className="form-input bg-white py-2 text-sm"
                />
              </div>
            </div>

            <div className="mt-3">
              <label htmlFor="counter-message" className="form-label text-xs">
                Message (optional)
              </label>
              <textarea
                id="counter-message"
                rows={2}
                maxLength={500}
                value={offerMessage}
                disabled={offerBusy}
                onChange={(e) => setOfferMessage(e.target.value)}
                placeholder={
                  isFarmer
                    ? 'Explain your counteroffer (e.g. best possible price for fresh harvest).'
                    : 'Share your updated offer note.'
                }
                className="form-input bg-white py-2 text-sm"
              />
            </div>

            <div className="mt-3 flex justify-end">
              <button type="submit" disabled={offerBusy} className="btn-primary">
                {offerBusy ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Sending...
                  </>
                ) : (
                  <>
                    <Handshake className="h-4 w-4" aria-hidden="true" />
                    {isFarmer ? 'Send Counteroffer' : 'Send Revised Offer'}
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* History Timeline */}
      <section className="mt-8">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-stone-900">{t('neg.history')}</h2>
          {language !== 'en-IN' && (
            <button
              type="button"
              disabled={translatingMsgs}
              onClick={handleToggleTranslateMessages}
              className="btn-secondary px-3 py-1.5 text-xs"
            >
              <Languages className="h-3.5 w-3.5 text-farm-700" aria-hidden="true" />
              {translatingMsgs
                ? t('common.translating')
                : showOriginalMsgs
                ? t('neg.translateMessages')
                : t('common.showOriginal')}
            </button>
          )}
        </div>
        {msgTransError && (
          <p role="alert" className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            {msgTransError}
          </p>
        )}
        <NegotiationHistoryTimeline
          history={(negotiation.history || []).map((item) => ({
            ...item,
            message:
              !showOriginalMsgs && translatedMap?.[String(item.id)]?.translated_text
                ? translatedMap[String(item.id)].translated_text
                : item.message,
          }))}
          unitLabel={unit}
        />
      </section>

      <PlaceOrderModal
        isOpen={placeOrderOpen}
        mode="NEGOTIATED_PRICE"
        negotiation={negotiation}
        onSubmit={async (payload) => {
          const data = await createOrder(payload);
          setPlaceOrderOpen(false);
          navigate(`/consumer/orders/${data.order.id}`, {
            state: { notice: data.message || 'Negotiated order placed successfully!' },
          });
        }}
        onCancel={() => setPlaceOrderOpen(false)}
      />

      <NegotiationConfirmModal
        isOpen={Boolean(confirmMode)}
        title={
          confirmMode === 'accept'
            ? isFarmer
              ? 'Accept Offer'
              : 'Accept Counteroffer'
            : confirmMode === 'reject'
            ? 'Reject Offer'
            : 'Withdraw Negotiation'
        }
        description={
          confirmMode === 'accept'
            ? `Agree to ₹${negotiation.current_offered_price}/${unit} for ${negotiation.requested_quantity} ${unit} of ${negotiation.product_name_snapshot}? This finalizes the agreed price without reducing stock or creating an order yet.`
            : confirmMode === 'reject'
            ? `Reject the current offer of ₹${negotiation.current_offered_price}/${unit}? This closes the negotiation permanently.`
            : `Withdraw your active negotiation for ${negotiation.product_name_snapshot}? This action cannot be undone.`
        }
        confirmLabel={
          confirmMode === 'accept'
            ? 'Confirm Agreement'
            : confirmMode === 'reject'
            ? 'Reject Offer'
            : 'Withdraw'
        }
        tone={confirmMode === 'accept' ? 'farm' : 'danger'}
        onConfirm={handleConfirmAction}
        onCancel={() => setConfirmMode(null)}
      />
    </div>
  );
}
