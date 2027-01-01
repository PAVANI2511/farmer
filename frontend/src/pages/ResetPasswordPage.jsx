import { useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowLeft, KeyRound, Loader2 } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import LoadingSpinner from '../components/LoadingSpinner';
import PasswordInput from '../components/PasswordInput';
import AuthLayout from '../layouts/AuthLayout';
import { useLanguage } from '../context/LanguageContext';
import {
  confirmPasswordReset,
  parseApiErrors,
  validatePasswordResetToken,
} from '../services/authService';

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { t } = useLanguage();
  const uid = searchParams.get('uid') || '';
  const token = searchParams.get('token') || '';

  const [checkingLink, setCheckingLink] = useState(true);
  const [linkValid, setLinkValid] = useState(false);
  const [linkError, setLinkError] = useState('');

  const [formData, setFormData] = useState({
    new_password: '',
    confirm_password: '',
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [generalError, setGeneralError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    let active = true;
    if (!uid || !token) {
      setLinkValid(false);
      setLinkError('This password reset link is invalid or incomplete. Please request a new one.');
      setCheckingLink(false);
      return () => {
        active = false;
      };
    }

    validatePasswordResetToken(uid, token)
      .then(() => {
        if (active) {
          setLinkValid(true);
          setLinkError('');
        }
      })
      .catch((error) => {
        if (active) {
          const parsed = parseApiErrors(error);
          setLinkValid(false);
          setLinkError(
            parsed.general ||
              'This password reset link is invalid or has expired. Please request a new one.'
          );
        }
      })
      .finally(() => {
        if (active) setCheckingLink(false);
      });

    return () => {
      active = false;
    };
  }, [uid, token]);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => ({ ...prev, [name]: '' }));
    }
    if (generalError) setGeneralError('');
  };

  const validate = () => {
    const errors = {};
    if (!formData.new_password) {
      errors.new_password = t('val.passwordRequired');
    } else if (formData.new_password.length < 8) {
      errors.new_password = t('val.passwordMin');
    }
    if (!formData.confirm_password) {
      errors.confirm_password = t('val.confirmRequired');
    } else if (formData.new_password !== formData.confirm_password) {
      errors.confirm_password = t('val.passwordMismatch');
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
      const data = await confirmPasswordReset({
        uid,
        token,
        new_password: formData.new_password,
        confirm_password: formData.confirm_password,
      });
      navigate('/login', {
        replace: true,
        state: {
          resetSuccess:
            data?.message ||
            'Password reset successfully. Please log in with your new password.',
        },
      });
    } catch (error) {
      const parsed = parseApiErrors(error);
      setFieldErrors(parsed.fields);
      setGeneralError(parsed.general);
      if (
        error?.response?.status === 400 &&
        !Object.keys(parsed.fields).length &&
        parsed.general.toLowerCase().includes('invalid or has expired')
      ) {
        setLinkValid(false);
        setLinkError(parsed.general);
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title={t('auth.resetTitle')}
      subtitle={t('auth.resetSubtitle')}
      footer={
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 font-semibold text-farm-700 transition hover:text-farm-800 hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t('auth.backToLogin')}
        </Link>
      }
    >
      {checkingLink ? (
        <div className="py-8">
          <LoadingSpinner label={t('auth.verifyingLink')} />
        </div>
      ) : !linkValid ? (
        <div className="space-y-4">
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-800"
          >
            <AlertCircle
              className="mt-0.5 h-5 w-5 shrink-0 text-red-600"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">{t('auth.resetUnavailable')}</p>
              <p className="mt-1 leading-relaxed">{linkError}</p>
            </div>
          </div>

          <Link to="/forgot-password" className="btn-primary w-full py-3">
            {t('auth.requestNewLink')}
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

          <PasswordInput
            id="reset-new-password"
            name="new_password"
            label={t('auth.newPassword')}
            placeholder={t('auth.newPasswordPlaceholder')}
            autoComplete="new-password"
            helperText={t('auth.passwordHelp')}
            required
            disabled={submitting}
            value={formData.new_password}
            onChange={handleChange}
            error={fieldErrors.new_password}
          />

          <PasswordInput
            id="reset-confirm-password"
            name="confirm_password"
            label={t('auth.confirmPassword')}
            placeholder={t('auth.confirmPasswordPlaceholder')}
            autoComplete="new-password"
            required
            disabled={submitting}
            value={formData.confirm_password}
            onChange={handleChange}
            error={fieldErrors.confirm_password}
          />

          <button
            type="submit"
            disabled={submitting}
            className="btn-primary mt-2 w-full py-3"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                {t('auth.updatingPassword')}
              </>
            ) : (
              <>
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                {t('auth.resetBtn')}
              </>
            )}
          </button>
        </form>
      )}
    </AuthLayout>
  );
}
