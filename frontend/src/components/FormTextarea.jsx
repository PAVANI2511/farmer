export default function FormTextarea({
  id,
  name,
  label,
  value,
  onChange,
  placeholder,
  rows = 3,
  maxLength = 1000,
  error,
  helperText,
  required = false,
  disabled = false,
}) {
  const errorId = `${id}-error`;
  const helperId = `${id}-helper`;

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label htmlFor={id} className="block text-sm font-medium text-stone-800">
          {label}
          {required && (
            <span className="ml-0.5 text-red-600" aria-hidden="true">
              *
            </span>
          )}
        </label>
        {maxLength && (
          <span className="text-xs text-stone-400">
            {(value || '').length}/{maxLength}
          </span>
        )}
      </div>

      <textarea
        id={id}
        name={name}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        rows={rows}
        maxLength={maxLength}
        required={required}
        disabled={disabled}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : helperText ? helperId : undefined}
        className={`form-input resize-y ${error ? 'form-input-error' : ''}`}
      />

      {error ? (
        <p id={errorId} role="alert" className="mt-1.5 text-xs font-medium text-red-600">
          {error}
        </p>
      ) : helperText ? (
        <p id={helperId} className="mt-1.5 text-xs text-stone-500">
          {helperText}
        </p>
      ) : null}
    </div>
  );
}
