import React, { useEffect, useState } from 'react';
import {
  View, Text, ScrollView, StyleSheet, TouchableOpacity,
  Image, Alert, ActivityIndicator, Linking,
} from 'react-native';
import { useRoute } from '@react-navigation/native';
import { getSolicitacao } from '../services/api';
import { COLORS, STATUS_COLORS } from '../utils/theme';

export default function DetalheScreen() {
  const route = useRoute<any>();
  const { id } = route.params;
  const [sol, setSol] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<'dados' | 'fotos' | 'docs'>('dados');

  useEffect(() => {
    getSolicitacao(id).then(r => setSol(r.data)).catch(() =>
      Alert.alert('Erro', 'Não foi possível carregar os detalhes.')
    );
  }, [id]);

  if (!sol) return <ActivityIndicator style={{ flex: 1 }} color={COLORS.primary} size="large" />;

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
    <View style={styles.container}>
      {/* Status banner */}
      <View style={[styles.statusBanner, { backgroundColor: sc.bg }]}>
        <Text style={[styles.statusText, { color: sc.text }]}>{sc.label}</Text>
        {sol.status === 'em_analise' && (
          <Text style={styles.processingHint}>⏳ IA processando... aguarde alguns minutos</Text>
        )}
        {sol.status === 'documentacao_gerada' && (
          <Text style={styles.processingHint}>✅ Documentação disponível na aba Docs</Text>
        )}
      </View>

      {/* Tabs */}
      <View style={styles.tabBar}>
        {TABS.map(t => (
          <TouchableOpacity key={t.id} style={[styles.tab, activeTab === t.id && styles.tabActive]}
            onPress={() => setActiveTab(t.id as any)}>
            <Text style={[styles.tabText, activeTab === t.id && styles.tabTextActive]}>{t.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView style={styles.body} contentContainerStyle={{ paddingBottom: 40 }}>

        {/* Dados */}
        {activeTab === 'dados' && (
          <View>
            <Card title="Identificação">
              <Row label="Titular" value={sol.nome_titular} />
              <Row label="CPF/CNPJ" value={sol.cpf_cnpj} />
              <Row label="Telefone" value={sol.telefone} />
              <Row label="E-mail" value={sol.email_cliente} />
            </Card>
            <Card title="Localização">
              <Row label="Endereço" value={`${sol.logradouro}, ${sol.numero}`} />
              <Row label="Bairro" value={sol.bairro} />
              <Row label="Cidade" value={`${sol.cidade}/${sol.estado}`} />
              <Row label="CEP" value={sol.cep} />
            </Card>
            <Card title="Projeto">
              <Row label="Tipo" value={sol.tipo_display} />
              <Row label="Unidade" value={sol.tipo_unidade} />
              <Row label="Potência" value={sol.potencia_kw ? `${sol.potencia_kw} kW` : '-'} />
              <Row label="Obs." value={sol.observacoes} />
            </Card>
            {sol.dados_extraidos?.doc_info?.nome && (
              <Card title="Dados Extraídos pela IA">
                <Row label="Nome (doc)" value={sol.dados_extraidos.doc_info.nome} />
                <Row label="Tensão" value={sol.dados_extraidos.bill_info?.tensao} />
                <Row label="Conta Contrato" value={sol.dados_extraidos.bill_info?.conta_contrato} />
                <Row label="Medidor" value={sol.dados_extraidos.bill_info?.numero_medidor} />
                <Row label="Transformador" value={sol.dados_extraidos.photo_info?.transformador_identificado} />
                <Row label="Disjuntor" value={sol.dados_extraidos.photo_info?.disjuntor_recomendado} />
                <Row label="Conclusão" value={sol.dados_extraidos.photo_info?.conclusao_tecnica} />
              </Card>
            )}
          </View>
        )}

        {/* Fotos */}
        {activeTab === 'fotos' && (
          <View>
            {docs_cli.length > 0 && (
              <View style={{ marginBottom: 20 }}>
                <Text style={styles.groupTitle}>Documentos do Cliente</Text>
                <View style={styles.photoGrid}>
                  {docs_cli.map((a: any) => (
                    <TouchableOpacity key={a.id} onPress={() => Linking.openURL(a.url)} style={styles.photoCell}>
                      <Image source={{ uri: a.url }} style={styles.photoImg} />
                      <Text style={styles.photoCaption}>{a.tipo === 'documento_cliente' ? 'RG/CNH' : 'Conta'}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}
            <Text style={styles.groupTitle}>Fotos de Vistoria ({fotos.length})</Text>
            {fotos.length === 0 ? (
              <Text style={styles.emptyHint}>Nenhuma foto enviada.</Text>
            ) : (
              <View style={styles.photoGrid}>
                {fotos.map((a: any, i: number) => (
                  <TouchableOpacity key={a.id} onPress={() => Linking.openURL(a.url)} style={styles.photoCell}>
                    <Image source={{ uri: a.url }} style={styles.photoImg} />
                    <Text style={styles.photoCaption}>{a.descricao || `Foto ${i + 1}`}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        )}

        {/* Documentos gerados */}
        {activeTab === 'docs' && (
          <View>
            {docs_gerados.length === 0 ? (
              <View style={styles.emptyDocs}>
                <Text style={styles.emptyDocsIcon}>📄</Text>
                <Text style={styles.emptyDocsText}>Documentação não gerada ainda.</Text>
                {sol.status === 'enviada' && (
                  <Text style={styles.emptyDocsHint}>Aguarde o processamento pelo vendedor.</Text>
                )}
                {sol.status === 'em_analise' && (
                  <Text style={styles.emptyDocsHint}>⏳ Processando com IA... aguarde ~2 minutos.</Text>
                )}
              </View>
            ) : (
              docs_gerados.map((d: any) => (
                <View key={d.id} style={styles.docCard}>
                  <View style={styles.docHeader}>
                    <Text style={styles.docIcon}>
                      {d.tipo === 'relatorio' ? '📋' : d.tipo === 'lista_materiais' ? '🔧' : '📝'}
                    </Text>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.docTitle}>{d.tipo_display}</Text>
                      <Text style={styles.docDate}>{new Date(d.data_geracao).toLocaleString('pt-BR')}</Text>
                    </View>
                  </View>
                  {d.pdf_url && (
                    <TouchableOpacity style={styles.downloadBtn} onPress={() => Linking.openURL(d.pdf_url)}>
                      <Text style={styles.downloadBtnText}>⬇️ Download PDF</Text>
                    </TouchableOpacity>
                  )}
                  {d.conteudo_texto ? (
                    <View style={styles.previewBox}>
                      <Text style={styles.previewText} numberOfLines={8}>{d.conteudo_texto}</Text>
                    </View>
                  ) : null}
                </View>
              ))
            )}
            {sol.gdrive_folder_url && (
              <TouchableOpacity style={styles.driveBtn} onPress={() => Linking.openURL(sol.gdrive_folder_url)}>
                <Text style={styles.driveBtnText}>📂 Ver no Google Drive</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={cardStyles.card}>
      <Text style={cardStyles.title}>{title}</Text>
      {children}
    </View>
  );
}
function Row({ label, value }: { label: string; value?: string | null }) {
  return (
    <View style={cardStyles.row}>
      <Text style={cardStyles.label}>{label}</Text>
      <Text style={cardStyles.value}>{value || '—'}</Text>
    </View>
  );
}
const cardStyles = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 16, marginBottom: 12 },
  title: { fontSize: 13, fontWeight: '700', color: COLORS.primary, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 12 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: '#F5F5F5' },
  label: { fontSize: 13, color: COLORS.textSecondary, fontWeight: '600' },
  value: { fontSize: 13, color: COLORS.text, maxWidth: '55%', textAlign: 'right' },
});

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  statusBanner: { padding: 12, alignItems: 'center' },
  statusText: { fontSize: 14, fontWeight: '700' },
  processingHint: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  tabBar: { flexDirection: 'row', backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: COLORS.border },
  tab: { flex: 1, paddingVertical: 12, alignItems: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabActive: { borderBottomColor: COLORS.primary },
  tabText: { fontSize: 13, fontWeight: '600', color: COLORS.textSecondary },
  tabTextActive: { color: COLORS.primary },
  body: { flex: 1, padding: 16 },
  groupTitle: { fontSize: 14, fontWeight: '700', color: COLORS.text, marginBottom: 12 },
  photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  photoCell: { width: '30%' },
  photoImg: { width: '100%', aspectRatio: 1, borderRadius: 10 },
  photoCaption: { fontSize: 10, color: COLORS.textSecondary, textAlign: 'center', marginTop: 3 },
  emptyHint: { color: COLORS.textSecondary, fontSize: 13 },
  emptyDocs: { alignItems: 'center', paddingTop: 48 },
  emptyDocsIcon: { fontSize: 48, marginBottom: 12 },
  emptyDocsText: { fontSize: 16, fontWeight: '600', color: COLORS.text },
  emptyDocsHint: { fontSize: 13, color: COLORS.textSecondary, marginTop: 4, textAlign: 'center' },
  docCard: { backgroundColor: '#fff', borderRadius: 16, padding: 16, marginBottom: 12 },
  docHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  docIcon: { fontSize: 32 },
  docTitle: { fontSize: 15, fontWeight: '700', color: COLORS.text },
  docDate: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  downloadBtn: { backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 12, alignItems: 'center', marginBottom: 10 },
  downloadBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  previewBox: { backgroundColor: COLORS.background, borderRadius: 10, padding: 12 },
  previewText: { fontSize: 12, color: COLORS.textSecondary, lineHeight: 18 },
  driveBtn: { backgroundColor: '#E8F0FE', borderRadius: 14, padding: 14, alignItems: 'center', marginTop: 8 },
  driveBtnText: { color: '#1565C0', fontWeight: '700', fontSize: 14 },
});
