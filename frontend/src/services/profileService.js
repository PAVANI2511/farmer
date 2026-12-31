import api from './api';

export async function fetchCommonProfile() {
  const response = await api.get('/api/profile/');
  return response.data;
}

export async function updateCommonProfile(payload) {
  const response = await api.patch('/api/profile/', payload);
  return response.data;
}

export async function fetchProfileCompletion() {
  const response = await api.get('/api/profile/completion/');
  return response.data;
}

export async function fetchFarmerProfile() {
  const response = await api.get('/api/profile/farmer/');
  return response.data;
}

export async function updateFarmerProfile(payload) {
  const response = await api.patch('/api/profile/farmer/', payload);
  return response.data;
}

export async function fetchConsumerProfile() {
  const response = await api.get('/api/profile/consumer/');
  return response.data;
}

export async function updateConsumerProfile(payload) {
  const response = await api.patch('/api/profile/consumer/', payload);
  return response.data;
}

export async function uploadProfilePhoto(file) {
  const formData = new FormData();
  formData.append('profile_photo', file);
  const response = await api.post('/api/profile/photo/', formData, {
    headers: { 'Content-Type': undefined },
  });
  return response.data;
}

export async function deleteProfilePhoto() {
  const response = await api.delete('/api/profile/photo/');
  return response.data;
}
