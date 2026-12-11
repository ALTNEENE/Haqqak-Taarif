const STORAGE_KEY = 'haqqak_taarif_token';
const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export function getStoredToken() {
  return localStorage.getItem(STORAGE_KEY);
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(STORAGE_KEY, token);
  } else {
    localStorage.removeItem(STORAGE_KEY);
  }
}

export async function apiRequest(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || 'حدث خطأ أثناء الاتصال بالخادم');
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export function formatSDG(amount) {
  const num = Number(amount || 0);
  return `${num.toLocaleString('ar-SD')} ج.س`;
}

export function formatDateAr(dateStr) {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleString('ar-SD', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
