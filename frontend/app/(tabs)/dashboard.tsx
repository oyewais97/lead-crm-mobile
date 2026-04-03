import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../contexts/ThemeContext';
import { useAuth } from '../../contexts/AuthContext';
import { apiGet, apiPost } from '../../utils/api';
import { useRouter } from 'expo-router';

export default function DashboardScreen() {
  const { theme, toggleTheme, isDark } = useTheme();
  const { user } = useAuth();
  const router = useRouter();
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadDashboard = useCallback(async () => {
    try {
      const data = await apiGet('/reports/dashboard');
      setStats(data);
    } catch (e) {
      console.log('Dashboard error:', e);
    }
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => { loadDashboard(); }, [loadDashboard]);

  const onRefresh = () => { setRefreshing(true); loadDashboard(); };

  const seedData = async () => {
    try {
      await apiPost('/seed');
      loadDashboard();
    } catch (e) { console.log('Seed error:', e); }
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <View style={styles.center}><ActivityIndicator size="large" color={theme.primary} /></View>
      </SafeAreaView>
    );
  }

  const pipelineStages = stats?.pipeline_stages || {};
  const callOutcomes = stats?.call_outcomes || {};
  const scoreDist = stats?.score_distribution || {};
  const statusDist = stats?.status_distribution || {};
  const totalLeads = stats?.total_leads || 0;

  const stageLabels: Record<string, string> = {
    subscriber: 'Subscriber', lead: 'Lead', marketing_qualified: 'MQL',
    sales_qualified: 'SQL', opportunity: 'Opportunity', customer: 'Customer', evangelist: 'Evangelist'
  };

  const stageColors: Record<string, string> = {
    subscriber: '#6B7280', lead: '#3B82F6', marketing_qualified: '#8B5CF6',
    sales_qualified: '#F59E0B', opportunity: '#EF4444', customer: '#10B981', evangelist: '#EC4899'
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <View>
          <Text style={[styles.greeting, { color: theme.muted }]}>Welcome back,</Text>
          <Text style={[styles.userName, { color: theme.text }]}>{user?.name || 'User'}</Text>
        </View>
        <TouchableOpacity testID="theme-toggle" onPress={toggleTheme} style={[styles.themeBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Ionicons name={isDark ? 'sunny' : 'moon'} size={20} color={theme.text} />
        </TouchableOpacity>
      </View>

      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
        contentContainerStyle={styles.scrollContent}
      >
        {totalLeads === 0 && (
          <TouchableOpacity testID="seed-data-btn" onPress={seedData} style={[styles.seedCard, { backgroundColor: theme.primary }]}>
            <Ionicons name="sparkles" size={24} color="#FFF" />
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.seedTitle}>Get Started</Text>
              <Text style={styles.seedSubtitle}>Tap to add sample leads and get started</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#FFF" />
          </TouchableOpacity>
        )}

        {/* Stats Cards */}
        <View style={styles.statsRow}>
          <View style={[styles.statCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={[styles.statIcon, { backgroundColor: theme.primary + '15' }]}>
              <Ionicons name="people" size={20} color={theme.primary} />
            </View>
            <Text testID="total-leads" style={[styles.statValue, { color: theme.text }]}>{totalLeads}</Text>
            <Text style={[styles.statLabel, { color: theme.muted }]}>TOTAL LEADS</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={[styles.statIcon, { backgroundColor: theme.accent + '15' }]}>
              <Ionicons name="call" size={20} color={theme.accent} />
            </View>
            <Text testID="total-calls" style={[styles.statValue, { color: theme.text }]}>{stats?.total_calls || 0}</Text>
            <Text style={[styles.statLabel, { color: theme.muted }]}>TOTAL CALLS</Text>
          </View>
        </View>

        <View style={styles.statsRow}>
          <View style={[styles.statCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={[styles.statIcon, { backgroundColor: theme.success + '15' }]}>
              <Ionicons name="trending-up" size={20} color={theme.success} />
            </View>
            <Text style={[styles.statValue, { color: theme.text }]}>{scoreDist.high || 0}</Text>
            <Text style={[styles.statLabel, { color: theme.muted }]}>HOT LEADS</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={[styles.statIcon, { backgroundColor: theme.warning + '15' }]}>
              <Ionicons name="checkmark-done" size={20} color={theme.warning} />
            </View>
            <Text style={[styles.statValue, { color: theme.text }]}>{statusDist.won || 0}</Text>
            <Text style={[styles.statLabel, { color: theme.muted }]}>WON DEALS</Text>
          </View>
        </View>

        {/* Pipeline */}
        <View style={[styles.sectionCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Pipeline Overview</Text>
          {Object.entries(stageLabels).map(([key, label]) => {
            const count = pipelineStages[key] || 0;
            const maxCount = Math.max(...Object.values(pipelineStages as Record<string, number>).map(Number), 1);
            const pct = (count / maxCount) * 100;
            return (
              <View key={key} style={styles.pipelineRow}>
                <View style={styles.pipelineLabelRow}>
                  <Text style={[styles.pipelineLabel, { color: theme.text }]}>{label}</Text>
                  <Text style={[styles.pipelineCount, { color: theme.muted }]}>{count}</Text>
                </View>
                <View style={[styles.pipelineBar, { backgroundColor: theme.border }]}>
                  <View style={[styles.pipelineFill, { width: `${pct}%`, backgroundColor: stageColors[key] }]} />
                </View>
              </View>
            );
          })}
        </View>

        {/* Call Outcomes */}
        <View style={[styles.sectionCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Call Outcomes</Text>
          <View style={styles.outcomeGrid}>
            {[
              { key: 'answered', label: 'Answered', icon: 'checkmark-circle' as const, color: theme.success },
              { key: 'voicemail', label: 'Voicemail', icon: 'recording' as const, color: theme.warning },
              { key: 'interested', label: 'Interested', icon: 'thumbs-up' as const, color: theme.primary },
              { key: 'not_interested', label: 'Not Interested', icon: 'thumbs-down' as const, color: theme.error },
              { key: 'callback_scheduled', label: 'Callback', icon: 'calendar' as const, color: '#8B5CF6' },
            ].map(item => (
              <View key={item.key} style={[styles.outcomeItem, { borderColor: theme.border }]}>
                <Ionicons name={item.icon} size={18} color={item.color} />
                <Text style={[styles.outcomeValue, { color: theme.text }]}>{callOutcomes[item.key] || 0}</Text>
                <Text style={[styles.outcomeLabel, { color: theme.muted }]}>{item.label}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Recent Activity */}
        <View style={[styles.sectionCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Recent Activity</Text>
          {(stats?.recent_activities || []).slice(0, 5).map((act: any, i: number) => {
            const iconMap: Record<string, string> = { call: 'call', email: 'mail', note: 'document-text', meeting: 'calendar', task: 'checkbox', form_fill: 'document', hubspot_sync: 'sync' };
            return (
              <View key={act.activity_id || i} style={[styles.activityRow, i > 0 && { borderTopColor: theme.border, borderTopWidth: 1 }]}>
                <View style={[styles.activityIcon, { backgroundColor: theme.primary + '15' }]}>
                  <Ionicons name={(iconMap[act.activity_type] || 'ellipse') as any} size={16} color={theme.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.activityTitle, { color: theme.text }]}>{act.title}</Text>
                  <Text style={[styles.activityDesc, { color: theme.muted }]} numberOfLines={1}>{act.description}</Text>
                </View>
              </View>
            );
          })}
          {(stats?.recent_activities || []).length === 0 && (
            <Text style={[styles.emptyText, { color: theme.muted }]}>No recent activity</Text>
          )}
        </View>

        <View style={{ height: 24 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1 },
  greeting: { fontSize: 13, fontWeight: '500' },
  userName: { fontSize: 22, fontWeight: '800', letterSpacing: -0.5 },
  themeBtn: { width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center', borderWidth: 1 },
  scrollContent: { padding: 16 },
  seedCard: { flexDirection: 'row', alignItems: 'center', padding: 16, borderRadius: 8, marginBottom: 16 },
  seedTitle: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  seedSubtitle: { color: '#FFF', fontSize: 12, opacity: 0.8 },
  statsRow: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  statCard: { flex: 1, padding: 16, borderRadius: 8, borderWidth: 1, alignItems: 'center' },
  statIcon: { width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center', marginBottom: 8 },
  statValue: { fontSize: 28, fontWeight: '800', letterSpacing: -1 },
  statLabel: { fontSize: 9, fontWeight: '700', letterSpacing: 1.5, marginTop: 4 },
  sectionCard: { borderRadius: 8, borderWidth: 1, padding: 16, marginBottom: 12 },
  sectionTitle: { fontSize: 16, fontWeight: '700', marginBottom: 14 },
  pipelineRow: { marginBottom: 10 },
  pipelineLabelRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  pipelineLabel: { fontSize: 13, fontWeight: '500' },
  pipelineCount: { fontSize: 13, fontWeight: '600' },
  pipelineBar: { height: 6, borderRadius: 3 },
  pipelineFill: { height: 6, borderRadius: 3 },
  outcomeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  outcomeItem: { width: '30%', borderWidth: 1, borderRadius: 6, padding: 10, alignItems: 'center', flexGrow: 1 },
  outcomeValue: { fontSize: 20, fontWeight: '800', marginTop: 4 },
  outcomeLabel: { fontSize: 9, fontWeight: '600', letterSpacing: 0.5, marginTop: 2, textAlign: 'center' },
  activityRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 12 },
  activityIcon: { width: 32, height: 32, borderRadius: 16, justifyContent: 'center', alignItems: 'center' },
  activityTitle: { fontSize: 14, fontWeight: '600' },
  activityDesc: { fontSize: 12, marginTop: 2 },
  emptyText: { fontSize: 13, textAlign: 'center', paddingVertical: 16 },
});
