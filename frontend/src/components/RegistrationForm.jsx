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
import { useLanguage } from '../context/LanguageContext';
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
  const { t } = useLanguage();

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
      errors.full_name = t('val.nameRequired');
    } else if (name.length < 2) {
      errors.full_name = t('val.nameMin');
    }

    if (!email) {
      errors.email = t('val.emailRequired');
    } else if (!EMAIL_REGEX.test(email)) {
      errors.email = t('val.emailInvalid');
    }

    if (!mobile) {
      errors.mobile_number = t('val.mobileRequired');
    } else if (!INDIAN_MOBILE_REGEX.test(mobile)) {
      errors.mobile_number = t('val.mobileInvalid');
    }

    if (![ROLES.FARMER, ROLES.CONSUMER].includes(formData.role)) {
      errors.role = t('val.roleRequired');
    }

    if (!formData.password) {
      errors.password = t('val.passwordRequired');
    } else if (formData.password.length < 8) {
      errors.password = t('val.passwordMin');
    }

    if (!formData.confirm_password) {
      errors.confirm_password = t('val.confirmRequired');
    } else if (formData.password !== formData.confirm_password) {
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
          {t('auth.joiningAs')}
          <span className="ms-0.5 text-red-600" aria-hidden="true">
            *
          </span>
        </legend>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {ROLE_OPTIONS.map(({ value, Icon }) => {
            const selected = formData.role === value;
            const roleTitle = value === ROLES.FARMER ? t('auth.roleFarmer') : t('auth.roleConsumer');
            const roleDesc = value === ROLES.FARMER ? t('auth.roleFarmerDesc') : t('auth.roleConsumerDesc');
            return (
              <button
                key={value}
                type="button"
                onClick={() => handleRoleSelect(value)}
                aria-pressed={selected}
                className={`flex flex-col items-start rounded-xl border-2 p-3.5 text-start transition focus:outline-none focus:ring-2 focus:ring-farm-500 focus:ring-offset-1 ${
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
                <span className="mt-2.5 text-sm font-semibold">{roleTitle}</span>
                <span className="mt-0.5 text-xs leading-snug text-stone-500">
                  {roleDesc}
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
        label={t('auth.fullName')}
        placeholder={t('auth.fullNamePlaceholder')}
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

      <FormInput
        id="register-mobile"
        name="mobile_number"
        type="tel"
        inputMode="numeric"
        maxLength={10}
        label={t('auth.mobile')}
        placeholder={t('auth.mobilePlaceholder')}
        autoComplete="tel"
        icon={Phone}
        helperText={t('auth.mobileHelp')}
        required
        disabled={submitting}
        value={formData.mobile_number}
        onChange={handleChange}
        error={fieldErrors.mobile_number}
      />

      <PasswordInput
        id="register-password"
        name="password"
        label={t('auth.password')}
        placeholder={t('auth.createPasswordPlaceholder')}
        autoComplete="new-password"
        helperText={t('auth.passwordHelp')}
        required
        disabled={submitting}
        value={formData.password}
        onChange={handleChange}
        error={fieldErrors.password}
      />

      <PasswordInput
        id="register-confirm-password"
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
            {t('auth.creatingAccount')}
          </>
        ) : (
          <>
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            {t('auth.createAccountBtn')}
          </>
        )}
      </button>
    </form>
  );
}
