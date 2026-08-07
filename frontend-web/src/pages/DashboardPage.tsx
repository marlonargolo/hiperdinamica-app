import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getSolicitacoes } from '../services/api';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { FileText, Clock, CheckCircle, TrendingUp, ArrowRight, Zap, MapPin } from 'lucide-react';

const STATUS_COLORS: Record<string, { bg: string; text: string; dot: string }> = {
  rascunho:            { bg: 'bg-gray-100',    text: 'text-gray-600',   dot: 'bg-gray-400' },
  enviada:             { bg: 'bg-amber-100',   text: 'text-amber-700',  dot: 'bg-amber-500' },
  em_analise:          { bg: 'bg-violet-100',  text: 'text-violet-700', dot: 'bg-violet-500' },
  documentacao_gerada: { bg: 'bg-emerald-100', text: 'text-emerald-700',dot: 'bg-emerald-500' },
  finalizada:          { bg: 'bg-blue-100',    text: 'text-blue-700',   dot: 'bg-blue-500' },
  cancelada:           { bg: 'bg-red-100',     text: 'text-red-600',    dot: 'bg-red-400' },
};

export default function DashboardPage() {
  const [sols, setSols] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    getSolicitacoes({ page_size: 100 }).then(r => {
      setSols(r.data.results || []);
      setLoading(false);
    });
  }, []);

  const counts = {
    total:    sols.length,
    enviada:  sols.filter(s => s.status === 'enviada').length,
    analise:  sols.filter(s => s.status === 'em_analise').length,
    gerada:   sols.filter(s => s.status === 'documentacao_gerada').length,
    final:    sols.filter(s => s.status === 'finalizada').length,
  };

  const chartData = [
    { name: 'Aguardando', val: counts.enviada,  color: '#F59E0B' },
    { name: 'Em Análise', val: counts.analise,  color: '#8B5CF6' },
    { name: 'Doc. Gerada', val: counts.gerada,  color: '#10B981' },
    { name: 'Finalizada',  val: counts.final,   color: '#3B82F6' },
  ];

  const recentes = sols.slice(0, 6);

  const stats = [
    { label: 'Total de Vistorias', value: counts.total,   icon: <FileText className="w-5 h-5" />, color: 'text-blue-600',    bg: 'bg-blue-50',    border: 'border-blue-100' },
    { label: 'Aguardando Análise', value: counts.enviada, icon: <Clock className="w-5 h-5" />,    color: 'text-amber-600',   bg: 'bg-amber-50',   border: 'border-amber-100' },
    { label: 'Em Processamento',   value: counts.analise, icon: <TrendingUp className="w-5 h-5" />,color: 'text-violet-600', bg: 'bg-violet-50',  border: 'border-violet-100' },
    { label: 'Doc. Gerada',        value: counts.gerada,  icon: <CheckCircle className="w-5 h-5" />,color: 'text-emerald-600',bg: 'bg-emerald-50', border: 'border-emerald-100' },
  ];

  return (
    <div className="min-h-full bg-gray-50">
      {/* Page header */}
      <div className="bg-white border-b border-gray-100 px-4 lg:px-8 py-4 lg:py-6">
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-gray-500 text-sm mt-1">Visão geral das vistorias técnicas fotovoltaicas</p>
      </div>

      <div className="p-4 lg:p-8 space-y-6">
        {/* Stats grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {stats.map(st => (
            <div key={st.label} className={`bg-white rounded-2xl p-6 border ${st.border} shadow-sm`}>
              <div className={`w-10 h-10 rounded-xl ${st.bg} ${st.color} flex items-center justify-center mb-4`}>
                {st.icon}
              </div>
              <p className="text-3xl font-black text-gray-900 mb-1">
                {loading ? <span className="text-gray-200 animate-pulse">—</span> : st.value}
              </p>
              <p className="text-xs text-gray-500 font-medium">{st.label}</p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
          {/* Chart */}
          <div className="lg:col-span-2 bg-white rounded-2xl p-6 border border-gray-100 shadow-sm">
            <h2 className="font-bold text-gray-800 mb-1">Vistorias por Status</h2>
            <p className="text-xs text-gray-400 mb-6">Distribuição atual</p>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={chartData} barSize={32}>
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#9CA3AF' }} axisLine={false} tickLine={false} />
                <YAxis hide />
                <Tooltip
                  contentStyle={{ background: '#1F2937', border: 'none', borderRadius: 12, color: '#fff', fontSize: 12 }}
                  cursor={{ fill: '#F3F4F6' }}
                />
                <Bar dataKey="val" radius={[8, 8, 0, 0]}>
                  {chartData.map((entry, i) => <Cell key={i} fill={entry.color} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Recent */}
          <div className="lg:col-span-3 bg-white rounded-2xl p-6 border border-gray-100 shadow-sm">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h2 className="font-bold text-gray-800">Vistorias Recentes</h2>
                <p className="text-xs text-gray-400 mt-0.5">Últimas solicitações recebidas</p>
              </div>
              <button onClick={() => navigate('/solicitacoes')}
                className="text-xs text-green-700 font-semibold flex items-center gap-1 hover:gap-2 transition-all">
                Ver todas <ArrowRight className="w-3 h-3" />
              </button>
            </div>
            <div className="space-y-2">
              {loading && (
                <div className="space-y-3">
                  {[1,2,3].map(i => <div key={i} className="h-14 bg-gray-100 rounded-xl animate-pulse" />)}
                </div>
              )}
              {!loading && recentes.length === 0 && (
                <div className="text-center py-10">
                  <FileText className="w-10 h-10 text-gray-200 mx-auto mb-3" />
                  <p className="text-gray-400 text-sm">Nenhuma vistoria ainda.</p>
                </div>
              )}
              {recentes.map(sol => {
                const sc = STATUS_COLORS[sol.status] || STATUS_COLORS.rascunho;
                return (
                  <div key={sol.id} onClick={() => navigate(`/solicitacoes/${sol.id}`)}
                    className="flex items-center gap-4 p-3 rounded-xl hover:bg-gray-50 cursor-pointer transition-colors group">
                    <div className="w-10 h-10 bg-green-100 rounded-xl flex items-center justify-center shrink-0 text-lg">
                      {sol.tipo_unidade === 'rural' ? '🌾' : sol.tipo_unidade === 'industrial' ? '🏭' : sol.tipo_unidade === 'comercial' ? '🏪' : '🏠'}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-gray-900 truncate">{sol.cliente_nome}</p>
                      <div className="flex items-center gap-2 mt-0.5">
                        {sol.cidade && <span className="text-xs text-gray-400 flex items-center gap-0.5"><MapPin className="w-3 h-3" />{sol.cidade}</span>}
                        {sol.potencia_kw && <span className="text-xs text-gray-400 flex items-center gap-0.5"><Zap className="w-3 h-3" />{sol.potencia_kw}kW</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={`text-xs px-2.5 py-1 rounded-full font-semibold ${sc.bg} ${sc.text}`}>
                        {sol.status_display}
                      </span>
                      <ArrowRight className="w-4 h-4 text-gray-300 group-hover:text-green-600 transition-colors" />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
