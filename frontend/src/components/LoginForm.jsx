import { useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, LogIn, Mail } from 'lucide-react';
import { Link } from 'react-router-dom';
import FormInput from './FormInput';
import PasswordInput from './PasswordInput';
import { useLanguage } from '../context/LanguageContext';
import { parseApiErrors } from '../services/authService';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginForm({
  onSubmit,
  initialNotice,
  initialNoticeTone = 'warning',
}) {
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    remember_me: false,
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [generalError, setGeneralError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const { t } = useLanguage();

  const handleChange = (event) => {
    const { name, value, type, checked } = event.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => ({ ...prev, [name]: '' }));
    }
    if (generalError) setGeneralError('');
  };

  const validate = () => {
    const errors = {};
    const email = formData.email.trim();
    if (!email) {
      errors.email = t('val.emailRequired');
    } else if (!EMAIL_REGEX.test(email)) {
      errors.email = t('val.emailInvalid');
    }
    if (!formData.password) {
      errors.password = t('val.passwordRequired');
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submittingRef.current) return;
    setGeneralError('');

    if (!validate()) return;

    submittingRef.current = true;
    setSubmitting(true);
    try {
      await onSubmit({
        email: formData.email.trim().toLowerCase(),
        password: formData.password,
        remember_me: Boolean(formData.remember_me),
      });
    } catch (error) {
      const parsed = parseApiErrors(error);
      setFieldErrors(parsed.fields);
      setGeneralError(parsed.general);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const isSuccessNotice = initialNoticeTone === 'success';

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {initialNotice && !generalError && (
        <div
          role={isSuccessNotice ? 'status' : 'alert'}
          className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm ${
            isSuccessNotice
              ? 'border-farm-200 bg-farm-50 text-farm-900'
              : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}
        >
          {isSuccessNotice ? (
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-farm-700"
              aria-hidden="true"
            />
          ) : (
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
              aria-hidden="true"
            />
          )}
          <span>{initialNotice}</span>
        </div>
      )}

      {generalError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <span>{generalError}</span>
        </div>
      )}

      <FormInput
        id="login-email"
        name="email"
        type="email"
        label={t('auth.email')}
        placeholder={t('auth.emailPlaceholder')}
        autoComplete="email"
        icon={Mail}
        required
        disabled={submitting}
        value={formData.email}
        onChange={handleChange}
        error={fieldErrors.email}
      />

      <PasswordInput
        id="login-password"
        name="password"
        label={t('auth.password')}
        placeholder={t('auth.passwordPlaceholder')}
        autoComplete="current-password"
        required
        disabled={submitting}
        value={formData.password}
        onChange={handleChange}
        error={fieldErrors.password}
      />

      {/* Remember Me & Forgot Password */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <label
          htmlFor="remember-me"
          className="inline-flex cursor-pointer select-none items-center gap-2 text-sm text-stone-700"
        >
          <input
            id="remember-me"
            name="remember_me"
            type="checkbox"
            checked={Boolean(formData.remember_me)}
            onChange={handleChange}
            disabled={submitting}
            className="h-4 w-4 rounded border-stone-300 text-farm-700 focus:ring-2 focus:ring-farm-500"
          />
          <span>{t('auth.rememberMe')}</span>
        </label>

        <Link
          to="/forgot-password"
          className="text-sm font-semibold text-farm-700 transition hover:text-farm-800 hover:underline focus:outline-none focus:ring-2 focus:ring-farm-500 focus:ring-offset-1 rounded"
        >
          {t('auth.forgotPassword')}
        </Link>
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="btn-primary mt-2 w-full py-3"
      >
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            {t('auth.signingIn')}
          </>
        ) : (
          <>
            <LogIn className="h-4 w-4" aria-hidden="true" />
            {t('nav.login')}
          </>
        )}
      </button>
    </form>
  );
}
