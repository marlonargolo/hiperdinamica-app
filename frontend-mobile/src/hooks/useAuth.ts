import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';

interface User { id: number; email: string; nome: string; tipo: string; }

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  setAuth: (user: User, access: string, refresh: string) => Promise<void>;
  logout: () => Promise<void>;
  loadFromStorage: () => Promise<void>;
}

export const useAuth = create<AuthState>((set) => ({
  user: null,
  isAuthenticated: false,
  setAuth: async (user, access, refresh) => {
    await AsyncStorage.multiSet([
      ['access_token', access],
      ['refresh_token', refresh],
      ['user', JSON.stringify(user)],
    ]);
    set({ user, isAuthenticated: true });
  },
  logout: async () => {
    await AsyncStorage.multiRemove(['access_token', 'refresh_token', 'user']);
    set({ user: null, isAuthenticated: false });
  },
  loadFromStorage: async () => {
    const userJson = await AsyncStorage.getItem('user');
    const token = await AsyncStorage.getItem('access_token');
    if (userJson && token) {
      set({ user: JSON.parse(userJson), isAuthenticated: true });
    }
  },
}));
