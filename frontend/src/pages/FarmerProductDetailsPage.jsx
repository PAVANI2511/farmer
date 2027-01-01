import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Leaf,
  Package,
  PackageCheck,
  Pencil,
  Power,
  Trash2,
} from 'lucide-react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import ConfirmDeleteModal from '../components/ConfirmDeleteModal';
import LoadingSpinner from '../components/LoadingSpinner';
import StockUpdateModal from '../components/StockUpdateModal';
import { parseApiErrors } from '../services/authService';
import {
  deleteFarmerProduct,
  fetchFarmerProduct,
  updateProductStatus,
  updateProductStock,
} from '../services/productService';

export default function FarmerProductDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState(location.state?.notice || '');
  const [toggling, setToggling] = useState(false);
  const [stockOpen, setStockOpen] = useState(false);
  const [stockBusy, setStockBusy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const loadProduct = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await fetchFarmerProduct(id);
      setProduct(data.product);
    } catch (err) {
      setLoadError(
        err?.response?.status === 404
          ? 'Product not found or you do not have permission to view it.'
          : parseApiErrors(err).general
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadProduct();
  }, [loadProduct]);

  useEffect(() => {
    if (location.state?.notice) {
      setNotice(location.state.notice);
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.state, location.pathname, navigate]);

  const handleToggleStatus = async () => {
    if (!product) return;
    setToggling(true);
    setActionError('');
    setNotice('');
    try {
      const data = await updateProductStatus(product.id, !product.is_active);
      setProduct(data.product);
      setNotice(data.message);
    } catch (err) {
      setActionError(parseApiErrors(err).general);
    } finally {
      setToggling(false);
    }
  };

  const handleSaveStock = async (productId, quantity) => {
    setStockBusy(true);
    setActionError('');
    setNotice('');
    try {
      const data = await updateProductStock(productId, quantity);
      setProduct(data.product);
      setNotice(data.message);
      setStockOpen(false);
    } finally {
      setStockBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!product) return;
    setDeleteBusy(true);
    setActionError('');
    try {
      const data = await deleteFarmerProduct(product.id);
      navigate('/farmer/products/list', {
        replace: true,
        state: { notice: data.message || 'Product deleted successfully.' },
      });
    } catch (err) {
      setActionError(parseApiErrors(err).general);
      setDeleteBusy(false);
    }
  };

  if (loading) {
    return <LoadingSpinner fullScreen label="Loading product details..." />;
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <div role="alert" className="surface-card border-red-200 bg-red-50 p-6 text-red-800">
          <p className="font-semibold">Unable to view product</p>
          <p className="mt-1 text-sm">{loadError}</p>
          <Link to="/farmer/products/list" className="btn-secondary mt-4">
            Back to My Products
          </Link>
        </div>
      </div>
    );
  }

  const qty = Number(product.available_quantity);
  const outOfStock = qty === 0;
  const lowStock = qty > 0 && qty <= 5;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/farmer/products/list"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 transition hover:text-farm-800"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to My Products
        </Link>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setStockOpen(true)}
            className="btn-secondary px-3.5 py-2 text-xs sm:text-sm"
          >
            <PackageCheck className="h-4 w-4" aria-hidden="true" />
            Update Stock
          </button>
          <button
            type="button"
            disabled={toggling}
            onClick={handleToggleStatus}
            className="btn-secondary px-3.5 py-2 text-xs sm:text-sm"
          >
            <Power className="h-4 w-4" aria-hidden="true" />
            {toggling
              ? 'Saving...'
              : product.is_active
              ? 'Deactivate'
              : 'Activate'}
          </button>
          <Link
            to={`/farmer/products/${product.id}/edit`}
            className="btn-primary px-3.5 py-2 text-xs sm:text-sm"
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
            Edit Product
          </Link>
        </div>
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

      <div className="surface-card overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Image Column */}
          <div className="flex min-h-64 items-center justify-center bg-cream-100 lg:col-span-5">
            {product.image_url ? (
              <img
                src={product.image_url}
                alt={product.name}
                className="h-full max-h-[420px] w-full object-cover"
              />
            ) : (
              <div className="flex flex-col items-center gap-2 p-8 text-stone-400">
                <Package className="h-14 w-14" aria-hidden="true" />
                <span className="text-xs font-medium">No product image uploaded</span>
              </div>
            )}
          </div>

          {/* Details Column */}
          <div className="flex flex-col justify-between p-6 lg:col-span-7 sm:p-8">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="badge-neutral">{product.category_name}</span>
                <span className={product.is_active ? 'badge-success' : 'badge-neutral'}>
                  {product.is_active ? 'Active' : 'Inactive'}
                </span>
                {product.is_organic && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-farm-700 px-3 py-1 text-xs font-semibold text-white">
                    <Leaf className="h-3.5 w-3.5" aria-hidden="true" />
                    Organic
                  </span>
                )}
                {outOfStock && <span className="badge-error">Out of Stock</span>}
                {lowStock && <span className="badge-warning">Low Stock</span>}
                <span className={product.is_negotiable === false ? 'badge-neutral' : 'inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700 ring-1 ring-blue-200'}>
                  {product.is_negotiable === false ? 'Fixed Price' : 'Negotiable'}
                </span>
              </div>

              <h1 className="mt-4 text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">
                {product.name}
              </h1>

              <p className="mt-3 text-3xl font-bold text-farm-800">
                ₹{product.price_per_unit}
                <span className="ml-1.5 text-base font-medium text-stone-500">
                  per {product.unit_label}
                </span>
              </p>

              <p className="mt-4 text-sm leading-relaxed text-stone-700">
                {product.description}
              </p>

              <dl className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl bg-stone-50 px-4 py-3">
                  <dt className="text-xs font-medium text-stone-500">Available quantity</dt>
                  <dd className="mt-0.5 text-sm font-semibold text-stone-900">
                    {product.available_quantity} {product.unit_label}
                  </dd>
                </div>
                <div className="rounded-xl bg-stone-50 px-4 py-3">
                  <dt className="text-xs font-medium text-stone-500">Harvest date</dt>
                  <dd className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold text-stone-900">
                    <Calendar className="h-3.5 w-3.5 text-stone-400" aria-hidden="true" />
                    {product.harvest_date || 'Not specified'}
                  </dd>
                </div>
                <div className="rounded-xl bg-stone-50 px-4 py-3">
                  <dt className="text-xs font-medium text-stone-500">Listed on</dt>
                  <dd className="mt-0.5 text-sm text-stone-800">
                    {new Date(product.created_at).toLocaleString()}
                  </dd>
                </div>
                <div className="rounded-xl bg-stone-50 px-4 py-3">
                  <dt className="text-xs font-medium text-stone-500">Last updated</dt>
                  <dd className="mt-0.5 text-sm text-stone-800">
                    {new Date(product.updated_at).toLocaleString()}
                  </dd>
                </div>
              </dl>
            </div>

            <div className="mt-6 flex items-center justify-between border-t border-stone-200/80 pt-5">
              <p className="text-xs text-stone-500">
                Listed by <span className="font-medium text-stone-700">{product.farmer_name}</span>
              </p>

              <button
                type="button"
                onClick={() => setDeleteOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-50 sm:text-sm"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Delete Product
              </button>
            </div>
          </div>
        </div>
      </div>

      <StockUpdateModal
        product={stockOpen ? product : null}
        busy={stockBusy}
        onSave={handleSaveStock}
        onCancel={() => !stockBusy && setStockOpen(false)}
      />

      <ConfirmDeleteModal
        isOpen={deleteOpen}
        itemName={product.name}
        busy={deleteBusy}
        onConfirm={handleConfirmDelete}
        onCancel={() => !deleteBusy && setDeleteOpen(false)}
      />
    </div>
  );
}
