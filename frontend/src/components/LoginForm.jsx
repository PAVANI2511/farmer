import { useRef, useState } from 'react';
import { AlertCircle, Loader2, LogIn, Mail } from 'lucide-react';
import FormInput from './FormInput';
import PasswordInput from './PasswordInput';
import { parseApiErrors } from '../services/authService';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginForm({ onSubmit, initialNotice }) {
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [fieldErrors, setFieldErrors] = useState({});
  const [generalError, setGeneralError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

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
    const email = formData.email.trim();
    if (!email) {
      errors.email = 'Email address is required.';
    } else if (!EMAIL_REGEX.test(email)) {
      errors.email = 'Enter a valid email address.';
    }
    if (!formData.password) {
      errors.password = 'Password is required.';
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

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {initialNotice && !generalError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-sm text-amber-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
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
        label="Email address"
        placeholder="you@example.com"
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
        label="Password"
        placeholder="Enter your password"
        autoComplete="current-password"
        required
        disabled={submitting}
        value={formData.password}
        onChange={handleChange}
        error={fieldErrors.password}
      />

      <button
        type="submit"
        disabled={submitting}
        className="btn-primary mt-2 w-full py-3"
      >
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Signing in...
          </>
        ) : (
          <>
            <LogIn className="h-4 w-4" aria-hidden="true" />
            Log In
          </>
        )}
      </button>
    </form>
  );
}
