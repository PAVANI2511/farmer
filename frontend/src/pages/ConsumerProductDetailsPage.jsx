import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Leaf,
  MapPin,
  Package,
  Sprout,
  User,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import LoadingSpinner from '../components/LoadingSpinner';
import { parseApiErrors } from '../services/authService';
import { fetchMarketplaceProduct } from '../services/marketplaceService';

export default function ConsumerProductDetailsPage() {
  const { id } = useParams();
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const loadProduct = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await fetchMarketplaceProduct(id);
      setProduct(data.product);
    } catch (err) {
      setLoadError(
        err?.response?.status === 404
          ? 'This product is currently unavailable, out of stock, or does not exist.'
          : parseApiErrors(err).general
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadProduct();
  }, [loadProduct]);

  if (loading) {
    return <LoadingSpinner fullScreen label="Loading product details..." />;
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <div role="alert" className="surface-card border-red-200 bg-red-50 p-6 text-red-800">
          <p className="font-semibold">Product Unavailable</p>
          <p className="mt-1 text-sm">{loadError}</p>
          <Link to="/consumer/marketplace" className="btn-secondary mt-4">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Marketplace
          </Link>
        </div>
      </div>
    );
  }

  const farmer = product.farmer || {};
  const locationText = [farmer.district, farmer.state, farmer.country]
    .filter(Boolean)
    .join(', ');

  return (
    <div className="mx-auto max-w-5xl px-3 py-6 sm:px-6 sm:py-10">
      <div className="mb-5">
        <Link
          to="/consumer/marketplace"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 transition hover:text-farm-800"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Marketplace
        </Link>
      </div>

      <div className="surface-card overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Product Image */}
          <div className="flex min-h-64 items-center justify-center bg-cream-100 lg:col-span-5">
            {product.image_url ? (
              <img
                src={product.image_url}
                alt={product.name}
                className="h-full max-h-[440px] w-full object-cover"
              />
            ) : (
              <div className="flex flex-col items-center gap-2 p-8 text-stone-400">
                <Package className="h-14 w-14" aria-hidden="true" />
                <span className="text-xs font-medium">No product image uploaded</span>
              </div>
            )}
          </div>

          {/* Product Details */}
          <div className="flex flex-col justify-between p-5 sm:p-8 lg:col-span-7">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="badge-neutral">{product.category_name}</span>
                <span className="badge-success">Available</span>
                {product.is_organic && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-farm-700 px-3 py-1 text-xs font-semibold text-white">
                    <Leaf className="h-3.5 w-3.5" aria-hidden="true" />
                    Organic
                  </span>
                )}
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

              <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-stone-700">
                {product.description}
              </p>

              <dl className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl bg-stone-50 px-4 py-3">
                  <dt className="text-xs font-medium text-stone-500">Available stock</dt>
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
              </dl>
            </div>

            {/* Strictly Public Farmer Info Card */}
            <div className="mt-6 rounded-2xl border border-farm-200/80 bg-cream-50 p-4 sm:p-5">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-farm-900">
                <Sprout className="h-4 w-4 text-farm-700" aria-hidden="true" />
                Farmer Information
              </h2>

              <div className="mt-3 space-y-1.5 text-sm text-stone-700">
                <p className="flex items-center gap-2 font-semibold text-stone-900">
                  <User className="h-4 w-4 shrink-0 text-farm-700" aria-hidden="true" />
                  {farmer.farmer_name || product.farmer_name}
                </p>

                {farmer.farm_name && (
                  <p className="text-xs text-stone-600 sm:text-sm">
                    Farm: <span className="font-medium text-stone-800">{farmer.farm_name}</span>
                  </p>
                )}

                {farmer.farming_method_label && (
                  <p className="text-xs text-stone-600 sm:text-sm">
                    Farming method:{' '}
                    <span className="font-medium text-stone-800">
                      {farmer.farming_method_label}
                    </span>
                  </p>
                )}

                {farmer.farming_experience_years != null && (
                  <p className="text-xs text-stone-600 sm:text-sm">
                    Experience:{' '}
                    <span className="font-medium text-stone-800">
                      {farmer.farming_experience_years}{' '}
                      {farmer.farming_experience_years === 1 ? 'year' : 'years'}
                    </span>
                  </p>
                )}

                {locationText && (
                  <p className="flex items-center gap-1.5 text-xs text-stone-600 sm:text-sm">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-stone-400" aria-hidden="true" />
                    <span>{locationText}</span>
                  </p>
                )}

                {farmer.farm_description && (
                  <p className="pt-1 text-xs leading-relaxed text-stone-600">
                    {farmer.farm_description}
                  </p>
                )}
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-stone-200/80 pt-4">
              <p className="text-xs text-stone-500">
                Listed on {new Date(product.created_at).toLocaleDateString()}
              </p>
              <Link to="/consumer/marketplace" className="btn-secondary">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back to Marketplace
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
