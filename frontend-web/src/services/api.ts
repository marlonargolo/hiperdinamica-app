import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:8000/api',
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('access_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (r) => r,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && !original._retry) {
      original._retry = true;
      try {
        const refresh = localStorage.getItem('refresh_token');
        const { data } = await axios.post(
          `${api.defaults.baseURL}/auth/refresh/`,
          { refresh }
        );
        localStorage.setItem('access_token', data.access);
        original.headers.Authorization = `Bearer ${data.access}`;
        return api(original);
      } catch {
        localStorage.clear();
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export default api;

// Auth
export const login = (email: string, password: string) =>
  api.post('/auth/login/', { email, password });
export const register = (data: any) => api.post('/users/register/', data);

// Solicitações
export const getSolicitacoes = (params?: any) => api.get('/solicitacoes/', { params });
export const getSolicitacao = (id: number) => api.get(`/solicitacoes/${id}/`);
export const createSolicitacao = (data: any) => api.post('/solicitacoes/', data);
export const updateSolicitacao = (id: number, data: any) => api.patch(`/solicitacoes/${id}/`, data);
export const uploadArquivo = (id: number, formData: FormData) =>
  api.post(`/solicitacoes/${id}/upload/`, formData, { headers: { 'Content-Type': 'multipart/form-data' } });
export const alterarStatus = (id: number, status: string, observacao?: string) =>
  api.post(`/solicitacoes/${id}/alterar-status/`, { status, observacao });
export const processarSolicitacao = (id: number) =>
  api.post(`/solicitacoes/${id}/processar/`);

// Documentos
export const getDocumentos = (solicitacaoId?: number) =>
  api.get('/documentos/', { params: solicitacaoId ? { solicitacao: solicitacaoId } : {} });
