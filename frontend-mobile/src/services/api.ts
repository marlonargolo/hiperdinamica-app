import axios from 'axios';

const BASE_URL = import.meta.env.VITE_API_URL || 'http://179.197.68.111:8000/api';

const api = axios.create({ baseURL: BASE_URL });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (r) => r,
  async (error) => {
    if (error.response?.status === 401) {
      const refresh = localStorage.getItem('refresh_token');
      if (refresh) {
        try {
          const { data } = await axios.post(`${BASE_URL}/auth/refresh/`, { refresh });
          localStorage.setItem('access_token', data.access);
          error.config.headers.Authorization = `Bearer ${data.access}`;
          return api(error.config);
        } catch {
          localStorage.clear();
          window.location.href = '/login';
        }
      }
    }
    return Promise.reject(error);
  }
);

export default api;

export const login = (email: string, password: string) =>
  api.post('/auth/login/', { email, password });

export const getSolicitacoes = (params?: any) => api.get('/solicitacoes/', { params });
export const getSolicitacao = (id: number | string) => api.get(`/solicitacoes/${id}/`);
export const createSolicitacao = (data: any) => api.post('/solicitacoes/', data);

export const uploadArquivo = async (
  solicitacaoId: number,
  file: File,
  tipo: string,
  descricao?: string,
  ordem?: number
) => {
  const formData = new FormData();
  formData.append('arquivo', file);
  formData.append('tipo', tipo);
  if (descricao) formData.append('descricao', descricao);
  if (ordem !== undefined) formData.append('ordem', String(ordem));
  return api.post(`/solicitacoes/${solicitacaoId}/upload/`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
};
