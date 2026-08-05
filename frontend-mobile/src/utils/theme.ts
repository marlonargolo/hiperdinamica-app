export const COLORS = {
  primary: '#1A7A2E',
  primaryLight: '#E8F5E9',
  primaryDark: '#155724',
  secondary: '#43A047',
  accent: '#FFB300',
  background: '#F5F7F5',
  card: '#FFFFFF',
  text: '#1A1A1A',
  textSecondary: '#666666',
  border: '#E0E0E0',
  success: '#2E7D32',
  warning: '#F57C00',
  danger: '#C62828',
  info: '#1565C0',
};

export const STATUS_COLORS: Record<string, { bg: string; text: string; label: string }> = {
  rascunho: { bg: '#F5F5F5', text: '#666', label: 'Rascunho' },
  enviada: { bg: '#FFF8E1', text: '#F57C00', label: 'Aguardando' },
  em_analise: { bg: '#EDE7F6', text: '#6A1B9A', label: 'Em Análise' },
  documentacao_gerada: { bg: '#E8F5E9', text: '#2E7D32', label: 'Doc. Gerada' },
  finalizada: { bg: '#E3F2FD', text: '#1565C0', label: 'Finalizada' },
  cancelada: { bg: '#FFEBEE', text: '#C62828', label: 'Cancelada' },
};
