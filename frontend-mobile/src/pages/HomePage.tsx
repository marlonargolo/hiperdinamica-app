import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { getSolicitacoes } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { STATUS_COLORS } from '../utils/theme';

export default function HomePage() {
  const [solicitacoes, setSolicitacoes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const load = useCallback(async () => {
    try {
      const { data } = await getSolicitacoes();
      setSolicitacoes(data.results || []);
    } catch {
      toast.error('Não foi possível carregar as vistorias.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const stats = {
    total: solicitacoes.length,
    pendentes: solicitacoes.filter(s => s.status === 'enviada').length,
    prontas: solicitacoes.filter(s => s.status === 'documentacao_gerada').length,
  };

  const unitIcon: Record<string, string> = {
    rural: '🌾', industrial: '🏭', comercial: '🏪',
  };

  const handleLogout = () => {
    if (window.confirm('Deseja sair da conta?')) logout();
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Header */}
      <div className="bg-primary pt-safe-top px-5 pb-6">
        <div className="flex items-center justify-between pt-4 mb-5">
          <div>
            <p className="text-2xl font-black text-white">Olá, {user?.nome?.split(' ')[0]}! 👋</p>
            <p className="text-green-200 text-sm mt-0.5">Hiperdinâmica Solar</p>
          </div>
          <button onClick={handleLogout}
            className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center text-white font-black text-lg">
            {user?.nome?.[0]?.toUpperCase() || '?'}
          </button>
        </div>
        <button onClick={() => navigate('/nova-vistoria')}
          className="w-full bg-white/15 border border-white/25 rounded-2xl p-4 flex items-center gap-4 active:scale-95 transition-transform">
          <span className="text-3xl text-white font-thin">+</span>
          <div className="flex-1 text-left">
            <p className="text-white font-black text-base">Nova Solicitação</p>
            <p className="text-white/70 text-xs mt-0.5">Iniciar checklist de vistoria</p>
          </div>
          <span className="text-white/60 text-2xl">→</span>
        </button>
      </div>

      {/* Stats */}
      <div className="flex gap-2.5 px-5 py-5">
        {[
          { label: 'Total', value: stats.total, icon: '📋', color: 'text-blue-800', bg: 'bg-blue-50' },
          { label: 'Aguardando', value: stats.pendentes, icon: '⏳', color: 'text-orange-700', bg: 'bg-orange-50' },
          { label: 'Prontas', value: stats.prontas, icon: '✅', color: 'text-green-800', bg: 'bg-green-50' },
        ].map(s => (
          <div key={s.label} className={`flex-1 ${s.bg} rounded-2xl p-3.5 flex flex-col items-center`}>
            <span className="text-2xl mb-1">{s.icon}</span>
            <span className={`text-2xl font-black ${s.color}`}>{s.value}</span>
            <span className="text-xs text-gray-500 font-semibold mt-0.5">{s.label}</span>
          </div>
        ))}
      </div>

      {/* List */}
      <div className="flex items-center justify-between px-5 mb-2">
        <p className="text-base font-black text-gray-800">Minhas Vistorias</p>
        <button onClick={() => { setRefreshing(true); load(); }}
          className="text-primary text-sm font-semibold">
          {refreshing ? '...' : '↺ Atualizar'}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 pb-8">
        {loading ? (
          <div className="flex justify-center pt-16">
            <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin" />
          </div>
        ) : solicitacoes.length === 0 ? (
          <div className="flex flex-col items-center pt-14 px-10 text-center">
            <span className="text-6xl mb-4">📋</span>
            <p className="text-lg font-bold text-gray-800 mb-1">Nenhuma vistoria ainda</p>
            <p className="text-sm text-gray-500">Toque em "Nova Solicitação" para começar.</p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {solicitacoes.map((item) => {
              const sc = STATUS_COLORS[item.status] || STATUS_COLORS.rascunho;
              return (
                <button key={item.id} onClick={() => navigate(`/vistoria/${item.id}`)}
                  className="w-full bg-white rounded-2xl p-3.5 flex items-center gap-3 shadow-sm active:scale-98 transition-transform text-left">
                  <div className="rounded-xl p-2.5" style={{ backgroundColor: sc.bg }}>
                    <span className="text-2xl">{unitIcon[item.tipo_unidade] || '🏠'}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-0.5">
                      <p className="text-sm font-bold text-gray-800 truncate">{item.cliente_nome}</p>
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full whitespace-nowrap flex-shrink-0"
                        style={{ backgroundColor: sc.bg, color: sc.text }}>{sc.label}</span>
                    </div>
                    <p className="text-xs text-gray-500 mb-1.5">{item.tipo_display} • {item.tipo_unidade}</p>
                    <div className="flex gap-2.5">
                      <span className="text-xs text-gray-400">📍 {item.cidade || '—'}/BA</span>
                      <span className="text-xs text-gray-400">⚡ {item.potencia_kw || '—'}kW</span>
                      <span className="text-xs text-gray-400">📷 {item.total_fotos || 0}</span>
                    </div>
                  </div>
                  <span className="text-gray-300 text-xl">›</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
