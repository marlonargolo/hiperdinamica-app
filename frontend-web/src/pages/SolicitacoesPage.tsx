import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getSolicitacoes } from '../services/api';
import { Search, Filter, MapPin, Zap, Camera, Calendar, ArrowRight, FileText } from 'lucide-react';

const STATUS_OPTS = [
  { value: '', label: 'Todos os status' },
  { value: 'enviada', label: '⏳ Aguardando' },
  { value: 'em_analise', label: '🔄 Em Análise' },
  { value: 'documentacao_gerada', label: '✅ Doc. Gerada' },
  { value: 'finalizada', label: '🏁 Finalizada' },
  { value: 'cancelada', label: '❌ Cancelada' },
];

const STATUS_STYLE: Record<string, string> = {
  rascunho:            'bg-gray-100 text-gray-600',
  enviada:             'bg-amber-100 text-amber-700',
  em_analise:          'bg-violet-100 text-violet-700',
  documentacao_gerada: 'bg-emerald-100 text-emerald-700',
  finalizada:          'bg-blue-100 text-blue-700',
  cancelada:           'bg-red-100 text-red-600',
};

const UNIDADE_ICON: Record<string, string> = {
  residencial: '🏠', comercial: '🏪', industrial: '🏭', rural: '🌾',
};

export default function SolicitacoesPage() {
  const [sols, setSols] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    setLoading(true);
    const params: any = {};
    if (statusFilter) params.status = statusFilter;
    getSolicitacoes(params).then(r => { setSols(r.data.results || []); setLoading(false); });
  }, [statusFilter]);

  const filtered = sols.filter(s =>
    !search ||
    s.cliente_nome?.toLowerCase().includes(search.toLowerCase()) ||
    s.cidade?.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="min-h-full bg-gray-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-100 px-4 lg:px-8 py-4 lg:py-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Vistorias</h1>
            <p className="text-gray-500 text-sm mt-1">{filtered.length} solicitação(ões) encontrada(s)</p>
          </div>
        </div>
      </div>

      <div className="p-4 lg:p-8">
        {/* Filters */}
        <div className="bg-white rounded-2xl p-3 lg:p-4 border border-gray-100 shadow-sm mb-4 flex gap-2 flex-wrap">
          <div className="flex-1 min-w-48 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Buscar por cliente ou cidade..."
              className="w-full pl-9 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-green-500 focus:border-transparent" />
          </div>
          <div className="relative">
            <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)}
              className="pl-9 pr-8 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-green-500 bg-white appearance-none cursor-pointer">
              {STATUS_OPTS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </div>
        </div>

        {/* Cards grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {[1,2,3,4,5,6].map(i => <div key={i} className="h-44 bg-white rounded-2xl animate-pulse border border-gray-100" />)}
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-24 bg-white rounded-2xl border border-gray-100">
            <FileText className="w-14 h-14 text-gray-200 mx-auto mb-4" />
            <p className="text-gray-500 font-semibold text-lg mb-1">Nenhuma vistoria encontrada</p>
            <p className="text-gray-400 text-sm">Tente ajustar os filtros de busca.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {filtered.map(sol => (
              <div key={sol.id} onClick={() => navigate(`/solicitacoes/${sol.id}`)}
                className="bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-md hover:border-green-200 transition-all cursor-pointer group p-5">
                {/* Top row */}
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 bg-green-100 rounded-xl flex items-center justify-center text-xl shrink-0">
                      {UNIDADE_ICON[sol.tipo_unidade] || '🏠'}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-gray-900 truncate">{sol.cliente_nome}</p>
                      <p className="text-xs text-gray-500 mt-0.5">{sol.tipo_display}</p>
                    </div>
                  </div>
                  <span className={`text-xs px-2.5 py-1 rounded-full font-semibold shrink-0 ml-2 ${STATUS_STYLE[sol.status] || 'bg-gray-100 text-gray-600'}`}>
                    {sol.status_display}
                  </span>
                </div>

                {/* Meta */}
                <div className="flex items-center gap-3 mb-4">
                  {sol.cidade && (
                    <span className="flex items-center gap-1 text-xs text-gray-500 bg-gray-50 px-2.5 py-1.5 rounded-lg">
                      <MapPin className="w-3 h-3" /> {sol.cidade}/BA
                    </span>
                  )}
                  {sol.potencia_kw && (
                    <span className="flex items-center gap-1 text-xs text-green-700 bg-green-50 px-2.5 py-1.5 rounded-lg font-semibold">
                      <Zap className="w-3 h-3" /> {sol.potencia_kw} kW
                    </span>
                  )}
                  {sol.total_fotos > 0 && (
                    <span className="flex items-center gap-1 text-xs text-gray-500 bg-gray-50 px-2.5 py-1.5 rounded-lg">
                      <Camera className="w-3 h-3" /> {sol.total_fotos}
                    </span>
                  )}
                </div>

                {/* Footer */}
                <div className="flex items-center justify-between pt-3 border-t border-gray-50">
                  <span className="flex items-center gap-1 text-xs text-gray-400">
                    <Calendar className="w-3 h-3" />
                    {new Date(sol.data_criacao).toLocaleDateString('pt-BR')}
                  </span>
                  <span className="text-xs text-green-700 font-semibold flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    Ver detalhes <ArrowRight className="w-3 h-3" />
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
