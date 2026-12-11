import { create } from 'zustand';
import { apiRequest, getStoredToken, setStoredToken } from '../lib/api';

const USER_KEY = 'haqqak_taarif_user';

function readStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export const useAuthStore = create((set) => ({
  token: getStoredToken(),
  user: readStoredUser(),
  loading: false,

  setSession: (token, user) => {
    setStoredToken(token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    set({ token, user });
  },

  logout: () => {
    setStoredToken(null);
    localStorage.removeItem(USER_KEY);
    set({ token: null, user: null });
  },

  refreshMe: async () => {
    const token = getStoredToken();
    if (!token) return null;
    set({ loading: true });
    try {
      const data = await apiRequest('/api/auth/me');
      localStorage.setItem(USER_KEY, JSON.stringify(data.user));
      set({ user: data.user, loading: false });
      return data.user;
    } catch {
      setStoredToken(null);
      localStorage.removeItem(USER_KEY);
      set({ token: null, user: null, loading: false });
      return null;
    }
  },
}));
