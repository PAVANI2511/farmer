import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import LoadingSpinner from '../components/LoadingSpinner';
import ProductForm from '../components/ProductForm';
import { parseApiErrors } from '../services/authService';
import {
  fetchCategories,
  fetchFarmerProduct,
  updateFarmerProduct,
} from '../services/productService';

export default function FarmerEditProductPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [product, setProduct] = useState(null);
  const [categories, setCategories] = useState([]);
  const [units, setUnits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [metaData, productData] = await Promise.all([
        fetchCategories(),
        fetchFarmerProduct(id),
      ]);
      setCategories(metaData.categories || []);
      setUnits(metaData.units || []);
      setProduct(productData.product);
    } catch (err) {
      setLoadError(
        err?.response?.status === 404
          ? 'Product not found or you do not have permission to edit it.'
          : parseApiErrors(err).general
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSubmit = async (formData) => {
    const data = await updateFarmerProduct(id, formData);
    navigate(`/farmer/products/${id}`, {
      replace: true,
      state: { notice: data.message || 'Product updated successfully.' },
    });
  };

  if (loading) {
    return <LoadingSpinner fullScreen label="Loading product..." />;
  }

  if (loadError) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <div role="alert" className="surface-card border-red-200 bg-red-50 p-6 text-red-800">
          <p className="font-semibold">Unable to edit product</p>
          <p className="mt-1 text-sm">{loadError}</p>
          <Link to="/farmer/products/list" className="btn-secondary mt-4">
            Back to My Products
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-5">
        <Link
          to={`/farmer/products/${id}`}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 transition hover:text-farm-800"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Product Details
        </Link>
      </div>

      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-stone-900 sm:text-3xl">
          Edit Product
        </h1>
        <p className="mt-1 text-sm text-stone-600">
          Update details, pricing, stock, or image for{' '}
          <span className="font-semibold text-stone-900">{product?.name}</span>.
        </p>
      </div>

      <ProductForm
        initialProduct={product}
        categories={categories}
        units={units}
        submitLabel="Save Changes"
        onSubmit={handleSubmit}
        onCancel={() => navigate(`/farmer/products/${id}`)}
      />
    </div>
  );
}
