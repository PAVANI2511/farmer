import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Globe2,
  Loader2,
  MapPin,
  Pencil,
  Save,
  Tractor,
  User,
  X,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import FormInput from '../components/FormInput';
import FormSelect from '../components/FormSelect';
import FormTextarea from '../components/FormTextarea';
import LoadingSpinner from '../components/LoadingSpinner';
import ProfileCompletionCard from '../components/ProfileCompletionCard';
import ProfilePhotoUploader from '../components/ProfilePhotoUploader';
import { useAuth } from '../context/AuthContext';
import { parseApiErrors } from '../services/authService';
import { fetchFarmerProfile, updateFarmerProfile } from '../services/profileService';

const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;
const INDIAN_PIN_REGEX = /^\d{6}$/;

function buildFormState(data) {
  const u = data?.user || {};
  const f = data?.farmer_profile || {};
  return {
    full_name: u.full_name || '',
    mobile_number: u.mobile_number || '',
    preferred_language: u.preferred_language || 'en',
    farm_name: f.farm_name || '',
    farmer_type: f.farmer_type || '',
    farm_size: f.farm_size != null ? String(f.farm_size) : '',
    farm_size_unit: f.farm_size_unit || 'ACRES',
    farming_experience_years:
      f.farming_experience_years != null ? String(f.farming_experience_years) : '',
    primary_crops: f.primary_crops || '',
    farming_method: f.farming_method || '',
    farm_description: f.farm_description || '',
    village: f.village || '',
    mandal_taluk: f.mandal_taluk || '',
    district: f.district || '',
    state: f.state || '',
    pin_code: f.pin_code || '',
    country: f.country || 'India',
  };
}

function InfoRow({ label, value }) {
  return (
    <div className="rounded-xl bg-stone-50/90 px-3.5 py-2.5">
      <dt className="text-xs font-medium text-stone-500">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium text-stone-900">
        {value !== null && value !== undefined && String(value).trim() !== '' ? (
          value
        ) : (
          <span className="font-normal italic text-stone-400">Not added yet</span>
        )}
      </dd>
    </div>
  );
}

export default function FarmerProfilePage() {
  const { updateUserSummary } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [profileData, setProfileData] = useState(null);
  const [formData, setFormData] = useState({});
  const [initialForm, setInitialForm] = useState({});
  const [isEditing, setIsEditing] = useState(searchParams.get('edit') === 'true');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [generalError, setGeneralError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const savingRef = useRef(false);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await fetchFarmerProfile();
      setProfileData(data);
      const nextForm = buildFormState(data);
      setFormData(nextForm);
      setInitialForm(nextForm);
      updateUserSummary(data.user);
    } catch (err) {
      setLoadError(parseApiErrors(err).general);
    } finally {
      setLoading(false);
    }
  }, [updateUserSummary]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  useEffect(() => {
    if (searchParams.get('edit') === 'true') {
      setIsEditing(true);
    }
  }, [searchParams]);

  const isDirty = useMemo(
    () => isEditing && JSON.stringify(formData) !== JSON.stringify(initialForm),
    [isEditing, formData, initialForm]
  );

  // Warn user before closing/reloading tab with unsaved changes
  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  const handleChange = (event) => {
    const { name, value } = event.target;
    let nextValue = value;
    if (name === 'mobile_number') {
      nextValue = value.replace(/\D/g, '').slice(0, 10);
    } else if (name === 'pin_code') {
      nextValue = value.replace(/\D/g, '').slice(0, 6);
    }

    setFormData((prev) => ({ ...prev, [name]: nextValue }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => ({ ...prev, [name]: '' }));
    }
    if (generalError) setGeneralError('');
    if (successMessage) setSuccessMessage('');
  };

  const handleCancel = () => {
    if (isDirty && !window.confirm('You have unsaved changes. Discard them?')) {
      return;
    }
    setFormData(initialForm);
    setFieldErrors({});
    setGeneralError('');
    setIsEditing(false);
    if (searchParams.get('edit')) {
      searchParams.delete('edit');
      setSearchParams(searchParams, { replace: true });
    }
  };

  const validate = () => {
    const errors = {};
    if (!formData.full_name.trim() || formData.full_name.trim().length < 2) {
      errors.full_name = 'Full name must be at least 2 characters long.';
    }
    if (!INDIAN_MOBILE_REGEX.test(formData.mobile_number.trim())) {
      errors.mobile_number =
        'Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9.';
    }
    if (!formData.preferred_language) {
      errors.preferred_language = 'Please select a preferred language.';
    }
    if (!formData.farm_name.trim()) {
      errors.farm_name = 'Farm name is required.';
    }
    if (!formData.farmer_type) {
      errors.farmer_type = 'Please select a farmer type.';
    }
    const sizeNum = Number(formData.farm_size);
    if (!formData.farm_size || Number.isNaN(sizeNum) || sizeNum <= 0) {
      errors.farm_size = 'Farm size must be greater than zero.';
    }
    if (!formData.farm_size_unit) {
      errors.farm_size_unit = 'Please select a unit.';
    }
    const expStr = formData.farming_experience_years;
    const expNum = Number(expStr);
    if (expStr === '' || Number.isNaN(expNum) || !Number.isInteger(expNum) || expNum < 0) {
      errors.farming_experience_years = 'Enter a non-negative whole number of years.';
    }
    if (!formData.primary_crops.trim()) {
      errors.primary_crops = 'Enter at least one primary crop.';
    }
    if (!formData.farming_method) {
      errors.farming_method = 'Please select a farming method.';
    }
    if (!formData.village.trim()) errors.village = 'Village is required.';
    if (!formData.mandal_taluk.trim()) errors.mandal_taluk = 'Mandal / Taluk is required.';
    if (!formData.district.trim()) errors.district = 'District is required.';
    if (!formData.state.trim()) errors.state = 'State is required.';
    if (!INDIAN_PIN_REGEX.test(formData.pin_code.trim())) {
      errors.pin_code = 'PIN code must contain exactly 6 digits.';
    }
    if (!formData.country.trim()) errors.country = 'Country cannot be empty.';

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (savingRef.current) return;
    setGeneralError('');
    setSuccessMessage('');

    if (!validate()) {
      setGeneralError('Please review the highlighted fields and try again.');
      return;
    }

    savingRef.current = true;
    setSaving(true);

    try {
      const payload = {
        full_name: formData.full_name.trim(),
        mobile_number: formData.mobile_number.trim(),
        preferred_language: formData.preferred_language,
        farm_name: formData.farm_name.trim(),
        farmer_type: formData.farmer_type,
        farm_size: formData.farm_size,
        farm_size_unit: formData.farm_size_unit,
        farming_experience_years: Number(formData.farming_experience_years),
        primary_crops: formData.primary_crops.trim(),
        farming_method: formData.farming_method,
        farm_description: formData.farm_description.trim(),
        village: formData.village.trim(),
        mandal_taluk: formData.mandal_taluk.trim(),
        district: formData.district.trim(),
        state: formData.state.trim(),
        pin_code: formData.pin_code.trim(),
        country: formData.country.trim(),
      };

      const data = await updateFarmerProfile(payload);
      setProfileData(data);
      const nextForm = buildFormState(data);
      setFormData(nextForm);
      setInitialForm(nextForm);
      updateUserSummary(data.user);
      setIsEditing(false);
      setSuccessMessage(data.message || 'Farmer profile saved successfully.');
      if (searchParams.get('edit')) {
        searchParams.delete('edit');
        setSearchParams(searchParams, { replace: true });
      }
    } catch (err) {
      const parsed = parseApiErrors(err);
      setFieldErrors(parsed.fields);
      setGeneralError(parsed.general);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handlePhotoUpdated = (photoData) => {
    setProfileData((prev) =>
      prev
        ? {
            ...prev,
            user: photoData.user,
            completion: photoData.completion,
          }
        : prev
    );
    updateUserSummary(photoData.user);
  };

  if (loading) {
    return <LoadingSpinner fullScreen label="Loading farmer profile..." />;
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <div role="alert" className="surface-card border-red-200 bg-red-50 p-6 text-red-800">
          <p className="font-semibold">Unable to load profile</p>
          <p className="mt-1 text-sm">{loadError}</p>
          <button type="button" onClick={loadProfile} className="btn-secondary mt-4">
            Try Again
          </button>
        </div>
      </div>
    );
  }

  const user = profileData?.user || {};
  const farm = profileData?.farmer_profile || {};
  const completion = profileData?.completion;
  const choices = profileData?.choices || {};

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/farmer/dashboard"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 transition hover:text-farm-800"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Dashboard
        </Link>

        {!isEditing && (
          <button
            type="button"
            onClick={() => {
              setSuccessMessage('');
              setIsEditing(true);
            }}
            className="btn-primary"
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
            Edit Profile
          </button>
        )}
      </div>

      {/* Profile Header */}
      <section className="surface-card overflow-hidden">
        <div className="bg-gradient-to-r from-farm-900 via-farm-800 to-farm-700 px-6 py-5 text-white">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-farm-50">
                <Tractor className="h-3.5 w-3.5" aria-hidden="true" />
                Farmer
              </span>
              <h1 className="mt-2.5 text-2xl font-bold tracking-tight sm:text-3xl">
                {user.full_name}
              </h1>
              <p className="mt-0.5 text-sm text-farm-100">{user.email}</p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-1.5 text-xs font-medium text-farm-50">
              <Globe2 className="h-3.5 w-3.5" aria-hidden="true" />
              Language: {user.preferred_language_label || 'English'}
            </span>
          </div>
        </div>

        <div className="p-6">
          <ProfilePhotoUploader
            name={user.full_name}
            currentPhotoUrl={user.profile_photo_url}
            onPhotoUpdated={handlePhotoUpdated}
          />
        </div>
      </section>

      {/* Completion Card */}
      <div className="mt-5">
        <ProfileCompletionCard completion={completion} />
      </div>

      {successMessage && (
        <div
          role="status"
          className="mt-5 flex items-center gap-2.5 rounded-xl border border-farm-200 bg-farm-50 px-4 py-3 text-sm font-medium text-farm-900"
        >
          <CheckCircle2 className="h-4.5 w-4.5 shrink-0 text-farm-700" aria-hidden="true" />
          <span>{successMessage}</span>
        </div>
      )}

      {generalError && (
        <div
          role="alert"
          className="mt-5 flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800"
        >
          <AlertCircle className="h-4.5 w-4.5 shrink-0 text-red-600" aria-hidden="true" />
          <span>{generalError}</span>
        </div>
      )}

      {isEditing ? (
        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-6">
          {/* Personal Information */}
          <section className="surface-card p-6">
            <h2 className="flex items-center gap-2 text-base font-semibold text-stone-900">
              <User className="h-4.5 w-4.5 text-farm-700" aria-hidden="true" />
              Personal Information
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormInput
                id="farmer-full-name"
                name="full_name"
                label="Full name"
                required
                disabled={saving}
                value={formData.full_name}
                onChange={handleChange}
                error={fieldErrors.full_name}
              />
              <FormInput
                id="farmer-email"
                name="email"
                label="Email address"
                disabled
                helperText="Login email cannot be changed here."
                value={user.email || ''}
                onChange={() => {}}
              />
              <FormInput
                id="farmer-mobile"
                name="mobile_number"
                type="tel"
                inputMode="numeric"
                maxLength={10}
                label="Mobile number"
                required
                disabled={saving}
                value={formData.mobile_number}
                onChange={handleChange}
                error={fieldErrors.mobile_number}
              />
              <FormSelect
                id="farmer-language"
                name="preferred_language"
                label="Preferred language"
                required
                disabled={saving}
                value={formData.preferred_language}
                onChange={handleChange}
                options={choices.languages || []}
                placeholder="Select language"
                helperText="Saved for upcoming multilingual translation support."
                error={fieldErrors.preferred_language}
              />
            </div>
          </section>

          {/* Farm Information */}
          <section className="surface-card p-6">
            <h2 className="flex items-center gap-2 text-base font-semibold text-stone-900">
              <Tractor className="h-4.5 w-4.5 text-farm-700" aria-hidden="true" />
              Farm Information
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormInput
                id="farmer-farm-name"
                name="farm_name"
                label="Farm name"
                placeholder="e.g. Green Valley Organic Farm"
                required
                disabled={saving}
                value={formData.farm_name}
                onChange={handleChange}
                error={fieldErrors.farm_name}
              />
              <FormSelect
                id="farmer-type"
                name="farmer_type"
                label="Farmer type"
                required
                disabled={saving}
                value={formData.farmer_type}
                onChange={handleChange}
                options={choices.farmer_types || []}
                placeholder="Select farmer type"
                error={fieldErrors.farmer_type}
              />
              <FormInput
                id="farmer-farm-size"
                name="farm_size"
                type="number"
                inputMode="decimal"
                label="Farm size"
                placeholder="e.g. 4.5"
                required
                disabled={saving}
                value={formData.farm_size}
                onChange={handleChange}
                error={fieldErrors.farm_size}
              />
              <FormSelect
                id="farmer-size-unit"
                name="farm_size_unit"
                label="Farm size unit"
                required
                disabled={saving}
                value={formData.farm_size_unit}
                onChange={handleChange}
                options={choices.farm_size_units || []}
                placeholder="Select unit"
                error={fieldErrors.farm_size_unit}
              />
              <FormInput
                id="farmer-experience"
                name="farming_experience_years"
                type="number"
                inputMode="numeric"
                label="Farming experience (years)"
                placeholder="e.g. 10"
                required
                disabled={saving}
                value={formData.farming_experience_years}
                onChange={handleChange}
                error={fieldErrors.farming_experience_years}
              />
              <FormSelect
                id="farmer-method"
                name="farming_method"
                label="Farming method"
                required
                disabled={saving}
                value={formData.farming_method}
                onChange={handleChange}
                options={choices.farming_methods || []}
                placeholder="Select farming method"
                error={fieldErrors.farming_method}
              />
              <div className="sm:col-span-2">
                <FormInput
                  id="farmer-crops"
                  name="primary_crops"
                  label="Primary crops"
                  placeholder="e.g. Paddy, Tomatoes, Chillies, Mangoes"
                  required
                  disabled={saving}
                  value={formData.primary_crops}
                  onChange={handleChange}
                  error={fieldErrors.primary_crops}
                />
              </div>
              <div className="sm:col-span-2">
                <FormTextarea
                  id="farmer-description"
                  name="farm_description"
                  label="Farm description (optional)"
                  placeholder="Share details about your soil, harvest practices, or specialty produce."
                  disabled={saving}
                  value={formData.farm_description}
                  onChange={handleChange}
                  error={fieldErrors.farm_description}
                />
              </div>
            </div>
          </section>

          {/* Farm Location */}
          <section className="surface-card p-6">
            <h2 className="flex items-center gap-2 text-base font-semibold text-stone-900">
              <MapPin className="h-4.5 w-4.5 text-farm-700" aria-hidden="true" />
              Farm Location
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <FormInput
                id="farmer-village"
                name="village"
                label="Village"
                required
                disabled={saving}
                value={formData.village}
                onChange={handleChange}
                error={fieldErrors.village}
              />
              <FormInput
                id="farmer-mandal"
                name="mandal_taluk"
                label="Mandal / Taluk"
                required
                disabled={saving}
                value={formData.mandal_taluk}
                onChange={handleChange}
                error={fieldErrors.mandal_taluk}
              />
              <FormInput
                id="farmer-district"
                name="district"
                label="District"
                required
                disabled={saving}
                value={formData.district}
                onChange={handleChange}
                error={fieldErrors.district}
              />
              <FormInput
                id="farmer-state"
                name="state"
                label="State"
                required
                disabled={saving}
                value={formData.state}
                onChange={handleChange}
                error={fieldErrors.state}
              />
              <FormInput
                id="farmer-pin-code"
                name="pin_code"
                inputMode="numeric"
                maxLength={6}
                label="PIN code"
                placeholder="6-digit PIN code"
                required
                disabled={saving}
                value={formData.pin_code}
                onChange={handleChange}
                error={fieldErrors.pin_code}
              />
              <FormInput
                id="farmer-country"
                name="country"
                label="Country"
                required
                disabled={saving}
                value={formData.country}
                onChange={handleChange}
                error={fieldErrors.country}
              />
            </div>
          </section>

          <div className="flex flex-wrap items-center justify-end gap-3">
            {isDirty && (
              <span className="mr-auto text-xs font-medium text-amber-700">
                You have unsaved changes.
              </span>
            )}
            <button
              type="button"
              onClick={handleCancel}
              disabled={saving}
              className="btn-secondary"
            >
              <X className="h-4 w-4" aria-hidden="true" />
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" aria-hidden="true" />
                  Save Changes
                </>
              )}
            </button>
          </div>
        </form>
      ) : (
        <div className="mt-6 space-y-5">
          {/* Personal View Card */}
          <section className="surface-card p-6">
            <h2 className="flex items-center gap-2 text-base font-semibold text-stone-900">
              <User className="h-4.5 w-4.5 text-farm-700" aria-hidden="true" />
              Personal Information
            </h2>
            <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <InfoRow label="Full name" value={user.full_name} />
              <InfoRow label="Email address" value={user.email} />
              <InfoRow
                label="Mobile number"
                value={user.mobile_number ? `+91 ${user.mobile_number}` : ''}
              />
              <InfoRow
                label="Preferred language"
                value={user.preferred_language_label}
              />
            </dl>
            <p className="mt-3 text-xs text-stone-500">
              Note: Language preference is stored for upcoming Sarvam AI translation
              integration in a future phase.
            </p>
          </section>

          {/* Farm Info View Card */}
          <section className="surface-card p-6">
            <h2 className="flex items-center gap-2 text-base font-semibold text-stone-900">
              <Tractor className="h-4.5 w-4.5 text-farm-700" aria-hidden="true" />
              Farm Information
            </h2>
            <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <InfoRow label="Farm name" value={farm.farm_name} />
              <InfoRow label="Farmer type" value={farm.farmer_type_label} />
              <InfoRow
                label="Farm size"
                value={
                  farm.farm_size != null
                    ? `${farm.farm_size} ${farm.farm_size_unit_label || farm.farm_size_unit}`
                    : ''
                }
              />
              <InfoRow
                label="Farming experience"
                value={
                  farm.farming_experience_years != null
                    ? `${farm.farming_experience_years} years`
                    : ''
                }
              />
              <InfoRow label="Farming method" value={farm.farming_method_label} />
              <InfoRow label="Primary crops" value={farm.primary_crops} />
              <div className="sm:col-span-2">
                <InfoRow label="Farm description" value={farm.farm_description} />
              </div>
            </dl>
          </section>

          {/* Farm Location View Card */}
          <section className="surface-card p-6">
            <h2 className="flex items-center gap-2 text-base font-semibold text-stone-900">
              <MapPin className="h-4.5 w-4.5 text-farm-700" aria-hidden="true" />
              Farm Location
            </h2>
            <dl className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <InfoRow label="Village" value={farm.village} />
              <InfoRow label="Mandal / Taluk" value={farm.mandal_taluk} />
              <InfoRow label="District" value={farm.district} />
              <InfoRow label="State" value={farm.state} />
              <InfoRow label="PIN code" value={farm.pin_code} />
              <InfoRow label="Country" value={farm.country || 'India'} />
            </dl>
          </section>
        </div>
      )}
    </div>
  );
}
