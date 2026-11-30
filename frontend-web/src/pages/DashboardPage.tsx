import { useEffect, useState } from 'react';
import { getSolicitacoes } from '../services/api';
import { FileText, Clock, CheckCircle, AlertCircle, TrendingUp } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { useNavigate } from 'react-router-dom';

interface Stat { label: string; value: number; icon: React.ReactNode; color: string; bg: string; }

export default function DashboardPage() {
  const [solicitacoes, setSolicitacoes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    getSolicitacoes({ page_size: 100 }).then(r => { setSolicitacoes(r.data.results || []); setLoading(false); });
  }, []);

  const counts = {
    total: solicitacoes.length,
    enviada: solicitacoes.filter(s => s.status === 'enviada').length,
    em_analise: solicitacoes.filter(s => s.status === 'em_analise').length,
    doc_gerada: solicitacoes.filter(s => s.status === 'documentacao_gerada').length,
    finalizada: solicitacoes.filter(s => s.status === 'finalizada').length,
  };

  const stats: Stat[] = [
    { label: 'Total', value: counts.total, icon: <FileText className="w-6 h-6" />, color: 'text-blue-600', bg: 'bg-blue-50' },
    { label: 'Aguardando', value: counts.enviada, icon: <Clock className="w-6 h-6" />, color: 'text-amber-600', bg: 'bg-amber-50' },
    { label: 'Em Análise', value: counts.em_analise, icon: <TrendingUp className="w-6 h-6" />, color: 'text-purple-600', bg: 'bg-purple-50' },
    { label: 'Doc. Gerada', value: counts.doc_gerada, icon: <CheckCircle className="w-6 h-6" />, color: 'text-green-600', bg: 'bg-green-50' },
    { label: 'Finalizadas', value: counts.finalizada, icon: <AlertCircle className="w-6 h-6" />, color: 'text-gray-600', bg: 'bg-gray-100' },
  ];

  const chartData = stats.slice(1).map(s => ({ name: s.label, qtd: s.value }));

  const recentes = solicitacoes.slice(0, 5);

  const statusColors: Record<string, string> = {
    rascunho: 'bg-gray-100 text-gray-700',
    enviada: 'bg-amber-100 text-amber-700',
    em_analise: 'bg-purple-100 text-purple-700',
    documentacao_gerada: 'bg-green-100 text-green-700',
    finalizada: 'bg-blue-100 text-blue-700',
    cancelada: 'bg-red-100 text-red-700',
  };

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-gray-500 text-sm mt-1">Visão geral das vistorias técnicas</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
        {stats.map(s => (
          <div key={s.label} className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100">
            <div className={`w-11 h-11 rounded-xl ${s.bg} ${s.color} flex items-center justify-center mb-3`}>
              {s.icon}
            </div>
            <p className="text-2xl font-bold text-gray-900">{loading ? '...' : s.value}</p>
            <p className="text-xs text-gray-500 mt-1">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        {/* Chart */}
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
          <h2 className="font-semibold text-gray-800 mb-4">Vistorias por Status</h2>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={chartData}>
              <XAxis dataKey="name" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip />
              <Bar dataKey="qtd" fill="#15803D" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Recent */}
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-100">
          <h2 className="font-semibold text-gray-800 mb-4">Vistorias Recentes</h2>
          <div className="space-y-3">
            {recentes.length === 0 && !loading && (
              <p className="text-gray-400 text-sm text-center py-4">Nenhuma vistoria ainda.</p>
            )}
            {recentes.map(s => (
              <div key={s.id} onClick={() => navigate(`/solicitacoes/${s.id}`)}
                className="flex items-center justify-between p-3 rounded-xl hover:bg-gray-50 cursor-pointer transition-colors">
                <div>
                  <p className="text-sm font-medium text-gray-800">{s.cliente_nome}</p>
                  <p className="text-xs text-gray-500">{s.cidade} • {s.potencia_kw}kW • {s.tipo_unidade}</p>
                </div>
                <span className={`text-xs px-2 py-1 rounded-full font-medium ${statusColors[s.status] || 'bg-gray-100 text-gray-600'}`}>
                  {s.status_display}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
