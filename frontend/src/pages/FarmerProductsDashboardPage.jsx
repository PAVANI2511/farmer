import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  EyeOff,
  Leaf,
  Package,
  Plus,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import LoadingSpinner from '../components/LoadingSpinner';
import { parseApiErrors } from '../services/authService';
import { fetchFarmerProductSummary } from '../services/productService';

function StatCard({ label, value, Icon, tone = 'farm' }) {
  const toneStyles = {
    farm: 'bg-farm-100 text-farm-700',
    amber: 'bg-amber-100 text-amber-700',
    red: 'bg-red-100 text-red-600',
    stone: 'bg-stone-100 text-stone-600',
  };

  return (
    <article className="surface-card flex items-center gap-4 p-5">
      <span
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${toneStyles[tone]}`}
      >
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <div>
        <p className="text-2xl font-bold text-stone-900">{value}</p>
        <p className="text-xs font-medium text-stone-500">{label}</p>
      </div>
    </article>
  );
}

export default function FarmerProductsDashboardPage() {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadSummary = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchFarmerProductSummary();
      setSummary(data);
    } catch (err) {
      setError(parseApiErrors(err).general);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  if (loading) {
    return <LoadingSpinner fullScreen label="Loading product dashboard..." />;
  }

  const stats = summary?.stats || {
    total_products: 0,
    active_products: 0,
    inactive_products: 0,
    low_stock_products: 0,
    out_of_stock_products: 0,
    organic_products: 0,
  };
  const recentProducts = summary?.recent_products || [];

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/farmer/dashboard"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 transition hover:text-farm-800"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Dashboard
        </Link>

        <div className="flex flex-wrap gap-2.5">
          <Link to="/farmer/products/list" className="btn-secondary">
            <Package className="h-4 w-4" aria-hidden="true" />
            My Products
          </Link>
          <Link to="/farmer/products/new" className="btn-primary">
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Product
          </Link>
        </div>
      </div>

      <section className="rounded-3xl bg-gradient-to-br from-farm-900 via-farm-800 to-farm-700 p-6 text-white shadow-lg sm:p-8">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-farm-50">
          <Package className="h-3.5 w-3.5" aria-hidden="true" />
          Farmer Product Management
        </span>
        <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
          Your Product Dashboard
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-farm-100">
          Add fresh agricultural produce, manage pricing and available stock, and
          control which listings are active.
        </p>
      </section>

      {error && (
        <div
          role="alert"
          className="mt-6 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {error}
          </span>
          <button type="button" onClick={loadSummary} className="btn-secondary px-3 py-1.5 text-xs">
            Retry
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <section
        aria-label="Product summary metrics"
        className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
      >
        <StatCard label="Total Listings" value={stats.total_products} Icon={Package} tone="farm" />
        <StatCard label="Active Listings" value={stats.active_products} Icon={CheckCircle2} tone="farm" />
        <StatCard label="Inactive Listings" value={stats.inactive_products} Icon={EyeOff} tone="stone" />
        <StatCard label="Low Stock (≤ 5 units)" value={stats.low_stock_products} Icon={AlertTriangle} tone="amber" />
        <StatCard label="Out of Stock" value={stats.out_of_stock_products} Icon={AlertCircle} tone="red" />
        <StatCard label="Organic Listings" value={stats.organic_products} Icon={Leaf} tone="farm" />
      </section>

      {/* Recent Products */}
      <section className="mt-8">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-stone-900">Recent Products</h2>
          {recentProducts.length > 0 && (
            <Link
              to="/farmer/products/list"
              className="inline-flex items-center gap-1 text-sm font-semibold text-farm-700 hover:text-farm-800 hover:underline"
            >
              View All
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </div>

        {recentProducts.length === 0 ? (
          <div className="surface-card p-10 text-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-farm-100 text-farm-700">
              <Package className="h-7 w-7" aria-hidden="true" />
            </span>
            <h3 className="mt-4 text-base font-semibold text-stone-900">
              No products listed yet
            </h3>
            <p className="mx-auto mt-1 max-w-sm text-sm text-stone-500">
              Start adding your fresh fruits, vegetables, grains, or dairy products
              to manage inventory and pricing.
            </p>
            <Link to="/farmer/products/new" className="btn-primary mt-5">
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Your First Product
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {recentProducts.map((product) => (
              <Link
                key={product.id}
                to={`/farmer/products/${product.id}`}
                className="surface-card group flex flex-col overflow-hidden transition hover:border-farm-300 hover:shadow-md"
              >
                <div className="relative flex h-40 items-center justify-center overflow-hidden bg-cream-100">
                  {product.image_url ? (
                    <img
                      src={product.image_url}
                      alt={product.name}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                  ) : (
                    <Package className="h-10 w-10 text-stone-300" aria-hidden="true" />
                  )}
                  <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                    <span className={product.is_active ? 'badge-success' : 'badge-neutral'}>
                      {product.is_active ? 'Active' : 'Inactive'}
                    </span>
                    {product.is_organic && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-farm-700 px-2.5 py-1 text-xs font-semibold text-white">
                        <Leaf className="h-3 w-3" aria-hidden="true" />
                        Organic
                      </span>
                    )}
                    {Number(product.available_quantity) === 0 && (
                      <span className="badge-error">Out of Stock</span>
                    )}
                    {Number(product.available_quantity) > 0 &&
                      Number(product.available_quantity) <= 5 && (
                        <span className="badge-warning">Low Stock</span>
                      )}
                  </div>
                </div>

                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <p className="text-xs font-medium text-farm-700">
                      {product.category_name}
                    </p>
                    <h3 className="mt-1 truncate text-base font-semibold text-stone-900">
                      {product.name}
                    </h3>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-stone-100 pt-3 text-sm">
                    <span className="font-bold text-stone-900">
                      ₹{product.price_per_unit}{' '}
                      <span className="text-xs font-normal text-stone-500">
                        / {product.unit_label}
                      </span>
                    </span>
                    <span
                      className={`text-xs font-semibold ${
                        Number(product.available_quantity) === 0
                          ? 'text-red-600'
                          : 'text-stone-600'
                      }`}
                    >
                      {Number(product.available_quantity) === 0
                        ? 'Out of stock'
                        : `${product.available_quantity} ${product.unit_label}`}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
