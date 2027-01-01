import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Handshake,
  Languages,
  Leaf,
  MapPin,
  Package,
  ShoppingBag,
  Sprout,
  Tag,
  User,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import LoadingSpinner from '../components/LoadingSpinner';
import NegotiatePriceModal from '../components/NegotiatePriceModal';
import PlaceOrderModal from '../components/PlaceOrderModal';
import { useLanguage } from '../context/LanguageContext';
import { normalizeLanguageCode } from '../i18n/languages';
import { parseApiErrors } from '../services/authService';
import { fetchMarketplaceProduct } from '../services/marketplaceService';
import { createNegotiation } from '../services/negotiationService';
import { createOrder } from '../services/orderService';
import { translateProduct } from '../services/translationService';

export default function ConsumerProductDetailsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { language, t } = useLanguage();
  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [negotiateOpen, setNegotiateOpen] = useState(false);
  const [orderOpen, setOrderOpen] = useState(false);
  const [translated, setTranslated] = useState(null);
  const [translating, setTranslating] = useState(false);
  const [transError, setTransError] = useState('');
  const [showOriginal, setShowOriginal] = useState(false);
  const reqIdRef = useRef(0);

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

  const runTranslation = useCallback(async () => {
    if (!product) return;
    const src = normalizeLanguageCode(product.source_language || 'en-IN');
    if (language === src) {
      reqIdRef.current += 1;
      setTranslated(null);
      setTransError('');
      setTranslating(false);
      return;
    }
    const myReqId = ++reqIdRef.current;
    setTranslating(true);
    setTransError('');
    try {
      const res = await translateProduct(product.id, language);
      if (myReqId !== reqIdRef.current) return;
      setTranslated(res.translated || null);
      setShowOriginal(false);
    } catch {
      if (myReqId !== reqIdRef.current) return;
      setTranslated(null);
      setTransError(t('common.translationUnavailable'));
    } finally {
      if (myReqId === reqIdRef.current) setTranslating(false);
    }
  }, [product, language, t]);

  useEffect(() => {
    if (product) runTranslation();
  }, [product, runTranslation]);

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
  const srcLang = normalizeLanguageCode(product.source_language || 'en-IN');
  const hasDifferentLang = language !== srcLang;
  const activeTranslation = hasDifferentLang && !showOriginal && translated;
  const displayName = activeTranslation ? translated.name : product.name;
  const displayDesc = activeTranslation ? translated.description : product.description;
  const displayCat = activeTranslation ? translated.category_name : product.category_name;

  return (
    <div className="mx-auto max-w-5xl px-3 py-6 sm:px-6 sm:py-10">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <Link
          to="/consumer/marketplace"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 transition hover:text-farm-800"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t('common.backToMarketplace')}
        </Link>

        {hasDifferentLang && (
          <div className="flex items-center gap-2">
            {translating && (
              <span className="text-xs font-medium text-farm-700">{t('common.translating')}</span>
            )}
            {translated && (
              <button
                type="button"
                onClick={() => setShowOriginal((prev) => !prev)}
                className="btn-secondary px-3 py-1.5 text-xs"
              >
                <Languages className="h-3.5 w-3.5 text-farm-700" aria-hidden="true" />
                {showOriginal ? t('common.showTranslated') : t('common.showOriginal')}
              </button>
            )}
          </div>
        )}
      </div>

      {transError && (
        <div
          role="alert"
          className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900"
        >
          <span className="flex items-center gap-1.5">
            <AlertCircle className="h-4 w-4 shrink-0 text-amber-700" />
            {transError}
          </span>
          <button type="button" onClick={runTranslation} className="btn-secondary px-2.5 py-1 text-xs">
            {t('common.retry')}
          </button>
        </div>
      )}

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
                <span className="badge-neutral">{displayCat}</span>
                <span className="badge-success">{t('common.available')}</span>
                {product.is_organic && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-farm-700 px-3 py-1 text-xs font-semibold text-white">
                    <Leaf className="h-3.5 w-3.5" aria-hidden="true" />
                    {t('common.organic')}
                  </span>
                )}
                {product.is_negotiable === false && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-stone-300 bg-stone-100 px-3 py-1 text-xs font-semibold text-stone-700">
                    <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                    {t('common.fixedPrice')}
                  </span>
                )}
              </div>

              <h1 className="mt-4 text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">
                {displayName}
              </h1>

              <p className="mt-3 text-3xl font-bold text-farm-800">
                ₹{product.price_per_unit}
                <span className="ml-1.5 text-base font-medium text-stone-500">
                  per {product.unit_label}
                </span>
              </p>

              <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-stone-700">
                {displayDesc}
              </p>

              <dl className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-xl bg-stone-50 px-4 py-3">
                  <dt className="text-xs font-medium text-stone-500">{t('marketplace.availableStock')}</dt>
                  <dd className="mt-0.5 text-sm font-semibold text-stone-900">
                    {product.available_quantity} {product.unit_label}
                  </dd>
                </div>
                <div className="rounded-xl bg-stone-50 px-4 py-3">
                  <dt className="text-xs font-medium text-stone-500">{t('marketplace.harvestDate')}</dt>
                  <dd className="mt-0.5 flex items-center gap-1.5 text-sm font-semibold text-stone-900">
                    <Calendar className="h-3.5 w-3.5 text-stone-400" aria-hidden="true" />
                    {product.harvest_date || t('marketplace.notSpecified')}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Strictly Public Farmer Info Card */}
            <div className="mt-6 rounded-2xl border border-farm-200/80 bg-cream-50 p-4 sm:p-5">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-farm-900">
                <Sprout className="h-4 w-4 text-farm-700" aria-hidden="true" />
                {t('marketplace.farmerInfo')}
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
              <div className="flex flex-wrap items-center gap-2.5">
                <Link to="/consumer/marketplace" className="btn-secondary">
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  {t('common.backToMarketplace')}
                </Link>
                <button
                  type="button"
                  onClick={() => setOrderOpen(true)}
                  className="btn-primary"
                >
                  <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                  {t('marketplace.buyNow')}
                </button>
                {product.is_negotiable !== false ? (
                  <button
                    type="button"
                    onClick={() => setNegotiateOpen(true)}
                    className="btn-secondary"
                  >
                    <Handshake className="h-4 w-4" aria-hidden="true" />
                    {t('marketplace.makeOffer')}
                  </button>
                ) : (
                  <span
                    data-testid="fixed-price-indicator"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 bg-stone-100 px-4 py-2.5 text-sm font-semibold text-stone-700"
                  >
                    <Tag className="h-4 w-4 text-stone-500" aria-hidden="true" />
                    {t('common.fixedPrice')}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      <PlaceOrderModal
        isOpen={orderOpen}
        mode="LISTED_PRICE"
        product={product}
        onSubmit={async (payload) => {
          const data = await createOrder(payload);
          setOrderOpen(false);
          navigate(`/consumer/orders/${data.order.id}`, {
            state: { notice: data.message || 'Order placed successfully!' },
          });
        }}
        onCancel={() => setOrderOpen(false)}
      />

      {product.is_negotiable !== false && (
        <NegotiatePriceModal
          isOpen={negotiateOpen}
          product={product}
          onSubmit={async (payload) => {
            const data = await createNegotiation(payload);
            setNegotiateOpen(false);
            navigate(`/consumer/negotiations/${data.negotiation.id}`, {
              state: { notice: data.message || 'Negotiation offer submitted successfully.' },
            });
          }}
          onCancel={() => setNegotiateOpen(false)}
        />
      )}
    </div>
  );
}
