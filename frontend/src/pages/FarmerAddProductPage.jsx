import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import LoadingSpinner from '../components/LoadingSpinner';
import ProductForm from '../components/ProductForm';
import { parseApiErrors } from '../services/authService';
import { createFarmerProduct, fetchCategories } from '../services/productService';

export default function FarmerAddProductPage() {
  const navigate = useNavigate();
  const [categories, setCategories] = useState([]);
  const [units, setUnits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const loadMeta = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await fetchCategories();
      setCategories(data.categories || []);
      setUnits(data.units || []);
    } catch (err) {
      setLoadError(parseApiErrors(err).general);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  const handleSubmit = async (formData) => {
    const data = await createFarmerProduct(formData);
    navigate(`/farmer/products/${data.product.id}`, {
      replace: true,
      state: { notice: data.message || 'Product created successfully.' },
    });
  };

  if (loading) {
    return <LoadingSpinner fullScreen label="Loading categories..." />;
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <div role="alert" className="surface-card border-red-200 bg-red-50 p-6 text-red-800">
          <p className="font-semibold">Unable to load product form</p>
          <p className="mt-1 text-sm">{loadError}</p>
          <button type="button" onClick={loadMeta} className="btn-secondary mt-4">
            Try Again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-5">
        <Link
          to="/farmer/products/list"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 transition hover:text-farm-800"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to My Products
        </Link>
      </div>

      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">
          Add New Product
        </h1>
        <p className="mt-1 text-sm text-stone-600">
          Create a new agricultural listing associated with your farmer account.
        </p>
      </div>

      <ProductForm
        categories={categories}
        units={units}
        submitLabel="Create Product"
        onSubmit={handleSubmit}
        onCancel={() => navigate('/farmer/products/list')}
      />
    </div>
  );
}
