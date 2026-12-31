export default function FormInput({
  id,
  name,
  type = 'text',
  label,
  value,
  onChange,
  placeholder,
  error,
  helperText,
  autoComplete,
  required = false,
  disabled = false,
  icon: Icon,
  inputMode,
  maxLength,
}) {
  const errorId = `${id}-error`;
  const helperId = `${id}-helper`;

  return (
    <div>
      <label htmlFor={id} className="form-label">
        {label}
        {required && (
          <span className="ml-0.5 text-red-600" aria-hidden="true">
            *
          </span>
        )}
      </label>

      <div className="relative">
        {Icon && (
          <span className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-stone-400">
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
        )}

        <input
          id={id}
          name={name}
          type={type}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          autoComplete={autoComplete}
          required={required}
          disabled={disabled}
          inputMode={inputMode}
          maxLength={maxLength}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : helperText ? helperId : undefined}
          className={`form-input ${Icon ? 'pl-10' : ''} ${
            error ? 'form-input-error' : ''
          }`}
        />
      </div>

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
