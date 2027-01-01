import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, Globe, Search, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';

export default function LanguageSelector({ variant = 'default' }) {
  const { language, languageMeta, languages, setLanguage, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapRef = useRef(null);
  const searchRef = useRef(null);
  const searchInputId = useId();
  const listboxId = useId();

  useEffect(() => {
    if (!open) return;
    setQuery('');
    const tId = setTimeout(() => searchRef.current?.focus(), 20);
    const onOutside = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(tId);
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return languages;
    return languages.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        l.native_name.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q)
    );
  }, [languages, query]);

  const showLabelClass =
    variant === 'compact'
      ? 'max-w-[96px] truncate text-xs'
      : 'hidden max-w-[80px] truncate xl:inline';

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        aria-label={t('nav.selectLanguage')}
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-haspopup="listbox"
        className="btn-secondary flex items-center gap-1.5 whitespace-nowrap px-2 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-farm-500 sm:px-2.5 sm:py-2"
      >
        <Globe className="h-4 w-4 shrink-0 text-farm-700" aria-hidden="true" />
        <span className={showLabelClass}>{languageMeta.native_name}</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={t('nav.selectLanguage')}
          className="surface-card fixed start-3 end-3 top-16 z-40 w-auto max-w-xs p-2.5 shadow-xl sm:absolute sm:start-auto sm:end-0 sm:top-full sm:mt-2 sm:w-72"
        >
          <div className="relative mb-2">
            <Search
              className="pointer-events-none absolute start-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400"
              aria-hidden="true"
            />
            <input
              ref={searchRef}
              id={searchInputId}
              name="language_search"
              type="search"
              autoComplete="off"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('nav.searchLanguage')}
              aria-label={t('nav.searchLanguage')}
              className="w-full rounded-lg border border-stone-200 bg-stone-50 py-1.5 ps-8 pe-8 text-xs text-stone-900 focus:border-farm-500 focus:bg-white focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  searchRef.current?.focus();
                }}
                aria-label={t('common.clear')}
                className="absolute end-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-stone-400 hover:text-stone-700 focus:outline-none focus:ring-2 focus:ring-farm-500"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <ul
            id={listboxId}
            role="listbox"
            aria-label={t('nav.selectLanguage')}
            className="max-h-64 space-y-0.5 overflow-y-auto"
          >
            {filtered.length === 0 ? (
              <li className="px-3 py-4 text-center text-xs text-stone-500">
                {t('nav.noLanguageFound')}
              </li>
            ) : (
              filtered.map((lang) => {
                const selected = lang.code === language;
                return (
                  <li key={lang.code} role="option" aria-selected={selected}>
                    <button
                      type="button"
                      onClick={() => {
                        setLanguage(lang.code);
                        setOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-start text-xs transition focus:outline-none focus:ring-2 focus:ring-inset focus:ring-farm-500 ${
                        selected
                          ? 'bg-farm-50 font-semibold text-farm-900'
                          : 'text-stone-700 hover:bg-stone-50'
                      }`}
                    >
                      <span className="min-w-0 truncate">
                        <span className="font-medium">{lang.native_name}</span>{' '}
                        <span className="text-[11px] text-stone-500">({lang.name})</span>
                      </span>
                      {selected && <Check className="h-3.5 w-3.5 shrink-0 text-farm-700" aria-hidden="true" />}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
