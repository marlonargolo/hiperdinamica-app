import MapPickerScreen from './MapPickerScreen';
import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView,
  Alert, ActivityIndicator, Image, Dimensions, KeyboardAvoidingView,
  Platform, Modal,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { useNavigation } from '@react-navigation/native';
import { createSolicitacao, uploadArquivo } from '../services/api';
import { COLORS } from '../utils/theme';

const { width: W } = Dimensions.get('window');

// ── Fotos de vistoria ────────────────────────────────────────────────────────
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

// ── Documentos ───────────────────────────────────────────────────────────────
const DOC_STEPS = [
  { id: 'conta_energia', label: 'Conta de Energia', desc: 'Foto ou PDF da conta completa e legível.', icon: '🧾', acceptPdf: true, obrigatorio: true },
  { id: 'documento_titular', label: 'Documento do Titular', desc: 'RG ou CNH (frente) com dados legíveis.', icon: '🪪', acceptPdf: true, obrigatorio: true },
  { id: 'documento_posse', label: 'Documento de Posse', desc: 'Escritura, contrato de compra e venda ou declaração.', icon: '🏡', acceptPdf: true, obrigatorio: false },
  { id: 'contrato_social', label: 'Contrato Social', desc: 'Contrato social da empresa (se pessoa jurídica).', icon: '📑', acceptPdf: true, obrigatorio: false },
  { id: 'cartao_cnpj', label: 'Cartão CNPJ', desc: 'Comprovante de inscrição no CNPJ.', icon: '🗂️', acceptPdf: true, obrigatorio: false },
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
  numero: string; bairro: string; cidade: string; potencia_kw: string; observacoes: string;
  latitude: string; longitude: string; maps_place_id: string; maps_endereco_formatado: string;
}

type ActiveSection = null | 'form' | 'fotos' | 'documentos';

export default function NovaVistoriaScreen() {
  const navigation = useNavigation<any>();
  const [activeSection, setActiveSection] = useState<ActiveSection>(null);
  const [formStep, setFormStep] = useState(0);
  const [fotoIndex, setFotoIndex] = useState(0);
  const [docIndex, setDocIndex] = useState(0);
  const [showMaps, setShowMaps] = useState(false);
  const [sending, setSending] = useState(false);
  const [success, setSuccess] = useState(false);
  const [createdId, setCreatedId] = useState<number | null>(null);

  const [form, setForm] = useState<FormData>({
    tipo: 'aumento_carga', tipo_unidade: 'residencial',
    nome_titular: '', cpf_cnpj: '', telefone: '', email_cliente: '',
    cep: '', logradouro: '', numero: '', bairro: '', cidade: '',
    potencia_kw: '25', observacoes: '',
    latitude: '', longitude: '', maps_place_id: '', maps_endereco_formatado: '',
  });

  const [fotos, setFotos] = useState<(string | null)[]>(FOTO_STEPS.map(() => null));
  const [docs, setDocs] = useState<(string | null)[]>(DOC_STEPS.map(() => null));
  const [docsName, setDocsName] = useState<(string | null)[]>(DOC_STEPS.map(() => null));
  const [skippedFotos, setSkippedFotos] = useState<boolean[]>(FOTO_STEPS.map(() => false));
  const [skippedDocs, setSkippedDocs] = useState<boolean[]>(DOC_STEPS.map(() => false));

  const setF = (k: keyof FormData, v: string) => setForm(f => ({ ...f, [k]: v }));

  const buscarCEP = async (cep: string) => {
    const cepLimpo = cep.replace(/\D/g, '');
    if (cepLimpo.length !== 8) return;
    try {
      const res = await fetch(`https://viacep.com.br/ws/${cepLimpo}/json/`);
      const data = await res.json();
      if (data.erro) { Alert.alert('CEP não encontrado', 'Verifique o CEP e tente novamente.'); return; }
      setForm(f => ({
        ...f,
        logradouro: data.logradouro || f.logradouro,
        bairro: data.bairro || f.bairro,
        cidade: data.localidade || f.cidade,
        estado: data.uf || f.estado,
      }));
    } catch { Alert.alert('Erro', 'Não foi possível buscar o CEP.'); }
  };

  const fotosDone = fotos.filter(Boolean).length + skippedFotos.filter(Boolean).length;
  const docsDone = docs.filter(Boolean).length + skippedDocs.filter(Boolean).length;
  const formDone = form.nome_titular && form.cidade && form.potencia_kw;

  // ── Pickers ────────────────────────────────────────────────────────────────
  const pickImage = async (source: 'camera' | 'gallery'): Promise<string | null> => {
    const perm = source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { Alert.alert('Permissão necessária'); return null; }
    const res = source === 'camera'
      ? await ImagePicker.launchCameraAsync({ quality: 0.85 })
      : await ImagePicker.launchImageLibraryAsync({ quality: 0.85 });
    return res.canceled ? null : res.assets[0].uri;
  };

  const pickDoc = async (): Promise<{ uri: string; name: string } | null> => {
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: ['image/*', 'application/pdf'] });
      if (res.canceled) return null;
      const asset = res.assets[0];
      return { uri: asset.uri, name: asset.name };
    } catch { return null; }
  };

  // ── Foto actions ───────────────────────────────────────────────────────────
  const handleFotoAction = (idx: number) => {
    const step = FOTO_STEPS[idx];
    if (step.useMaps) { setShowMaps(true); return; }
    Alert.alert(step.label, 'Como deseja adicionar?', [
      { text: '📷 Câmera', onPress: async () => { const u = await pickImage('camera'); if (u) setFotos(p => { const n=[...p]; n[idx]=u; return n; }); } },
      { text: '🖼️ Galeria', onPress: async () => { const u = await pickImage('gallery'); if (u) setFotos(p => { const n=[...p]; n[idx]=u; return n; }); } },
      { text: 'Cancelar', style: 'cancel' },
    ]);
  };

  const skipFoto = (idx: number) => {
    Alert.alert('Pular foto?', `Pular "${FOTO_STEPS[idx].label}"?`, [
      { text: 'Sim, pular', onPress: () => { setSkippedFotos(p => { const n=[...p]; n[idx]=true; return n; }); if (idx < FOTO_STEPS.length-1) setFotoIndex(idx+1); else setActiveSection(null); } },
      { text: 'Cancelar', style: 'cancel' },
    ]);
  };

  // ── Doc actions ────────────────────────────────────────────────────────────
  const handleDocAction = (idx: number) => {
    const step = DOC_STEPS[idx];
    Alert.alert(step.label, 'Como deseja adicionar?', [
      { text: '📷 Câmera', onPress: async () => { const u = await pickImage('camera'); if (u) { setDocs(p => { const n=[...p]; n[idx]=u; return n; }); setDocsName(p => { const n=[...p]; n[idx]='foto.jpg'; return n; }); } } },
      { text: '🖼️ Galeria', onPress: async () => { const u = await pickImage('gallery'); if (u) { setDocs(p => { const n=[...p]; n[idx]=u; return n; }); setDocsName(p => { const n=[...p]; n[idx]='imagem.jpg'; return n; }); } } },
      { text: '📄 PDF / Arquivo', onPress: async () => { const r = await pickDoc(); if (r) { setDocs(p => { const n=[...p]; n[idx]=r.uri; return n; }); setDocsName(p => { const n=[...p]; n[idx]=r.name; return n; }); } } },
      { text: 'Cancelar', style: 'cancel' },
    ]);
  };

  const skipDoc = (idx: number) => {
    Alert.alert('Pular documento?', `Pular "${DOC_STEPS[idx].label}"?`, [
      { text: 'Sim, pular', onPress: () => { setSkippedDocs(p => { const n=[...p]; n[idx]=true; return n; }); if (idx < DOC_STEPS.length-1) setDocIndex(idx+1); else setActiveSection(null); } },
      { text: 'Cancelar', style: 'cancel' },
    ]);
  };

  // ── Submit ─────────────────────────────────────────────────────────────────
  const handleSubmit = async () => {
    if (!form.nome_titular || !form.cidade) {
      Alert.alert('Atenção', 'Preencha os dados básicos (nome e cidade) antes de enviar.');
      return;
    }
    setSending(true);
    console.log('FOTOS AO ENVIAR:', JSON.stringify(fotos.map((f,i) => ({i, tem: !!f}))));
    console.log('DOCS AO ENVIAR:', JSON.stringify(docs.map((d,i) => ({i, tem: !!d}))));
    try {
      const { data: sol } = await createSolicitacao(form);
      const id: number = sol.id;
      setCreatedId(id);

      for (let i = 0; i < FOTO_STEPS.length; i++) {
        const uri = fotos[i];
        if (!uri || FOTO_STEPS[i].useMaps) continue;
        await uploadArquivo(id, uri, 'foto_vistoria', FOTO_STEPS[i].label, i);
      }
      for (let i = 0; i < DOC_STEPS.length; i++) {
        const uri = docs[i];
        if (!uri) continue;
        const s = DOC_STEPS[i];
        let tipo = 'outro';
        if (s.id === 'conta_energia') tipo = 'conta_energia';
        else if (s.id === 'documento_titular') tipo = 'documento_cliente';
        await uploadArquivo(id, uri, tipo, s.label, i);
      }

      setSending(false);
      setSuccess(true);
    } catch (e: any) {
      setSending(false);
      Alert.alert('Erro', e?.response?.data ? JSON.stringify(e.response.data) : 'Tente novamente.');
    }
  };

  // ══════════════════════════════════════════════════════════════════════════
  // MAPS
  // ══════════════════════════════════════════════════════════════════════════
  if (showMaps) {
    return (
      <MapPickerScreen
        onConfirm={(data) => {
          setF('latitude', parseFloat(data.lat).toFixed(6));
          setF('longitude', parseFloat(data.lng).toFixed(6));
          setF('maps_place_id', data.pid || '');
          setF('maps_endereco_formatado', data.addr);
          setFotos(prev => { const n=[...prev]; n[0]=`https://maps.googleapis.com/maps/api/staticmap?center=${data.lat},${data.lng}&zoom=19&size=600x400&maptype=hybrid&markers=color:green%7C${data.lat},${data.lng}&key=AIzaSyDPzccMHQgM03zWlof_gE9K0hnTWTAwl0o`; return n; });
          setShowMaps(false);
          if (activeSection === 'fotos') setFotoIndex(1);
        }}
        onClose={() => setShowMaps(false)}
      />
    );
  }

  // ══════════════════════════════════════════════════════════════════════════
  // SENDING
  // ══════════════════════════════════════════════════════════════════════════
  if (sending) {
    return (
      <View style={s.sendingBg}>
        <View style={s.sendingCard}>
          <ActivityIndicator size="large" color={COLORS.primary} style={{ marginBottom: 20 }} />
          <Text style={s.sendingTitle}>Enviando Vistoria...</Text>
          <Text style={s.sendingHint}>Não feche o aplicativo enquanto o envio não concluir.</Text>
        </View>
      </View>
    );
  }

  // ══════════════════════════════════════════════════════════════════════════
  // SUCCESS
  // ══════════════════════════════════════════════════════════════════════════
  if (success) {
    return (
      <View style={s.successBg}>
        <View style={s.successCard}>
          <View style={s.successIconWrap}><Text style={{ fontSize: 48 }}>✅</Text></View>
          <Text style={s.successTitle}>Vistoria Enviada!</Text>
          <Text style={s.successSub}>Suas fotos e documentos foram enviados com sucesso. Nossa equipe processará em breve.</Text>
          <View style={s.statsRow}>
            <View style={s.statBox}><Text style={s.statNum}>{fotosDone}</Text><Text style={s.statLbl}>Fotos</Text></View>
            <View style={s.statDiv} />
            <View style={s.statBox}><Text style={s.statNum}>{docsDone}</Text><Text style={s.statLbl}>Docs</Text></View>
            <View style={s.statDiv} />
            <View style={s.statBox}><Text style={s.statNum}>{form.potencia_kw}kW</Text><Text style={s.statLbl}>Potência</Text></View>
          </View>
          <TouchableOpacity style={s.successBtn} onPress={() => navigation.navigate('Detalhe', { id: createdId })}>
            <Text style={s.successBtnTxt}>Ver Comprovante</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.successBtnOut} onPress={() => navigation.navigate('Home')}>
            <Text style={s.successBtnOutTxt}>Voltar ao Início</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  // ══════════════════════════════════════════════════════════════════════════
  // FOTO WIZARD
  // ══════════════════════════════════════════════════════════════════════════
  if (activeSection === 'fotos') {
    const step = FOTO_STEPS[fotoIndex];
    const foto = fotos[fotoIndex];
    const skipped = skippedFotos[fotoIndex];
    const progress = (fotoIndex + 1) / FOTO_STEPS.length;

    return (
      <View style={{ flex: 1, backgroundColor: '#0A0F0A' }}>
        {/* Header */}
        <View style={s.darkHdr}>
          <TouchableOpacity onPress={() => fotoIndex > 0 ? setFotoIndex(i=>i-1) : setActiveSection(null)} style={s.darkBackBtn}>
            <Text style={s.darkBackTxt}>‹</Text>
          </TouchableOpacity>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={s.darkHdrTxt}>Foto {fotoIndex+1} de {FOTO_STEPS.length}</Text>
            <View style={s.darkBar}><View style={[s.darkBarFill, { width: Math.round(progress * (W - 80)) }]} /></View>
          </View>
          <TouchableOpacity onPress={() => setActiveSection(null)} style={{ paddingHorizontal: 12 }}>
            <Text style={{ color: 'rgba(255,255,255,.5)', fontSize: 12 }}>Concluir</Text>
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={{ paddingBottom: 220 }}>
          {/* Step info */}
          <View style={s.stepInfoWrap}>
            <Text style={s.stepIcon}>{step.icon}</Text>
            <Text style={s.stepLabel}>{step.label}</Text>
            <Text style={s.stepDesc}>{step.desc}</Text>
          </View>

          {/* Preview */}
          <View style={{ marginHorizontal: 20 }}>
            {foto ? (
              <TouchableOpacity onPress={() => handleFotoAction(fotoIndex)} activeOpacity={0.9}>
                <Image source={{ uri: foto }} style={s.fotoPreview} resizeMode="cover" />
                <View style={s.fotoPreviewOverlay}>
                  <Text style={s.fotoPreviewTxt}>✓ Toque para trocar</Text>
                </View>
              </TouchableOpacity>
            ) : skipped ? (
              <View style={[s.fotoPlaceholder, { borderColor: '#607D8B' }]}>
                <Text style={{ fontSize: 40, marginBottom: 8 }}>⏭️</Text>
                <Text style={[s.fotoPlaceholderTxt, { color: '#607D8B' }]}>Foto pulada</Text>
                <TouchableOpacity onPress={() => { setSkippedFotos(p=>{ const n=[...p]; n[fotoIndex]=false; return n; }); }} style={{ marginTop: 12 }}>
                  <Text style={{ color: COLORS.secondary, fontSize: 13, fontWeight: '600' }}>Adicionar mesmo assim</Text>
                </TouchableOpacity>
              </View>
            ) : step.useMaps ? (
              <TouchableOpacity style={s.mapsPlaceholder} onPress={() => setShowMaps(true)}>
                <Text style={{ fontSize: 52, marginBottom: 12 }}>🛰️</Text>
                <Text style={s.mapsPlaceholderTitle}>Selecionar no Mapa de Satélite</Text>
                <Text style={s.mapsPlaceholderSub}>Toque para abrir o Google Maps e marcar o ponto exato</Text>
              </TouchableOpacity>
            ) : (
              <View style={s.fotoPlaceholder}>
                <Text style={{ fontSize: 64, marginBottom: 12 }}>{step.icon}</Text>
                <Text style={s.fotoPlaceholderTxt}>Nenhuma foto adicionada</Text>
              </View>
            )}
          </View>
        </ScrollView>

        {/* Footer */}
        <View style={s.darkFooter}>
          {step.useMaps && !foto ? (
            <TouchableOpacity style={s.primaryBtn} onPress={() => setShowMaps(true)}>
              <Text style={s.primaryBtnTxt}>🛰️ Abrir Mapa de Satélite</Text>
            </TouchableOpacity>
          ) : !foto && !skipped ? (
            <View style={{ flexDirection: 'row', gap: 10, marginBottom: 10 }}>
              <TouchableOpacity style={[s.secBtn, { flex: 1 }]} onPress={async () => { const u = await pickImage('camera'); if (u) setFotos(p=>{ const n=[...p]; n[fotoIndex]=u; return n; }); }}>
                <Text style={s.secBtnTxt}>📷 Câmera</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[s.secBtn, { flex: 1 }]} onPress={async () => { const u = await pickImage('gallery'); if (u) setFotos(p=>{ const n=[...p]; n[fotoIndex]=u; return n; }); }}>
                <Text style={s.secBtnTxt}>🖼️ Galeria</Text>
              </TouchableOpacity>
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <TouchableOpacity onPress={() => skipFoto(fotoIndex)} style={s.skipBtn}>
              <Text style={s.skipBtnTxt}>Pular</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[s.nextBtn, { flex: 1 }]}
              onPress={() => { if (fotoIndex < FOTO_STEPS.length-1) setFotoIndex(i=>i+1); else setActiveSection(null); }}>
              <Text style={s.nextBtnTxt}>{fotoIndex === FOTO_STEPS.length-1 ? 'Concluir ✓' : 'Próxima →'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }

  // ══════════════════════════════════════════════════════════════════════════
  // DOC WIZARD
  // ══════════════════════════════════════════════════════════════════════════
  if (activeSection === 'documentos') {
    const step = DOC_STEPS[docIndex];
    const doc = docs[docIndex];
    const name = docsName[docIndex];
    const skipped = skippedDocs[docIndex];
    const progress = (docIndex + 1) / DOC_STEPS.length;
    const isPdf = name?.endsWith('.pdf');

    return (
      <View style={{ flex: 1, backgroundColor: '#0A0A14' }}>
        <View style={[s.darkHdr, { backgroundColor: '#0A0A14' }]}>
          <TouchableOpacity onPress={() => docIndex > 0 ? setDocIndex(i=>i-1) : setActiveSection(null)} style={s.darkBackBtn}>
            <Text style={s.darkBackTxt}>‹</Text>
          </TouchableOpacity>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={s.darkHdrTxt}>Documento {docIndex+1} de {DOC_STEPS.length}</Text>
            <View style={s.darkBar}><View style={[s.darkBarFill, { width: Math.round(progress * (W - 80)), backgroundColor: '#6C63FF' }]} /></View>
          </View>
          <TouchableOpacity onPress={() => setActiveSection(null)} style={{ paddingHorizontal: 12 }}>
            <Text style={{ color: 'rgba(255,255,255,.5)', fontSize: 12 }}>Concluir</Text>
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={{ paddingBottom: 200 }}>
          <View style={s.stepInfoWrap}>
            <Text style={s.stepIcon}>{step.icon}</Text>
            <Text style={s.stepLabel}>{step.label}</Text>
            {!step.obrigatorio && (
              <View style={[s.badgeOpc, { marginBottom: 8 }]}>
                <Text style={s.badgeOpcTxt}>OPCIONAL</Text>
              </View>
            )}
            <Text style={s.stepDesc}>{step.desc}</Text>
          </View>

          <View style={{ marginHorizontal: 20 }}>
            {doc ? (
              <TouchableOpacity onPress={() => handleDocAction(docIndex)} activeOpacity={0.9}>
                {isPdf ? (
                  <View style={s.pdfPreview}>
                    <Text style={{ fontSize: 52 }}>📄</Text>
                    <Text style={s.pdfName} numberOfLines={2}>{name}</Text>
                    <Text style={s.pdfTap}>Toque para trocar</Text>
                  </View>
                ) : (
                  <Image source={{ uri: doc }} style={s.fotoPreview} resizeMode="cover" />
                )}
                <View style={s.fotoPreviewOverlay}>
                  <Text style={s.fotoPreviewTxt}>✓ Documento adicionado — toque para trocar</Text>
                </View>
              </TouchableOpacity>
            ) : skipped ? (
              <View style={[s.fotoPlaceholder, { borderColor: '#607D8B' }]}>
                <Text style={{ fontSize: 40, marginBottom: 8 }}>⏭️</Text>
                <Text style={[s.fotoPlaceholderTxt, { color: '#607D8B' }]}>Documento pulado</Text>
                <TouchableOpacity onPress={() => setSkippedDocs(p=>{ const n=[...p]; n[docIndex]=false; return n; })} style={{ marginTop: 12 }}>
                  <Text style={{ color: '#6C63FF', fontSize: 13, fontWeight: '600' }}>Adicionar mesmo assim</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={[s.fotoPlaceholder, { borderColor: '#6C63FF33' }]}>
                <Text style={{ fontSize: 64, marginBottom: 12 }}>{step.icon}</Text>
                <Text style={s.fotoPlaceholderTxt}>Nenhum documento adicionado</Text>
              </View>
            )}
          </View>
        </ScrollView>

        <View style={[s.darkFooter, { backgroundColor: '#0A0A14' }]}>
          {!doc && !skipped && (
            <View style={{ gap: 8, marginBottom: 10 }}>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <TouchableOpacity style={[s.secBtn, { flex: 1, borderColor: '#6C63FF44' }]} onPress={async () => { const u = await pickImage('camera'); if (u) { setDocs(p=>{ const n=[...p]; n[docIndex]=u; return n; }); setDocsName(p=>{ const n=[...p]; n[docIndex]='foto.jpg'; return n; }); } }}>
                  <Text style={s.secBtnTxt}>📷 Câmera</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[s.secBtn, { flex: 1, borderColor: '#6C63FF44' }]} onPress={async () => { const u = await pickImage('gallery'); if (u) { setDocs(p=>{ const n=[...p]; n[docIndex]=u; return n; }); setDocsName(p=>{ const n=[...p]; n[docIndex]='foto.jpg'; return n; }); } }}>
                  <Text style={s.secBtnTxt}>🖼️ Galeria</Text>
                </TouchableOpacity>
              </View>
              <TouchableOpacity style={[s.secBtn, { borderColor: '#6C63FF44' }]} onPress={async () => { const r = await pickDoc(); if (r) { setDocs(p=>{ const n=[...p]; n[docIndex]=r.uri; return n; }); setDocsName(p=>{ const n=[...p]; n[docIndex]=r.name; return n; }); } }}>
                <Text style={s.secBtnTxt}>📄 Selecionar PDF ou Arquivo</Text>
              </TouchableOpacity>
            </View>
          )}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <TouchableOpacity onPress={() => skipDoc(docIndex)} style={s.skipBtn}>
              <Text style={s.skipBtnTxt}>Pular</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[s.nextBtn, { flex: 1, backgroundColor: '#6C63FF' }]}
              onPress={() => { if (docIndex < DOC_STEPS.length-1) setDocIndex(i=>i+1); else setActiveSection(null); }}>
              <Text style={s.nextBtnTxt}>{docIndex === DOC_STEPS.length-1 ? 'Concluir ✓' : 'Próximo →'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }

  // ══════════════════════════════════════════════════════════════════════════
  // FORM WIZARD
  // ══════════════════════════════════════════════════════════════════════════
  if (activeSection === 'form') {
    const FORM_STEPS = ['Tipo', 'Titular', 'Endereço', 'Projeto'];
    const progress = (formStep + 1) / FORM_STEPS.length;

    return (
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={s.formHdr}>
          <TouchableOpacity onPress={() => formStep > 0 ? setFormStep(f=>f-1) : setActiveSection(null)} style={s.backBtn}>
            <Text style={s.backTxt}>‹</Text>
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <View style={s.formBar}><View style={[s.formBarFill, { width: Math.round(progress * (W - 80)) }]} /></View>
            <Text style={s.formStepLbl}>{FORM_STEPS[formStep]} — {formStep+1}/{FORM_STEPS.length}</Text>
          </View>
        </View>

        <ScrollView style={{ flex: 1, backgroundColor: COLORS.background }} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingBottom: 120 }}>
          {formStep === 0 && (
            <View>
              <Text style={s.sectionTitle}>Tipo de Solicitação</Text>
              {[{ v:'aumento_carga', l:'⬆️ Aumento de Carga', d:'Aumentar a potência da instalação existente.' },
                { v:'nova_ligacao',  l:'🔌 Nova Ligação',     d:'Primeira ligação de energia no imóvel.' }].map(o => (
                <TouchableOpacity key={o.v} style={[s.optCard, form.tipo===o.v && s.optCardActive]} onPress={() => setF('tipo',o.v)}>
                  <View style={{ flex: 1 }}>
                    <Text style={[s.optTitle, form.tipo===o.v && s.optTitleActive]}>{o.l}</Text>
                    <Text style={s.optDesc}>{o.d}</Text>
                  </View>
                  {form.tipo===o.v && <View style={s.optCheck}><Text style={{ color:'#fff', fontWeight:'700' }}>✓</Text></View>}
                </TouchableOpacity>
              ))}
              <Text style={[s.sectionTitle, { marginTop: 24 }]}>Tipo de Unidade</Text>
              <View style={s.gridRow}>
                {TIPOS_UNIDADE.map(o => (
                  <TouchableOpacity key={o.value} style={[s.gridCard, form.tipo_unidade===o.value && s.gridCardActive]} onPress={() => setF('tipo_unidade',o.value)}>
                    <Text style={s.gridEmoji}>{o.icon}</Text>
                    <Text style={[s.gridLbl, form.tipo_unidade===o.value && s.gridLblActive]}>{o.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}
          {formStep === 1 && (
            <View>
              <Text style={s.sectionTitle}>Dados do Titular</Text>
              {[
                { label:'Nome Completo *', key:'nome_titular', ph:'João da Silva', kb:'default' as const },
                { label:'CPF / CNPJ',      key:'cpf_cnpj',     ph:'000.000.000-00', kb:'numeric' as const },
                { label:'WhatsApp',         key:'telefone',     ph:'(71) 99999-9999', kb:'phone-pad' as const },
                { label:'E-mail',           key:'email_cliente',ph:'email@exemplo.com', kb:'email-address' as const },
              ].map(f => (
                <View key={f.key} style={s.fieldGroup}>
                  <Text style={s.fieldLabel}>{f.label}</Text>
                  <TextInput style={s.input} placeholder={f.ph} value={(form as any)[f.key]}
                    onChangeText={v => setF(f.key as keyof FormData, v)} keyboardType={f.kb}
                    autoCapitalize="none" placeholderTextColor="#BDBDBD" />
                </View>
              ))}
            </View>
          )}
          {formStep === 2 && (
            <View>
              <Text style={s.sectionTitle}>Endereço da Instalação</Text>
              {/* CEP com busca automática ViaCEP */}
              <View style={s.fieldGroup}>
                <Text style={s.fieldLabel}>CEP</Text>
                <TextInput
                  style={s.input}
                  placeholder="00000-000"
                  value={form.cep}
                  keyboardType="numeric"
                  maxLength={9}
                  placeholderTextColor="#BDBDBD"
                  onChangeText={v => {
                    const digits = v.replace(/\D/g, '');
                    const fmt = digits.length > 5 ? digits.slice(0,5) + '-' + digits.slice(5,8) : digits;
                    setF('cep', fmt);
                    if (digits.length === 8) buscarCEP(digits);
                  }}
                />
              </View>
              {[
                { label:'Logradouro', key:'logradouro', ph:'Preenchido automaticamente', kb:'default' as const },
                { label:'Número',     key:'numero',     ph:'123 / S/N',                  kb:'default' as const },
                { label:'Bairro',     key:'bairro',     ph:'Preenchido automaticamente', kb:'default' as const },
                { label:'Cidade *',   key:'cidade',     ph:'Preenchida automaticamente', kb:'default' as const },
              ].map(f => (
                <View key={f.key} style={s.fieldGroup}>
                  <Text style={s.fieldLabel}>{f.label}</Text>
                  <TextInput style={s.input} placeholder={f.ph} value={(form as any)[f.key]}
                    onChangeText={v => setF(f.key as keyof FormData, v)} keyboardType={f.kb}
                    placeholderTextColor="#BDBDBD" />
                </View>
              ))}
            </View>
          )}
          {formStep === 3 && (
            <View>
              <Text style={s.sectionTitle}>Potência da Usina (kW)</Text>
              <View style={s.potGrid}>
                {POTENCIAS.map(p => (
                  <TouchableOpacity key={p} style={[s.potBtn, form.potencia_kw===p && s.potBtnActive]} onPress={() => setF('potencia_kw',p)}>
                    <Text style={[s.potTxt, form.potencia_kw===p && s.potTxtActive]}>{p}</Text>
                    <Text style={[{ fontSize:10, color:COLORS.textSecondary }, form.potencia_kw===p && { color:'rgba(255,255,255,.8)' }]}>kW</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View style={s.fieldGroup}>
                <Text style={s.fieldLabel}>Outro valor</Text>
                <TextInput style={s.input} placeholder="Ex: 45" keyboardType="numeric"
                  value={!POTENCIAS.includes(form.potencia_kw) ? form.potencia_kw : ''}
                  onChangeText={v => setF('potencia_kw',v)} placeholderTextColor="#BDBDBD" />
              </View>
              <View style={s.fieldGroup}>
                <Text style={s.fieldLabel}>Observações</Text>
                <TextInput style={[s.input, { height:100, textAlignVertical:'top', paddingTop:12 }]}
                  placeholder="Informações extras para o técnico..." value={form.observacoes}
                  onChangeText={v => setF('observacoes',v)} multiline placeholderTextColor="#BDBDBD" />
              </View>
            </View>
          )}
        </ScrollView>

        <View style={s.formFooter}>
          {formStep < FORM_STEPS.length-1 ? (
            <TouchableOpacity style={s.formNextBtn} onPress={() => setFormStep(f=>f+1)}>
              <Text style={s.formNextTxt}>Próximo →</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={s.formNextBtn} onPress={() => setActiveSection(null)}>
              <Text style={s.formNextTxt}>Salvar Dados ✓</Text>
            </TouchableOpacity>
          )}
        </View>
      </KeyboardAvoidingView>
    );
  }

  // ══════════════════════════════════════════════════════════════════════════
  // HOME — CARDS DINÂMICOS
  // ══════════════════════════════════════════════════════════════════════════
  const fotoCount = fotos.filter(Boolean).length;
  const docCount = docs.filter(Boolean).length;

  return (
    <View style={{ flex: 1, backgroundColor: '#F0F4F0' }}>
      {/* Header */}
      <View style={s.homeHdr}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={s.backBtn}>
          <Text style={s.backTxt}>‹</Text>
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={s.homeHdrTitle}>Nova Vistoria</Text>
          <Text style={s.homeHdrSub}>Preencha todas as seções abaixo</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 120 }}>
        {/* Progress bar geral */}
        <View style={s.overallProgress}>
          <View style={s.overallProgressBar}>
            <View style={[s.overallProgressFill, {
              width: Math.round(Math.min(100, ((formDone ? 33 : 0) + (fotoCount > 0 ? 33 : 0) + (docCount > 0 ? 34 : 0))) / 100 * (W - 72))
            }]} />
          </View>
          <Text style={s.overallProgressTxt}>
            {formDone && fotoCount > 0 && docCount > 0 ? 'Pronto para enviar!' : 'Complete todas as seções'}
          </Text>
        </View>

        {/* Card 1 — Dados */}
        <TouchableOpacity style={[s.sectionCard, formDone && s.sectionCardDone]} onPress={() => { setFormStep(0); setActiveSection('form'); }}>
          <View style={[s.sectionCardIcon, { backgroundColor: formDone ? '#E8F5E9' : '#F5F5F5' }]}>
            <Text style={{ fontSize: 28 }}>📋</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.sectionCardTitle}>Dados da Solicitação</Text>
            <Text style={s.sectionCardSub}>
              {formDone
                ? `${form.nome_titular} • ${form.potencia_kw}kW • ${form.cidade}`
                : 'Tipo, titular, endereço e potência'}
            </Text>
          </View>
          <View style={[s.sectionCardBadge, formDone && s.sectionCardBadgeDone]}>
            <Text style={[s.sectionCardBadgeTxt, formDone && { color: COLORS.primary }]}>
              {formDone ? '✓' : '→'}
            </Text>
          </View>
        </TouchableOpacity>

        {/* Card 2 — Fotos */}
        <TouchableOpacity style={[s.sectionCard, fotoCount > 0 && s.sectionCardDone]} onPress={() => { setFotoIndex(0); setActiveSection('fotos'); }}>
          <View style={[s.sectionCardIcon, { backgroundColor: fotoCount > 0 ? '#E8F5E9' : '#F5F5F5' }]}>
            <Text style={{ fontSize: 28 }}>📷</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.sectionCardTitle}>Fotos da Vistoria</Text>
            <Text style={s.sectionCardSub}>
              {fotoCount > 0
                ? `${fotoCount} de ${FOTO_STEPS.length} fotos adicionadas`
                : `${FOTO_STEPS.length} fotos do local — vista aérea, quadro, telhado...`}
            </Text>
            {fotoCount > 0 && (
              <View style={{ flexDirection: 'row', gap: 4, marginTop: 8 }}>
                {fotos.map((f, i) => (
                  <View key={i} style={[s.fotoMiniDot, { backgroundColor: f ? COLORS.primary : skippedFotos[i] ? '#B0BEC5' : '#E0E0E0' }]} />
                ))}
              </View>
            )}
          </View>
          <View style={[s.sectionCardBadge, fotoCount > 0 && s.sectionCardBadgeDone]}>
            <Text style={[s.sectionCardBadgeTxt, fotoCount > 0 && { color: COLORS.primary }]}>
              {fotoCount > 0 ? `${fotoCount}/${FOTO_STEPS.length}` : '→'}
            </Text>
          </View>
        </TouchableOpacity>

        {/* Card 3 — Documentos */}
        <TouchableOpacity style={[s.sectionCard, docCount > 0 && s.sectionCardDone]} onPress={() => { setDocIndex(0); setActiveSection('documentos'); }}>
          <View style={[s.sectionCardIcon, { backgroundColor: docCount > 0 ? '#EDE7F6' : '#F5F5F5' }]}>
            <Text style={{ fontSize: 28 }}>📄</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.sectionCardTitle}>Documentos</Text>
            <Text style={s.sectionCardSub}>
              {docCount > 0
                ? `${docCount} documento(s) adicionado(s)`
                : 'Conta de energia, RG/CNH, documentos opcionais'}
            </Text>
            {docCount > 0 && (
              <View style={{ flexDirection: 'row', gap: 4, marginTop: 8 }}>
                {docs.map((d, i) => (
                  <View key={i} style={[s.fotoMiniDot, { backgroundColor: d ? '#6C63FF' : skippedDocs[i] ? '#B0BEC5' : '#E0E0E0' }]} />
                ))}
              </View>
            )}
          </View>
          <View style={[s.sectionCardBadge, docCount > 0 && { backgroundColor: '#EDE7F6' }]}>
            <Text style={[s.sectionCardBadgeTxt, docCount > 0 && { color: '#6C63FF' }]}>
              {docCount > 0 ? `${docCount}/${DOC_STEPS.length}` : '→'}
            </Text>
          </View>
        </TouchableOpacity>

        {/* Resumo rápido */}
        {(fotoCount > 0 || docCount > 0 || formDone) && (
          <View style={s.resumoCard}>
            <Text style={s.resumoTitle}>Resumo</Text>
            {form.nome_titular ? <Text style={s.resumoItem}>👤 {form.nome_titular}</Text> : null}
            {form.cidade ? <Text style={s.resumoItem}>📍 {form.cidade}/BA • {form.potencia_kw}kW</Text> : null}
            {form.tipo ? <Text style={s.resumoItem}>🔧 {form.tipo === 'aumento_carga' ? 'Aumento de Carga' : 'Nova Ligação'} • {form.tipo_unidade}</Text> : null}
          </View>
        )}
      </ScrollView>

      {/* Submit footer */}
      <View style={s.submitFooter}>
        <TouchableOpacity
          style={[s.submitBtn, (!form.nome_titular || !form.cidade) && { opacity: 0.5 }]}
          onPress={handleSubmit}
          disabled={!form.nome_titular || !form.cidade}
        >
          <Text style={s.submitBtnTxt}>Enviar Vistoria ✅</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ── Styles ───────────────────────────────────────────────────────────────────
const s = StyleSheet.create({
  // Home
  homeHdr: { backgroundColor: COLORS.primary, paddingTop: 52, paddingBottom: 20, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  homeHdrTitle: { color: '#fff', fontSize: 20, fontWeight: '800' },
  homeHdrSub: { color: 'rgba(255,255,255,.7)', fontSize: 12, marginTop: 2 },
  overallProgress: { backgroundColor: '#fff', borderRadius: 16, padding: 16, marginBottom: 16, shadowColor: '#000', shadowOffset:{width:0,height:2}, shadowOpacity:0.06, shadowRadius:8, elevation:2 },
  overallProgressBar: { height: 6, backgroundColor: '#E0E0E0', borderRadius: 3, marginBottom: 8 },
  overallProgressFill: { height: 6, backgroundColor: COLORS.primary, borderRadius: 3 },
  overallProgressTxt: { fontSize: 12, color: COLORS.textSecondary, fontWeight: '600' },
  sectionCard: { backgroundColor: '#fff', borderRadius: 20, padding: 18, marginBottom: 12, flexDirection: 'row', alignItems: 'center', gap: 14, shadowColor: '#000', shadowOffset:{width:0,height:2}, shadowOpacity:0.06, shadowRadius:8, elevation:2, borderWidth: 2, borderColor: 'transparent' },
  sectionCardDone: { borderColor: '#C8E6C9' },
  sectionCardIcon: { width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  sectionCardTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text, marginBottom: 3 },
  sectionCardSub: { fontSize: 12, color: COLORS.textSecondary, lineHeight: 17 },
  sectionCardBadge: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#F5F5F5', alignItems: 'center', justifyContent: 'center' },
  sectionCardBadgeDone: { backgroundColor: '#E8F5E9' },
  sectionCardBadgeTxt: { fontSize: 14, fontWeight: '800', color: COLORS.textSecondary },
  fotoMiniDot: { width: 8, height: 8, borderRadius: 4 },
  resumoCard: { backgroundColor: COLORS.primaryLight, borderRadius: 16, padding: 16, borderLeftWidth: 4, borderLeftColor: COLORS.primary },
  resumoTitle: { fontSize: 12, fontWeight: '800', color: COLORS.primary, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 8 },
  resumoItem: { fontSize: 13, color: COLORS.primaryDark, marginBottom: 4, fontWeight: '500' },
  submitFooter: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: 20, paddingBottom: 36, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#F0F0F0' },
  submitBtn: { backgroundColor: COLORS.primary, borderRadius: 18, paddingVertical: 18, alignItems: 'center' },
  submitBtnTxt: { color: '#fff', fontWeight: '900', fontSize: 16 },
  // Dark wizard header
  darkHdr: { backgroundColor: '#0A0F0A', paddingTop: 52, paddingBottom: 12, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 10 },
  darkHdrTxt: { color: '#fff', fontSize: 13, fontWeight: '700' },
  darkBar: { height: 3, backgroundColor: 'rgba(255,255,255,.15)', borderRadius: 2, marginTop: 4 },
  darkBarFill: { height: 3, backgroundColor: COLORS.secondary, borderRadius: 2 },
  darkBackBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  darkBackTxt: { fontSize: 30, color: '#fff', fontWeight: '300', lineHeight: 34 },
  darkFooter: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: '#0A0F0A', padding: 16, paddingBottom: 36, borderTopWidth: 1, borderTopColor: '#1E2A1E' },
  // Step info
  stepInfoWrap: { padding: 28, alignItems: 'center' },
  stepIcon: { fontSize: 56, marginBottom: 12 },
  stepLabel: { fontSize: 24, fontWeight: '900', color: '#fff', textAlign: 'center', marginBottom: 8 },
  stepDesc: { fontSize: 14, color: 'rgba(255,255,255,.6)', textAlign: 'center', lineHeight: 20 },
  // Photo/doc placeholders
  fotoPreview: { width: '100%', height: 280, borderRadius: 20 },
  fotoPreviewOverlay: { backgroundColor: 'rgba(26,122,46,.85)', borderRadius: 12, paddingVertical: 10, paddingHorizontal: 16, marginTop: 8, alignItems: 'center' },
  fotoPreviewTxt: { color: '#fff', fontSize: 13, fontWeight: '600' },
  fotoPlaceholder: { width: '100%', height: 280, borderRadius: 20, backgroundColor: '#161D16', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#2A3A2A', borderStyle: 'dashed' },
  fotoPlaceholderTxt: { color: '#4A6A4A', fontSize: 15, fontWeight: '600' },
  mapsPlaceholder: { width: '100%', height: 280, borderRadius: 20, backgroundColor: '#0D2818', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: COLORS.primary, borderStyle: 'dashed' },
  mapsPlaceholderTitle: { color: '#fff', fontSize: 18, fontWeight: '800', marginTop: 12, marginBottom: 6 },
  mapsPlaceholderSub: { color: 'rgba(255,255,255,.6)', fontSize: 13, textAlign: 'center', paddingHorizontal: 24 },
  pdfPreview: { width: '100%', height: 280, borderRadius: 20, backgroundColor: '#1A1A2E', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#6C63FF44' },
  pdfName: { color: '#fff', fontSize: 14, fontWeight: '600', textAlign: 'center', marginTop: 10, paddingHorizontal: 20 },
  pdfTap: { color: 'rgba(255,255,255,.5)', fontSize: 12, marginTop: 8 },
  // Buttons
  primaryBtn: { backgroundColor: COLORS.primary, borderRadius: 16, paddingVertical: 16, alignItems: 'center', marginBottom: 10 },
  primaryBtnTxt: { color: '#fff', fontWeight: '800', fontSize: 15 },
  secBtn: { backgroundColor: '#1E2A1E', borderRadius: 14, paddingVertical: 14, alignItems: 'center', borderWidth: 1, borderColor: '#2A3A2A' },
  secBtnTxt: { color: '#fff', fontWeight: '600', fontSize: 14 },
  skipBtn: { paddingVertical: 14, paddingHorizontal: 16, alignItems: 'center' },
  skipBtnTxt: { color: '#607D8B', fontSize: 13, fontWeight: '600' },
  nextBtn: { backgroundColor: COLORS.primary, borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  nextBtnTxt: { color: '#fff', fontWeight: '800', fontSize: 15 },
  // Form
  formHdr: { backgroundColor: COLORS.primary, paddingTop: 52, paddingBottom: 16, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  formBar: { height: 4, backgroundColor: 'rgba(255,255,255,.3)', borderRadius: 2, marginBottom: 4 },
  formBarFill: { height: 4, backgroundColor: '#fff', borderRadius: 2 },
  formStepLbl: { fontSize: 11, color: 'rgba(255,255,255,.85)', fontWeight: '600' },
  formFooter: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: 20, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#F0F0F0' },
  formNextBtn: { backgroundColor: COLORS.primary, borderRadius: 16, paddingVertical: 16, alignItems: 'center' },
  formNextTxt: { color: '#fff', fontWeight: '800', fontSize: 15 },
  backBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  backTxt: { fontSize: 30, fontWeight: '300', color: '#fff', lineHeight: 34 },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: COLORS.text, marginBottom: 16 },
  optCard: { borderWidth: 2, borderColor: COLORS.border, borderRadius: 18, padding: 18, marginBottom: 12, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center' },
  optCardActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primaryLight },
  optTitle: { fontSize: 15, fontWeight: '700', color: COLORS.textSecondary },
  optTitleActive: { color: COLORS.primary },
  optDesc: { fontSize: 12, color: '#9E9E9E', marginTop: 3 },
  optCheck: { width: 26, height: 26, borderRadius: 13, backgroundColor: COLORS.primary, alignItems: 'center', justifyContent: 'center' },
  gridRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  gridCard: { width: (W-60)/2, backgroundColor: '#fff', borderRadius: 16, padding: 16, alignItems: 'center', borderWidth: 2, borderColor: COLORS.border },
  gridCardActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primaryLight },
  gridEmoji: { fontSize: 28, marginBottom: 6 },
  gridLbl: { fontSize: 13, fontWeight: '700', color: COLORS.textSecondary, textAlign: 'center' },
  gridLblActive: { color: COLORS.primary },
  fieldGroup: { marginBottom: 16 },
  fieldLabel: { fontSize: 11, fontWeight: '700', color: COLORS.textSecondary, marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.6 },
  input: { borderWidth: 1.5, borderColor: COLORS.border, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 14, fontSize: 15, color: COLORS.text, backgroundColor: '#fff' },
  potGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 20 },
  potBtn: { width: (W-60)/4, backgroundColor: '#fff', borderRadius: 14, paddingVertical: 14, alignItems: 'center', borderWidth: 2, borderColor: COLORS.border },
  potBtnActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  potTxt: { fontSize: 17, fontWeight: '800', color: COLORS.textSecondary },
  potTxtActive: { color: '#fff' },
  // Badge
  badgeOpc: { backgroundColor: '#37474F', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 20, marginBottom: 4 },
  badgeOpcTxt: { color: '#B0BEC5', fontSize: 10, fontWeight: '700', letterSpacing: 1 },
  // Sending/Success
  sendingBg: { flex: 1, backgroundColor: COLORS.background, alignItems: 'center', justifyContent: 'center' },
  sendingCard: { backgroundColor: '#fff', borderRadius: 24, padding: 40, alignItems: 'center', width: W-60 },
  sendingTitle: { fontSize: 18, fontWeight: '800', color: COLORS.text, marginBottom: 8 },
  sendingHint: { fontSize: 13, color: COLORS.textSecondary, textAlign: 'center' },
  successBg: { flex: 1, backgroundColor: COLORS.background, alignItems: 'center', justifyContent: 'center', padding: 24 },
  successCard: { backgroundColor: '#fff', borderRadius: 28, padding: 32, alignItems: 'center', width: '100%' },
  successIconWrap: { width: 80, height: 80, borderRadius: 40, backgroundColor: COLORS.primaryLight, alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  successTitle: { fontSize: 24, fontWeight: '900', color: COLORS.text, marginBottom: 10 },
  successSub: { fontSize: 14, color: COLORS.textSecondary, textAlign: 'center', lineHeight: 20, marginBottom: 24 },
  statsRow: { flexDirection: 'row', backgroundColor: COLORS.primaryLight, borderRadius: 16, padding: 16, width: '100%', marginBottom: 24 },
  statBox: { flex: 1, alignItems: 'center' },
  statNum: { fontSize: 18, fontWeight: '800', color: COLORS.primary },
  statLbl: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  statDiv: { width: 1, backgroundColor: '#C8E6C9' },
  successBtn: { backgroundColor: COLORS.primary, borderRadius: 16, paddingVertical: 16, width: '100%', alignItems: 'center', marginBottom: 10 },
  successBtnTxt: { color: '#fff', fontWeight: '800', fontSize: 15 },
  successBtnOut: { borderWidth: 2, borderColor: COLORS.border, borderRadius: 16, paddingVertical: 14, width: '100%', alignItems: 'center' },
  successBtnOutTxt: { color: COLORS.textSecondary, fontWeight: '600', fontSize: 15 },
});
