import { APP_INFO } from '../utils/constants';

export default function Footer() {
  return (
    <footer className="border-t border-stone-200/80 bg-white">
      <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-2 px-4 py-5 text-center text-xs text-stone-500 sm:flex-row sm:px-6 sm:text-left">
        <p>{APP_INFO.title}</p>
        <p>Direct Agricultural Marketplace &middot; Final-Year B.Tech Project</p>
      </div>
    </footer>
  );
}
