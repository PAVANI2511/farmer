import api from './api';

// In-flight deduplication map prevents React StrictMode double-mounts and
// simultaneous duplicate UI renders from firing redundant Sarvam API requests.
// Entries are always removed in finally() so Retry buttons work immediately.
const inFlightRequests = new Map();

function dedupePost(key, url, payload) {
  if (inFlightRequests.has(key)) {
    return inFlightRequests.get(key);
  }
  const promise = api
    .post(url, payload)
    .then((response) => response.data)
    .finally(() => {
      inFlightRequests.delete(key);
    });
  inFlightRequests.set(key, promise);
  return promise;
}

export async function fetchSupportedLanguages() {
  const response = await api.get('/api/translations/languages/');
  return response.data;
}

export async function fetchLanguagePreference() {
  const response = await api.get('/api/translations/preferences/');
  return response.data;
}

export async function updateLanguagePreference(preferredLanguage) {
  const response = await api.patch('/api/translations/preferences/', {
    preferred_language: preferredLanguage,
  });
  return response.data;
}

export function translateText(text, sourceLanguage, targetLanguage) {
  const payload = {
    text,
    source_language: sourceLanguage,
    target_language: targetLanguage,
  };
  const key = `text:${sourceLanguage}:${targetLanguage}:${text}`;
  return dedupePost(key, '/api/translations/translate/', payload);
}

export function translateProduct(productId, targetLanguage) {
  const key = `product:${productId}:${targetLanguage}`;
  return dedupePost(key, `/api/translations/products/${productId}/`, {
    target_language: targetLanguage,
  });
}

export function translateNegotiationMessages(negotiationId, targetLanguage) {
  const key = `neg:${negotiationId}:${targetLanguage}`;
  return dedupePost(key, `/api/translations/negotiations/${negotiationId}/`, {
    target_language: targetLanguage,
  });
}

export function translateOrderNotes(orderId, targetLanguage) {
  const key = `ord:${orderId}:${targetLanguage}`;
  return dedupePost(key, `/api/translations/orders/${orderId}/`, {
    target_language: targetLanguage,
  });
}
