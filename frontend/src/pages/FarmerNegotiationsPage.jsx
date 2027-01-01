import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Handshake,
  MessageSquareReply,
  Package,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import LoadingSpinner from '../components/LoadingSpinner';
import NegotiationStatusBadge from '../components/NegotiationStatusBadge';
import { parseApiErrors } from '../services/authService';
import {
  fetchFarmerNegotiationSummary,
  fetchFarmerNegotiations,
} from '../services/negotiationService';

const STATUS_TABS = [
  { value: 'ALL', label: 'All' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'REVISED', label: 'Revised Offer' },
  { value: 'COUNTEROFFER', label: 'Counteroffer Sent' },
  { value: 'AGREED', label: 'Agreed' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'WITHDRAWN', label: 'Withdrawn' },
  { value: 'EXPIRED', label: 'Expired' },
];

function KpiCard({ label, value, Icon, tone = 'farm' }) {
  const styles = {
    farm: 'bg-farm-100 text-farm-700',
    amber: 'bg-amber-100 text-amber-700',
    blue: 'bg-blue-100 text-blue-700',
    stone: 'bg-stone-100 text-stone-600',
  };
  return (
    <article className="surface-card flex items-center gap-3.5 p-4">
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${styles[tone]}`}>
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <div>
        <p className="text-2xl font-bold text-stone-900">{value}</p>
        <p className="text-xs font-medium text-stone-500">{label}</p>
      </div>
    </article>
  );
}

export default function FarmerNegotiationsPage() {
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [summary, setSummary] = useState(null);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [sumData, listData] = await Promise.all([
        fetchFarmerNegotiationSummary(),
        fetchFarmerNegotiations(statusFilter),
      ]);
      setSummary(sumData.stats);
      setItems(listData.negotiations || []);
    } catch (err) {
      setError(parseApiErrors(err).general);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const stats = summary || { total: 0, pending_action: 0, counteroffered: 0, agreed: 0, closed: 0 };

  return (
    <div className="mx-auto max-w-6xl px-3 py-6 sm:px-6 sm:py-10">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/farmer/dashboard"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 transition hover:text-farm-800"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Dashboard
        </Link>
        <Link to="/farmer/products" className="btn-secondary">
          <Package className="h-4 w-4" aria-hidden="true" />
          My Products
        </Link>
      </div>

      <section className="rounded-3xl bg-gradient-to-br from-farm-900 via-farm-800 to-farm-700 p-5 text-white shadow-lg sm:p-8">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-farm-50">
          <Handshake className="h-3.5 w-3.5" aria-hidden="true" />
          Farmer Negotiation Dashboard
        </span>
        <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
          Incoming Negotiations
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-farm-100">
          Review consumer price offers on your products, accept deals, reject, or send counteroffers.
        </p>
      </section>

      <section
        aria-label="Negotiation KPI metrics"
        className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4"
      >
        <KpiCard label="Total Requests" value={stats.total} Icon={Handshake} tone="farm" />
        <KpiCard label="Needs Action" value={stats.pending_action} Icon={Clock} tone="amber" />
        <KpiCard label="Counteroffered" value={stats.counteroffered} Icon={MessageSquareReply} tone="blue" />
        <KpiCard label="Agreed Deals" value={stats.agreed} Icon={CheckCircle2} tone="farm" />
      </section>

      {/* Status Filter Strip */}
      <div className="mt-6 flex gap-2 overflow-x-auto pb-2" aria-label="Filter requests by status">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            onClick={() => setStatusFilter(tab.value)}
            className={`shrink-0 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
              statusFilter === tab.value
                ? 'border-farm-700 bg-farm-700 text-white shadow-sm'
                : 'border-stone-200 bg-white text-stone-700 hover:border-farm-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-5 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </span>
          <button type="button" onClick={load} className="btn-secondary px-3 py-1.5 text-xs">
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="py-12">
          <LoadingSpinner label="Loading negotiation requests..." />
        </div>
      ) : items.length === 0 ? (
        <div className="surface-card mt-5 p-10 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-farm-100 text-farm-700">
            <Handshake className="h-7 w-7" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-lg font-semibold text-stone-900">
            No negotiation requests found
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-stone-500">
            {statusFilter === 'ALL'
              ? 'When consumers submit price offers for your active listings, they will appear here.'
              : 'No negotiation requests match the selected status filter.'}
          </p>
        </div>
      ) : (
        <div className="mt-5 space-y-4">
          {items.map((neg) => (
            <article
              key={neg.id}
              className="surface-card flex flex-col gap-4 p-4 transition hover:border-farm-300 sm:flex-row sm:items-center sm:p-5"
            >
              <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-cream-100">
                {neg.product_image_url ? (
                  <img
                    src={neg.product_image_url}
                    alt={neg.product_name_snapshot}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <Package className="h-8 w-8 text-stone-300" aria-hidden="true" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <NegotiationStatusBadge status={neg.status} label={neg.status_label} viewerRole="FARMER" />
                  {(neg.status === 'PENDING' || neg.status === 'REVISED') && (
                    <span className="text-xs font-semibold text-amber-700">Needs your response</span>
                  )}
                </div>

                <h2 className="mt-1.5 truncate text-base font-bold text-stone-900">
                  {neg.product_name_snapshot}
                </h2>
                <p className="text-xs text-stone-500">
                  Consumer: <span className="font-medium text-stone-700">{neg.consumer_name}</span>
                </p>

                <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-700 sm:text-sm">
                  <span>
                    Original: <span className="font-medium">₹{neg.original_price}</span>
                  </span>
                  <span>
                    {neg.agreed_price ? 'Agreed:' : 'Offered:'}{' '}
                    <strong className="text-farm-800">
                      ₹{neg.agreed_price || neg.current_offered_price}/{neg.unit_label_snapshot}
                    </strong>
                  </span>
                  <span>
                    Qty: <strong>{neg.requested_quantity} {neg.unit_label_snapshot}</strong>
                  </span>
                  <span>
                    Total: <strong>₹{neg.estimated_total}</strong>
                  </span>
                </div>

                {neg.latest_message && (
                  <p className="mt-2 line-clamp-1 text-xs italic text-stone-500">
                    &ldquo;{neg.latest_message}&rdquo;
                  </p>
                )}
              </div>

              <Link
                to={`/farmer/negotiations/${neg.id}`}
                className="btn-primary shrink-0 justify-center px-4 py-2.5 text-sm"
              >
                Respond / View
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
