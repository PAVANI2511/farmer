import api from './api';

export async function createNegotiation(payload) {
  const response = await api.post('/api/negotiations/', payload);
  return response.data;
}

export async function fetchConsumerNegotiations(status = '') {
  const params = status && status !== 'ALL' ? { status } : {};
  const response = await api.get('/api/negotiations/consumer/', { params });
  return response.data;
}

export async function fetchFarmerNegotiations(status = '') {
  const params = status && status !== 'ALL' ? { status } : {};
  const response = await api.get('/api/negotiations/farmer/', { params });
  return response.data;
}

export async function fetchFarmerNegotiationSummary() {
  const response = await api.get('/api/negotiations/farmer/summary/');
  return response.data;
}

export async function fetchNegotiationDetail(id) {
  const response = await api.get(`/api/negotiations/${id}/`);
  return response.data;
}

export async function acceptNegotiation(id, message = '') {
  const response = await api.post(`/api/negotiations/${id}/accept/`, { message });
  return response.data;
}

export async function rejectNegotiation(id, message = '') {
  const response = await api.post(`/api/negotiations/${id}/reject/`, { message });
  return response.data;
}

export async function sendCounteroffer(id, payload) {
  const response = await api.post(`/api/negotiations/${id}/counteroffer/`, payload);
  return response.data;
}

export async function submitRevisedOffer(id, payload) {
  const response = await api.post(`/api/negotiations/${id}/revise/`, payload);
  return response.data;
}

export async function withdrawNegotiation(id, message = '') {
  const response = await api.post(`/api/negotiations/${id}/withdraw/`, { message });
  return response.data;
}

export async function fetchNotifications() {
  const response = await api.get('/api/negotiations/notifications/');
  return response.data;
}

export async function markNotificationRead(id) {
  const response = await api.post(`/api/negotiations/notifications/${id}/read/`);
  return response.data;
}

export async function markAllNotificationsRead() {
  const response = await api.post('/api/negotiations/notifications/read-all/');
  return response.data;
}
