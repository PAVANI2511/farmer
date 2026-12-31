import { useRef, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  Mail,
  Phone,
  ShoppingBasket,
  Tractor,
  User,
  UserPlus,
} from 'lucide-react';
import FormInput from './FormInput';
import PasswordInput from './PasswordInput';
import { parseApiErrors } from '../services/authService';
import { ROLES } from '../utils/constants';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;

const ROLE_OPTIONS = [
  {
    value: ROLES.FARMER,
    title: 'Farmer',
    description: 'Sell fresh produce directly to consumers',
    Icon: Tractor,
  },
  {
    value: ROLES.CONSUMER,
    title: 'Consumer',
    description: 'Buy farm-fresh goods with no middlemen',
    Icon: ShoppingBasket,
  },
];

export default function RegistrationForm({ onSubmit }) {
  const [formData, setFormData] = useState({
    role: ROLES.FARMER,
    full_name: '',
    email: '',
    mobile_number: '',
    password: '',
    confirm_password: '',
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [generalError, setGeneralError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const handleChange = (event) => {
    const { name, value } = event.target;
    const nextValue =
      name === 'mobile_number' ? value.replace(/\D/g, '').slice(0, 10) : value;

    setFormData((prev) => ({ ...prev, [name]: nextValue }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => ({ ...prev, [name]: '' }));
    }
    if (generalError) setGeneralError('');
  };

  const handleRoleSelect = (role) => {
    setFormData((prev) => ({ ...prev, role }));
    if (fieldErrors.role) {
      setFieldErrors((prev) => ({ ...prev, role: '' }));
    }
    if (generalError) setGeneralError('');
  };

  const validate = () => {
    const errors = {};
    const name = formData.full_name.trim();
    const email = formData.email.trim();
    const mobile = formData.mobile_number.trim();

    if (!name) {
      errors.full_name = 'Full name is required.';
    } else if (name.length < 2) {
      errors.full_name = 'Full name must be at least 2 characters long.';
    }

    if (!email) {
      errors.email = 'Email address is required.';
    } else if (!EMAIL_REGEX.test(email)) {
      errors.email = 'Enter a valid email address.';
    }

    if (!mobile) {
      errors.mobile_number = 'Mobile number is required.';
    } else if (!INDIAN_MOBILE_REGEX.test(mobile)) {
      errors.mobile_number =
        'Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.';
    }

    if (![ROLES.FARMER, ROLES.CONSUMER].includes(formData.role)) {
      errors.role = 'Please select Farmer or Consumer.';
    }

    if (!formData.password) {
      errors.password = 'Password is required.';
    } else if (formData.password.length < 8) {
      errors.password = 'Password must be at least 8 characters long.';
    }

    if (!formData.confirm_password) {
      errors.confirm_password = 'Please confirm your password.';
    } else if (formData.password !== formData.confirm_password) {
      errors.confirm_password = 'Password and confirm password do not match.';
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
        full_name: formData.full_name.trim(),
        email: formData.email.trim().toLowerCase(),
        mobile_number: formData.mobile_number.trim(),
        role: formData.role,
        password: formData.password,
        confirm_password: formData.confirm_password,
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
      {generalError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <span>{generalError}</span>
        </div>
      )}

      {/* Role Selection Cards */}
      <fieldset disabled={submitting}>
        <legend className="form-label">
          I am joining as a
          <span className="ml-0.5 text-red-600" aria-hidden="true">
            *
          </span>
        </legend>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {ROLE_OPTIONS.map(({ value, title, description, Icon }) => {
            const selected = formData.role === value;
            return (
              <button
                key={value}
                type="button"
                onClick={() => handleRoleSelect(value)}
                aria-pressed={selected}
                className={`flex flex-col items-start rounded-xl border-2 p-3.5 text-left transition focus:outline-none focus:ring-2 focus:ring-farm-500 focus:ring-offset-1 ${
                  selected
                    ? 'border-farm-600 bg-farm-50 text-farm-950 shadow-xs'
                    : 'border-stone-200 bg-white text-stone-700 hover:border-farm-300 hover:bg-cream-50'
                }`}
              >
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-lg ${
                    selected
                      ? 'bg-farm-700 text-white'
                      : 'bg-stone-100 text-stone-600'
                  }`}
                >
                  <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <span className="mt-2.5 text-sm font-semibold">{title}</span>
                <span className="mt-0.5 text-xs leading-snug text-stone-500">
                  {description}
                </span>
              </button>
            );
          })}
        </div>

        {fieldErrors.role && (
          <p role="alert" className="mt-1.5 text-xs font-medium text-red-600">
            {fieldErrors.role}
          </p>
        )}
      </fieldset>

      <FormInput
        id="register-full-name"
        name="full_name"
        type="text"
        label="Full name"
        placeholder="e.g. Ramesh Kumar"
        autoComplete="name"
        icon={User}
        required
        disabled={submitting}
        value={formData.full_name}
        onChange={handleChange}
        error={fieldErrors.full_name}
      />

      <FormInput
        id="register-email"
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

      <FormInput
        id="register-mobile"
        name="mobile_number"
        type="tel"
        inputMode="numeric"
        maxLength={10}
        label="Mobile number"
        placeholder="10-digit Indian mobile number"
        autoComplete="tel"
        icon={Phone}
        helperText="Example: 9876543210 (digits only, starts with 6–9)"
        required
        disabled={submitting}
        value={formData.mobile_number}
        onChange={handleChange}
        error={fieldErrors.mobile_number}
      />

      <PasswordInput
        id="register-password"
        name="password"
        label="Password"
        placeholder="Create a strong password"
        autoComplete="new-password"
        helperText="At least 8 characters; avoid common words or all numbers."
        required
        disabled={submitting}
        value={formData.password}
        onChange={handleChange}
        error={fieldErrors.password}
      />

      <PasswordInput
        id="register-confirm-password"
        name="confirm_password"
        label="Confirm password"
        placeholder="Re-enter your password"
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
            Creating account...
          </>
        ) : (
          <>
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            Create Account
          </>
        )}
      </button>
    </form>
  );
}
