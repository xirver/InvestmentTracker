const BASE = '/api';

function getToken() {
  return localStorage.getItem('auth_token');
}

function authHeaders() {
  const token = getToken();
  return token ? { 'Authorization': `Bearer ${token}` } : {};
}

async function apiFetch(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...authHeaders(), ...options.headers },
  });
  if (res.status === 401) {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('auth_username');
    window.dispatchEvent(new Event('auth:logout'));
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Errore ${res.status}`);
  }
  return res.json();
}

// ── Auth ──────────────────────────────────────────────────────────────────

export async function login(username, password) {
  const data = await apiFetch(`${BASE}/auth/login`, {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
  localStorage.setItem('auth_token', data.token);
  localStorage.setItem('auth_username', data.username);
  return data;
}

export async function register(username, password) {
  const data = await apiFetch(`${BASE}/auth/register`, {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
  localStorage.setItem('auth_token', data.token);
  localStorage.setItem('auth_username', data.username);
  return data;
}

export function logout() {
  localStorage.removeItem('auth_token');
  localStorage.removeItem('auth_username');
}

export function getSavedUsername() {
  return localStorage.getItem('auth_username');
}

export function isAuthenticated() {
  return !!getToken();
}

// ── Portfolio ─────────────────────────────────────────────────────────────

export async function getPortfolio() {
  return apiFetch(`${BASE}/portfolio`);
}

export async function addTransaction(tx) {
  return apiFetch(`${BASE}/transactions`, { method: 'POST', body: JSON.stringify(tx) });
}

export async function updateTransaction(id, tx) {
  return apiFetch(`${BASE}/transactions/${id}`, { method: 'PUT', body: JSON.stringify(tx) });
}

export async function deleteTransaction(id) {
  return apiFetch(`${BASE}/transactions/${id}`, { method: 'DELETE' });
}

export async function savePreferences(prefs) {
  return apiFetch(`${BASE}/preferences`, { method: 'PUT', body: JSON.stringify(prefs) });
}

export async function refreshPrices() {
  return apiFetch(`${BASE}/prices/refresh`, { method: 'POST' });
}

export async function fetchQuote(symbol) {
  return apiFetch(`/api/prices/quote?symbol=${encodeURIComponent(symbol)}`);
}

export async function updateAssetPrice(symbol, price, name, yahooSymbol) {
  return apiFetch(`${BASE}/assets/${encodeURIComponent(symbol)}/price`, {
    method: 'PUT',
    body: JSON.stringify({ price, name, yahooSymbol }),
  });
}