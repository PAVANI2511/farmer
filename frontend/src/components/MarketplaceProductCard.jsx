import { useEffect, useState } from 'react';
import { ArrowRight, Leaf, MapPin, Package, User } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import { normalizeLanguageCode } from '../i18n/languages';
import { translateProduct } from '../services/translationService';

export default function MarketplaceProductCard({ product }) {
  const { language, t } = useLanguage();
  const [translated, setTranslated] = useState(null);

  const srcLang = normalizeLanguageCode(product.source_language || 'en-IN');
  const needsTranslation = language !== srcLang;

  useEffect(() => {
    let active = true;
    if (!needsTranslation) {
      setTranslated(null);
      return undefined;
    }
    translateProduct(product.id, language)
      .then((res) => {
        if (active && res?.translated) setTranslated(res.translated);
      })
      .catch(() => {
        if (active) setTranslated(null);
      });
    return () => {
      active = false;
    };
  }, [product.id, language, needsTranslation]);

  const displayName = (needsTranslation && translated?.name) || product.name;
  const displayCategory = (needsTranslation && translated?.category_name) || product.category_name;

  return (
    <article className="surface-card group flex flex-col overflow-hidden transition hover:border-farm-300 hover:shadow-md">
      <div className="relative flex h-48 items-center justify-center overflow-hidden bg-cream-100">
        {product.image_url ? (
          <img
            src={product.image_url}
            alt={displayName}
            loading="lazy"
            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="flex flex-col items-center gap-1.5 text-stone-400">
            <Package className="h-10 w-10" aria-hidden="true" />
            <span className="text-[11px] font-medium">No image available</span>
          </div>
        )}

        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          <span className="badge-success">{t('common.available')}</span>
          {product.is_organic && (
            <span className="inline-flex items-center gap-1 rounded-full bg-farm-700 px-2.5 py-1 text-xs font-semibold text-white">
              <Leaf className="h-3 w-3" aria-hidden="true" />
              {t('common.organic')}
            </span>
          )}
          {product.is_negotiable === false && (
            <span className="badge-neutral">{t('common.fixedPrice')}</span>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-farm-700">
          {displayCategory}
        </p>

        <h2 className="mt-1 line-clamp-2 text-base font-bold text-stone-900">
          {displayName}
        </h2>

        <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2 border-t border-stone-100 pt-3">
          <p className="text-xl font-bold text-farm-800">
            ₹{product.price_per_unit}
            <span className="ml-1 text-xs font-medium text-stone-500">
              / {product.unit_label}
            </span>
          </p>
          <p className="text-xs font-medium text-stone-600">
            {product.available_quantity} {product.unit_label}
          </p>
        </div>

        <div className="mt-3 space-y-1 text-xs text-stone-600">
          <p className="flex items-center gap-1.5 truncate">
            <User className="h-3.5 w-3.5 shrink-0 text-stone-400" aria-hidden="true" />
            <span className="truncate font-medium text-stone-700">
              {product.farmer_name}
            </span>
          </p>
          {product.farmer_location && (
            <p className="flex items-center gap-1.5 truncate">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-stone-400" aria-hidden="true" />
              <span className="truncate">{product.farmer_location}</span>
            </p>
          )}
        </div>

        <div className="mt-4 pt-1">
          <Link
            to={`/consumer/marketplace/${product.id}`}
            className="btn-primary w-full justify-center py-2.5 text-sm"
          >
            {t('common.viewDetails')}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}
