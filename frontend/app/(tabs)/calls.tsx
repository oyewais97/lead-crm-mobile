import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput, ActivityIndicator, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../contexts/ThemeContext';
import { apiGet } from '../../utils/api';
import { useRouter } from 'expo-router';

const OUTCOME_CONFIG: Record<string, { label: string; icon: string; color: string }> = {
  answered: { label: 'Answered', icon: 'checkmark-circle', color: '#10B981' },
  voicemail: { label: 'Voicemail', icon: 'recording', color: '#F59E0B' },
  interested: { label: 'Interested', icon: 'thumbs-up', color: '#3B82F6' },
  not_interested: { label: 'Not Interested', icon: 'thumbs-down', color: '#EF4444' },
  callback_scheduled: { label: 'Callback', icon: 'calendar', color: '#8B5CF6' },
};

export default function CallsScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const [calls, setCalls] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [filterOutcome, setFilterOutcome] = useState('');

  const loadCalls = useCallback(async () => {
    try {
      let params = '';
      const qp: string[] = [];
      if (search) qp.push(`search=${encodeURIComponent(search)}`);
      if (filterOutcome) qp.push(`outcome=${filterOutcome}`);
      if (qp.length) params = '?' + qp.join('&');
      const data = await apiGet(`/calls${params}`);
      setCalls(data.calls || []);
    } catch (e) { console.log('Load calls error:', e); }
    setLoading(false);
    setRefreshing(false);
  }, [search, filterOutcome]);

  useEffect(() => { loadCalls(); }, [loadCalls]);

  const formatDuration = (seconds: number) => {
    if (!seconds) return '0:00';
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const formatTime = (iso: string) => {
    try {
      const d = new Date(iso);
      return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
    } catch { return ''; }
  };

  const renderCall = ({ item }: { item: any }) => {
    const outcomeInfo = OUTCOME_CONFIG[item.outcome] || { label: item.status || 'Pending', icon: 'ellipse', color: theme.muted };
    return (
      <TouchableOpacity
        testID={`call-item-${item.call_id}`}
        style={[styles.callCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
        onPress={() => router.push(`/lead/${item.lead_id}`)}
      >
        <View style={styles.callTop}>
          <View style={[styles.dirIcon, { backgroundColor: item.direction === 'outbound' ? theme.primary + '15' : theme.accent + '15' }]}>
            <Ionicons name={item.direction === 'outbound' ? 'call' : 'call'} size={18} color={item.direction === 'outbound' ? theme.primary : theme.accent} />
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={[styles.callName, { color: theme.text }]}>{item.lead_name || 'Unknown'}</Text>
            <Text style={[styles.callMeta, { color: theme.muted }]}>{item.phone_number || item.lead_email} · {formatTime(item.created_at)}</Text>
          </View>
          <Text style={[styles.callDuration, { color: theme.muted }]}>{formatDuration(item.duration_seconds)}</Text>
        </View>
        <View style={styles.callBottom}>
          <View style={[styles.outcomeBadge, { backgroundColor: outcomeInfo.color + '15' }]}>
            <Ionicons name={outcomeInfo.icon as any} size={12} color={outcomeInfo.color} />
            <Text style={[styles.outcomeText, { color: outcomeInfo.color }]}>{outcomeInfo.label}</Text>
          </View>
          <View style={[styles.providerBadge, { backgroundColor: theme.border }]}>
            <Text style={[styles.providerText, { color: theme.muted }]}>{item.provider?.toUpperCase()}</Text>
          </View>
          {item.transcript && (
            <View style={[styles.transcriptBadge, { backgroundColor: theme.primary + '15' }]}>
              <Ionicons name="document-text" size={12} color={theme.primary} />
              <Text style={[styles.transcriptText, { color: theme.primary }]}>Transcript</Text>
            </View>
          )}
        </View>
        {item.ai_summary && (
          <Text style={[styles.summaryText, { color: theme.textSecondary }]} numberOfLines={2}>{item.ai_summary}</Text>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <Text style={[styles.title, { color: theme.text }]}>Calls</Text>
        <Text style={[styles.callCount, { color: theme.muted }]}>{calls.length} records</Text>
      </View>

      <View style={styles.searchRow}>
        <View style={[styles.searchBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Ionicons name="search" size={18} color={theme.muted} />
          <TextInput
            testID="search-calls-input"
            style={[styles.searchInput, { color: theme.text }]}
            placeholder="Search calls, transcripts..."
            placeholderTextColor={theme.muted}
            value={search}
            onChangeText={setSearch}
            onSubmitEditing={loadCalls}
            returnKeyType="search"
          />
        </View>
      </View>

      {/* Outcome Filters */}
      <View style={styles.filterRow}>
        <TouchableOpacity
          testID="filter-all"
          style={[styles.filterChip, !filterOutcome && { backgroundColor: theme.primary + '20', borderColor: theme.primary }]}
          onPress={() => setFilterOutcome('')}
        >
          <Text style={[styles.filterText, { color: !filterOutcome ? theme.primary : theme.muted }]}>All</Text>
        </TouchableOpacity>
        {Object.entries(OUTCOME_CONFIG).map(([key, val]) => (
          <TouchableOpacity
            key={key}
            testID={`filter-${key}`}
            style={[styles.filterChip, filterOutcome === key && { backgroundColor: val.color + '20', borderColor: val.color }]}
            onPress={() => setFilterOutcome(filterOutcome === key ? '' : key)}
          >
            <Ionicons name={val.icon as any} size={12} color={filterOutcome === key ? val.color : theme.muted} />
            <Text style={[styles.filterText, { color: filterOutcome === key ? val.color : theme.muted }]}>{val.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator size="large" color={theme.primary} /></View>
      ) : (
        <FlatList
          data={calls}
          keyExtractor={item => item.call_id}
          renderItem={renderCall}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadCalls(); }} tintColor={theme.primary} />}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Ionicons name="call-outline" size={48} color={theme.muted} />
              <Text style={[styles.emptyText, { color: theme.muted }]}>No calls recorded</Text>
              <Text style={[styles.emptyHint, { color: theme.muted }]}>Make a call from a lead profile to get started</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1 },
  title: { fontSize: 22, fontWeight: '800', letterSpacing: -0.5 },
  callCount: { fontSize: 13 },
  searchRow: { paddingHorizontal: 16, paddingTop: 10 },
  searchBox: { flexDirection: 'row', alignItems: 'center', borderRadius: 8, borderWidth: 1, paddingHorizontal: 12, height: 44, gap: 8 },
  searchInput: { flex: 1, fontSize: 15, height: 44 },
  filterRow: { flexDirection: 'row', paddingHorizontal: 16, paddingVertical: 8, gap: 6, flexWrap: 'wrap' },
  filterChip: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 16, borderWidth: 1, borderColor: 'transparent', gap: 4 },
  filterText: { fontSize: 11, fontWeight: '600' },
  listContent: { padding: 16, paddingBottom: 24 },
  callCard: { borderRadius: 8, borderWidth: 1, padding: 14, marginBottom: 10 },
  callTop: { flexDirection: 'row', alignItems: 'center' },
  dirIcon: { width: 38, height: 38, borderRadius: 19, justifyContent: 'center', alignItems: 'center' },
  callName: { fontSize: 15, fontWeight: '700' },
  callMeta: { fontSize: 12, marginTop: 2 },
  callDuration: { fontSize: 14, fontWeight: '600' },
  callBottom: { flexDirection: 'row', alignItems: 'center', marginTop: 10, gap: 6 },
  outcomeBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4, gap: 4 },
  outcomeText: { fontSize: 10, fontWeight: '700', letterSpacing: 0.5 },
  providerBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4 },
  providerText: { fontSize: 9, fontWeight: '700', letterSpacing: 0.8 },
  transcriptBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4, gap: 4 },
  transcriptText: { fontSize: 10, fontWeight: '600' },
  summaryText: { fontSize: 12, marginTop: 8, lineHeight: 18 },
  emptyState: { alignItems: 'center', paddingVertical: 60 },
  emptyText: { fontSize: 16, fontWeight: '600', marginTop: 12 },
  emptyHint: { fontSize: 13, marginTop: 4, textAlign: 'center' },
});
