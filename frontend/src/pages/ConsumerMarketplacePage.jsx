import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FilterX,
  Leaf,
  PackageSearch,
  Search,
  SlidersHorizontal,
  Store,
  X,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import LoadingSpinner from '../components/LoadingSpinner';
import MarketplacePagination from '../components/MarketplacePagination';
import MarketplaceProductCard from '../components/MarketplaceProductCard';
import { parseApiErrors } from '../services/authService';
import { fetchMarketplaceProducts } from '../services/marketplaceService';
import { fetchCategories } from '../services/productService';

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest Listed' },
  { value: 'oldest', label: 'Oldest Listed' },
  { value: 'price_asc', label: 'Price: Low to High' },
  { value: 'price_desc', label: 'Price: High to Low' },
  { value: 'name_asc', label: 'Product Name: A–Z' },
  { value: 'name_desc', label: 'Product Name: Z–A' },
];

const DEFAULT_PAGE_SIZE = 9;

export default function ConsumerMarketplacePage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const appliedQ = searchParams.get('q') || '';
  const appliedCategory = searchParams.get('category') || '';
  const appliedMinPrice = searchParams.get('min_price') || '';
  const appliedMaxPrice = searchParams.get('max_price') || '';
  const appliedOrganic = searchParams.get('organic') || '';
  const appliedSort = searchParams.get('sort') || 'newest';
  const appliedPage = Number(searchParams.get('page') || '1') || 1;

  // Draft input states so typing never fires unnecessary API requests
  const [searchInput, setSearchInput] = useState(appliedQ);
  const [draftCategory, setDraftCategory] = useState(appliedCategory);
  const [draftMinPrice, setDraftMinPrice] = useState(appliedMinPrice);
  const [draftMaxPrice, setDraftMaxPrice] = useState(appliedMaxPrice);
  const [draftOrganic, setDraftOrganic] = useState(appliedOrganic);
  const [filterError, setFilterError] = useState('');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const [categories, setCategories] = useState([]);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState('');

  // Keep draft inputs in sync on browser back/forward or URL reload
  useEffect(() => {
    setSearchInput(appliedQ);
    setDraftCategory(appliedCategory);
    setDraftMinPrice(appliedMinPrice);
    setDraftMaxPrice(appliedMaxPrice);
    setDraftOrganic(appliedOrganic);
  }, [appliedQ, appliedCategory, appliedMinPrice, appliedMaxPrice, appliedOrganic]);

  useEffect(() => {
    let active = true;
    fetchCategories()
      .then((res) => {
        if (active) setCategories(res.categories || []);
      })
      .catch(() => {
        // Categories retry happens on manual refresh if transient
      });
    return () => {
      active = false;
    };
  }, []);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setApiError('');
    try {
      const res = await fetchMarketplaceProducts({
        q: appliedQ,
        category: appliedCategory,
        min_price: appliedMinPrice,
        max_price: appliedMaxPrice,
        organic: appliedOrganic,
        sort: appliedSort,
        page: appliedPage,
        page_size: DEFAULT_PAGE_SIZE,
      });
      setData(res);
    } catch (err) {
      setApiError(parseApiErrors(err).general);
    } finally {
      setLoading(false);
    }
  }, [
    appliedQ,
    appliedCategory,
    appliedMinPrice,
    appliedMaxPrice,
    appliedOrganic,
    appliedSort,
    appliedPage,
  ]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const updateParams = (updates) => {
    const next = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(updates)) {
      if (value === undefined || value === null || String(value).trim() === '') {
        next.delete(key);
      } else {
        next.set(key, String(value).trim());
      }
    }
    setSearchParams(next);
  };

  const handleSearchSubmit = (event) => {
    event.preventDefault();
    const trimmed = searchInput.trim();
    if (trimmed.length > 100) {
      setFilterError('Search query cannot exceed 100 characters.');
      return;
    }
    setFilterError('');
    updateParams({ q: trimmed, page: '1' });
  };

  const handleClearSearch = () => {
    setSearchInput('');
    setFilterError('');
    updateParams({ q: '', page: '1' });
  };

  const handleApplyFilters = (event) => {
    if (event) event.preventDefault();
    const minRaw = draftMinPrice.trim();
    const maxRaw = draftMaxPrice.trim();
    const minVal = minRaw === '' ? null : Number(minRaw);
    const maxVal = maxRaw === '' ? null : Number(maxRaw);

    if (minVal !== null && (Number.isNaN(minVal) || minVal < 0)) {
      setFilterError('Minimum price must be zero or a positive number.');
      return;
    }
    if (maxVal !== null && (Number.isNaN(maxVal) || maxVal < 0)) {
      setFilterError('Maximum price must be zero or a positive number.');
      return;
    }
    if (minVal !== null && maxVal !== null && minVal > maxVal) {
      setFilterError('Maximum price must be greater than or equal to minimum price.');
      return;
    }

    setFilterError('');
    updateParams({
      category: draftCategory,
      min_price: minRaw,
      max_price: maxRaw,
      organic: draftOrganic,
      page: '1',
    });
    setMobileFiltersOpen(false);
  };

  const handleQuickCategory = (catId) => {
    setFilterError('');
    setDraftCategory(catId);
    updateParams({ category: catId, page: '1' });
  };

  const handleClearAllFilters = () => {
    setSearchInput('');
    setDraftCategory('');
    setDraftMinPrice('');
    setDraftMaxPrice('');
    setDraftOrganic('');
    setFilterError('');
    setSearchParams({});
  };

  const handleSortChange = (event) => {
    updateParams({ sort: event.target.value, page: '1' });
  };

  const handlePageChange = (newPage) => {
    updateParams({ page: String(newPage) });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const hasActiveFilters = Boolean(
    appliedQ || appliedCategory || appliedMinPrice || appliedMaxPrice || appliedOrganic
  );
  const products = data?.results || [];
  const totalCount = data?.count || 0;

  return (
    <div className="mx-auto max-w-6xl px-3 py-6 sm:px-6 sm:py-10">
      {/* Header Banner */}
      <section className="rounded-3xl bg-gradient-to-br from-farm-900 via-farm-800 to-farm-700 p-5 text-white shadow-lg sm:p-8">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-farm-50">
          <Store className="h-3.5 w-3.5" aria-hidden="true" />
          Direct Farm-to-Consumer Marketplace
        </span>
        <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
          Fresh Farm Produce
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-farm-100">
          Browse verified in-stock fruits, vegetables, grains, spices, and dairy
          listed directly by local farmers.
        </p>

        {/* Search Bar */}
        <form
          onSubmit={handleSearchSubmit}
          role="search"
          aria-label="Search marketplace products"
          className="mt-5 flex flex-col gap-2.5 sm:flex-row"
        >
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-stone-400"
              aria-hidden="true"
            />
            <input
              id="marketplace-search-input"
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by product name, category, description, or farmer..."
              aria-label="Search products"
              className="w-full rounded-xl border border-white/20 bg-white py-2.5 pl-10 pr-10 text-sm text-stone-900 placeholder:text-stone-400 shadow-sm focus:border-farm-300 focus:outline-none focus:ring-2 focus:ring-farm-300/60"
            />
            {searchInput && (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-stone-400 transition hover:bg-stone-100 hover:text-stone-700"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
          <button
            type="submit"
            className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-farm-900 shadow-sm transition hover:bg-farm-50"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            Search
          </button>
        </form>
      </section>

      {/* Category Quick Browse Strip */}
      {categories.length > 0 && (
        <div
          aria-label="Browse by category"
          className="mt-5 flex gap-2 overflow-x-auto pb-2"
        >
          <button
            type="button"
            onClick={() => handleQuickCategory('')}
            className={`shrink-0 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
              appliedCategory === ''
                ? 'border-farm-700 bg-farm-700 text-white shadow-sm'
                : 'border-stone-200 bg-white text-stone-700 hover:border-farm-300 hover:text-farm-800'
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => {
            const selected = appliedCategory === String(cat.id);
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleQuickCategory(String(cat.id))}
                className={`shrink-0 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
                  selected
                    ? 'border-farm-700 bg-farm-700 text-white shadow-sm'
                    : 'border-stone-200 bg-white text-stone-700 hover:border-farm-300 hover:text-farm-800'
                }`}
              >
                {cat.name}
              </button>
            );
          })}
        </div>
      )}

      {/* Filter & Sort Controls Card */}
      <section className="surface-card mt-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileFiltersOpen((prev) => !prev)}
              aria-expanded={mobileFiltersOpen}
              className="btn-secondary px-3 py-2 text-xs lg:hidden"
            >
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              {mobileFiltersOpen ? 'Hide Filters' : 'Filters'}
            </button>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-farm-50 px-3 py-1 text-xs font-semibold text-farm-800 ring-1 ring-farm-200/80">
              <CheckCircle2 className="h-3.5 w-3.5 text-farm-700" aria-hidden="true" />
              In-Stock Only
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearAllFilters}
                className="inline-flex items-center gap-1 text-xs font-semibold text-red-700 hover:underline"
              >
                <FilterX className="h-3.5 w-3.5" aria-hidden="true" />
                Clear All Filters
              </button>
            )}
          </div>

          <div className="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-end">
            <label htmlFor="marketplace-sort" className="shrink-0 text-xs font-medium text-stone-600">
              Sort by:
            </label>
            <select
              id="marketplace-sort"
              value={appliedSort}
              onChange={handleSortChange}
              className="form-input min-w-0 flex-1 py-2 text-xs sm:w-48 sm:flex-none sm:text-sm"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <form
          onSubmit={handleApplyFilters}
          className={`mt-4 border-t border-stone-100 pt-4 ${
            mobileFiltersOpen ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12">
            <div className="lg:col-span-3">
              <label htmlFor="filter-category" className="form-label text-xs">
                Category
              </label>
              <select
                id="filter-category"
                value={draftCategory}
                onChange={(e) => setDraftCategory(e.target.value)}
                className="form-input py-2 text-sm"
              >
                <option value="">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={String(cat.id)}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="lg:col-span-2">
              <label htmlFor="filter-min-price" className="form-label text-xs">
                Min Price (₹)
              </label>
              <input
                id="filter-min-price"
                type="number"
                inputMode="decimal"
                placeholder="0"
                value={draftMinPrice}
                onChange={(e) => {
                  setDraftMinPrice(e.target.value);
                  if (filterError) setFilterError('');
                }}
                className="form-input py-2 text-sm"
              />
            </div>

            <div className="lg:col-span-2">
              <label htmlFor="filter-max-price" className="form-label text-xs">
                Max Price (₹)
              </label>
              <input
                id="filter-max-price"
                type="number"
                inputMode="decimal"
                placeholder="Any"
                value={draftMaxPrice}
                onChange={(e) => {
                  setDraftMaxPrice(e.target.value);
                  if (filterError) setFilterError('');
                }}
                className="form-input py-2 text-sm"
              />
            </div>

            <div className="lg:col-span-2">
              <label htmlFor="filter-organic" className="form-label text-xs">
                Farming Type
              </label>
              <select
                id="filter-organic"
                value={draftOrganic}
                onChange={(e) => setDraftOrganic(e.target.value)}
                className="form-input py-2 text-sm"
              >
                <option value="">All Products</option>
                <option value="true">Organic Only</option>
                <option value="false">Conventional</option>
              </select>
            </div>

            <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-3">
              <button type="submit" className="btn-primary flex-1 py-2 text-sm">
                <Leaf className="h-4 w-4" aria-hidden="true" />
                Apply Filters
              </button>
              <button
                type="button"
                onClick={handleClearAllFilters}
                className="btn-secondary px-3 py-2 text-sm"
              >
                Clear
              </button>
            </div>
          </div>

          {filterError && (
            <p
              role="alert"
              className="mt-3 flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              {filterError}
            </p>
          )}
        </form>
      </section>

      {/* Results Header */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-stone-600">
          {loading ? (
            'Loading fresh products...'
          ) : (
            <>
              <span className="font-bold text-stone-900">{totalCount}</span>{' '}
              {totalCount === 1 ? 'product' : 'products'} found
              {appliedQ && (
                <span>
                  {' '}
                  for <span className="font-semibold text-farm-800">&ldquo;{appliedQ}&rdquo;</span>
                </span>
              )}
            </>
          )}
        </p>
      </div>

      {/* API Error */}
      {apiError && (
        <div
          role="alert"
          className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            {apiError}
          </span>
          <button
            type="button"
            onClick={loadProducts}
            className="btn-secondary px-3 py-1.5 text-xs"
          >
            Retry
          </button>
        </div>
      )}

      {/* Results Grid */}
      {loading ? (
        <div className="py-12">
          <LoadingSpinner label="Loading marketplace products..." />
        </div>
      ) : !apiError && products.length === 0 ? (
        <div className="surface-card mt-5 p-10 text-center">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-farm-100 text-farm-700">
            <PackageSearch className="h-7 w-7" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-lg font-semibold text-stone-900">
            No matching products found
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-stone-500">
            {hasActiveFilters
              ? 'Try adjusting your search keywords, category, price range, or organic filter to see more fresh produce.'
              : 'No active in-stock agricultural products are currently available. Please check back soon.'}
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearAllFilters}
              className="btn-primary mt-5"
            >
              <FilterX className="h-4 w-4" aria-hidden="true" />
              Clear All Filters
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((product) => (
              <MarketplaceProductCard key={product.id} product={product} />
            ))}
          </div>

          <MarketplacePagination
            page={data?.page || 1}
            totalPages={data?.total_pages || 0}
            count={totalCount}
            pageSize={data?.page_size || DEFAULT_PAGE_SIZE}
            hasPrevious={Boolean(data?.has_previous)}
            hasNext={Boolean(data?.has_next)}
            onPageChange={handlePageChange}
          />
        </>
      )}
    </div>
  );
}
