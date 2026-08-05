import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

const BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'http://179.197.68.111:8000/api';

const api = axios.create({ baseURL: BASE_URL });

api.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem('access_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (r) => r,
  async (error) => {
    if (error.response?.status === 401) {
      const refresh = await AsyncStorage.getItem('refresh_token');
      if (refresh) {
        try {
          const { data } = await axios.post(`${BASE_URL}/auth/refresh/`, { refresh });
          await AsyncStorage.setItem('access_token', data.access);
          error.config.headers.Authorization = `Bearer ${data.access}`;
          return api(error.config);
        } catch {
          await AsyncStorage.clear();
        }
      }
    }
    return Promise.reject(error);
  }
);

export default api;

export const login = (email: string, password: string) =>
  api.post('/auth/login/', { email, password });
export const register = (data: any) => api.post('/users/register/', data);
export const getProfile = () => api.get('/users/profile/');
export const updateFCMToken = (fcm_token: string) => api.post('/users/fcm-token/', { fcm_token });

export const getSolicitacoes = (params?: any) => api.get('/solicitacoes/', { params });
export const getSolicitacao = (id: number) => api.get(`/solicitacoes/${id}/`);
export const createSolicitacao = (data: any) => api.post('/solicitacoes/', data);

export const uploadArquivo = async (solicitacaoId: number, uri: string, tipo: string, descricao?: string, ordem?: number) => {
  const formData = new FormData();
  const filename = uri.split('/').pop() || 'arquivo.jpg';
  const match = /\.(\w+)$/.exec(filename);
  const type = match ? `image/${match[1].toLowerCase()}` : 'image/jpeg';
  formData.append('arquivo', { uri, name: filename, type } as any);
  formData.append('tipo', tipo);
  if (descricao) formData.append('descricao', descricao);
  if (ordem !== undefined) formData.append('ordem', String(ordem));
  return api.post(`/solicitacoes/${solicitacaoId}/upload/`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
};

export const getDocumentos = () => api.get('/documentos/');
