import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput, ActivityIndicator, RefreshControl, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../contexts/ThemeContext';
import { apiGet, apiPost } from '../../utils/api';
import { useRouter } from 'expo-router';

const LIFECYCLE_COLORS: Record<string, string> = {
  subscriber: '#6B7280', lead: '#3B82F6', marketing_qualified: '#8B5CF6',
  sales_qualified: '#F59E0B', opportunity: '#EF4444', customer: '#10B981', evangelist: '#EC4899'
};

const STATUS_LABELS: Record<string, string> = {
  new: 'New', contacted: 'Contacted', qualified: 'Qualified',
  proposal: 'Proposal', won: 'Won', lost: 'Lost'
};

export default function LeadsScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const [leads, setLeads] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [newLead, setNewLead] = useState({ first_name: '', last_name: '', email: '', phone: '', company: '' });
  const [addLoading, setAddLoading] = useState(false);

  const loadLeads = useCallback(async () => {
    try {
      const params = search ? `?search=${encodeURIComponent(search)}` : '';
      const data = await apiGet(`/leads${params}`);
      setLeads(data.leads || []);
    } catch (e) { console.log('Load leads error:', e); }
    setLoading(false);
    setRefreshing(false);
  }, [search]);

  useEffect(() => { loadLeads(); }, [loadLeads]);

  const handleAdd = async () => {
    if (!newLead.first_name || !newLead.email) return;
    setAddLoading(true);
    try {
      await apiPost('/leads', newLead);
      setShowAdd(false);
      setNewLead({ first_name: '', last_name: '', email: '', phone: '', company: '' });
      loadLeads();
    } catch (e) { console.log('Add error:', e); }
    setAddLoading(false);
  };

  const getScoreColor = (score: number) => {
    if (score >= 70) return '#10B981';
    if (score >= 40) return '#F59E0B';
    return '#EF4444';
  };

  const renderLead = ({ item }: { item: any }) => (
    <TouchableOpacity
      testID={`lead-item-${item.lead_id}`}
      style={[styles.leadCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
      onPress={() => router.push(`/lead/${item.lead_id}`)}
    >
      <View style={styles.leadCardTop}>
        <View style={[styles.avatar, { backgroundColor: LIFECYCLE_COLORS[item.lifecycle_stage] || theme.primary }]}>
          <Text style={styles.avatarText}>
            {(item.first_name?.[0] || '').toUpperCase()}{(item.last_name?.[0] || '').toUpperCase()}
          </Text>
        </View>
        <View style={{ flex: 1, marginLeft: 12 }}>
          <Text style={[styles.leadName, { color: theme.text }]}>{item.first_name} {item.last_name}</Text>
          <Text style={[styles.leadCompany, { color: theme.muted }]}>{item.company || 'No company'} {item.job_title ? `· ${item.job_title}` : ''}</Text>
        </View>
        <View style={[styles.scoreBadge, { backgroundColor: getScoreColor(item.score) + '20' }]}>
          <Text style={[styles.scoreText, { color: getScoreColor(item.score) }]}>{item.score}</Text>
        </View>
      </View>
      <View style={styles.leadCardBottom}>
        <View style={[styles.tag, { backgroundColor: (LIFECYCLE_COLORS[item.lifecycle_stage] || '#6B7280') + '20' }]}>
          <Text style={[styles.tagText, { color: LIFECYCLE_COLORS[item.lifecycle_stage] || '#6B7280' }]}>
            {item.lifecycle_stage?.replace('_', ' ').toUpperCase()}
          </Text>
        </View>
        <View style={[styles.tag, { backgroundColor: theme.border }]}>
          <Text style={[styles.tagText, { color: theme.muted }]}>{STATUS_LABELS[item.status] || item.status}</Text>
        </View>
        <View style={{ flex: 1 }} />
        <Ionicons name="chevron-forward" size={16} color={theme.muted} />
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <Text style={[styles.title, { color: theme.text }]}>Leads</Text>
        <TouchableOpacity testID="add-lead-btn" onPress={() => setShowAdd(true)} style={[styles.addBtn, { backgroundColor: theme.primary }]}>
          <Ionicons name="add" size={22} color="#FFF" />
        </TouchableOpacity>
      </View>

      <View style={styles.searchRow}>
        <View style={[styles.searchBox, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Ionicons name="search" size={18} color={theme.muted} />
          <TextInput
            testID="search-leads-input"
            style={[styles.searchInput, { color: theme.text }]}
            placeholder="Search leads..."
            placeholderTextColor={theme.muted}
            value={search}
            onChangeText={setSearch}
            onSubmitEditing={loadLeads}
            returnKeyType="search"
          />
          {search ? (
            <TouchableOpacity onPress={() => { setSearch(''); }}>
              <Ionicons name="close-circle" size={18} color={theme.muted} />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator size="large" color={theme.primary} /></View>
      ) : (
        <FlatList
          data={leads}
          keyExtractor={item => item.lead_id}
          renderItem={renderLead}
          contentContainerStyle={styles.listContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadLeads(); }} tintColor={theme.primary} />}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Ionicons name="people-outline" size={48} color={theme.muted} />
              <Text style={[styles.emptyText, { color: theme.muted }]}>No leads found</Text>
              <Text style={[styles.emptyHint, { color: theme.muted }]}>Add your first lead or sync from HubSpot</Text>
            </View>
          }
        />
      )}

      {/* Add Lead Modal */}
      <Modal visible={showAdd} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>Add New Lead</Text>
              <TouchableOpacity testID="close-add-modal" onPress={() => setShowAdd(false)}>
                <Ionicons name="close" size={24} color={theme.text} />
              </TouchableOpacity>
            </View>
            {['first_name', 'last_name', 'email', 'phone', 'company'].map(field => (
              <View key={field} style={styles.modalField}>
                <Text style={[styles.fieldLabel, { color: theme.muted }]}>{field.replace('_', ' ').toUpperCase()}</Text>
                <TextInput
                  testID={`add-lead-${field}`}
                  style={[styles.fieldInput, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
                  value={(newLead as any)[field]}
                  onChangeText={v => setNewLead(prev => ({ ...prev, [field]: v }))}
                  placeholder={field === 'email' ? 'name@company.com' : ''}
                  placeholderTextColor={theme.muted}
                  autoCapitalize={field === 'email' ? 'none' : 'words'}
                  keyboardType={field === 'email' ? 'email-address' : field === 'phone' ? 'phone-pad' : 'default'}
                />
              </View>
            ))}
            <TouchableOpacity testID="submit-add-lead" style={[styles.submitBtn, { backgroundColor: theme.primary }]} onPress={handleAdd} disabled={addLoading}>
              {addLoading ? <ActivityIndicator color="#FFF" size="small" /> : <Text style={styles.submitText}>Add Lead</Text>}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1 },
  title: { fontSize: 22, fontWeight: '800', letterSpacing: -0.5 },
  addBtn: { width: 38, height: 38, borderRadius: 19, justifyContent: 'center', alignItems: 'center' },
  searchRow: { paddingHorizontal: 16, paddingVertical: 10 },
  searchBox: { flexDirection: 'row', alignItems: 'center', borderRadius: 8, borderWidth: 1, paddingHorizontal: 12, height: 44, gap: 8 },
  searchInput: { flex: 1, fontSize: 15, height: 44 },
  listContent: { padding: 16, paddingBottom: 24 },
  leadCard: { borderRadius: 8, borderWidth: 1, padding: 14, marginBottom: 10 },
  leadCardTop: { flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  avatarText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  leadName: { fontSize: 16, fontWeight: '700' },
  leadCompany: { fontSize: 13, marginTop: 2 },
  scoreBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  scoreText: { fontSize: 15, fontWeight: '800' },
  leadCardBottom: { flexDirection: 'row', alignItems: 'center', marginTop: 10, gap: 6 },
  tag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4 },
  tagText: { fontSize: 9, fontWeight: '700', letterSpacing: 0.8 },
  emptyState: { alignItems: 'center', paddingVertical: 60 },
  emptyText: { fontSize: 16, fontWeight: '600', marginTop: 12 },
  emptyHint: { fontSize: 13, marginTop: 4 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { borderTopLeftRadius: 16, borderTopRightRadius: 16, borderWidth: 1, borderBottomWidth: 0, padding: 24, maxHeight: '80%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalTitle: { fontSize: 18, fontWeight: '700' },
  modalField: { marginBottom: 14 },
  fieldLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 1.2, marginBottom: 6 },
  fieldInput: { height: 44, borderRadius: 6, borderWidth: 1, paddingHorizontal: 12, fontSize: 15 },
  submitBtn: { height: 48, borderRadius: 8, justifyContent: 'center', alignItems: 'center', marginTop: 8 },
  submitText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
});
