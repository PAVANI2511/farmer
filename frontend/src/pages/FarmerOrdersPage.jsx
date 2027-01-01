import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ClipboardList,
  Package,
  Search,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import LoadingSpinner from '../components/LoadingSpinner';
import MarketplacePagination from '../components/MarketplacePagination';
import OrderStatusBadge from '../components/OrderStatusBadge';
import { parseApiErrors } from '../services/authService';
import { fetchFarmerOrders, fetchFarmerOrderSummary } from '../services/orderService';

const STATUS_TABS = [
  { value: 'ALL', label: 'All' },
  { value: 'PENDING', label: 'Pending' },
  { value: 'ACCEPTED', label: 'Accepted' },
  { value: 'PACKING', label: 'Packing' },
  { value: 'SHIPPED', label: 'Shipped' },
  { value: 'DELIVERED', label: 'Delivered' },
  { value: 'REJECTED', label: 'Rejected' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

export default function FarmerOrdersPage() {
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchInput, setSearchInput] = useState('');
  const [appliedQ, setAppliedQ] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [summary, setSummary] = useState(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [sumRes, listRes] = await Promise.all([
        fetchFarmerOrderSummary(),
        fetchFarmerOrders({ q: appliedQ, status: statusFilter, sort, page, page_size: 10 }),
      ]);
      setSummary(sumRes.stats);
      setData(listRes);
    } catch (err) {
      setError(parseApiErrors(err).general);
    } finally {
      setLoading(false);
    }
  }, [appliedQ, statusFilter, sort, page]);

  useEffect(() => {
    load();
  }, [load]);

  const s = summary || {
    total: 0,
    pending: 0,
    accepted: 0,
    packing: 0,
    shipped: 0,
    delivered: 0,
    rejected: 0,
    cancelled: 0,
  };
  const kpis = [
    { label: 'Total', value: s.total, cls: 'bg-white text-stone-900' },
    { label: 'Pending', value: s.pending, cls: 'bg-amber-50 text-amber-900 border-amber-200' },
    { label: 'Accepted', value: s.accepted, cls: 'bg-blue-50 text-blue-900 border-blue-200' },
    { label: 'Packing', value: s.packing, cls: 'bg-indigo-50 text-indigo-900 border-indigo-200' },
    { label: 'Shipped', value: s.shipped, cls: 'bg-purple-50 text-purple-900 border-purple-200' },
    { label: 'Delivered', value: s.delivered, cls: 'bg-farm-50 text-farm-900 border-farm-200' },
    { label: 'Rejected', value: s.rejected, cls: 'bg-red-50 text-red-900 border-red-200' },
    { label: 'Cancelled', value: s.cancelled, cls: 'bg-stone-100 text-stone-800 border-stone-200' },
  ];
  const orders = data?.orders || [];

  return (
    <div className="mx-auto max-w-6xl px-3 py-6 sm:px-6 sm:py-10">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/farmer/dashboard"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 transition hover:text-farm-800"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Dashboard
        </Link>
        <Link to="/farmer/products" className="btn-secondary">
          <Package className="h-4 w-4" />
          My Products
        </Link>
      </div>

      <section className="rounded-3xl bg-gradient-to-br from-farm-900 via-farm-800 to-farm-700 p-5 text-white shadow-lg sm:p-8">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-farm-50">
          <ClipboardList className="h-3.5 w-3.5" />
          Farmer Order Management
        </span>
        <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">Incoming Orders</h1>
        <p className="mt-1.5 max-w-2xl text-sm text-farm-100">
          Review consumer orders, accept or reject pending requests, and track fulfillment through delivery.
        </p>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setAppliedQ(searchInput.trim());
            setPage(1);
          }}
          className="mt-4 flex flex-col gap-2.5 sm:flex-row"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <input
              id="farmer-orders-search"
              name="orders_search"
              type="text"
              aria-label="Search orders"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by order number or product name..."
              className="w-full rounded-xl border border-white/20 bg-white py-2.5 pl-10 pr-9 text-sm text-stone-900 placeholder:text-stone-400"
            />
            {searchInput && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => {
                  setSearchInput('');
                  setAppliedQ('');
                  setPage(1);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-stone-400 hover:text-stone-700"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <button
            type="submit"
            className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-farm-900 hover:bg-farm-50"
          >
            Search
          </button>
        </form>
      </section>

      {/* 8 Status KPI Cards */}
      <section aria-label="Order status summary" className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-8">
        {kpis.map((k) => (
          <div key={k.label} className={`rounded-2xl border p-3 text-center shadow-2xs ${k.cls}`}>
            <p className="text-xl font-bold">{k.value}</p>
            <p className="text-[11px] font-medium opacity-80">{k.label}</p>
          </div>
        ))}
      </section>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex max-w-full gap-2 overflow-x-auto pb-1">
          {STATUS_TABS.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => {
                setStatusFilter(t.value);
                setPage(1);
              }}
              className={`shrink-0 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
                statusFilter === t.value
                  ? 'border-farm-700 bg-farm-700 text-white'
                  : 'border-stone-200 bg-white text-stone-700 hover:border-farm-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <select
          id="farmer-orders-sort"
          name="orders_sort"
          aria-label="Sort orders"
          value={sort}
          onChange={(e) => {
            setSort(e.target.value);
            setPage(1);
          }}
          className="form-input w-auto py-1.5 text-xs sm:text-sm"
        >
          <option value="newest">Newest First</option>
          <option value="oldest">Oldest First</option>
        </select>
      </div>

      {error && (
        <div role="alert" className="mt-5 flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </span>
          <button type="button" onClick={load} className="btn-secondary px-3 py-1.5 text-xs">
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="py-12">
          <LoadingSpinner label="Loading incoming orders..." />
        </div>
      ) : orders.length === 0 ? (
        <div className="surface-card mt-5 p-10 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-farm-100 text-farm-700">
            <ClipboardList className="h-7 w-7" />
          </span>
          <h2 className="mt-4 text-lg font-semibold text-stone-900">No incoming orders</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-stone-500">
            Orders placed by consumers on your listings will appear here.
          </p>
        </div>
      ) : (
        <>
          <div className="mt-5 space-y-4">
            {orders.map((ord) => (
              <article
                key={ord.id}
                className="surface-card flex flex-col gap-4 p-4 transition hover:border-farm-300 sm:flex-row sm:items-center sm:p-5"
              >
                <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-cream-100">
                  {ord.product_image_url ? (
                    <img
                      src={ord.product_image_url}
                      alt={ord.product_name_snapshot}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Package className="h-8 w-8 text-stone-300" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-stone-600">
                      {ord.order_number}
                    </span>
                    <OrderStatusBadge status={ord.status} label={ord.status_label} />
                    <span className="badge-neutral">{ord.order_source_label}</span>
                  </div>
                  <h2 className="mt-1.5 truncate text-base font-bold text-stone-900">
                    {ord.product_name_snapshot}
                  </h2>
                  <p className="text-xs text-stone-500">
                    Consumer: <strong className="text-stone-700">{ord.consumer_name}</strong> ·{' '}
                    {new Date(ord.created_at).toLocaleDateString()}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-700 sm:text-sm">
                    <span>
                      Qty: <strong>{ord.quantity} {ord.unit_label_snapshot}</strong>
                    </span>
                    <span>
                      Unit: <strong>₹{ord.unit_price}</strong>
                    </span>
                    <span>
                      Total: <strong className="text-farm-800">₹{ord.total_amount}</strong>
                    </span>
                  </div>
                </div>

                <Link
                  to={`/farmer/orders/${ord.id}`}
                  className="btn-primary shrink-0 justify-center px-4 py-2.5 text-sm"
                >
                  View Details
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </article>
            ))}
          </div>

          <MarketplacePagination
            page={data?.page || 1}
            totalPages={data?.total_pages || 0}
            count={data?.count || 0}
            pageSize={data?.page_size || 10}
            hasPrevious={Boolean(data?.has_previous)}
            hasNext={Boolean(data?.has_next)}
            onPageChange={setPage}
          />
        </>
      )}
    </div>
  );
}
