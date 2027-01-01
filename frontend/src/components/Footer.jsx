import { useLanguage } from '../context/LanguageContext';

export default function Footer() {
  const { t } = useLanguage();
  return (
    <footer className="border-t border-stone-200/80 bg-white">
      <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-2 px-4 py-5 text-center text-xs text-stone-500 sm:flex-row sm:px-6 sm:text-start">
        <p>{t('brand.fullTitle')}</p>
        <p>{t('brand.footerSub')}</p>
      </div>
    </footer>
  );
}
