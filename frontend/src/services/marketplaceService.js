import api from './api';

export async function fetchMarketplaceProducts(params = {}) {
  const cleanParams = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      cleanParams[key] = value;
    }
  }
  const response = await api.get('/api/products/marketplace/', {
    params: cleanParams,
  });
  return response.data;
}

export async function fetchMarketplaceProduct(id) {
  const response = await api.get(`/api/products/marketplace/${id}/`);
  return response.data;
}
