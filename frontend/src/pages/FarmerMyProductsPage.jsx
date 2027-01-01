import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  Leaf,
  Package,
  PackageCheck,
  Pencil,
  Plus,
  Power,
  Trash2,
} from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';
import LoadingSpinner from '../components/LoadingSpinner';
import StockUpdateModal from '../components/StockUpdateModal';
import { parseApiErrors } from '../services/authService';
import {
  deleteFarmerProduct,
  fetchFarmerProducts,
  updateProductStatus,
  updateProductStock,
} from '../services/productService';

export default function FarmerMyProductsPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(location.state?.notice || '');
  const [togglingId, setTogglingId] = useState(null);
  const [stockTarget, setStockTarget] = useState(null);
  const [stockBusy, setStockBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchFarmerProducts();
      setProducts(data.products || []);
    } catch (err) {
      setError(parseApiErrors(err).general);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    if (location.state?.notice) {
      setNotice(location.state.notice);
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.state, location.pathname, navigate]);

  const handleToggleStatus = async (product) => {
    setTogglingId(product.id);
    setError('');
    setNotice('');
    try {
      const data = await updateProductStatus(product.id, !product.is_active);
      setProducts((prev) =>
        prev.map((item) => (item.id === product.id ? data.product : item))
      );
      setNotice(data.message);
    } catch (err) {
      setError(parseApiErrors(err).general);
    } finally {
      setTogglingId(null);
    }
  };

  const handleSaveStock = async (productId, newQuantity) => {
    setStockBusy(true);
    setError('');
    setNotice('');
    try {
      const data = await updateProductStock(productId, newQuantity);
      setProducts((prev) =>
        prev.map((item) => (item.id === productId ? data.product : item))
      );
      setNotice(data.message);
      setStockTarget(null);
    } finally {
      setStockBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    setError('');
    setNotice('');
    try {
      const data = await deleteFarmerProduct(deleteTarget.id);
      setProducts((prev) => prev.filter((item) => item.id !== deleteTarget.id));
      setNotice(data.message || 'Product deleted successfully.');
      setDeleteTarget(null);
    } catch (err) {
      setError(parseApiErrors(err).general);
    } finally {
      setDeleteBusy(false);
    }
  };

  if (loading) {
    return <LoadingSpinner fullScreen label="Loading your products..." />;
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/farmer/products"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 transition hover:text-farm-800"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Product Dashboard
        </Link>

        <Link to="/farmer/products/new" className="btn-primary">
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add Product
        </Link>
      </div>

      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">
          My Products
        </h1>
        <p className="mt-1 text-sm text-stone-600">
          {products.length === 0
            ? 'You have no product listings yet.'
            : `Managing ${products.length} ${products.length === 1 ? 'listing' : 'listings'}.`}
        </p>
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

      {error && (
        <div
          role="alert"
          className="mb-5 flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
        >
          <AlertCircle className="h-4.5 w-4.5 shrink-0 text-red-600" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {products.length === 0 ? (
        <div className="surface-card p-10 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-farm-100 text-farm-700">
            <Package className="h-7 w-7" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-lg font-semibold text-stone-900">
            Start Listing Your Produce
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-stone-500">
            Add your agricultural products with photos, prices, quantities, and
            harvest dates so they are ready for the marketplace.
          </p>
          <Link to="/farmer/products/new" className="btn-primary mt-5">
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Your First Product
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => {
            const qty = Number(product.available_quantity);
            const outOfStock = qty === 0;
            const lowStock = qty > 0 && qty <= 5;
            return (
              <article
                key={product.id}
                className="surface-card flex flex-col overflow-hidden"
              >
                <div className="relative flex h-44 items-center justify-center overflow-hidden bg-cream-100">
                  {product.image_url ? (
                    <img
                      src={product.image_url}
                      alt={product.name}
                      className="h-full w-full object-cover"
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
                    {outOfStock && (
                      <span className="badge-error">Out of Stock</span>
                    )}
                    {lowStock && (
                      <span className="badge-warning">Low Stock</span>
                    )}
                    {product.is_negotiable === false && (
                      <span className="badge-neutral">Fixed Price</span>
                    )}
                  </div>
                </div>

                <div className="flex flex-1 flex-col p-4">
                  <p className="text-xs font-medium text-farm-700">
                    {product.category_name}
                  </p>
                  <h2 className="mt-1 text-base font-semibold text-stone-900">
                    {product.name}
                  </h2>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-stone-500">
                    {product.description}
                  </p>

                  <div className="mt-4 flex items-baseline justify-between border-t border-stone-100 pt-3">
                    <p className="text-base font-bold text-stone-900">
                      ₹{product.price_per_unit}{' '}
                      <span className="text-xs font-normal text-stone-500">
                        / {product.unit_label}
                      </span>
                    </p>
                    <p className="text-xs font-semibold text-stone-600">
                      Stock: {product.available_quantity} {product.unit_label}
                    </p>
                  </div>

                  {/* Quick Actions */}
                  <div className="mt-4 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setStockTarget(product)}
                      className="btn-secondary px-2.5 py-2 text-xs"
                    >
                      <PackageCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      Stock
                    </button>
                    <button
                      type="button"
                      disabled={togglingId === product.id}
                      onClick={() => handleToggleStatus(product)}
                      className="btn-secondary px-2.5 py-2 text-xs"
                    >
                      <Power className="h-3.5 w-3.5" aria-hidden="true" />
                      {togglingId === product.id
                        ? 'Saving...'
                        : product.is_active
                        ? 'Deactivate'
                        : 'Activate'}
                    </button>
                  </div>

                  <div className="mt-2 flex items-center justify-between gap-2 border-t border-stone-100 pt-3">
                    <Link
                      to={`/farmer/products/${product.id}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-stone-700 hover:text-farm-800"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      View
                    </Link>
                    <Link
                      to={`/farmer/products/${product.id}/edit`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-farm-700 hover:text-farm-800"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      Edit
                    </Link>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(product)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Delete
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <StockUpdateModal
        product={stockTarget}
        busy={stockBusy}
        onSave={handleSaveStock}
        onCancel={() => !stockBusy && setStockTarget(null)}
      />

      <ConfirmDeleteModal
        isOpen={Boolean(deleteTarget)}
        itemName={deleteTarget?.name || ''}
        busy={deleteBusy}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deleteBusy && setDeleteTarget(null)}
      />
    </div>
  );
}
