import api from './api';

export async function createOrder(payload) {
  const response = await api.post('/api/orders/', payload);
  return response.data;
}

export async function fetchConsumerOrders(params = {}) {
  const clean = {};
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v).trim() !== '' && v !== 'ALL') {
      clean[k] = v;
    }
  }
  const response = await api.get('/api/orders/consumer/', { params: clean });
  return response.data;
}

export async function fetchFarmerOrders(params = {}) {
  const clean = {};
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v).trim() !== '' && v !== 'ALL') {
      clean[k] = v;
    }
  }
  const response = await api.get('/api/orders/farmer/', { params: clean });
  return response.data;
}

export async function fetchFarmerOrderSummary() {
  const response = await api.get('/api/orders/farmer/summary/');
  return response.data;
}

export async function fetchOrderDetail(id) {
  const response = await api.get(`/api/orders/${id}/`);
  return response.data;
}

export async function fetchOrderConfirmation(id) {
  const response = await api.get(`/api/orders/${id}/confirmation/`);
  return response.data;
}

export async function acceptOrder(id, reason = '') {
  const response = await api.post(`/api/orders/${id}/accept/`, { reason });
  return response.data;
}

export async function rejectOrder(id, reason = '') {
  const response = await api.post(`/api/orders/${id}/reject/`, { reason });
  return response.data;
}

export async function cancelOrder(id, reason = '') {
  const response = await api.post(`/api/orders/${id}/cancel/`, { reason });
  return response.data;
}

export async function updateOrderFulfillmentStatus(id, status, reason = '') {
  const response = await api.post(`/api/orders/${id}/status/`, { status, reason });
  return response.data;
}

export async function fetchOrderNotifications() {
  const response = await api.get('/api/orders/notifications/');
  return response.data;
}

export async function markOrderNotificationRead(id) {
  const response = await api.post(`/api/orders/notifications/${id}/read/`);
  return response.data;
}

export async function markAllOrderNotificationsRead() {
  const response = await api.post('/api/orders/notifications/read-all/');
  return response.data;
}
