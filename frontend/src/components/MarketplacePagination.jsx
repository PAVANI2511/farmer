import { ChevronLeft, ChevronRight } from 'lucide-react';

export default function MarketplacePagination({
  page,
  totalPages,
  count,
  pageSize,
  hasPrevious,
  hasNext,
  onPageChange,
}) {
  if (!totalPages || totalPages <= 1) {
    return null;
  }

  const startItem = (page - 1) * pageSize + 1;
  const endItem = Math.min(page * pageSize, count);

  const pageNumbers = [];
  const start = Math.max(1, page - 2);
  const end = Math.min(totalPages, page + 2);
  for (let i = start; i <= end; i += 1) {
    pageNumbers.push(i);
  }

  return (
    <nav
      aria-label="Marketplace pagination"
      className="mt-8 flex flex-col items-center justify-between gap-4 border-t border-stone-200/80 pt-6 sm:flex-row"
    >
      <p className="text-xs font-medium text-stone-600 sm:text-sm">
        Showing <span className="font-semibold text-stone-900">{startItem}</span>–
        <span className="font-semibold text-stone-900">{endItem}</span> of{' '}
        <span className="font-semibold text-stone-900">{count}</span> products
      </p>

      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={!hasPrevious}
          className="btn-secondary min-h-[40px] px-3 py-2 text-xs disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          Previous
        </button>

        {start > 1 && (
          <>
            <button
              type="button"
              onClick={() => onPageChange(1)}
              className="btn-secondary min-h-[40px] min-w-[40px] px-2.5 py-2 text-xs sm:text-sm"
            >
              1
            </button>
            {start > 2 && <span className="px-1 text-stone-400">…</span>}
          </>
        )}

        {pageNumbers.map((num) => (
          <button
            key={num}
            type="button"
            onClick={() => onPageChange(num)}
            aria-current={num === page ? 'page' : undefined}
            className={`min-h-[40px] min-w-[40px] rounded-xl border px-3 py-2 text-xs font-semibold transition sm:text-sm ${
              num === page
                ? 'border-farm-700 bg-farm-700 text-white shadow-sm'
                : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-50'
            }`}
          >
            {num}
          </button>
        ))}

        {end < totalPages && (
          <>
            {end < totalPages - 1 && <span className="px-1 text-stone-400">…</span>}
            <button
              type="button"
              onClick={() => onPageChange(totalPages)}
              className="btn-secondary min-h-[40px] min-w-[40px] px-2.5 py-2 text-xs sm:text-sm"
            >
              {totalPages}
            </button>
          </>
        )}

        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={!hasNext}
          className="btn-secondary min-h-[40px] px-3 py-2 text-xs disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
        >
          Next
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}
