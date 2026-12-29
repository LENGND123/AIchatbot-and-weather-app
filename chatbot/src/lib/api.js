import { historyToken } from './historyIdentity.js';

// Central API helper.
// In development, Vite proxies "/api" to http://localhost:3001 (see vite.config.js).
// For a deployed frontend, set VITE_API_URL (e.g. https://your-backend.onrender.com).
const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

export function apiUrl(path) {
  return `${API_BASE}${path}`;
}

export async function apiFetch(path, { method = 'GET', body, signal, headers = {} } = {}) {
  const options = { method, signal, headers: { ...headers } };

  if (path === '/api/history' || path.startsWith('/api/history/')) {
    options.headers['X-Weather-Client'] = historyToken();
  }

  if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(apiUrl(path), options);
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new Error(
      import.meta.env.DEV
        ? 'Cannot reach the backend. Start it on port 3001.'
        : 'Cannot reach the API. Check the deployment configuration.'
    );
  }

  const raw = await response.text();
  let data = null;
  if (raw) {
    try {
      data = JSON.parse(raw);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const message =
      (data && (data.error || data.message)) || `Request failed with status ${response.status}.`;
    throw new Error(message);
  }

  return data;
}
