import { useState, useRef, useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { createSolicitacao, uploadArquivo } from '../services/api';
import { COLORS } from '../utils/theme';

const FOTO_STEPS = [
  { id: 'vista_aerea', label: 'Vista Aérea', desc: 'Marque o ponto exato no mapa de satélite.', icon: '🛰️', useMaps: true },
  { id: 'frente', label: 'Frente do Imóvel', desc: 'Fachada principal com portão/entrada visível.', icon: '🏠' },
  { id: 'lateral', label: 'Lateral do Imóvel', desc: 'Lateral esquerda ou direita mostrando o entorno.', icon: '🔲' },
  { id: 'quadro', label: 'Quadro de Distribuição', desc: 'QD com tampa aberta mostrando os disjuntores.', icon: '⚡' },
  { id: 'medidor', label: 'Medidor de Energia', desc: 'Medidor instalado (padrão Coelba), número visível.', icon: '🔌' },
  { id: 'entrada', label: 'Entrada de Energia', desc: 'Poste e ramal de ligação.', icon: '🏗️' },
  { id: 'poste', label: 'Poste de Ligação', desc: 'Poste de onde sai a ligação para o imóvel (se aéreo).', icon: '🪝' },
  { id: 'transformador', label: 'Transformador', desc: 'Transformador mais próximo com placa de identificação visível.', icon: '🔋' },
  { id: 'cobertura', label: 'Cobertura – Detalhe', desc: 'Telhas e estrutura do telhado.', icon: '🏚️' },
  { id: 'interior', label: 'Interior', desc: 'Espaço interno e possíveis obstáculos.', icon: '🏢' },
  { id: 'sombreamento', label: 'Sombreamentos', desc: 'Árvores, construções ou objetos que gerem sombra.', icon: '🌳' },
];

const DOC_STEPS = [
  { id: 'conta_energia', label: 'Conta de Energia', desc: 'Foto ou PDF da conta completa e legível.', icon: '🧾', obrigatorio: true },
  { id: 'documento_titular', label: 'Documento do Titular', desc: 'RG ou CNH (frente) com dados legíveis.', icon: '🪪', obrigatorio: true },
  { id: 'documento_posse', label: 'Documento de Posse', desc: 'Escritura, contrato de compra e venda ou declaração.', icon: '🏡', obrigatorio: false },
  { id: 'contrato_social', label: 'Contrato Social', desc: 'Contrato social da empresa (se pessoa jurídica).', icon: '📑', obrigatorio: false },
  { id: 'cartao_cnpj', label: 'Cartão CNPJ', desc: 'Comprovante de inscrição no CNPJ.', icon: '🗂️', obrigatorio: false },
];

const POTENCIAS = ['5', '10', '15', '25', '30', '50', '75', '100'];
const TIPOS_UNIDADE = [
  { value: 'residencial', label: 'Residencial', icon: '🏠' },
  { value: 'comercial', label: 'Comercial', icon: '🏪' },
  { value: 'industrial', label: 'Industrial', icon: '🏭' },
  { value: 'rural', label: 'Rural', icon: '🌾' },
];

interface FormData {
  tipo: string; tipo_unidade: string; nome_titular: string; cpf_cnpj: string;
  telefone: string; email_cliente: string; cep: string; logradouro: string;
  numero: string; bairro: string; cidade: string; estado: string; potencia_kw: string;
  observacoes: string; latitude: string; longitude: string;
  maps_place_id: string; maps_endereco_formatado: string;
}

type FotoEntry = { file: File; previewUrl: string } | { file: null; previewUrl: string } | null;
type DocEntry = { file: File; previewUrl: string; name: string } | null;
type Section = null | 'form' | 'fotos' | 'documentos';

const MAPS_KEY = 'AIzaSyDPzccMHQgM03zWlof_gE9K0hnTWTAwl0o';

export default function NovaVistoriaPage() {
  const navigate = useNavigate();
  const [section, setSection] = useState<Section>(null);
  const [fotoIndex, setFotoIndex] = useState(0);
  const [docIndex, setDocIndex] = useState(0);
  const [showMaps, setShowMaps] = useState(false);
  const [sending, setSending] = useState(false);
  const [success, setSuccess] = useState(false);
  const [createdId, setCreatedId] = useState<number | null>(null);

  const [form, setForm] = useState<FormData>({
    tipo: 'aumento_carga', tipo_unidade: 'residencial',
    nome_titular: '', cpf_cnpj: '', telefone: '', email_cliente: '',
    cep: '', logradouro: '', numero: '', bairro: '', cidade: '', estado: 'BA',
    potencia_kw: '25', observacoes: '',
    latitude: '', longitude: '', maps_place_id: '', maps_endereco_formatado: '',
  });

  const [fotos, setFotos] = useState<FotoEntry[]>(FOTO_STEPS.map(() => null));
  const [docs, setDocs] = useState<DocEntry[]>(DOC_STEPS.map(() => null));
  const [skippedFotos, setSkippedFotos] = useState<boolean[]>(FOTO_STEPS.map(() => false));
  const [skippedDocs, setSkippedDocs] = useState<boolean[]>(DOC_STEPS.map(() => false));

  const fotoInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);
  const pendingFotoIdx = useRef<number>(-1);
  const pendingDocIdx = useRef<number>(-1);

  const setF = (k: keyof FormData, v: string) => setForm(f => ({ ...f, [k]: v }));

  const buscarCEP = async (cep: string) => {
    const c = cep.replace(/\D/g, '');
    if (c.length !== 8) return;
    try {
      const res = await fetch(`https://viacep.com.br/ws/${c}/json/`);
      const data = await res.json();
      if (data.erro) { toast.error('CEP não encontrado.'); return; }
      setForm(f => ({
        ...f,
        logradouro: data.logradouro || f.logradouro,
        bairro: data.bairro || f.bairro,
        cidade: data.localidade || f.cidade,
        estado: data.uf || f.estado,
      }));
    } catch { toast.error('Não foi possível buscar o CEP.'); }
  };

  const fotosDone = fotos.filter(Boolean).length + skippedFotos.filter(Boolean).length;
  const docsDone = docs.filter(Boolean).length + skippedDocs.filter(Boolean).length;
  const formDone = !!(form.nome_titular && form.cidade && form.potencia_kw);

  // ── File pickers ────────────────────────────────────────────────────────────
  const handleFotoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || pendingFotoIdx.current < 0) return;
    const idx = pendingFotoIdx.current;
    const previewUrl = URL.createObjectURL(file);
    setFotos(prev => { const n = [...prev]; n[idx] = { file, previewUrl }; return n; });
    e.target.value = '';
  };

  const handleDocFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || pendingDocIdx.current < 0) return;
    const idx = pendingDocIdx.current;
    const previewUrl = file.type.startsWith('image/') ? URL.createObjectURL(file) : '';
    setDocs(prev => { const n = [...prev]; n[idx] = { file, previewUrl, name: file.name }; return n; });
    e.target.value = '';
  };

  const triggerFotoPicker = (idx: number) => {
    const step = FOTO_STEPS[idx];
    if (step.useMaps) { setShowMaps(true); return; }
    pendingFotoIdx.current = idx;
    fotoInputRef.current?.click();
  };

  const triggerDocPicker = (idx: number) => {
    pendingDocIdx.current = idx;
    docInputRef.current?.click();
  };

  const skipFoto = (idx: number) => {
    if (!window.confirm(`Pular "${FOTO_STEPS[idx].label}"?`)) return;
    setSkippedFotos(p => { const n = [...p]; n[idx] = true; return n; });
    if (idx < FOTO_STEPS.length - 1) setFotoIndex(idx + 1);
    else setSection(null);
  };

  const skipDoc = (idx: number) => {
    if (DOC_STEPS[idx].obrigatorio) { toast.error('Este documento é obrigatório.'); return; }
    if (!window.confirm(`Pular "${DOC_STEPS[idx].label}"?`)) return;
    setSkippedDocs(p => { const n = [...p]; n[idx] = true; return n; });
    if (idx < DOC_STEPS.length - 1) setDocIndex(idx + 1);
    else setSection(null);
  };

  // ── Maps message listener ───────────────────────────────────────────────────
  useEffect(() => {
    const handler = (e: MessageEvent) => {
      try {
        const data = JSON.parse(e.data);
        if (!data.lat) return;
        setF('latitude', String(parseFloat(data.lat).toFixed(6)));
        setF('longitude', String(parseFloat(data.lng).toFixed(6)));
        setF('maps_place_id', data.pid || '');
        setF('maps_endereco_formatado', data.addr);
        const staticUrl = `https://maps.googleapis.com/maps/api/staticmap?center=${data.lat},${data.lng}&zoom=19&size=600x400&maptype=hybrid&markers=color:green%7C${data.lat},${data.lng}&key=${MAPS_KEY}`;
        setFotos(prev => { const n = [...prev]; n[0] = { file: null, previewUrl: staticUrl }; return n; });
        setShowMaps(false);
        if (section === 'fotos') setFotoIndex(1);
      } catch {}
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [section]);

  // ── Submit ──────────────────────────────────────────────────────────────────
  const handleSubmit = async () => {
    if (!form.nome_titular || !form.cidade) {
      toast.error('Preencha nome e cidade antes de enviar.');
      return;
    }
    setSending(true);
    try {
      const { data: sol } = await createSolicitacao(form);
      const id: number = sol.id;
      setCreatedId(id);
      for (let i = 0; i < FOTO_STEPS.length; i++) {
        const f = fotos[i];
        if (!f || FOTO_STEPS[i].useMaps || !f.file) continue;
        await uploadArquivo(id, f.file, 'foto_vistoria', FOTO_STEPS[i].label, i);
      }
      for (let i = 0; i < DOC_STEPS.length; i++) {
        const d = docs[i];
        if (!d) continue;
        const s = DOC_STEPS[i];
        const tipo = s.id === 'conta_energia' ? 'conta_energia'
          : s.id === 'documento_titular' ? 'documento_cliente' : 'outro';
        await uploadArquivo(id, d.file, tipo, s.label, i);
      }
      setSending(false);
      setSuccess(true);
    } catch (e: any) {
      setSending(false);
      toast.error(e?.response?.data ? JSON.stringify(e.response.data) : 'Erro ao enviar. Tente novamente.');
    }
  };

  // ══ MAPS ════════════════════════════════════════════════════════════════════
  if (showMaps) return (
    <div className="fixed inset-0 z-50 flex flex-col bg-gray-900">
      <div className="flex items-center justify-between px-4 pt-safe-top pb-3 bg-gray-900 pt-10">
        <button onClick={() => setShowMaps(false)}
          className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center text-white font-bold">✕</button>
        <p className="text-white font-bold text-sm">📍 Selecionar Local no Mapa</p>
        <div className="w-9" />
      </div>
      <iframe
        src={`${import.meta.env.BASE_URL}map-picker.html`}
        className="flex-1 w-full border-0"
        title="Mapa"
      />
    </div>
  );

  // ══ SENDING ═════════════════════════════════════════════════════════════════
  if (sending) return (
    <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-6">
      <div className="bg-white rounded-3xl p-8 text-center max-w-xs w-full">
        <div className="w-14 h-14 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-5" />
        <p className="text-lg font-bold text-gray-800 mb-2">Enviando Vistoria...</p>
        <p className="text-sm text-gray-500">Não feche o aplicativo enquanto o envio não concluir.</p>
      </div>
    </div>
  );

  // ══ SUCCESS ══════════════════════════════════════════════════════════════════
  if (success) return (
    <div className="min-h-screen bg-primary flex items-center justify-center p-6">
      <div className="bg-white rounded-3xl p-8 text-center max-w-sm w-full">
        <div className="w-20 h-20 bg-green-50 rounded-full flex items-center justify-center mx-auto mb-5">
          <span className="text-5xl">✅</span>
        </div>
        <p className="text-2xl font-black text-gray-800 mb-2">Vistoria Enviada!</p>
        <p className="text-sm text-gray-500 mb-6">
          Suas fotos e documentos foram enviados. Nossa equipe processará em breve.
        </p>
        <div className="flex gap-4 justify-center mb-6">
          {[
            { label: 'Fotos', value: fotosDone },
            { label: 'Docs', value: docsDone },
            { label: 'Potência', value: `${form.potencia_kw}kW` },
          ].map((s, i) => (
            <div key={s.label} className="flex-1 text-center">
              {i > 0 && <div className="hidden" />}
              <p className="text-2xl font-black text-primary">{s.value}</p>
              <p className="text-xs text-gray-400 font-semibold">{s.label}</p>
            </div>
          ))}
        </div>
        <button onClick={() => navigate(`/vistoria/${createdId}`)}
          className="w-full bg-primary text-white font-bold py-4 rounded-2xl mb-3">
          Ver Comprovante
        </button>
        <button onClick={() => navigate('/')}
          className="w-full border-2 border-primary text-primary font-bold py-4 rounded-2xl">
          Voltar ao Início
        </button>
      </div>
    </div>
  );

  // ══ FOTOS WIZARD ═══════════════════════════════════════════════════════════
  if (section === 'fotos') {
    const step = FOTO_STEPS[fotoIndex];
    const foto = fotos[fotoIndex];
    const skipped = skippedFotos[fotoIndex];
    const progress = (fotoIndex + 1) / FOTO_STEPS.length;

    return (
      <div className="min-h-screen bg-gray-900 flex flex-col">
        <input ref={fotoInputRef} type="file" accept="image/*" capture="environment"
          className="hidden" onChange={handleFotoFileChange} />

        {/* Header */}
        <div className="flex items-center px-4 pt-safe-top pb-4 bg-gray-900 pt-10 gap-3">
          <button onClick={() => fotoIndex > 0 ? setFotoIndex(i => i - 1) : setSection(null)}
            className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center text-white text-xl font-bold">‹</button>
          <div className="flex-1">
            <p className="text-white text-sm text-center font-semibold">Foto {fotoIndex + 1} de {FOTO_STEPS.length}</p>
            <div className="mt-2 h-1 bg-white/20 rounded-full overflow-hidden">
              <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${progress * 100}%` }} />
            </div>
          </div>
          <button onClick={() => setSection(null)} className="text-white/50 text-xs px-2">Concluir</button>
        </div>

        <div className="flex-1 overflow-y-auto pb-28">
          {/* Step info */}
          <div className="flex flex-col items-center px-6 pt-6 pb-4 text-center">
            <span className="text-5xl mb-3">{step.icon}</span>
            <p className="text-white text-xl font-bold mb-1">{step.label}</p>
            <p className="text-white/60 text-sm">{step.desc}</p>
          </div>

          {/* Preview */}
          <div className="px-5">
            {foto ? (
              <div className="relative mb-4">
                <img src={foto.previewUrl} alt="" className="w-full aspect-video rounded-2xl object-cover" />
                <div className="absolute inset-0 rounded-2xl bg-black/20 flex items-end justify-center pb-3">
                  <span className="text-white text-xs font-semibold bg-black/40 px-3 py-1 rounded-full">Toque para trocar</span>
                </div>
              </div>
            ) : skipped ? (
              <div className="bg-yellow-500/20 border border-yellow-500/30 rounded-2xl p-6 text-center mb-4">
                <p className="text-yellow-300 font-semibold">Foto pulada</p>
              </div>
            ) : (
              <div className="bg-white/5 border-2 border-dashed border-white/20 rounded-2xl aspect-video flex items-center justify-center mb-4">
                <div className="text-center">
                  <span className="text-4xl block mb-2">📷</span>
                  <p className="text-white/40 text-sm">Nenhuma foto adicionada</p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Bottom actions */}
        <div className="fixed bottom-0 left-0 right-0 bg-gray-900 border-t border-white/10 p-4 pb-safe-bottom space-y-2">
          {step.useMaps ? (
            <button onClick={() => setShowMaps(true)}
              className="w-full bg-primary text-white font-bold py-4 rounded-2xl">
              🛰️ Abrir Mapa de Satélite
            </button>
          ) : (
            <button onClick={() => triggerFotoPicker(fotoIndex)}
              className="w-full bg-primary text-white font-bold py-4 rounded-2xl">
              {foto ? '🔄 Trocar Foto' : '📷 Tirar / Escolher Foto'}
            </button>
          )}
          <div className="flex gap-2">
            <button onClick={() => skipFoto(fotoIndex)}
              className="flex-1 border border-white/20 text-white/60 py-3 rounded-xl text-sm font-semibold">
              Pular
            </button>
            {fotoIndex < FOTO_STEPS.length - 1 ? (
              <button onClick={() => setFotoIndex(i => i + 1)} disabled={!foto && !skipped}
                className="flex-1 bg-white/10 text-white py-3 rounded-xl text-sm font-bold disabled:opacity-30">
                Próxima →
              </button>
            ) : (
              <button onClick={() => setSection(null)}
                className="flex-1 bg-green-600 text-white py-3 rounded-xl text-sm font-bold">
                Concluir ✓
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ══ DOCS WIZARD ════════════════════════════════════════════════════════════
  if (section === 'documentos') {
    const step = DOC_STEPS[docIndex];
    const doc = docs[docIndex];
    const skipped = skippedDocs[docIndex];
    const progress = (docIndex + 1) / DOC_STEPS.length;

    return (
      <div className="min-h-screen bg-gray-900 flex flex-col">
        <input ref={docInputRef} type="file" accept="image/*,application/pdf"
          className="hidden" onChange={handleDocFileChange} />

        <div className="flex items-center px-4 pt-safe-top pb-4 bg-gray-900 pt-10 gap-3">
          <button onClick={() => docIndex > 0 ? setDocIndex(i => i - 1) : setSection(null)}
            className="w-9 h-9 rounded-full bg-white/15 flex items-center justify-center text-white text-xl font-bold">‹</button>
          <div className="flex-1">
            <p className="text-white text-sm text-center font-semibold">Documento {docIndex + 1} de {DOC_STEPS.length}</p>
            <div className="mt-2 h-1 bg-white/20 rounded-full overflow-hidden">
              <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${progress * 100}%` }} />
            </div>
          </div>
          <button onClick={() => setSection(null)} className="text-white/50 text-xs px-2">Concluir</button>
        </div>

        <div className="flex-1 overflow-y-auto pb-28">
          <div className="flex flex-col items-center px-6 pt-6 pb-4 text-center">
            <span className="text-5xl mb-3">{step.icon}</span>
            <p className="text-white text-xl font-bold mb-1">{step.label}</p>
            <p className="text-white/60 text-sm mb-1">{step.desc}</p>
            {step.obrigatorio && <span className="text-xs bg-red-500/30 text-red-300 px-2 py-0.5 rounded-full font-semibold">Obrigatório</span>}
          </div>
          <div className="px-5">
            {doc ? (
              <div className="bg-green-500/20 border border-green-500/30 rounded-2xl p-4 text-center">
                {doc.previewUrl
                  ? <img src={doc.previewUrl} alt="" className="w-full aspect-video rounded-xl object-cover mb-2" />
                  : <span className="text-5xl block mb-2">📄</span>
                }
                <p className="text-green-300 text-sm font-semibold truncate">{doc.name}</p>
              </div>
            ) : skipped ? (
              <div className="bg-yellow-500/20 border border-yellow-500/30 rounded-2xl p-6 text-center">
                <p className="text-yellow-300 font-semibold">Documento pulado</p>
              </div>
            ) : (
              <div className="bg-white/5 border-2 border-dashed border-white/20 rounded-2xl aspect-video flex items-center justify-center">
                <div className="text-center">
                  <span className="text-4xl block mb-2">📄</span>
                  <p className="text-white/40 text-sm">Nenhum documento adicionado</p>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="fixed bottom-0 left-0 right-0 bg-gray-900 border-t border-white/10 p-4 pb-safe-bottom space-y-2">
          <button onClick={() => triggerDocPicker(docIndex)}
            className="w-full bg-primary text-white font-bold py-4 rounded-2xl">
            {doc ? '🔄 Trocar Arquivo' : '📎 Enviar Foto ou PDF'}
          </button>
          <div className="flex gap-2">
            {!step.obrigatorio && (
              <button onClick={() => skipDoc(docIndex)}
                className="flex-1 border border-white/20 text-white/60 py-3 rounded-xl text-sm font-semibold">
                Pular
              </button>
            )}
            {docIndex < DOC_STEPS.length - 1 ? (
              <button onClick={() => setDocIndex(i => i + 1)} disabled={!doc && !skipped && step.obrigatorio}
                className="flex-1 bg-white/10 text-white py-3 rounded-xl text-sm font-bold disabled:opacity-30">
                Próximo →
              </button>
            ) : (
              <button onClick={() => setSection(null)}
                className="flex-1 bg-green-600 text-white py-3 rounded-xl text-sm font-bold">
                Concluir ✓
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ══ OVERVIEW ════════════════════════════════════════════════════════════════
  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Header */}
      <div className="bg-primary pt-safe-top px-4 pb-5 pt-10">
        <div className="flex items-center gap-3 mb-1">
          <button onClick={() => navigate('/')}
            className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center text-white font-bold text-lg">‹</button>
          <div>
            <p className="text-white font-black text-lg">Nova Solicitação</p>
            <p className="text-white/70 text-xs">Preencha as 3 etapas abaixo</p>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-3 pb-28">
        {/* Form card */}
        <SectionCard
          icon="📋" title="Dados da Solicitação"
          subtitle={formDone ? `${form.nome_titular} · ${form.potencia_kw}kW` : 'Preencha os dados básicos'}
          done={formDone}
          onPress={() => setSection('form')}
        />

        {/* Photos card */}
        <SectionCard
          icon="📷" title="Fotos de Vistoria"
          subtitle={`${fotosDone} de ${FOTO_STEPS.length} concluídas`}
          done={fotosDone === FOTO_STEPS.length}
          onPress={() => { setFotoIndex(0); setSection('fotos'); }}
        />

        {/* Docs card */}
        <SectionCard
          icon="📄" title="Documentos"
          subtitle={`${docsDone} de ${DOC_STEPS.length} enviados`}
          done={docsDone >= 2}
          onPress={() => { setDocIndex(0); setSection('documentos'); }}
        />
      </div>

      {/* Form modal */}
      {section === 'form' && (
        <div className="fixed inset-0 z-50 bg-gray-50 flex flex-col overflow-hidden">
          <div className="bg-primary pt-safe-top px-4 pb-4 flex items-center gap-3 pt-10">
            <button onClick={() => setSection(null)}
              className="w-9 h-9 rounded-full bg-white/20 flex items-center justify-center text-white font-bold">✕</button>
            <p className="text-white font-black text-base">Dados da Solicitação</p>
          </div>
          <div className="flex-1 overflow-y-auto p-4 pb-10 space-y-4">

            <div>
              <label className="form-label">Tipo de Serviço</label>
              <select value={form.tipo} onChange={e => setF('tipo', e.target.value)} className="form-input">
                <option value="aumento_carga">Aumento de Carga</option>
                <option value="ligacao_nova">Ligação Nova</option>
                <option value="geracao_distribuida">Geração Distribuída</option>
                <option value="outro">Outro</option>
              </select>
            </div>

            <div>
              <label className="form-label">Tipo de Unidade</label>
              <div className="grid grid-cols-2 gap-2">
                {TIPOS_UNIDADE.map(t => (
                  <button key={t.value} type="button"
                    onClick={() => setF('tipo_unidade', t.value)}
                    className={`flex items-center gap-2 p-3 rounded-xl border-2 font-semibold text-sm transition-colors ${
                      form.tipo_unidade === t.value
                        ? 'border-primary bg-primary-light text-primary'
                        : 'border-gray-200 bg-white text-gray-600'
                    }`}>
                    <span>{t.icon}</span> {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="form-label">Nome do Titular *</label>
              <input value={form.nome_titular} onChange={e => setF('nome_titular', e.target.value)}
                placeholder="Nome completo" className="form-input" />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="form-label">CPF/CNPJ</label>
                <input value={form.cpf_cnpj} onChange={e => setF('cpf_cnpj', e.target.value)}
                  placeholder="000.000.000-00" className="form-input" />
              </div>
              <div>
                <label className="form-label">Telefone</label>
                <input value={form.telefone} onChange={e => setF('telefone', e.target.value)}
                  placeholder="(71) 9 0000-0000" type="tel" className="form-input" />
              </div>
            </div>

            <div>
              <label className="form-label">E-mail do Cliente</label>
              <input value={form.email_cliente} onChange={e => setF('email_cliente', e.target.value)}
                placeholder="cliente@email.com" type="email" className="form-input" />
            </div>

            <div>
              <label className="form-label">CEP</label>
              <input value={form.cep}
                onChange={e => { setF('cep', e.target.value); buscarCEP(e.target.value); }}
                placeholder="00000-000" className="form-input" />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="form-label">Logradouro</label>
                <input value={form.logradouro} onChange={e => setF('logradouro', e.target.value)}
                  placeholder="Rua/Av." className="form-input" />
              </div>
              <div>
                <label className="form-label">Número</label>
                <input value={form.numero} onChange={e => setF('numero', e.target.value)}
                  placeholder="S/N" className="form-input" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="form-label">Bairro</label>
                <input value={form.bairro} onChange={e => setF('bairro', e.target.value)}
                  placeholder="Bairro" className="form-input" />
              </div>
              <div>
                <label className="form-label">Cidade *</label>
                <input value={form.cidade} onChange={e => setF('cidade', e.target.value)}
                  placeholder="Cidade" className="form-input" />
              </div>
            </div>

            <div>
              <label className="form-label">Potência (kW) *</label>
              <div className="flex flex-wrap gap-2">
                {POTENCIAS.map(p => (
                  <button key={p} type="button" onClick={() => setF('potencia_kw', p)}
                    className={`px-4 py-2 rounded-xl border-2 text-sm font-bold transition-colors ${
                      form.potencia_kw === p
                        ? 'border-primary bg-primary text-white'
                        : 'border-gray-200 bg-white text-gray-600'
                    }`}>
                    {p}kW
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="form-label">Observações</label>
              <textarea value={form.observacoes} onChange={e => setF('observacoes', e.target.value)}
                placeholder="Informações adicionais..." rows={3}
                className="form-input resize-none" />
            </div>
          </div>
          <div className="p-4 bg-white border-t border-gray-100">
            <button onClick={() => setSection(null)}
              className="w-full bg-primary text-white font-bold py-4 rounded-2xl">
              Salvar Dados ✓
            </button>
          </div>
        </div>
      )}

      {/* Fixed bottom submit */}
      <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-100 p-4 pb-safe-bottom">
        <button onClick={handleSubmit} disabled={!formDone}
          className="w-full bg-primary text-white font-black py-4 rounded-2xl text-base disabled:opacity-40 disabled:cursor-not-allowed active:scale-95 transition-transform">
          🚀 Enviar Vistoria
        </button>
        {!formDone && <p className="text-xs text-gray-400 text-center mt-2">Preencha os dados básicos primeiro</p>}
      </div>
    </div>
  );
}

function SectionCard({ icon, title, subtitle, done, onPress }: {
  icon: string; title: string; subtitle: string; done: boolean; onPress: () => void;
}) {
  return (
    <button onClick={onPress}
      className="w-full bg-white rounded-2xl p-4 flex items-center gap-4 shadow-sm active:scale-95 transition-transform text-left">
      <div className={`w-14 h-14 rounded-2xl flex items-center justify-center text-2xl ${done ? 'bg-green-50' : 'bg-gray-50'}`}>
        {done ? '✅' : icon}
      </div>
      <div className="flex-1">
        <p className="font-bold text-gray-800 text-sm">{title}</p>
        <p className={`text-xs mt-0.5 ${done ? 'text-green-600' : 'text-gray-400'}`}>{subtitle}</p>
      </div>
      <span className="text-gray-300 text-xl">›</span>
    </button>
  );
}
