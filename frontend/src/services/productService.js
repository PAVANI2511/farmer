import api from './api';

export async function fetchCategories() {
  const response = await api.get('/api/products/categories/');
  return response.data;
}

export async function fetchFarmerProductSummary() {
  const response = await api.get('/api/products/farmer/summary/');
  return response.data;
}

export async function fetchFarmerProducts() {
  const response = await api.get('/api/products/farmer/');
  return response.data;
}

export async function fetchFarmerProduct(id) {
  const response = await api.get(`/api/products/farmer/${id}/`);
  return response.data;
}

export async function createFarmerProduct(formData) {
  const response = await api.post('/api/products/farmer/', formData, {
    headers: { 'Content-Type': undefined },
  });
  return response.data;
}

export async function updateFarmerProduct(id, formData) {
  const response = await api.patch(`/api/products/farmer/${id}/`, formData, {
    headers: { 'Content-Type': undefined },
  });
  return response.data;
}

export async function deleteFarmerProduct(id) {
  const response = await api.delete(`/api/products/farmer/${id}/`);
  return response.data;
}

export async function updateProductStock(id, availableQuantity) {
  const response = await api.patch(`/api/products/farmer/${id}/stock/`, {
    available_quantity: availableQuantity,
  });
  return response.data;
}

export async function updateProductStatus(id, isActive) {
  const response = await api.patch(`/api/products/farmer/${id}/status/`, {
    is_active: isActive,
  });
  return response.data;
}
