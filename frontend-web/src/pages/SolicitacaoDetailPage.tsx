import React from 'react';
import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getSolicitacao, alterarStatus, processarSolicitacao } from '../services/api';
import toast from 'react-hot-toast';
import {
  ArrowLeft, Play, Download, Clock, User, MapPin, Zap,
  FileText, Image as ImageIcon, CheckCircle, RefreshCw, ExternalLink, AlertTriangle,
} from 'lucide-react';

const STATUS_COLORS: Record<string, { bg: string; text: string; dot: string }> = {
  rascunho:            { bg: 'bg-gray-100',    text: 'text-gray-700',   dot: 'bg-gray-400' },
  enviada:             { bg: 'bg-amber-100',   text: 'text-amber-700',  dot: 'bg-amber-500' },
  em_analise:          { bg: 'bg-purple-100',  text: 'text-purple-700', dot: 'bg-purple-500' },
  documentacao_gerada: { bg: 'bg-green-100',   text: 'text-green-700',  dot: 'bg-green-500' },
  finalizada:          { bg: 'bg-blue-100',    text: 'text-blue-700',   dot: 'bg-blue-500' },
  cancelada:           { bg: 'bg-red-100',     text: 'text-red-700',    dot: 'bg-red-400' },
};

const TIPO_LABELS: Record<string, string> = {
  documento_cliente: 'RG / CNH',
  conta_energia: 'Conta de Energia',
  foto_vistoria: 'Vistoria',
  comprovante_endereco: 'Comprovante',
  outro: 'Outro',
};

// Componente de imagem com fallback e lightbox
function PhotoThumb({ url, label, size = 'md' }: { url?: string; label?: string; size?: 'sm' | 'md' | 'lg' }) {
  const [err, setErr] = useState(false);
  const [open, setOpen] = useState(false);
  const dim = size === 'sm' ? 'h-20 w-20' : size === 'lg' ? 'h-56 w-full' : 'h-36 w-full';
  const isPdf = url?.toLowerCase().endsWith('.pdf');

  if (!url) {
    return (
      <div className={`${dim} rounded-xl bg-gray-100 flex flex-col items-center justify-center gap-1`}>
        <ImageIcon className="w-6 h-6 text-gray-300" />
        {label && <span className="text-xs text-gray-400 text-center px-1 leading-tight">{label}</span>}
      </div>
    );
  }

  if (isPdf) {
    return (
      <a href={url} target="_blank" rel="noreferrer"
        className={`${dim} rounded-xl bg-red-50 border-2 border-red-100 flex flex-col items-center justify-center gap-2 cursor-pointer hover:bg-red-100 transition-colors group no-underline`}>
        <span className="text-4xl">📄</span>
        <span className="text-xs text-red-600 font-semibold text-center px-2 leading-tight">{label || 'PDF'}</span>
        <span className="text-xs text-red-400 flex items-center gap-1">
          <ExternalLink className="w-3 h-3" /> Abrir PDF
        </span>
      </a>
    );
  }

  if (err) {
    return (
      <a href={url} target="_blank" rel="noreferrer"
        className={`${dim} rounded-xl bg-gray-50 border border-gray-200 flex flex-col items-center justify-center gap-1 hover:bg-gray-100 transition-colors`}>
        <ImageIcon className="w-6 h-6 text-gray-300" />
        {label && <span className="text-xs text-gray-400 text-center px-1">{label}</span>}
        <span className="text-xs text-blue-500 flex items-center gap-1"><ExternalLink className="w-3 h-3" /> Abrir</span>
      </a>
    );
  }

  return (
    <>
      <div className={`${dim} relative rounded-xl overflow-hidden cursor-pointer group`} onClick={() => setOpen(true)}>
        <img src={url} alt={label || 'foto'}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          onError={() => setErr(true)} />
        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center">
          <ExternalLink className="w-5 h-5 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
        </div>
      </div>
      {open && (
        <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4" onClick={() => setOpen(false)}>
          <img src={url} alt={label} className="max-h-[90vh] max-w-[90vw] rounded-xl object-contain" />
          <button className="absolute top-4 right-4 text-white text-2xl font-bold bg-black/40 w-10 h-10 rounded-full flex items-center justify-center" onClick={() => setOpen(false)}>✕</button>
          {label && <p className="absolute bottom-6 text-white text-sm bg-black/50 px-4 py-2 rounded-full">{label}</p>}
        </div>
      )}
    </>
  );
}

function MapsEmbed({ lat, lng, address }: { lat: string; lng: string; address?: string }) {
  const MAPS_KEY = 'AIzaSyDPzccMHQgM03zWlof_gE9K0hnTWTAwl0o';
  const [useOSM, setUseOSM] = React.useState(false);
  const satelliteUrl = `https://www.google.com/maps/embed/v1/view?key=${MAPS_KEY}&center=${lat},${lng}&zoom=19&maptype=satellite`;
  const osmUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${parseFloat(lng)-0.003},${parseFloat(lat)-0.003},${parseFloat(lng)+0.003},${parseFloat(lat)+0.003}&layer=mapnik&marker=${lat},${lng}`;
  const mapsUrl = `https://maps.google.com/?q=${lat},${lng}`;
  return (
    <div className="rounded-xl overflow-hidden border border-gray-200 mt-2">
      <iframe
        title="Localização Satélite"
        width="100%" height="260"
        loading="lazy"
        style={{ border: 0 }}
        src={useOSM ? osmUrl : satelliteUrl}
        onError={() => setUseOSM(true)}
      />
      <div className="px-3 py-2 bg-gray-50 flex items-center justify-between">
        <span className="text-xs text-gray-500 truncate">{address || `${lat}, ${lng}`}</span>
        <div className="flex items-center gap-3 ml-2 shrink-0">
          <button onClick={() => setUseOSM(!useOSM)}
            className="text-xs text-gray-500 hover:text-green-700 font-medium">
            {useOSM ? '🛰️ Satélite' : '🗺️ Mapa'}
          </button>
          <a href={mapsUrl} target="_blank" rel="noreferrer"
            className="text-xs text-green-700 font-semibold flex items-center gap-1">
            <ExternalLink className="w-3 h-3" /> Abrir Maps
          </a>
        </div>
      </div>
    </div>
  );
}

export default function SolicitacaoDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [sol, setSol] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<'dados' | 'fotos' | 'documentos' | 'historico'>('dados');
  const [processing, setProcessing] = useState(false);
  const [polling, setPolling] = useState(false);

  const load = useCallback(() => {
    getSolicitacao(Number(id)).then(r => setSol(r.data));
  }, [id]);

  useEffect(() => { load(); }, [load]);

  // Poll while em_analise
  useEffect(() => {
    if (sol?.status === 'em_analise' && !polling) {
      setPolling(true);
      const t = setInterval(() => {
        getSolicitacao(Number(id)).then(r => {
          setSol(r.data);
          if (r.data.status !== 'em_analise') { clearInterval(t); setPolling(false); toast.success('Documentação gerada com sucesso!'); }
        });
      }, 8000);
      return () => clearInterval(t);
    }
  }, [sol?.status, id]);

  const handleProcessar = async () => {
    if (!confirm('Iniciar processamento com IA? Pode levar alguns minutos.')) return;
    setProcessing(true);
    try {
      await processarSolicitacao(Number(id));
      toast.success('Processamento iniciado! Aguardando resultado...');
      load();
    } catch { toast.error('Erro ao iniciar processamento.'); }
    finally { setProcessing(false); }
  };

  const handleFinalizar = async () => {
    try {
      await alterarStatus(Number(id), 'finalizada', 'Finalizado pelo vendedor.');
      toast.success('Solicitação finalizada!'); load();
    } catch { toast.error('Erro ao finalizar.'); }
  };

  if (!sol) return (
    <div className="flex items-center justify-center h-full">
      <div className="flex flex-col items-center gap-3">
        <RefreshCw className="w-8 h-8 text-green-700 animate-spin" />
        <p className="text-gray-500 text-sm">Carregando vistoria...</p>
      </div>
    </div>
  );

  const sc = STATUS_COLORS[sol.status] || STATUS_COLORS.rascunho;
  const fotos_vistoria = sol.arquivos?.filter((a: any) => a.tipo === 'foto_vistoria') || [];
  const docs_cliente = sol.arquivos?.filter((a: any) => a.tipo !== 'foto_vistoria') || [];
  const docs_gerados = sol.documentos || [];

  const tabs = [
    { id: 'dados',      label: 'Dados',        icon: <User className="w-4 h-4" /> },
    { id: 'fotos',      label: `Fotos (${fotos_vistoria.length + docs_cliente.length})`, icon: <ImageIcon className="w-4 h-4" /> },
    { id: 'documentos', label: `Documentos (${docs_gerados.length})`, icon: <FileText className="w-4 h-4" /> },
    { id: 'historico',  label: 'Histórico',    icon: <Clock className="w-4 h-4" /> },
  ];

  return (
    <div className="flex flex-col h-full">
      {/* Top bar */}
      <div className="bg-white border-b border-gray-100 px-4 lg:px-8 py-3 lg:py-4 flex items-start justify-between gap-2">
        <div className="flex items-center gap-4">
          <button onClick={() => navigate(-1)} className="p-2 hover:bg-gray-100 rounded-xl transition-colors">
            <ArrowLeft className="w-5 h-5 text-gray-600" />
          </button>
          <div>
            <div className="flex items-center gap-3 mb-1">
              <h1 className="text-base lg:text-xl font-bold text-gray-900 truncate">{sol.cliente?.nome}</h1>
              <span className={`inline-flex items-center gap-1.5 text-xs px-3 py-1 rounded-full font-semibold ${sc.bg} ${sc.text}`}>
                <span className={`w-1.5 h-1.5 rounded-full ${sc.dot}`} />
                {sol.status_display}
              </span>
              {polling && (
                <span className="inline-flex items-center gap-1 text-xs text-purple-600 bg-purple-50 px-2 py-1 rounded-full">
                  <RefreshCw className="w-3 h-3 animate-spin" /> Processando IA...
                </span>
              )}
            </div>
            <p className="text-gray-500 text-sm">
              {sol.tipo_display} • {sol.tipo_unidade}
              {sol.cidade && <> • <MapPin className="w-3 h-3 inline" /> {sol.cidade}/BA</>}
              {sol.potencia_kw && <> • <Zap className="w-3 h-3 inline text-green-600" /> {sol.potencia_kw}kW</>}
              {' '}• {new Date(sol.data_criacao).toLocaleDateString('pt-BR')}
            </p>
          </div>
        </div>

        <div className="flex gap-2 shrink-0 flex-wrap justify-end">
          {sol.status === 'documentacao_gerada' && (
            <button onClick={handleFinalizar}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-medium text-sm transition-colors">
              <CheckCircle className="w-4 h-4" /> Finalizar
            </button>
          )}
          {['enviada', 'documentacao_gerada'].includes(sol.status) && (
            <button onClick={handleProcessar} disabled={processing || sol.status === 'em_analise'}
              className="flex items-center gap-2 px-4 py-2 bg-green-700 hover:bg-green-800 text-white rounded-xl font-medium text-sm transition-colors disabled:opacity-50">
              <Play className="w-4 h-4" />
              {sol.status === 'documentacao_gerada' ? 'Reprocessar' : processing ? 'Iniciando...' : 'Processar com IA'}
            </button>
          )}
        </div>
      </div>

      {/* em_analise banner */}
      {sol.status === 'em_analise' && (
        <div className="bg-purple-50 border-b border-purple-100 px-8 py-3 flex items-center gap-3">
          <RefreshCw className="w-4 h-4 text-purple-600 animate-spin shrink-0" />
          <p className="text-purple-700 text-sm font-medium">IA processando as imagens e gerando os documentos... Isso pode levar 2–3 minutos.</p>
        </div>
      )}

      {/* Tabs */}
      <div className="bg-white border-b border-gray-100 px-2 lg:px-8 overflow-x-auto">
        <div className="flex gap-1 min-w-max">
          {tabs.map(t => (
            <button key={t.id} onClick={() => setActiveTab(t.id as any)}
              className={`flex items-center gap-2 px-4 py-3.5 text-sm font-medium border-b-2 transition-colors ${
                activeTab === t.id ? 'border-green-700 text-green-700' : 'border-transparent text-gray-500 hover:text-gray-800'
              }`}>
              {t.icon} {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-auto p-4 lg:p-8">

        {/* DADOS */}
        {activeTab === 'dados' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Section title="👤 Identificação do Proprietário">
              <Field label="Nome" value={sol.nome_titular} />
              <Field label="CPF / CNPJ" value={sol.cpf_cnpj} />
              <Field label="Telefone" value={sol.telefone} />
              <Field label="E-mail" value={sol.email_cliente} />
            </Section>
            <Section title="📍 Localização">
              <Field label="CEP" value={sol.cep} />
              <Field label="Endereço" value={`${sol.logradouro || ''}${sol.numero ? ', ' + sol.numero : ''}`} />
              <Field label="Bairro" value={sol.bairro} />
              <Field label="Cidade / Estado" value={sol.cidade ? `${sol.cidade}/${sol.estado}` : null} />
              {sol.latitude && sol.longitude && (
                <div className="mt-3 col-span-2">
                  <MapsEmbed lat={sol.latitude} lng={sol.longitude} address={sol.maps_endereco_formatado} />
                </div>
              )}
            </Section>
            <Section title="⚡ Projeto Fotovoltaico">
              <Field label="Tipo de Solicitação" value={sol.tipo_display} />
              <Field label="Tipo de Unidade" value={sol.tipo_unidade} />
              <Field label="Potência Desejada" value={sol.potencia_kw ? `${sol.potencia_kw} kW` : null} />
              <Field label="Observações" value={sol.observacoes} multiline />
            </Section>
            {sol.dados_extraidos?.doc_info?.nome && (
              <Section title="🤖 Dados Extraídos pela IA">
                <Field label="Nome (Documento)" value={sol.dados_extraidos.doc_info?.nome} />
                <Field label="CPF" value={sol.dados_extraidos.doc_info?.cpf} />
                <Field label="Tensão" value={sol.dados_extraidos.bill_info?.tensao} />
                <Field label="Conta Contrato" value={sol.dados_extraidos.bill_info?.conta_contrato} />
                <Field label="Nº Medidor" value={sol.dados_extraidos.bill_info?.numero_medidor} />
                <Field label="Transformador" value={sol.dados_extraidos.photo_info?.transformador_identificado} />
                <Field label="Disjuntor rec." value={sol.dados_extraidos.photo_info?.disjuntor_recomendado} />
                <Field label="Padrão rec." value={sol.dados_extraidos.photo_info?.tipo_padrao_recomendado} />
                <Field label="Conclusão IA" value={sol.dados_extraidos.photo_info?.conclusao_tecnica} multiline />
              </Section>
            )}
          </div>
        )}

        {/* FOTOS */}
        {activeTab === 'fotos' && (
          <div className="max-w-5xl">
            {docs_cliente.length > 0 && (
              <div className="mb-8">
                <h3 className="font-semibold text-gray-700 mb-4 flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-green-600" /> Documentos do Cliente
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {docs_cliente.map((a: any) => (
                    <div key={a.id} className="space-y-2">
                      <PhotoThumb url={a.url} label={TIPO_LABELS[a.tipo] || a.tipo} size="lg" />
                      <p className="text-xs text-center text-gray-500 font-medium">{TIPO_LABELS[a.tipo] || a.tipo}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div>
              <h3 className="font-semibold text-gray-700 mb-4 flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-green-600" />
                Fotos de Vistoria ({fotos_vistoria.length})
              </h3>
              {fotos_vistoria.length === 0 ? (
                <div className="text-center py-16 text-gray-400">
                  <ImageIcon className="w-12 h-12 mx-auto mb-3 text-gray-300" />
                  <p>Nenhuma foto de vistoria enviada.</p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                  {fotos_vistoria.map((a: any, i: number) => (
                    <div key={a.id} className="space-y-2">
                      <PhotoThumb url={a.url} label={a.descricao || `Foto ${i + 1}`} size="lg" />
                      <p className="text-xs text-center text-gray-500 font-medium" title={a.url}>
                        {a.descricao || `Foto ${i + 1}`}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {/* Mapa estático se tiver coordenadas */}
              {sol.latitude && sol.longitude && (
                <div className="mt-8">
                  <h3 className="font-semibold text-gray-700 mb-4 flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-green-600" /> Localização (Vista Aérea)
                  </h3>
                  <MapsEmbed lat={sol.latitude} lng={sol.longitude} address={sol.maps_endereco_formatado} />
                </div>
              )}
            </div>
          </div>
        )}

        {/* DOCUMENTOS GERADOS */}
        {activeTab === 'documentos' && (
          <div className="max-w-3xl">
            {docs_gerados.length === 0 ? (
              <div className="text-center py-20">
                <FileText className="w-14 h-14 mx-auto mb-4 text-gray-200" />
                <p className="text-gray-500 font-semibold text-lg mb-2">Nenhum documento gerado</p>
                <p className="text-gray-400 text-sm">
                  {sol.status === 'enviada' ? 'Clique em "Processar com IA" para gerar os documentos técnicos.' :
                   sol.status === 'em_analise' ? 'A IA está processando... aguarde.' :
                   'Nenhum documento disponível.'}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {docs_gerados.map((d: any) => (
                  <div key={d.id} className="bg-white rounded-2xl border border-gray-100 p-6 shadow-sm">
                    <div className="flex items-center justify-between mb-4">
                      <div className="flex items-center gap-3">
                        <div className="w-11 h-11 bg-green-100 rounded-xl flex items-center justify-center text-xl">
                          {d.tipo === 'relatorio' ? '📋' : d.tipo === 'lista_materiais' ? '🔧' : '📝'}
                        </div>
                        <div>
                          <h4 className="font-bold text-gray-900">{d.tipo_display}</h4>
                          <p className="text-xs text-gray-400">{new Date(d.data_geracao).toLocaleString('pt-BR')}</p>
                        </div>
                      </div>
                      {d.pdf_url && (
                        <a href={d.pdf_url} download target="_blank" rel="noreferrer"
                          className="flex items-center gap-2 px-4 py-2 bg-green-700 hover:bg-green-800 text-white rounded-xl text-sm font-semibold transition-colors">
                          <Download className="w-4 h-4" /> Baixar PDF
                        </a>
                      )}
                    </div>
                    {d.conteudo_texto && (
                      <details className="mt-2">
                        <summary className="text-xs text-gray-400 cursor-pointer hover:text-green-700 select-none">Visualizar conteúdo</summary>
                        <pre className="text-xs text-gray-600 bg-gray-50 rounded-xl p-4 mt-3 whitespace-pre-wrap leading-relaxed max-h-72 overflow-y-auto font-mono">
                          {d.conteudo_texto}
                        </pre>
                      </details>
                    )}
                  </div>
                ))}
                {sol.gdrive_folder_url && (
                  <a href={sol.gdrive_folder_url} target="_blank" rel="noreferrer"
                    className="flex items-center gap-2 px-4 py-3 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-xl text-sm font-semibold transition-colors border border-blue-100">
                    <ExternalLink className="w-4 h-4" /> Ver no Google Drive
                  </a>
                )}
              </div>
            )}
          </div>
        )}

        {/* HISTÓRICO */}
        {activeTab === 'historico' && (
          <div className="max-w-2xl">
            {(!sol.historico || sol.historico.length === 0) ? (
              <p className="text-gray-400 text-sm">Nenhuma alteração registrada.</p>
            ) : (
              <div className="relative">
                <div className="absolute left-4 top-0 bottom-0 w-0.5 bg-gray-100" />
                {sol.historico.map((h: any) => (
                  <div key={h.id} className="flex gap-4 mb-6 relative">
                    <div className="w-8 h-8 rounded-full bg-green-100 border-2 border-white flex items-center justify-center shrink-0 relative z-10">
                      <span className="w-2 h-2 rounded-full bg-green-600" />
                    </div>
                    <div className="flex-1 bg-white rounded-xl p-4 border border-gray-100 shadow-sm">
                      <p className="text-sm font-semibold text-gray-800">
                        <span className="text-gray-400">{h.status_anterior}</span>
                        {' '}→{' '}
                        <span className="text-green-700">{h.status_novo}</span>
                      </p>
                      {h.observacao && <p className="text-xs text-gray-500 mt-1">{h.observacao}</p>}
                      <p className="text-xs text-gray-400 mt-2">
                        {h.alterado_por_nome || 'Sistema'} • {new Date(h.data).toLocaleString('pt-BR')}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-2xl p-6 border border-gray-100 shadow-sm">
      <h3 className="text-xs font-bold text-green-700 uppercase tracking-widest mb-5">{title}</h3>
      <div className="space-y-3">{children}</div>
    </div>
  );
}

function Field({ label, value, multiline }: { label: string; value?: string | null; multiline?: boolean }) {
  return (
    <div className={multiline ? 'col-span-2' : ''}>
      <p className="text-xs text-gray-400 font-semibold mb-0.5">{label}</p>
      <p className={`text-sm text-gray-800 font-medium ${multiline ? 'whitespace-pre-wrap leading-relaxed' : ''}`}>{value || '—'}</p>
    </div>
  );
}
