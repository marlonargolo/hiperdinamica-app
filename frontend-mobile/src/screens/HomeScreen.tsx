import React, { useCallback, useState } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet,
  RefreshControl, ActivityIndicator, Alert, Dimensions,
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { getSolicitacoes } from '../services/api';
import { useAuth } from '../hooks/useAuth';
import { COLORS, STATUS_COLORS } from '../utils/theme';

const { width: W } = Dimensions.get('window');

export default function HomeScreen() {
  const [solicitacoes, setSolicitacoes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const { user, logout } = useAuth();
  const navigation = useNavigation<any>();

  const load = async () => {
    try {
      const { data } = await getSolicitacoes();
      setSolicitacoes(data.results || []);
    } catch {
      Alert.alert('Erro', 'Não foi possível carregar as vistorias.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(useCallback(() => { load(); }, []));

  const stats = {
    total: solicitacoes.length,
    pendentes: solicitacoes.filter(s => s.status === 'enviada').length,
    prontas: solicitacoes.filter(s => s.status === 'documentacao_gerada').length,
  };

  const renderItem = ({ item }: { item: any }) => {
    const sc = STATUS_COLORS[item.status] || STATUS_COLORS.rascunho;
    return (
      <TouchableOpacity style={styles.card} onPress={() => navigation.navigate('Detalhe', { id: item.id })} activeOpacity={0.85}>
        <View style={styles.cardLeft}>
          <View style={[styles.cardIconBox, { backgroundColor: sc.bg }]}>
            <Text style={styles.cardIcon}>{item.tipo_unidade === 'rural' ? '🌾' : item.tipo_unidade === 'industrial' ? '🏭' : item.tipo_unidade === 'comercial' ? '🏪' : '🏠'}</Text>
          </View>
        </View>
        <View style={styles.cardBody}>
          <View style={styles.cardTopRow}>
            <Text style={styles.cardName} numberOfLines={1}>{item.cliente_nome}</Text>
            <View style={[styles.statusPill, { backgroundColor: sc.bg }]}>
              <Text style={[styles.statusPillTxt, { color: sc.text }]}>{sc.label}</Text>
            </View>
          </View>
          <Text style={styles.cardSub}>{item.tipo_display} • {item.tipo_unidade}</Text>
          <View style={styles.cardMeta}>
            <Text style={styles.metaItem}>📍 {item.cidade || '—'}/BA</Text>
            <Text style={styles.metaItem}>⚡ {item.potencia_kw || '—'}kW</Text>
            <Text style={styles.metaItem}>📷 {item.total_fotos || 0}</Text>
          </View>
          <Text style={styles.cardDate}>{new Date(item.data_criacao).toLocaleDateString('pt-BR')}</Text>
        </View>
        <View style={styles.cardChevron}><Text style={styles.cardChevronTxt}>›</Text></View>
      </TouchableOpacity>
    );
  };

  const ListHeader = () => (
    <View>
      {/* Stats row */}
      <View style={styles.statsRow}>
        {[
          { label: 'Total', value: stats.total, icon: '📋', color: '#1565C0', bg: '#E3F2FD' },
          { label: 'Aguardando', value: stats.pendentes, icon: '⏳', color: '#E65100', bg: '#FFF3E0' },
          { label: 'Prontas', value: stats.prontas, icon: '✅', color: '#2E7D32', bg: '#E8F5E9' },
        ].map(s => (
          <View key={s.label} style={[styles.statCard, { backgroundColor: s.bg }]}>
            <Text style={styles.statIcon}>{s.icon}</Text>
            <Text style={[styles.statNum, { color: s.color }]}>{s.value}</Text>
            <Text style={styles.statLabel}>{s.label}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.listTitle}>Minhas Vistorias</Text>
    </View>
  );

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View>
            <Text style={styles.greeting}>Olá, {user?.nome?.split(' ')[0]}! 👋</Text>
            <Text style={styles.headerSub}>Hiperdinâmica Solar</Text>
          </View>
          <TouchableOpacity onPress={() => Alert.alert('Sair', 'Deseja sair da conta?', [
            { text: 'Cancelar', style: 'cancel' },
            { text: 'Sair', style: 'destructive', onPress: logout },
          ])} style={styles.avatarBtn}>
            <Text style={styles.avatarTxt}>{user?.nome?.[0]?.toUpperCase() || '?'}</Text>
          </TouchableOpacity>
        </View>
        {/* CTA */}
        <TouchableOpacity style={styles.newBtn} onPress={() => navigation.navigate('NovaVistoria')} activeOpacity={0.9}>
          <Text style={styles.newBtnIcon}>+</Text>
          <View>
            <Text style={styles.newBtnTitle}>Nova Solicitação</Text>
            <Text style={styles.newBtnSub}>Iniciar checklist de vistoria</Text>
          </View>
          <Text style={styles.newBtnArrow}>→</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator style={{ marginTop: 60 }} color={COLORS.primary} size="large" />
      ) : (
        <FlatList
          data={solicitacoes}
          keyExtractor={i => String(i.id)}
          renderItem={renderItem}
          ListHeaderComponent={ListHeader}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} tintColor={COLORS.primary} />}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyIcon}>📋</Text>
              <Text style={styles.emptyTitle}>Nenhuma vistoria ainda</Text>
              <Text style={styles.emptySub}>Toque em "Nova Solicitação" para começar.</Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: { backgroundColor: COLORS.primary, paddingTop: 52, paddingHorizontal: 20, paddingBottom: 24 },
  headerTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 },
  greeting: { fontSize: 22, fontWeight: '800', color: '#fff' },
  headerSub: { fontSize: 13, color: 'rgba(255,255,255,.75)', marginTop: 2 },
  avatarBtn: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,.2)', alignItems: 'center', justifyContent: 'center' },
  avatarTxt: { color: '#fff', fontWeight: '800', fontSize: 18 },
  newBtn: { backgroundColor: 'rgba(255,255,255,.15)', borderRadius: 18, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,.25)' },
  newBtnIcon: { fontSize: 28, color: '#fff', fontWeight: '300' },
  newBtnTitle: { color: '#fff', fontWeight: '800', fontSize: 16 },
  newBtnSub: { color: 'rgba(255,255,255,.7)', fontSize: 12, marginTop: 2 },
  newBtnArrow: { marginLeft: 'auto', color: 'rgba(255,255,255,.7)', fontSize: 22 },
  statsRow: { flexDirection: 'row', gap: 10, padding: 20, paddingBottom: 4 },
  statCard: { flex: 1, borderRadius: 16, padding: 14, alignItems: 'center' },
  statIcon: { fontSize: 22, marginBottom: 4 },
  statNum: { fontSize: 22, fontWeight: '900' },
  statLabel: { fontSize: 10, color: COLORS.textSecondary, marginTop: 2, fontWeight: '600' },
  listTitle: { fontSize: 16, fontWeight: '800', color: COLORS.text, paddingHorizontal: 20, paddingBottom: 10, paddingTop: 6 },
  listContent: { paddingBottom: 40 },
  card: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff', marginHorizontal: 20, marginBottom: 10, borderRadius: 18, padding: 14, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 2 },
  cardLeft: { marginRight: 12 },
  cardIconBox: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  cardIcon: { fontSize: 24 },
  cardBody: { flex: 1 },
  cardTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 3 },
  cardName: { fontSize: 15, fontWeight: '700', color: COLORS.text, flex: 1, marginRight: 8 },
  statusPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
  statusPillTxt: { fontSize: 10, fontWeight: '700' },
  cardSub: { fontSize: 12, color: COLORS.textSecondary, marginBottom: 6 },
  cardMeta: { flexDirection: 'row', gap: 10 },
  metaItem: { fontSize: 11, color: COLORS.textSecondary },
  cardDate: { fontSize: 10, color: '#BDBDBD', marginTop: 6 },
  cardChevron: { paddingLeft: 8 },
  cardChevronTxt: { fontSize: 20, color: '#BDBDBD' },
  empty: { alignItems: 'center', paddingTop: 60, paddingHorizontal: 40 },
  emptyIcon: { fontSize: 56, marginBottom: 16 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: COLORS.text, marginBottom: 6 },
  emptySub: { fontSize: 14, color: COLORS.textSecondary, textAlign: 'center', lineHeight: 20 },
});
