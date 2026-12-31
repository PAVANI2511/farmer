import { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, Loader2, Trash2, Upload, AlertCircle } from 'lucide-react';
import { deleteProfilePhoto, uploadProfilePhoto } from '../services/profileService';
import { parseApiErrors } from '../services/authService';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

function getInitials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0][0].toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function ProfilePhotoUploader({
  name,
  currentPhotoUrl,
  onPhotoUpdated,
}) {
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const busyRef = useRef(false);
  const inputRef = useRef(null);

  // Clean up object URL when preview changes or unmounts
  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  const clearPreview = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setSelectedFile(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleFileChange = (event) => {
    const file = event.target.files?.[0];
    setError('');
    setNotice('');
    if (!file) return;

    if (!ALLOWED_TYPES.has(file.type)) {
      setError('Only JPG, JPEG, PNG, and WebP images are allowed.');
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    if (file.size > MAX_SIZE_BYTES) {
      setError('Profile picture must not exceed 5 MB.');
      if (inputRef.current) inputRef.current.value = '';
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const handleUpload = async () => {
    if (!selectedFile || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError('');
    setNotice('');

    try {
      const data = await uploadProfilePhoto(selectedFile);
      clearPreview();
      setNotice(data.message || 'Profile picture updated successfully.');
      if (onPhotoUpdated) onPhotoUpdated(data);
    } catch (err) {
      const parsed = parseApiErrors(err);
      setError(parsed.fields.profile_photo || parsed.general);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const handleRemove = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError('');
    setNotice('');

    try {
      const data = await deleteProfilePhoto();
      clearPreview();
      setNotice(data.message || 'Profile picture removed successfully.');
      if (onPhotoUpdated) onPhotoUpdated(data);
    } catch (err) {
      const parsed = parseApiErrors(err);
      setError(parsed.general);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const displayedSrc = previewUrl || currentPhotoUrl;

  return (
    <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
      {/* Avatar / Preview */}
      <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-2xl border-2 border-white bg-farm-100 shadow-md">
        {displayedSrc ? (
          <img
            src={displayedSrc}
            alt={`${name || 'User'} profile`}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-2xl font-bold text-farm-800">
            {getInitials(name)}
          </div>
        )}
        {previewUrl && (
          <span className="absolute inset-x-0 bottom-0 bg-farm-900/80 py-0.5 text-center text-[10px] font-semibold text-white">
            Preview
          </span>
        )}
      </div>

      {/* Controls */}
      <div className="flex-1 space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={inputRef}
            id="profile-photo-input"
            type="file"
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            disabled={busy}
            className="sr-only"
          />
          <label
            htmlFor="profile-photo-input"
            className="btn-secondary cursor-pointer px-3.5 py-2 text-xs sm:text-sm"
          >
            <Camera className="h-4 w-4" aria-hidden="true" />
            {currentPhotoUrl ? 'Change Photo' : 'Upload Photo'}
          </label>

          {selectedFile && (
            <>
              <button
                type="button"
                onClick={handleUpload}
                disabled={busy}
                className="btn-primary px-3.5 py-2 text-xs sm:text-sm"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Upload className="h-4 w-4" aria-hidden="true" />
                )}
                {busy ? 'Uploading...' : 'Save Photo'}
              </button>
              <button
                type="button"
                onClick={clearPreview}
                disabled={busy}
                className="btn-secondary px-3 py-2 text-xs sm:text-sm"
              >
                Cancel
              </button>
            </>
          )}

          {!selectedFile && currentPhotoUrl && (
            <button
              type="button"
              onClick={handleRemove}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-60 sm:text-sm"
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              )}
              Remove
            </button>
          )}
        </div>

        <p className="text-xs text-stone-500">
          JPG, JPEG, PNG, or WebP &middot; Maximum 5 MB
        </p>

        {error && (
          <p role="alert" className="flex items-center gap-1.5 text-xs font-medium text-red-600">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="flex items-center gap-1.5 text-xs font-medium text-farm-700">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {notice}
          </p>
        )}
      </div>
    </div>
  );
}
