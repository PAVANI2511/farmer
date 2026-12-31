import { useEffect, useRef, useState } from 'react';
import { AlertCircle, ImagePlus, Trash2, Upload } from 'lucide-react';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export default function ProductImagePicker({
  existingImageUrl,
  removeExisting,
  selectedFile,
  onSelectFile,
  onToggleRemoveExisting,
  error,
  disabled = false,
}) {
  const [previewUrl, setPreviewUrl] = useState(null);
  const [localError, setLocalError] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return undefined;
    }
    const url = URL.createObjectURL(selectedFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [selectedFile]);

  const handleFileChange = (event) => {
    const file = event.target.files?.[0];
    setLocalError('');
    if (!file) return;

    if (!ALLOWED_TYPES.has(file.type)) {
      setLocalError('Only JPG, JPEG, PNG, and WebP images are allowed.');
      if (inputRef.current) inputRef.current.value = '';
      return;
    }
    if (file.size > MAX_SIZE_BYTES) {
      setLocalError('Product image must not exceed 5 MB.');
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    onSelectFile(file);
    if (removeExisting && onToggleRemoveExisting) {
      onToggleRemoveExisting(false);
    }
  };

  const handleClearSelection = () => {
    setLocalError('');
    onSelectFile(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleRemove = () => {
    setLocalError('');
    if (selectedFile) {
      handleClearSelection();
    } else if (existingImageUrl && onToggleRemoveExisting) {
      onToggleRemoveExisting(true);
    }
  };

  const displayedSrc = previewUrl || (!removeExisting ? existingImageUrl : null);
  const displayError = localError || error;

  return (
    <div>
      <label className="form-label" htmlFor="product-image-input">
        Product image (optional)
      </label>

      <div className="flex flex-col gap-4 rounded-2xl border border-dashed border-stone-300 bg-cream-50/70 p-4 sm:flex-row sm:items-center">
        <div className="relative flex h-28 w-28 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-stone-200 bg-white">
          {displayedSrc ? (
            <img
              src={displayedSrc}
              alt="Product preview"
              className="h-full w-full object-cover"
            />
          ) : (
            <ImagePlus className="h-8 w-8 text-stone-300" aria-hidden="true" />
          )}
          {previewUrl && (
            <span className="absolute inset-x-0 bottom-0 bg-farm-900/80 py-0.5 text-center text-[10px] font-semibold text-white">
              Preview
            </span>
          )}
        </div>

        <div className="flex-1 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={inputRef}
              id="product-image-input"
              type="file"
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              disabled={disabled}
              className="sr-only"
            />
            <label
              htmlFor="product-image-input"
              className="btn-secondary cursor-pointer px-3.5 py-2 text-xs sm:text-sm"
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              {displayedSrc ? 'Change Image' : 'Choose Image'}
            </label>

            {displayedSrc && (
              <button
                type="button"
                onClick={handleRemove}
                disabled={disabled}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-60 sm:text-sm"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Remove Image
              </button>
            )}

            {removeExisting && existingImageUrl && !selectedFile && (
              <button
                type="button"
                onClick={() => onToggleRemoveExisting(false)}
                disabled={disabled}
                className="text-xs font-semibold text-farm-700 hover:underline"
              >
                Keep existing image
              </button>
            )}
          </div>

          <p className="text-xs text-stone-500">
            JPG, JPEG, PNG, or WebP &middot; Maximum 5 MB
          </p>

          {removeExisting && existingImageUrl && !selectedFile && (
            <p className="text-xs font-medium text-amber-700">
              Existing image will be removed when you save changes.
            </p>
          )}

          {displayError && (
            <p role="alert" className="flex items-center gap-1.5 text-xs font-medium text-red-600">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {displayError}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
