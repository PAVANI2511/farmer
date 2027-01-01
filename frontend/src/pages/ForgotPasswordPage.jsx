import { useRef, useState } from 'react';
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2, Mail, Send } from 'lucide-react';
import { Link } from 'react-router-dom';
import FormInput from '../components/FormInput';
import AuthLayout from '../layouts/AuthLayout';
import { useLanguage } from '../context/LanguageContext';
import { parseApiErrors, requestPasswordReset } from '../services/authService';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState('');
  const [generalError, setGeneralError] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const { t } = useLanguage();

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submittingRef.current) return;
    setEmailError('');
    setGeneralError('');

    const cleaned = email.trim().toLowerCase();
    if (!cleaned) {
      setEmailError(t('val.emailRequired'));
      return;
    }
    if (!EMAIL_REGEX.test(cleaned)) {
      setEmailError(t('val.emailInvalid'));
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const data = await requestPasswordReset(cleaned);
      setConfirmation(
        data?.message ||
          'If an account exists with that email address, we have sent a password reset link.'
      );
    } catch (error) {
      const parsed = parseApiErrors(error);
      setEmailError(parsed.fields.email || '');
      setGeneralError(parsed.general);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title={t('auth.forgotTitle')}
      subtitle={t('auth.forgotSubtitle')}
      footer={
        confirmation ? null : (
          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 font-semibold text-farm-700 transition hover:text-farm-800 hover:underline"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {t('auth.backToLogin')}
          </Link>
        )
      }
    >
      {confirmation ? (
        <div className="space-y-4">
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-xl border border-farm-200 bg-farm-50 px-4 py-3.5 text-sm text-farm-900"
          >
            <CheckCircle2
              className="mt-0.5 h-5 w-5 shrink-0 text-farm-700"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">{t('auth.checkEmail')}</p>
              <p className="mt-1 leading-relaxed text-farm-800">{confirmation}</p>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-stone-500">
            {t('auth.checkEmailSpam')}
          </p>

          <Link to="/login" className="btn-primary w-full py-3">
            {t('auth.returnToLogin')}
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {generalError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
                aria-hidden="true"
              />
              <span>{generalError}</span>
            </div>
          )}

          <FormInput
            id="forgot-email"
            name="email"
            type="email"
            label={t('auth.email')}
            placeholder={t('auth.emailPlaceholder')}
            autoComplete="email"
            icon={Mail}
            required
            disabled={submitting}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (emailError) setEmailError('');
              if (generalError) setGeneralError('');
            }}
            error={emailError}
          />

          <button
            type="submit"
            disabled={submitting}
            className="btn-primary mt-2 w-full py-3"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                {t('auth.sendingResetLink')}
              </>
            ) : (
              <>
                <Send className="h-4 w-4" aria-hidden="true" />
                {t('auth.sendResetLink')}
              </>
            )}
          </button>
        </form>
      )}
    </AuthLayout>
  );
}
