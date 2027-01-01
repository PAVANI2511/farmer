import { useRef, useState } from 'react';
import { AlertCircle, Handshake, Leaf, Loader2, Save, X } from 'lucide-react';
import FormInput from './FormInput';
import FormSelect from './FormSelect';
import FormTextarea from './FormTextarea';
import ProductImagePicker from './ProductImagePicker';
import { SUPPORTED_LANGUAGES } from '../i18n/languages';
import { useLanguage } from '../context/LanguageContext';
import { parseApiErrors } from '../services/authService';

export default function ProductForm({
  initialProduct = null,
  categories = [],
  units = [],
  submitLabel = 'Save Product',
  onSubmit,
  onCancel,
}) {
  const { language, t } = useLanguage();
  const [formData, setFormData] = useState({
    name: initialProduct?.name || '',
    category: initialProduct?.category ? String(initialProduct.category) : '',
    description: initialProduct?.description || '',
    price_per_unit:
      initialProduct?.price_per_unit != null ? String(initialProduct.price_per_unit) : '',
    available_quantity:
      initialProduct?.available_quantity != null
        ? String(initialProduct.available_quantity)
        : '',
    unit: initialProduct?.unit || 'KG',
    harvest_date: initialProduct?.harvest_date || '',
    is_organic: Boolean(initialProduct?.is_organic),
    is_active: initialProduct ? Boolean(initialProduct.is_active) : true,
    is_negotiable: initialProduct ? Boolean(initialProduct.is_negotiable) : true,
    source_language: initialProduct?.source_language || language || 'en-IN',
  });

  const [selectedFile, setSelectedFile] = useState(null);
  const [removeExistingImage, setRemoveExistingImage] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [generalError, setGeneralError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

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
    if (!formData.name.trim() || formData.name.trim().length < 2) {
      errors.name = 'Product name must be at least 2 characters long.';
    }
    if (!formData.category) {
      errors.category = 'Please select a product category.';
    }
    if (!formData.description.trim() || formData.description.trim().length < 5) {
      errors.description = 'Product description must be at least 5 characters long.';
    }
    const priceRaw = String(formData.price_per_unit).trim();
    const price = Number(priceRaw);
    if (priceRaw === '') {
      errors.price_per_unit = 'Price per unit is required.';
    } else if (Number.isNaN(price) || price <= 0) {
      errors.price_per_unit = 'Price per unit must be greater than zero.';
    }
    const qtyRaw = String(formData.available_quantity).trim();
    const qty = Number(qtyRaw);
    if (qtyRaw === '') {
      errors.available_quantity = 'Available quantity is required.';
    } else if (Number.isNaN(qty) || qty < 0) {
      errors.available_quantity = 'Available quantity cannot be negative.';
    }
    if (!formData.unit) {
      errors.unit = 'Please select a unit of measurement.';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submittingRef.current) return;
    setGeneralError('');

    if (!validate()) {
      setGeneralError('Please review the highlighted fields and try again.');
      return;
    }

    const payload = new FormData();
    payload.append('name', formData.name.trim());
    payload.append('category', formData.category);
    payload.append('description', formData.description.trim());
    payload.append('price_per_unit', formData.price_per_unit);
    payload.append('available_quantity', formData.available_quantity);
    payload.append('unit', formData.unit);
    payload.append('harvest_date', formData.harvest_date || '');
    payload.append('is_organic', String(Boolean(formData.is_organic)));
    payload.append('is_active', String(Boolean(formData.is_active)));
    payload.append('is_negotiable', String(Boolean(formData.is_negotiable)));
    payload.append('source_language', formData.source_language || 'en-IN');

    if (selectedFile) {
      payload.append('image', selectedFile);
    } else if (removeExistingImage) {
      payload.append('remove_image', 'true');
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      await onSubmit(payload);
    } catch (err) {
      const parsed = parseApiErrors(err);
      setFieldErrors(parsed.fields);
      setGeneralError(parsed.general);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const categoryOptions = categories.map((cat) => ({
    value: String(cat.id),
    label: cat.name,
  }));

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      {generalError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <span>{generalError}</span>
        </div>
      )}

      <div className="surface-card space-y-4 p-6">
        <h2 className="text-base font-semibold text-stone-900">Product Details</h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormInput
            id="product-name"
            name="name"
            label="Product name"
            placeholder="e.g. Fresh Organic Tomatoes"
            required
            disabled={submitting}
            value={formData.name}
            onChange={handleChange}
            error={fieldErrors.name}
          />
          <FormSelect
            id="product-category"
            name="category"
            label="Category"
            placeholder="Select category"
            required
            disabled={submitting}
            value={formData.category}
            onChange={handleChange}
            options={categoryOptions}
            error={fieldErrors.category}
          />
        </div>

        <FormTextarea
          id="product-description"
          name="description"
          label="Product description"
          placeholder="Describe freshness, variety, cultivation method, or quality."
          rows={4}
          maxLength={2000}
          required
          disabled={submitting}
          value={formData.description}
          onChange={handleChange}
          error={fieldErrors.description}
        />

        <ProductImagePicker
          existingImageUrl={initialProduct?.image_url || null}
          removeExisting={removeExistingImage}
          selectedFile={selectedFile}
          onSelectFile={(file) => {
            setSelectedFile(file);
            if (fieldErrors.image) setFieldErrors((prev) => ({ ...prev, image: '' }));
          }}
          onToggleRemoveExisting={setRemoveExistingImage}
          error={fieldErrors.image}
          disabled={submitting}
        />
      </div>

      <div className="surface-card space-y-4 p-6">
        <h2 className="text-base font-semibold text-stone-900">Pricing &amp; Inventory</h2>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <FormInput
            id="product-price"
            name="price_per_unit"
            type="number"
            inputMode="decimal"
            label="Price per unit (₹)"
            placeholder="e.g. 45.00"
            required
            disabled={submitting}
            value={formData.price_per_unit}
            onChange={handleChange}
            error={fieldErrors.price_per_unit}
          />
          <FormInput
            id="product-quantity"
            name="available_quantity"
            type="number"
            inputMode="decimal"
            label="Available quantity"
            placeholder="e.g. 25"
            required
            disabled={submitting}
            value={formData.available_quantity}
            onChange={handleChange}
            error={fieldErrors.available_quantity}
          />
          <FormSelect
            id="product-unit"
            name="unit"
            label="Unit of measurement"
            placeholder="Select unit"
            required
            disabled={submitting}
            value={formData.unit}
            onChange={handleChange}
            options={units}
            error={fieldErrors.unit}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormInput
            id="product-harvest-date"
            name="harvest_date"
            type="date"
            label="Harvest date (optional)"
            disabled={submitting}
            value={formData.harvest_date}
            onChange={handleChange}
            error={fieldErrors.harvest_date}
          />
          <FormSelect
            id="product-source-language"
            name="source_language"
            label={t('product.sourceLanguage')}
            disabled={submitting}
            value={formData.source_language}
            onChange={handleChange}
            options={SUPPORTED_LANGUAGES.map((l) => ({
              value: l.code,
              label: `${l.name} (${l.native_name})`,
            }))}
            error={fieldErrors.source_language}
          />
        </div>

        <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-stone-200 bg-cream-50 p-3.5">
            <input
              type="checkbox"
              name="is_organic"
              checked={Boolean(formData.is_organic)}
              onChange={handleChange}
              disabled={submitting}
              className="h-4 w-4 rounded border-stone-300 text-farm-700 focus:ring-farm-500"
            />
            <div>
              <p className="flex items-center gap-1.5 text-sm font-medium text-stone-900">
                <Leaf className="h-3.5 w-3.5 text-farm-700" aria-hidden="true" />
                Organic produce
              </p>
              <p className="text-xs text-stone-500">
                Mark if grown without synthetic pesticides.
              </p>
            </div>
          </label>

          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-stone-200 bg-cream-50 p-3.5">
            <input
              type="checkbox"
              name="is_active"
              checked={Boolean(formData.is_active)}
              onChange={handleChange}
              disabled={submitting}
              className="h-4 w-4 rounded border-stone-300 text-farm-700 focus:ring-farm-500"
            />
            <div>
              <p className="text-sm font-medium text-stone-900">Active listing</p>
              <p className="text-xs text-stone-500">
                Inactive listings stay hidden from future marketplace views.
              </p>
            </div>
          </label>
        </div>

        {/* Accessible Price Negotiation Toggle Switch */}
        <div className="flex items-center justify-between gap-4 rounded-xl border border-farm-200/80 bg-cream-50/80 p-4">
          <div className="min-w-0">
            <label
              htmlFor="product-negotiable-toggle"
              className="flex items-center gap-1.5 text-sm font-semibold text-stone-900"
            >
              <Handshake className="h-4 w-4 shrink-0 text-farm-700" aria-hidden="true" />
              Allow Price Negotiation
            </label>
            <p className="mt-0.5 text-xs text-stone-600">
              Allow consumers to submit price offers for this product.
            </p>
            {fieldErrors.is_negotiable && (
              <p className="mt-1 text-xs font-medium text-red-600">
                {fieldErrors.is_negotiable}
              </p>
            )}
          </div>

          <button
            id="product-negotiable-toggle"
            type="button"
            role="switch"
            aria-checked={Boolean(formData.is_negotiable)}
            aria-label="Allow Price Negotiation"
            disabled={submitting}
            onClick={() => {
              setFormData((prev) => ({ ...prev, is_negotiable: !prev.is_negotiable }));
              if (fieldErrors.is_negotiable) {
                setFieldErrors((prev) => ({ ...prev, is_negotiable: '' }));
              }
            }}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-farm-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 ${
              formData.is_negotiable ? 'bg-farm-700' : 'bg-stone-300'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                formData.is_negotiable ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap justify-end gap-3">
        <button
          type="button"
          onClick={onCancel}
          disabled={submitting}
          className="btn-secondary"
        >
          <X className="h-4 w-4" aria-hidden="true" />
          Cancel
        </button>
        <button type="submit" disabled={submitting} className="btn-primary">
          {submitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Saving...
            </>
          ) : (
            <>
              <Save className="h-4 w-4" aria-hidden="true" />
              {submitLabel}
            </>
          )}
        </button>
      </div>
    </form>
  );
}
