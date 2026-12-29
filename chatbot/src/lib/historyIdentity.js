// A random bearer token scopes this browser's saved history.
const TOKEN_KEY = 'weather_history_token_v1';
let memoryToken;

export function historyToken() {
  if (memoryToken) return memoryToken;
  try { memoryToken = localStorage.getItem(TOKEN_KEY); } catch { /* storage unavailable */ }
  if (!/^[a-f0-9]{64}$/.test(memoryToken || '')) {
    memoryToken = Array.from(crypto.getRandomValues(new Uint8Array(32)), n => n.toString(16).padStart(2, '0')).join('');
    try { localStorage.setItem(TOKEN_KEY, memoryToken); } catch { /* session only */ }
  }
  return memoryToken;
}
