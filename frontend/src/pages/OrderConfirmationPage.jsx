import { useEffect, useState } from 'react';
import { ArrowLeft, Printer, Sprout } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import LoadingSpinner from '../components/LoadingSpinner';
import OrderStatusBadge from '../components/OrderStatusBadge';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { parseApiErrors } from '../services/authService';
import { fetchOrderConfirmation } from '../services/orderService';

export default function OrderConfirmationPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const { t } = useLanguage();
  const isFarmer = user?.role === 'FARMER';
  const backPath = isFarmer ? `/farmer/orders/${id}` : `/consumer/orders/${id}`;

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');

  useEffect(() => {
    fetchOrderConfirmation(id)
      .then((res) => setOrder(res.confirmation))
      .catch((e) =>
        setErr(
          e?.response?.status === 404
            ? 'Order confirmation not found or you do not have permission to view it.'
            : parseApiErrors(e).general
        )
      )
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) return <LoadingSpinner fullScreen label="Loading order confirmation..." />;

  if (err) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <div role="alert" className="surface-card border-red-200 bg-red-50 p-6 text-red-800">
          <p className="font-semibold">Unable to load confirmation</p>
          <p className="mt-1 text-sm">{err}</p>
          <Link to={backPath} className="btn-secondary mt-4">Back</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-3 py-6 sm:px-6 sm:py-10">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link to={backPath} className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 hover:text-farm-800">
          <ArrowLeft className="h-4 w-4" /> {t('common.backToOrderDetails')}
        </Link>
        <button type="button" onClick={() => window.print()} className="btn-primary">
          <Printer className="h-4 w-4" /> {t('ord.printOrder')}
        </button>
      </div>

      <article className="surface-card p-6 sm:p-10 print:border-0 print:shadow-none">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-200 pb-6">
          <div>
            <p className="flex items-center gap-2 text-lg font-bold text-farm-900">
              <Sprout className="h-5 w-5 text-farm-700" />
              {t('brand.title')}
            </p>
            <p className="mt-1 text-xs text-stone-500">{t('ord.confirmationSummary')}</p>
          </div>
          <div className="text-left sm:text-right">
            <p className="font-mono text-sm font-bold text-stone-900">{order.order_number}</p>
            <p className="text-xs text-stone-500">{new Date(order.created_at).toLocaleString()}</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5 sm:justify-end">
              <OrderStatusBadge status={order.status} label={order.status_label} />
              <span className="badge-warning">{t('status.UNPAID', order.payment_status_label)}</span>
            </div>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">{t('ord.soldBy')}</p>
            <p className="mt-1 font-semibold text-stone-900">{order.farmer_name}</p>
            {order.farm_name && <p className="text-stone-600">{order.farm_name}</p>}
            {order.farmer_location && <p className="text-stone-500">{order.farmer_location}</p>}
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">{t('ord.deliveredTo')}</p>
            <p className="mt-1 font-semibold text-stone-900">{order.delivery_recipient_name}</p>
            <p className="text-stone-600">
              {order.delivery_address}, {order.delivery_city}
              {order.delivery_district && order.delivery_district.toLowerCase() !== order.delivery_city.toLowerCase()
                ? `, ${order.delivery_district}`
                : ''},{' '}
              {order.delivery_state} - {order.delivery_pin_code}
            </p>
            <p className="text-stone-600">+91 {order.delivery_phone}</p>
          </div>
        </div>

        <div className="mt-8 overflow-x-auto">
          <table className="w-full min-w-[420px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-y border-stone-200 bg-stone-50 text-xs font-semibold uppercase text-stone-600">
                <th className="py-3 pl-3">Product</th>
                <th className="py-3">Order Source</th>
                <th className="py-3 text-right">Quantity</th>
                <th className="py-3 text-right">Unit Price</th>
                <th className="py-3 pr-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-stone-200">
                <td className="py-4 pl-3 font-medium text-stone-900">{order.product_name_snapshot}</td>
                <td className="py-4 text-xs text-stone-600">{order.order_source_label}</td>
                <td className="py-4 text-right">{order.quantity} {order.unit_label_snapshot}</td>
                <td className="py-4 text-right">₹{order.unit_price}</td>
                <td className="py-4 pr-3 text-right font-semibold text-stone-900">₹{order.total_amount}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="mt-6 flex flex-col items-end gap-1 text-sm">
          <p className="text-stone-600">
            Order Total:{' '}
            <span className="ml-2 text-xl font-bold text-farm-800">₹{order.total_amount}</span>
          </p>
          <p className="text-xs font-medium text-amber-800">
            {t('ord.paymentStatus')}: {t('status.UNPAID', order.payment_status_label)}
          </p>
        </div>

        <p className="mt-8 border-t border-stone-200 pt-4 text-center text-[11px] text-stone-500">
          {t('ord.confirmFooter')}
        </p>
      </article>
    </div>
  );
}
