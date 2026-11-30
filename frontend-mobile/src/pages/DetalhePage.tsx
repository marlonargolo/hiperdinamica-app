import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { getSolicitacao } from '../services/api';
import { COLORS, STATUS_COLORS } from '../utils/theme';

type Tab = 'dados' | 'fotos' | 'docs';

export default function DetalhePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [sol, setSol] = useState<any>(null);
  const [tab, setTab] = useState<Tab>('dados');

  useEffect(() => {
    getSolicitacao(id!).then(r => setSol(r.data)).catch(() =>
      toast.error('Não foi possível carregar os detalhes.')
    );
  }, [id]);

  if (!sol) return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin" />
    </div>
  );

  const sc = STATUS_COLORS[sol.status] || STATUS_COLORS.rascunho;
  const fotos = sol.arquivos?.filter((a: any) => a.tipo === 'foto_vistoria') || [];
  const docs_cli = sol.arquivos?.filter((a: any) => a.tipo !== 'foto_vistoria') || [];
  const docs_gerados = sol.documentos || [];

  const TABS = [
    { id: 'dados', label: 'Dados' },
    { id: 'fotos', label: `Fotos (${fotos.length + docs_cli.length})` },
    { id: 'docs', label: `Docs (${docs_gerados.length})` },
  ];

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Header */}
      <div className="bg-primary pt-safe-top px-4 pb-4 flex items-center gap-3 pt-10">
        <button onClick={() => navigate(-1)}
          className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center text-white font-bold text-lg">
          ‹
        </button>
        <div>
          <p className="text-white font-bold text-base">{sol.nome_titular || sol.cliente_nome}</p>
          <p className="text-white/70 text-xs">Detalhe da Vistoria</p>
        </div>
      </div>

      {/* Status banner */}
      <div className="px-4 py-3 text-center" style={{ backgroundColor: sc.bg }}>
        <p className="text-sm font-bold" style={{ color: sc.text }}>{sc.label}</p>
        {sol.status === 'em_analise' && <p className="text-xs text-gray-500 mt-0.5">⏳ IA processando... aguarde alguns minutos</p>}
        {sol.status === 'documentacao_gerada' && <p className="text-xs text-gray-500 mt-0.5">✅ Documentação disponível na aba Docs</p>}
      </div>

      {/* Tabs */}
      <div className="flex bg-white border-b border-gray-100">
        {TABS.map(t => (
          <button key={t.id} onClick={() => setTab(t.id as Tab)}
            className={`flex-1 py-3 text-sm font-semibold border-b-2 transition-colors ${
              tab === t.id ? 'border-primary text-primary' : 'border-transparent text-gray-400'
            }`}>
            {t.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-4 pb-10">

        {/* Dados */}
        {tab === 'dados' && (
          <div className="space-y-3">
            <InfoCard title="Identificação">
              <Row label="Titular" value={sol.nome_titular} />
              <Row label="CPF/CNPJ" value={sol.cpf_cnpj} />
              <Row label="Telefone" value={sol.telefone} />
              <Row label="E-mail" value={sol.email_cliente} />
            </InfoCard>
            <InfoCard title="Localização">
              <Row label="Endereço" value={`${sol.logradouro || ''}, ${sol.numero || ''}`} />
              <Row label="Bairro" value={sol.bairro} />
              <Row label="Cidade" value={`${sol.cidade || ''}/${sol.estado || ''}`} />
              <Row label="CEP" value={sol.cep} />
            </InfoCard>
            <InfoCard title="Projeto">
              <Row label="Tipo" value={sol.tipo_display} />
              <Row label="Unidade" value={sol.tipo_unidade} />
              <Row label="Potência" value={sol.potencia_kw ? `${sol.potencia_kw} kW` : '-'} />
              <Row label="Obs." value={sol.observacoes} />
            </InfoCard>
            {sol.dados_extraidos?.doc_info?.nome && (
              <InfoCard title="Dados Extraídos pela IA">
                <Row label="Nome (doc)" value={sol.dados_extraidos.doc_info.nome} />
                <Row label="Tensão" value={sol.dados_extraidos.bill_info?.tensao} />
                <Row label="Medidor" value={sol.dados_extraidos.bill_info?.numero_medidor} />
                <Row label="Transformador" value={sol.dados_extraidos.photo_info?.transformador_identificado} />
                <Row label="Disjuntor" value={sol.dados_extraidos.photo_info?.disjuntor_recomendado} />
                <Row label="Conclusão" value={sol.dados_extraidos.photo_info?.conclusao_tecnica} />
              </InfoCard>
            )}
          </div>
        )}

        {/* Fotos */}
        {tab === 'fotos' && (
          <div>
            {docs_cli.length > 0 && (
              <div className="mb-5">
                <p className="text-sm font-bold text-gray-700 mb-3">Documentos do Cliente</p>
                <div className="grid grid-cols-3 gap-2">
                  {docs_cli.map((a: any) => (
                    <a key={a.id} href={a.url} target="_blank" rel="noreferrer" className="block">
                      <img src={a.url} alt="" className="w-full aspect-square rounded-xl object-cover" />
                      <p className="text-xs text-gray-400 text-center mt-1">
                        {a.tipo === 'documento_cliente' ? 'RG/CNH' : 'Conta'}
                      </p>
                    </a>
                  ))}
                </div>
              </div>
            )}
            <p className="text-sm font-bold text-gray-700 mb-3">Fotos de Vistoria ({fotos.length})</p>
            {fotos.length === 0
              ? <p className="text-sm text-gray-400">Nenhuma foto enviada.</p>
              : (
                <div className="grid grid-cols-3 gap-2">
                  {fotos.map((a: any, i: number) => (
                    <a key={a.id} href={a.url} target="_blank" rel="noreferrer" className="block">
                      <img src={a.url} alt="" className="w-full aspect-square rounded-xl object-cover" />
                      <p className="text-xs text-gray-400 text-center mt-1">{a.descricao || `Foto ${i + 1}`}</p>
                    </a>
                  ))}
                </div>
              )
            }
          </div>
        )}

        {/* Docs */}
        {tab === 'docs' && (
          <div>
            {docs_gerados.length === 0 ? (
              <div className="flex flex-col items-center pt-12 text-center">
                <span className="text-5xl mb-3">📄</span>
                <p className="text-base font-semibold text-gray-700">Documentação não gerada ainda.</p>
                {sol.status === 'enviada' && <p className="text-sm text-gray-400 mt-1">Aguarde o processamento.</p>}
                {sol.status === 'em_analise' && <p className="text-sm text-gray-400 mt-1">⏳ Processando com IA...</p>}
              </div>
            ) : (
              <div className="space-y-3">
                {docs_gerados.map((d: any) => (
                  <div key={d.id} className="bg-white rounded-2xl p-4">
                    <div className="flex items-center gap-3 mb-3">
                      <span className="text-3xl">
                        {d.tipo === 'relatorio' ? '📋' : d.tipo === 'lista_materiais' ? '🔧' : '📝'}
                      </span>
                      <div>
                        <p className="text-sm font-bold text-gray-800">{d.tipo_display}</p>
                        <p className="text-xs text-gray-400">{new Date(d.data_geracao).toLocaleString('pt-BR')}</p>
                      </div>
                    </div>
                    {d.pdf_url && (
                      <a href={d.pdf_url} target="_blank" rel="noreferrer"
                        className="block w-full bg-primary text-white text-center font-bold py-3 rounded-xl text-sm mb-2">
                        ⬇️ Download PDF
                      </a>
                    )}
                    {d.conteudo_texto && (
                      <div className="bg-gray-50 rounded-xl p-3">
                        <p className="text-xs text-gray-500 leading-relaxed line-clamp-6">{d.conteudo_texto}</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
            {sol.gdrive_folder_url && (
              <a href={sol.gdrive_folder_url} target="_blank" rel="noreferrer"
                className="mt-4 flex items-center justify-center gap-2 bg-blue-50 text-blue-700 font-bold py-4 rounded-2xl text-sm">
                📂 Ver no Google Drive
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function InfoCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-2xl p-4">
      <p className="text-xs font-bold uppercase tracking-wide mb-3" style={{ color: COLORS.primary }}>{title}</p>
      {children}
    </div>
  );
}

function Row({ label, value }: { label: string; value?: string | null }) {
  return (
    <div className="flex justify-between py-1.5 border-b border-gray-50 last:border-0">
      <span className="text-xs font-semibold text-gray-500">{label}</span>
      <span className="text-xs text-gray-800 max-w-[55%] text-right">{value || '—'}</span>
    </div>
  );
}
