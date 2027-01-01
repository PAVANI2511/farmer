import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Languages,
  MapPin,
  Package,
  PackageCheck,
  Phone,
  Printer,
  Truck,
  User,
  XCircle,
} from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import LoadingSpinner from '../components/LoadingSpinner';
import OrderActionModal from '../components/OrderActionModal';
import OrderStatusBadge from '../components/OrderStatusBadge';
import OrderTrackingTimeline from '../components/OrderTrackingTimeline';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { parseApiErrors } from '../services/authService';
import {
  acceptOrder,
  cancelOrder,
  fetchOrderDetail,
  rejectOrder,
  updateOrderFulfillmentStatus,
} from '../services/orderService';
import { translateOrderNotes } from '../services/translationService';

export default function OrderDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { language, t } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();

  const isFarmer = user?.role === 'FARMER';
  const backPath = isFarmer ? '/farmer/orders' : '/consumer/orders';
  const confirmPath = isFarmer ? `/farmer/orders/${id}/confirmation` : `/consumer/orders/${id}/confirmation`;

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState(location.state?.notice || '');
  const [modalMode, setModalMode] = useState(null);
  const [translatedNotes, setTranslatedNotes] = useState(null);
  const [showOriginalNotes, setShowOriginalNotes] = useState(true);
  const [translatingNotes, setTranslatingNotes] = useState(false);

  const handleToggleTranslateNotes = async () => {
    if (!showOriginalNotes) {
      setShowOriginalNotes(true);
      return;
    }
    if (language === 'en-IN') return;
    setTranslatingNotes(true);
    try {
      const res = await translateOrderNotes(id, language);
      setTranslatedNotes(res.translated || {});
      setShowOriginalNotes(false);
    } catch {
      setActionError(t('common.translationUnavailable'));
    } finally {
      setTranslatingNotes(false);
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await fetchOrderDetail(id);
      setOrder(data.order);
    } catch (err) {
      setLoadError(
        err?.response?.status === 404
          ? 'Order not found or you do not have permission to view it.'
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

  const handleConfirm = async (reason) => {
    setActionError('');
    setNotice('');
    try {
      let data;
      if (modalMode === 'accept') data = await acceptOrder(id, reason);
      else if (modalMode === 'reject') data = await rejectOrder(id, reason);
      else if (modalMode === 'cancel') data = await cancelOrder(id, reason);
      else if (modalMode === 'mark_packing') data = await updateOrderFulfillmentStatus(id, 'PACKING', reason);
      else if (modalMode === 'mark_shipped') data = await updateOrderFulfillmentStatus(id, 'SHIPPED', reason);
      else if (modalMode === 'mark_delivered') data = await updateOrderFulfillmentStatus(id, 'DELIVERED', reason);

      if (data?.order) setOrder(data.order);
      setNotice(data?.message || 'Order updated successfully.');
      setModalMode(null);
    } catch (err) {
      setActionError(err?.response?.data?.detail || parseApiErrors(err).general);
      setModalMode(null);
      load();
    }
  };

  if (loading) return <LoadingSpinner fullScreen label="Loading order details..." />;

  if (loadError) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <div role="alert" className="surface-card border-red-200 bg-red-50 p-6 text-red-800">
          <p className="font-semibold">Unable to view order</p>
          <p className="mt-1 text-sm">{loadError}</p>
          <Link to={backPath} className="btn-secondary mt-4">
            <ArrowLeft className="h-4 w-4" />
            Back to Orders
          </Link>
        </div>
      </div>
    );
  }

  const actions = order.allowed_actions || [];
  const modalConfig = {
    accept: {
      title: 'Accept Order',
      description: `Accept order ${order.order_number} for ${order.quantity} ${order.unit_label_snapshot} of ${order.product_name_snapshot}?`,
      confirmLabel: 'Accept Order',
      tone: 'farm',
      requireReason: false,
    },
    reject: {
      title: 'Reject Order',
      description: `Reject order ${order.order_number}? Stock (${order.quantity} ${order.unit_label_snapshot}) will be restored automatically.`,
      confirmLabel: 'Reject Order',
      reasonLabel: 'Rejection reason',
      requireReason: true,
      tone: 'danger',
    },
    cancel: {
      title: 'Cancel Order',
      description: `Cancel order ${order.order_number}? Stock (${order.quantity} ${order.unit_label_snapshot}) will be restored automatically.`,
      confirmLabel: 'Cancel Order',
      reasonLabel: 'Cancellation reason (optional)',
      requireReason: false,
      tone: 'danger',
    },
    mark_packing: {
      title: 'Mark as Packing',
      description: `Update order ${order.order_number} to Packing?`,
      confirmLabel: 'Mark Packing',
      tone: 'farm',
    },
    mark_shipped: {
      title: 'Mark as Shipped',
      description: `Update order ${order.order_number} to Shipped?`,
      confirmLabel: 'Mark Shipped',
      tone: 'farm',
    },
    mark_delivered: {
      title: 'Mark as Delivered',
      description: `Confirm order ${order.order_number} has been delivered to the consumer? This status is final.`,
      confirmLabel: 'Mark Delivered',
      tone: 'farm',
    },
  };
  const cfg = modalMode ? modalConfig[modalMode] : null;

  return (
    <div className="mx-auto max-w-5xl px-3 py-6 sm:px-6 sm:py-10">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link
          to={backPath}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 transition hover:text-farm-800"
        >
          <ArrowLeft className="h-4 w-4" />
          {t('common.backToOrders')}
        </Link>
        <Link to={confirmPath} className="btn-secondary">
          <Printer className="h-4 w-4" />
          {t('ord.confirmationLink')}
        </Link>
      </div>

      {notice && (
        <div role="status" className="mb-5 flex items-center gap-2.5 rounded-xl border border-farm-200 bg-farm-50 px-4 py-3 text-sm font-medium text-farm-900">
          <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-farm-700" />
          <span>{notice}</span>
        </div>
      )}

      {actionError && (
        <div role="alert" className="mb-5 flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
          <AlertCircle className="h-4.5 w-4.5 shrink-0 text-red-600" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Summary Card */}
      <div className="surface-card p-5 sm:p-7">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-cream-100">
            {order.product_image_url ? (
              <img src={order.product_image_url} alt={order.product_name_snapshot} className="h-full w-full object-cover" />
            ) : (
              <Package className="h-10 w-10 text-stone-300" />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold text-stone-700">{order.order_number}</span>
              <OrderStatusBadge status={order.status} label={order.status_label} />
              <span className="badge-neutral">{order.order_source_label}</span>
              <span className="badge-warning">{t('status.UNPAID', order.payment_status_label)}</span>
            </div>

            <h1 className="mt-2 text-2xl font-bold text-stone-900">{order.product_name_snapshot}</h1>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-stone-600">
              <User className="h-4 w-4 text-farm-700" />
              {isFarmer ? (
                <>Consumer: <strong className="text-stone-900">{order.consumer_name}</strong></>
              ) : (
                <>Farmer: <strong className="text-stone-900">{order.farmer_name}</strong>{order.farm_name ? ` (${order.farm_name})` : ''}</>
              )}
            </p>

            <dl className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl bg-stone-50 px-3.5 py-2.5">
                <dt className="text-[11px] text-stone-500">{t('common.quantity')}</dt>
                <dd className="text-sm font-semibold text-stone-900">{order.quantity} {order.unit_label_snapshot}</dd>
              </div>
              <div className="rounded-xl bg-stone-50 px-3.5 py-2.5">
                <dt className="text-[11px] text-stone-500">{t('common.unitPrice')}</dt>
                <dd className="text-sm font-semibold text-stone-900">₹{order.unit_price}</dd>
              </div>
              <div className="rounded-xl bg-farm-50 px-3.5 py-2.5">
                <dt className="text-[11px] text-farm-700">{t('common.totalAmount')}</dt>
                <dd className="text-sm font-bold text-farm-900">₹{order.total_amount}</dd>
              </div>
              <div className="rounded-xl bg-stone-50 px-3.5 py-2.5">
                <dt className="text-[11px] text-stone-500">{t('common.placedOn')}</dt>
                <dd className="text-xs font-medium text-stone-800">{new Date(order.created_at).toLocaleString()}</dd>
              </div>
            </dl>
          </div>
        </div>

        {/* Tracking Timeline */}
        <div className="mt-6 border-t border-stone-200/80 pt-6">
          <h2 className="mb-3 text-sm font-bold text-stone-900 sm:text-base">{t('ord.tracking')}</h2>
          <OrderTrackingTimeline
            status={order.status}
            history={order.history}
            reason={order.status_reason}
          />
        </div>

        {/* Action Buttons */}
        {actions.length > 0 && (
          <div className="mt-6 flex flex-wrap gap-2.5 border-t border-stone-200/80 pt-5">
            {actions.includes('accept') && (
              <button type="button" onClick={() => setModalMode('accept')} className="btn-primary">
                <CheckCircle2 className="h-4 w-4" /> {t('ord.acceptOrder')}
              </button>
            )}
            {actions.includes('reject') && (
              <button
                type="button"
                onClick={() => setModalMode('reject')}
                className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50"
              >
                <XCircle className="h-4 w-4" /> {t('ord.rejectOrder')}
              </button>
            )}
            {actions.includes('cancel') && (
              <button
                type="button"
                onClick={() => setModalMode('cancel')}
                className="inline-flex items-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50"
              >
                <XCircle className="h-4 w-4" /> {t('ord.cancelOrder')}
              </button>
            )}
            {actions.includes('mark_packing') && (
              <button type="button" onClick={() => setModalMode('mark_packing')} className="btn-primary">
                <PackageCheck className="h-4 w-4" /> {t('ord.markPacking')}
              </button>
            )}
            {actions.includes('mark_shipped') && (
              <button type="button" onClick={() => setModalMode('mark_shipped')} className="btn-primary">
                <Truck className="h-4 w-4" /> {t('ord.markShipped')}
              </button>
            )}
            {actions.includes('mark_delivered') && (
              <button type="button" onClick={() => setModalMode('mark_delivered')} className="btn-primary">
                <CheckCircle2 className="h-4 w-4" /> {t('ord.markDelivered')}
              </button>
            )}
          </div>
        )}

        {/* Delivery Info */}
        <div className="mt-6 grid grid-cols-1 gap-4 border-t border-stone-200/80 pt-5 sm:grid-cols-2">
          <div className="rounded-xl bg-cream-50 p-4 text-sm">
            <h3 className="flex items-center gap-1.5 font-semibold text-farm-900">
              <MapPin className="h-4 w-4 text-farm-700" /> {t('ord.deliveryAddress')}
            </h3>
            <p className="mt-2 font-medium text-stone-900">{order.delivery_recipient_name}</p>
            <p className="mt-0.5 text-xs text-stone-700 sm:text-sm">
              {order.delivery_address}, {order.delivery_city}
              {order.delivery_district && order.delivery_district.toLowerCase() !== order.delivery_city.toLowerCase()
                ? `, ${order.delivery_district}`
                : ''},{' '}
              {order.delivery_state} - {order.delivery_pin_code}
            </p>
            <p className="mt-1 flex items-center gap-1 text-xs text-stone-600">
              <Phone className="h-3.5 w-3.5" /> +91 {order.delivery_phone}
            </p>
          </div>
          <div className="rounded-xl bg-stone-50 p-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold text-stone-900">{t('ord.additionalDetails')}</h3>
              {language !== 'en-IN' && (order.consumer_notes || order.status_reason) && (
                <button
                  type="button"
                  disabled={translatingNotes}
                  onClick={handleToggleTranslateNotes}
                  className="btn-secondary px-2.5 py-1 text-[11px]"
                >
                  <Languages className="h-3 w-3 text-farm-700" aria-hidden="true" />
                  {translatingNotes
                    ? t('common.translating')
                    : showOriginalNotes
                    ? t('ord.translateNotes')
                    : t('common.showOriginal')}
                </button>
              )}
            </div>
            <p className="mt-2 text-xs text-stone-600 sm:text-sm">
              <strong>{t('common.notes')}:</strong>{' '}
              {(!showOriginalNotes && translatedNotes?.consumer_notes) ||
                order.consumer_notes ||
                t('common.noNotes')}
            </p>
            {order.status_reason && (
              <p className="mt-1.5 text-xs text-red-700 sm:text-sm">
                <strong>{t('common.reason')}:</strong>{' '}
                {(!showOriginalNotes && translatedNotes?.status_reason) || order.status_reason}
              </p>
            )}
            <p className="mt-1.5 text-xs text-stone-500">
              {t('ord.paymentStatus')}: <strong>{t('status.UNPAID', order.payment_status_label)}</strong> {t('ord.paymentNote')}
            </p>
          </div>
        </div>
      </div>

      {/* Audit History */}
      <section className="mt-8">
        <h2 className="mb-3 text-lg font-bold text-stone-900">{t('ord.history')}</h2>
        <ol className="space-y-2.5">
          {(order.history || []).map((h) => (
            <li key={h.id} className="surface-card flex flex-wrap items-center justify-between gap-2 p-3.5 text-xs sm:text-sm">
              <div>
                <p className="font-semibold text-stone-900">
                  {h.previous_status ? `${h.previous_status} → ` : ''}
                  <span className="text-farm-800">{h.new_status}</span>
                </p>
                <p className="text-xs text-stone-500">
                  By {h.actor_name} ({h.actor_role_label})
                  {h.reason ? ` · "${h.reason}"` : ''}
                </p>
              </div>
              <span className="flex items-center gap-1 text-[11px] text-stone-500">
                <Clock className="h-3 w-3" />
                {new Date(h.created_at).toLocaleString()}
              </span>
            </li>
          ))}
        </ol>
      </section>

      {cfg && (
        <OrderActionModal
          isOpen={Boolean(modalMode)}
          title={cfg.title}
          description={cfg.description}
          confirmLabel={cfg.confirmLabel}
          reasonLabel={cfg.reasonLabel}
          requireReason={cfg.requireReason}
          tone={cfg.tone}
          onConfirm={handleConfirm}
          onCancel={() => setModalMode(null)}
        />
      )}
    </div>
  );
}
