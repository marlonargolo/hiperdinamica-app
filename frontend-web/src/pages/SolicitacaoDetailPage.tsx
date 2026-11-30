import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getSolicitacao, alterarStatus, processarSolicitacao } from '../services/api';
import toast from 'react-hot-toast';
import { ArrowLeft, Play, Download, Clock, User, MapPin, Zap, FileText, Image, CheckCircle } from 'lucide-react';

const STATUS_COLORS: Record<string, string> = {
  rascunho: 'bg-gray-100 text-gray-700',
  enviada: 'bg-amber-100 text-amber-700',
  em_analise: 'bg-purple-100 text-purple-700',
  documentacao_gerada: 'bg-green-100 text-green-700',
  finalizada: 'bg-blue-100 text-blue-700',
  cancelada: 'bg-red-100 text-red-700',
};

const TIPO_ARQUIVO_LABELS: Record<string, string> = {
  documento_cliente: 'RG/CNH',
  conta_energia: 'Conta de Energia',
  foto_vistoria: 'Vistoria',
  comprovante_endereco: 'Comprovante',
  outro: 'Outro',
};

export default function SolicitacaoDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [sol, setSol] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<'dados' | 'fotos' | 'documentos' | 'historico'>('dados');
  const [processing, setProcessing] = useState(false);

  const load = () => {
    getSolicitacao(Number(id)).then(r => setSol(r.data));
  };

  useEffect(() => { load(); }, [id]);

  const handleProcessar = async () => {
    if (!confirm('Iniciar processamento com IA? Pode levar alguns minutos.')) return;
    setProcessing(true);
    try {
      await processarSolicitacao(Number(id));
      toast.success('Processamento iniciado! Aguarde alguns minutos.');
      setTimeout(load, 5000);
    } catch {
      toast.error('Erro ao iniciar processamento.');
    } finally {
      setProcessing(false);
    }
  };

  const handleFinalizar = async () => {
    try {
      await alterarStatus(Number(id), 'finalizada', 'Finalizado pelo vendedor.');
      toast.success('Solicitação finalizada!');
      load();
    } catch {
      toast.error('Erro ao finalizar.');
    }
  };

  if (!sol) return <div className="p-8 text-center text-gray-400">Carregando...</div>;

  const fotos = sol.arquivos?.filter((a: any) => a.tipo === 'foto_vistoria') || [];
  const docs_cliente = sol.arquivos?.filter((a: any) => a.tipo !== 'foto_vistoria') || [];
  const documentos_gerados = sol.documentos || [];

  const tabs = [
    { id: 'dados', label: 'Dados', icon: <User className="w-4 h-4" /> },
    { id: 'fotos', label: `Fotos (${fotos.length})`, icon: <Image className="w-4 h-4" /> },
    { id: 'documentos', label: `Documentos (${documentos_gerados.length})`, icon: <FileText className="w-4 h-4" /> },
    { id: 'historico', label: 'Histórico', icon: <Clock className="w-4 h-4" /> },
  ];

  return (
    <div className="p-8 max-w-6xl">
      {/* Header */}
      <div className="flex items-start justify-between mb-8">
        <div className="flex items-center gap-4">
          <button onClick={() => navigate(-1)} className="p-2 hover:bg-gray-100 rounded-xl transition-colors">
            <ArrowLeft className="w-5 h-5 text-gray-600" />
          </button>
          <div>
            <div className="flex items-center gap-3 mb-1">
              <h1 className="text-2xl font-bold text-gray-900">{sol.cliente?.nome}</h1>
              <span className={`text-xs px-3 py-1 rounded-full font-semibold ${STATUS_COLORS[sol.status]}`}>
                {sol.status_display}
              </span>
            </div>
            <p className="text-gray-500 text-sm">
              {sol.tipo_display} • {sol.get_tipo_unidade_display || sol.tipo_unidade} •
              {sol.cidade}/BA • {sol.potencia_kw}kW •
              {' '}{new Date(sol.data_criacao).toLocaleDateString('pt-BR')}
            </p>
          </div>
        </div>

        <div className="flex gap-3">
          {sol.status === 'enviada' || sol.status === 'em_analise' ? (
            <button onClick={handleProcessar} disabled={processing || sol.status === 'em_analise'}
              className="flex items-center gap-2 px-5 py-2.5 bg-green-700 hover:bg-green-800 text-white rounded-xl font-medium text-sm transition-colors disabled:opacity-60">
              <Play className="w-4 h-4" />
              {sol.status === 'em_analise' ? 'Processando...' : processing ? 'Iniciando...' : 'Processar com IA'}
            </button>
          ) : null}
          {sol.status === 'documentacao_gerada' && (
            <button onClick={handleFinalizar}
              className="flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-medium text-sm transition-colors">
              <CheckCircle className="w-4 h-4" /> Finalizar
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-gray-100 rounded-xl p-1 mb-6 w-fit">
        {tabs.map(t => (
          <button key={t.id} onClick={() => setActiveTab(t.id as any)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              activeTab === t.id ? 'bg-white text-green-700 shadow-sm' : 'text-gray-600 hover:text-gray-800'
            }`}>
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">

        {/* Dados */}
        {activeTab === 'dados' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Section title="Identificação do Proprietário">
              <Field label="Nome" value={sol.nome_titular} />
              <Field label="CPF/CNPJ" value={sol.cpf_cnpj} />
              <Field label="Telefone" value={sol.telefone} />
              <Field label="E-mail" value={sol.email_cliente} />
            </Section>
            <Section title="Localização">
              <Field label="CEP" value={sol.cep} />
              <Field label="Logradouro" value={`${sol.logradouro}, ${sol.numero}`} />
              <Field label="Bairro" value={sol.bairro} />
              <Field label="Cidade/Estado" value={`${sol.cidade}/${sol.estado}`} />
            </Section>
            <Section title="Projeto Fotovoltaico">
              <Field label="Tipo de Solicitação" value={sol.tipo_display} />
              <Field label="Tipo de Unidade" value={sol.tipo_unidade} />
              <Field label="Potência Desejada" value={sol.potencia_kw ? `${sol.potencia_kw} kW` : '-'} />
              <Field label="Observações" value={sol.observacoes} />
            </Section>
            {sol.dados_extraidos?.doc_info && (
              <Section title="Dados Extraídos pela IA">
                <Field label="Nome (doc)" value={sol.dados_extraidos.doc_info.nome} />
                <Field label="CPF (doc)" value={sol.dados_extraidos.doc_info.cpf} />
                <Field label="Tensão" value={sol.dados_extraidos.bill_info?.tensao} />
                <Field label="Conta Contrato" value={sol.dados_extraidos.bill_info?.conta_contrato} />
                <Field label="N° Medidor" value={sol.dados_extraidos.bill_info?.numero_medidor} />
                <Field label="Transformador" value={sol.dados_extraidos.photo_info?.transformador_identificado} />
                <Field label="Disjuntor rec." value={sol.dados_extraidos.photo_info?.disjuntor_recomendado} />
                <Field label="Conclusão IA" value={sol.dados_extraidos.photo_info?.conclusao_tecnica} />
              </Section>
            )}
          </div>
        )}

        {/* Fotos */}
        {activeTab === 'fotos' && (
          <div>
            {docs_cliente.length > 0 && (
              <div className="mb-6">
                <h3 className="font-semibold text-gray-700 mb-3">Documentos do Cliente</h3>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {docs_cliente.map((a: any) => (
                    <a key={a.id} href={a.url} target="_blank" rel="noreferrer"
                      className="border border-gray-200 rounded-xl overflow-hidden hover:border-green-400 transition-colors group">
                      <div className="aspect-square bg-gray-50 flex items-center justify-center overflow-hidden">
                        <img src={a.url} alt={a.tipo} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                      </div>
                      <div className="p-2 text-center">
                        <p className="text-xs font-medium text-gray-600">{TIPO_ARQUIVO_LABELS[a.tipo] || a.tipo}</p>
                      </div>
                    </a>
                  ))}
                </div>
              </div>
            )}
            <h3 className="font-semibold text-gray-700 mb-3">Fotos de Vistoria ({fotos.length})</h3>
            {fotos.length === 0 ? (
              <p className="text-gray-400 text-sm">Nenhuma foto de vistoria enviada.</p>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {fotos.map((a: any, i: number) => (
                  <a key={a.id} href={a.url} target="_blank" rel="noreferrer"
                    className="border border-gray-200 rounded-xl overflow-hidden hover:border-green-400 transition-colors group">
                    <div className="aspect-square bg-gray-50 overflow-hidden">
                      <img src={a.url} alt={`Foto ${i+1}`} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                    </div>
                    <div className="p-2 text-center">
                      <p className="text-xs text-gray-500">Foto {i+1}{a.descricao && ` • ${a.descricao}`}</p>
                    </div>
                  </a>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Documentos gerados */}
        {activeTab === 'documentos' && (
          <div>
            {documentos_gerados.length === 0 ? (
              <div className="text-center py-12">
                <FileText className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                <p className="text-gray-500">Nenhum documento gerado ainda.</p>
                {sol.status === 'enviada' && (
                  <p className="text-gray-400 text-sm mt-1">Clique em "Processar com IA" para gerar os documentos.</p>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {documentos_gerados.map((d: any) => (
                  <div key={d.id} className="border border-gray-200 rounded-xl p-5">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-green-100 rounded-xl flex items-center justify-center">
                          <FileText className="w-5 h-5 text-green-700" />
                        </div>
                        <div>
                          <h4 className="font-semibold text-gray-800">{d.tipo_display}</h4>
                          <p className="text-xs text-gray-500">{new Date(d.data_geracao).toLocaleString('pt-BR')}</p>
                        </div>
                      </div>
                      {d.pdf_url && (
                        <a href={d.pdf_url} download target="_blank" rel="noreferrer"
                          className="flex items-center gap-2 px-4 py-2 bg-green-700 hover:bg-green-800 text-white rounded-xl text-sm font-medium transition-colors">
                          <Download className="w-4 h-4" /> Download PDF
                        </a>
                      )}
                    </div>
                    {d.conteudo_texto && (
                      <details className="mt-2">
                        <summary className="text-xs text-gray-500 cursor-pointer hover:text-green-600">Ver prévia do conteúdo</summary>
                        <pre className="text-xs text-gray-600 bg-gray-50 p-4 rounded-lg mt-2 whitespace-pre-wrap leading-relaxed max-h-64 overflow-y-auto">
                          {d.conteudo_texto}
                        </pre>
                      </details>
                    )}
                  </div>
                ))}
                {sol.gdrive_folder_url && (
                  <div className="mt-4 p-4 bg-blue-50 rounded-xl border border-blue-100">
                    <p className="text-sm text-blue-700">
                      📂 <a href={sol.gdrive_folder_url} target="_blank" rel="noreferrer" className="underline font-medium">Ver no Google Drive</a>
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Histórico */}
        {activeTab === 'historico' && (
          <div className="space-y-3">
            {(!sol.historico || sol.historico.length === 0) && (
              <p className="text-gray-400 text-sm">Nenhuma alteração registrada.</p>
            )}
            {sol.historico?.map((h: any) => (
              <div key={h.id} className="flex gap-4 p-4 bg-gray-50 rounded-xl">
                <div className="w-2 h-2 mt-2 rounded-full bg-green-500 flex-shrink-0" />
                <div className="flex-1">
                  <p className="text-sm font-medium text-gray-800">
                    {h.status_anterior} → <span className="text-green-700">{h.status_novo}</span>
                  </p>
                  {h.observacao && <p className="text-xs text-gray-500 mt-1">{h.observacao}</p>}
                  <p className="text-xs text-gray-400 mt-1">
                    {h.alterado_por_nome || 'Sistema'} • {new Date(h.data).toLocaleString('pt-BR')}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-gray-50 rounded-xl p-5">
      <h3 className="font-semibold text-gray-700 text-sm uppercase tracking-wide mb-4 text-green-700">{title}</h3>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

function Field({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <p className="text-xs text-gray-500 font-medium">{label}</p>
      <p className="text-sm text-gray-800 font-medium mt-0.5">{value || '—'}</p>
    </div>
  );
}
