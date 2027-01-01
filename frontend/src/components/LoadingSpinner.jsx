import { Loader2 } from 'lucide-react';

export default function LoadingSpinner({
  label = 'Loading...',
  fullScreen = false,
  size = 'md',
}) {
  const sizeClass =
    size === 'sm' ? 'h-4 w-4' : size === 'lg' ? 'h-10 w-10' : 'h-7 w-7';

  const content = (
    <div
      role="status"
      aria-live="polite"
      className="flex flex-col items-center justify-center gap-3 px-4 text-center text-farm-800"
    >
      <Loader2 className={`${sizeClass} animate-spin text-farm-700`} aria-hidden="true" />
      {label && <p className="text-sm font-medium text-stone-600">{label}</p>}
    </div>
  );

  if (fullScreen) {
    return (
      <div className="flex min-h-[60vh] w-full items-center justify-center px-4 py-12">
        {content}
      </div>
    );
  }

  return content;
}
