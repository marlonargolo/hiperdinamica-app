import { create } from 'zustand';

interface User { id: number; email: string; nome: string; tipo: string; }

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  setAuth: (user: User, access: string, refresh: string) => void;
  logout: () => void;
  loadFromStorage: () => void;
}

export const useAuth = create<AuthState>((set) => ({
  user: null,
  isAuthenticated: false,
  setAuth: (user, access, refresh) => {
    localStorage.setItem('access_token', access);
    localStorage.setItem('refresh_token', refresh);
    localStorage.setItem('user', JSON.stringify(user));
    set({ user, isAuthenticated: true });
  },
  logout: () => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('user');
    set({ user: null, isAuthenticated: false });
  },
  loadFromStorage: () => {
    try {
      const userJson = localStorage.getItem('user');
      const token = localStorage.getItem('access_token');
      if (userJson && token) set({ user: JSON.parse(userJson), isAuthenticated: true });
    } catch {}
  },
}));
