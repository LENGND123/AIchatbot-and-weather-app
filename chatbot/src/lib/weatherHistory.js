import { apiFetch } from './api.js';

const TOKEN_KEY = 'weather_history_token_v1';
const HISTORY_KEY = 'weather_history_entries_v1';
let memoryToken;
let memoryEntries = [];
let syncQueue = Promise.resolve();

function randomHex(bytes) {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), n => n.toString(16).padStart(2, '0')).join('');
}

function token() {
  if (memoryToken) return memoryToken;
  try { memoryToken = localStorage.getItem(TOKEN_KEY); } catch { /* storage unavailable */ }
  if (!/^[a-f0-9]{64}$/.test(memoryToken || '')) {
    memoryToken = randomHex(32);
    try { localStorage.setItem(TOKEN_KEY, memoryToken); } catch { /* session only */ }
  }
  return memoryToken;
}

export function readWeatherHistory() {
  try {
    const entries = JSON.parse(localStorage.getItem(HISTORY_KEY));
    if (Array.isArray(entries)) return entries.filter(e => e && typeof e.city === 'string' && /^[a-f0-9]{32}$/.test(e.eventId)).slice(0, 30);
  } catch { /* storage unavailable */ }
  return memoryEntries;
}

function writeHistory(entries) {
  memoryEntries = entries.slice(0, 30);
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(memoryEntries)); } catch { /* session only */ }
  return memoryEntries;
}

export function rememberWeatherSearch(city) {
  const entry = { city: city.trim().slice(0, 80), eventId: randomHex(16), createdAt: new Date().toISOString(), pending: true };
  return writeHistory([entry, ...readWeatherHistory()]);
}

async function sync() {
  try {
    const headers = { 'X-Weather-Client': token() };
    await apiFetch('/api/weather/history', { headers });
    for (const entry of readWeatherHistory().filter(e => e.pending)) {
      const saved = await apiFetch('/api/weather/history', { method: 'POST', headers, body: { city: entry.city, eventId: entry.eventId } });
      const current = readWeatherHistory();
      writeHistory(current.map(e => e.eventId === entry.eventId ? { ...saved, pending: false } : e));
    }
    const latest = await apiFetch('/api/weather/history', { headers });
    const pending = readWeatherHistory().filter(e => e.pending);
    const merged = new Map([...(Array.isArray(latest) ? latest : []), ...pending].map(e => [e.eventId, e]));
    return writeHistory([...merged.values()].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)));
  } catch {
    return readWeatherHistory();
  }
}

export function syncWeatherHistory() {
  syncQueue = syncQueue.then(sync, sync);
  return syncQueue;
}
