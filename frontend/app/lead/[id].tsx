import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Modal, TextInput, Alert, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../contexts/ThemeContext';
import { apiGet, apiPost, apiPut, apiDelete } from '../../utils/api';
import { useRouter, useLocalSearchParams } from 'expo-router';

const LIFECYCLE_COLORS: Record<string, string> = {
  subscriber: '#6B7280', lead: '#3B82F6', marketing_qualified: '#8B5CF6',
  sales_qualified: '#F59E0B', opportunity: '#EF4444', customer: '#10B981', evangelist: '#EC4899'
};

const OUTCOME_OPTIONS = [
  { key: 'answered', label: 'Answered', icon: 'checkmark-circle', color: '#10B981' },
  { key: 'voicemail', label: 'Voicemail', icon: 'recording', color: '#F59E0B' },
  { key: 'interested', label: 'Interested', icon: 'thumbs-up', color: '#3B82F6' },
  { key: 'not_interested', label: 'Not Interested', icon: 'thumbs-down', color: '#EF4444' },
  { key: 'callback_scheduled', label: 'Callback', icon: 'calendar', color: '#8B5CF6' },
];

export default function LeadDetailScreen() {
  const { theme } = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [lead, setLead] = useState<any>(null);
  const [activities, setActivities] = useState<any[]>([]);
  const [calls, setCalls] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'timeline' | 'calls'>('overview');
  const [showCallModal, setShowCallModal] = useState(false);
  const [showOutcomeModal, setShowOutcomeModal] = useState(false);
  const [selectedCall, setSelectedCall] = useState<any>(null);
  const [callNotes, setCallNotes] = useState('');
  const [selectedOutcome, setSelectedOutcome] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState<any>(null);
  const [callingInProgress, setCallingInProgress] = useState(false);
  const [expandedTranscript, setExpandedTranscript] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [leadData, activitiesData, callsData] = await Promise.all([
        apiGet(`/leads/${id}`),
        apiGet(`/activities?lead_id=${id}`),
        apiGet(`/calls?lead_id=${id}`),
      ]);
      setLead(leadData);
      setActivities(activitiesData.activities || []);
      setCalls(callsData.calls || []);
      if (leadData.ai_analysis) setAnalysis(leadData.ai_analysis);
    } catch (e) { console.log('Load lead error:', e); }
    setLoading(false);
    setRefreshing(false);
  }, [id]);

  useEffect(() => { loadData(); }, [loadData]);

  const initiateCall = async (provider: string) => {
    setCallingInProgress(true);
    try {
      const result = await apiPost('/calls', {
        lead_id: id,
        direction: 'outbound',
        provider,
        phone_number: lead?.phone,
      });
      setShowCallModal(false);
      Alert.alert('Call Initiated', `${provider.toUpperCase()} call started to ${lead?.first_name}`);
      loadData();
    } catch (e: any) { Alert.alert('Error', e.message); }
    setCallingInProgress(false);
  };

  const updateOutcome = async () => {
    if (!selectedCall || !selectedOutcome) return;
    try {
      await apiPut(`/calls/${selectedCall.call_id}/outcome`, {
        outcome: selectedOutcome,
        notes: callNotes,
      });
      setShowOutcomeModal(false);
      setSelectedCall(null);
      setSelectedOutcome('');
      setCallNotes('');
      loadData();
    } catch (e: any) { Alert.alert('Error', e.message); }
  };

  const runAnalysis = async () => {
    setAnalyzing(true);
    try {
      const result = await apiPost(`/ai/analyze-lead/${id}`);
      setAnalysis(result.analysis);
    } catch (e: any) { Alert.alert('Error', e.message); }
    setAnalyzing(false);
  };

  const formatDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch { return ''; }
  };

  const formatDuration = (s: number) => {
    if (!s) return '0:00';
    return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <View style={styles.center}><ActivityIndicator size="large" color={theme.primary} /></View>
      </SafeAreaView>
    );
  }

  if (!lead) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <View style={styles.center}><Text style={{ color: theme.muted }}>Lead not found</Text></View>
      </SafeAreaView>
    );
  }

  const stageColor = LIFECYCLE_COLORS[lead.lifecycle_stage] || theme.primary;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      {/* Header */}
      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <TouchableOpacity testID="back-btn" onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={theme.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: theme.text }]} numberOfLines={1}>{lead.first_name} {lead.last_name}</Text>
        <TouchableOpacity testID="call-lead-btn" onPress={() => setShowCallModal(true)} style={[styles.callBtn, { backgroundColor: theme.accent }]}>
          <Ionicons name="call" size={18} color="#FFF" />
        </TouchableOpacity>
      </View>

      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); loadData(); }} tintColor={theme.primary} />}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Lead Card */}
        <View style={[styles.leadCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.leadCardTop}>
            <View style={[styles.avatar, { backgroundColor: stageColor }]}>
              <Text style={styles.avatarText}>{lead.first_name?.[0]}{lead.last_name?.[0]}</Text>
            </View>
            <View style={{ flex: 1, marginLeft: 14 }}>
              <Text style={[styles.leadName, { color: theme.text }]}>{lead.first_name} {lead.last_name}</Text>
              <Text style={[styles.leadEmail, { color: theme.muted }]}>{lead.email}</Text>
              {lead.company && <Text style={[styles.leadCompany, { color: theme.textSecondary }]}>{lead.job_title ? `${lead.job_title} at ` : ''}{lead.company}</Text>}
            </View>
            <View style={[styles.scoreBadge, { backgroundColor: (lead.score >= 70 ? '#10B981' : lead.score >= 40 ? '#F59E0B' : '#EF4444') + '20' }]}>
              <Text style={[styles.scoreValue, { color: lead.score >= 70 ? '#10B981' : lead.score >= 40 ? '#F59E0B' : '#EF4444' }]}>{lead.score}</Text>
              <Text style={[styles.scoreLabel, { color: theme.muted }]}>Score</Text>
            </View>
          </View>

          <View style={styles.tagRow}>
            <View style={[styles.tag, { backgroundColor: stageColor + '20' }]}>
              <Text style={[styles.tagText, { color: stageColor }]}>{lead.lifecycle_stage?.replace('_', ' ').toUpperCase()}</Text>
            </View>
            <View style={[styles.tag, { backgroundColor: theme.border }]}>
              <Text style={[styles.tagText, { color: theme.muted }]}>{lead.status?.toUpperCase()}</Text>
            </View>
            <View style={[styles.tag, { backgroundColor: theme.primary + '15' }]}>
              <Text style={[styles.tagText, { color: theme.primary }]}>{lead.source?.toUpperCase()}</Text>
            </View>
          </View>
        </View>

        {/* Tab Switcher */}
        <View style={[styles.tabRow, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          {(['overview', 'timeline', 'calls'] as const).map(tab => (
            <TouchableOpacity
              key={tab}
              testID={`tab-${tab}`}
              style={[styles.tabItem, activeTab === tab && { borderBottomColor: theme.primary, borderBottomWidth: 2 }]}
              onPress={() => setActiveTab(tab)}
            >
              <Text style={[styles.tabText, { color: activeTab === tab ? theme.primary : theme.muted }]}>{tab.charAt(0).toUpperCase() + tab.slice(1)}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Tab Content */}
        {activeTab === 'overview' && (
          <View>
            {/* HubSpot Fields */}
            <View style={[styles.sectionCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>Lead Details</Text>
              {[
                { label: 'Phone', value: lead.phone, icon: 'call' },
                { label: 'Email', value: lead.email, icon: 'mail' },
                { label: 'Company', value: lead.company, icon: 'business' },
                { label: 'Job Title', value: lead.job_title, icon: 'briefcase' },
                { label: 'Source', value: lead.source, icon: 'globe' },
                { label: 'Lifecycle Stage', value: lead.lifecycle_stage?.replace('_', ' '), icon: 'git-branch' },
                { label: 'Status', value: lead.status, icon: 'flag' },
                { label: 'Email Opens', value: String(lead.email_opens || 0), icon: 'mail-open' },
                { label: 'Meetings', value: String(lead.meetings_count || 0), icon: 'calendar' },
                { label: 'Tasks', value: String(lead.tasks_count || 0), icon: 'checkbox' },
                { label: 'Total Calls', value: String(lead.calls_count || 0), icon: 'call' },
              ].map((field, i) => (
                <View key={field.label} style={[styles.detailRow, i > 0 && { borderTopColor: theme.border, borderTopWidth: 1 }]}>
                  <View style={styles.detailLeft}>
                    <Ionicons name={field.icon as any} size={16} color={theme.muted} />
                    <Text style={[styles.detailLabel, { color: theme.muted }]}>{field.label}</Text>
                  </View>
                  <Text style={[styles.detailValue, { color: theme.text }]}>{field.value || '—'}</Text>
                </View>
              ))}
            </View>

            {/* AI Analysis */}
            <View style={[styles.sectionCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <View style={styles.sectionHeaderRow}>
                <Text style={[styles.sectionTitle, { color: theme.text }]}>AI Analysis</Text>
                <TouchableOpacity testID="ai-analyze-btn" onPress={runAnalysis} style={[styles.analyzeBtn, { backgroundColor: theme.primary + '15' }]} disabled={analyzing}>
                  {analyzing ? <ActivityIndicator size="small" color={theme.primary} /> : <><Ionicons name="sparkles" size={14} color={theme.primary} /><Text style={[styles.analyzeBtnText, { color: theme.primary }]}>Analyze</Text></>}
                </TouchableOpacity>
              </View>
              {analysis ? (
                <View style={styles.analysisContent}>
                  {analysis.score_recommendation && (
                    <View style={[styles.analysisItem, { borderLeftColor: theme.primary }]}>
                      <Text style={[styles.analysisLabel, { color: theme.muted }]}>SCORE RECOMMENDATION</Text>
                      <Text style={[styles.analysisValue, { color: theme.text }]}>{analysis.score_recommendation}/100</Text>
                    </View>
                  )}
                  {analysis.next_action && (
                    <View style={[styles.analysisItem, { borderLeftColor: theme.success }]}>
                      <Text style={[styles.analysisLabel, { color: theme.muted }]}>NEXT ACTION</Text>
                      <Text style={[styles.analysisValue, { color: theme.text }]}>{analysis.next_action}</Text>
                    </View>
                  )}
                  {analysis.risk_level && (
                    <View style={[styles.analysisItem, { borderLeftColor: theme.warning }]}>
                      <Text style={[styles.analysisLabel, { color: theme.muted }]}>RISK LEVEL</Text>
                      <Text style={[styles.analysisValue, { color: theme.text }]}>{analysis.risk_level}</Text>
                    </View>
                  )}
                  {analysis.contact_approach && (
                    <View style={[styles.analysisItem, { borderLeftColor: theme.accent }]}>
                      <Text style={[styles.analysisLabel, { color: theme.muted }]}>CONTACT APPROACH</Text>
                      <Text style={[styles.analysisValue, { color: theme.text }]}>{analysis.contact_approach}</Text>
                    </View>
                  )}
                  {analysis.talking_points && (
                    <View style={[styles.analysisItem, { borderLeftColor: '#8B5CF6' }]}>
                      <Text style={[styles.analysisLabel, { color: theme.muted }]}>TALKING POINTS</Text>
                      {(Array.isArray(analysis.talking_points) ? analysis.talking_points : [analysis.talking_points]).map((tp: string, i: number) => (
                        <Text key={i} style={[styles.talkingPoint, { color: theme.text }]}>• {tp}</Text>
                      ))}
                    </View>
                  )}
                  {analysis.raw_analysis && (
                    <Text style={[styles.rawAnalysis, { color: theme.text }]}>{analysis.raw_analysis}</Text>
                  )}
                  {analysis.error && (
                    <Text style={[styles.analysisError, { color: theme.error }]}>{analysis.error}</Text>
                  )}
                </View>
              ) : (
                <Text style={[styles.emptyText, { color: theme.muted }]}>Tap Analyze to get AI insights</Text>
              )}
            </View>
          </View>
        )}

        {activeTab === 'timeline' && (
          <View style={[styles.sectionCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Activity Timeline</Text>
            {activities.length === 0 ? (
              <Text style={[styles.emptyText, { color: theme.muted }]}>No activities yet</Text>
            ) : (
              <View style={styles.timeline}>
                {activities.map((act, i) => {
                  const iconMap: Record<string, { icon: string; color: string }> = {
                    call: { icon: 'call', color: '#EF4444' },
                    email: { icon: 'mail', color: '#3B82F6' },
                    note: { icon: 'document-text', color: '#6B7280' },
                    meeting: { icon: 'calendar', color: '#10B981' },
                    task: { icon: 'checkbox', color: '#F59E0B' },
                    form_fill: { icon: 'document', color: '#8B5CF6' },
                    hubspot_sync: { icon: 'sync', color: '#FF7A59' },
                  };
                  const cfg = iconMap[act.activity_type] || { icon: 'ellipse', color: theme.muted };
                  return (
                    <View key={act.activity_id} style={styles.timelineItem}>
                      <View style={styles.timelineLine}>
                        <View style={[styles.timelineDot, { backgroundColor: cfg.color }]}>
                          <Ionicons name={cfg.icon as any} size={12} color="#FFF" />
                        </View>
                        {i < activities.length - 1 && <View style={[styles.timelineConnector, { backgroundColor: theme.border }]} />}
                      </View>
                      <View style={styles.timelineContent}>
                        <Text style={[styles.timelineTitle, { color: theme.text }]}>{act.title}</Text>
                        {act.description ? <Text style={[styles.timelineDesc, { color: theme.textSecondary }]}>{act.description}</Text> : null}
                        <Text style={[styles.timelineDate, { color: theme.muted }]}>{formatDate(act.created_at)}</Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        )}

        {activeTab === 'calls' && (
          <View>
            {calls.length === 0 ? (
              <View style={[styles.sectionCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                <View style={styles.emptyCallState}>
                  <Ionicons name="call-outline" size={40} color={theme.muted} />
                  <Text style={[styles.emptyText, { color: theme.muted, marginTop: 8 }]}>No calls recorded</Text>
                  <TouchableOpacity testID="start-call-btn" style={[styles.startCallBtn, { backgroundColor: theme.accent }]} onPress={() => setShowCallModal(true)}>
                    <Ionicons name="call" size={16} color="#FFF" />
                    <Text style={styles.startCallText}>Start a Call</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              calls.map(call => {
                const outcomeInfo = OUTCOME_OPTIONS.find(o => o.key === call.outcome) || { label: call.status || 'Pending', icon: 'ellipse', color: theme.muted };
                const isExpanded = expandedTranscript === call.call_id;
                return (
                  <View key={call.call_id} style={[styles.callCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
                    <View style={styles.callCardTop}>
                      <View style={[styles.callIcon, { backgroundColor: (call.direction === 'outbound' ? theme.primary : theme.accent) + '15' }]}>
                        <Ionicons name="call" size={18} color={call.direction === 'outbound' ? theme.primary : theme.accent} />
                      </View>
                      <View style={{ flex: 1, marginLeft: 10 }}>
                        <Text style={[styles.callTitle, { color: theme.text }]}>{call.direction === 'outbound' ? 'Outbound' : 'Inbound'} Call</Text>
                        <Text style={[styles.callDate, { color: theme.muted }]}>{formatDate(call.created_at)} · {formatDuration(call.duration_seconds)}</Text>
                      </View>
                      <View style={[styles.outcomeBadge, { backgroundColor: outcomeInfo.color + '15' }]}>
                        <Ionicons name={outcomeInfo.icon as any} size={12} color={outcomeInfo.color} />
                        <Text style={[styles.outcomeText, { color: outcomeInfo.color }]}>{outcomeInfo.label}</Text>
                      </View>
                    </View>

                    {call.ai_summary && (
                      <View style={[styles.summaryBox, { backgroundColor: theme.primary + '08', borderColor: theme.primary + '20' }]}>
                        <Ionicons name="sparkles" size={14} color={theme.primary} />
                        <Text style={[styles.summaryText, { color: theme.text }]}>{call.ai_summary}</Text>
                      </View>
                    )}

                    {call.notes && <Text style={[styles.callNotes, { color: theme.textSecondary }]}>{call.notes}</Text>}

                    {/* Recording Playback */}
                    {call.recording_url && (
                      <View style={[styles.playerBar, { backgroundColor: theme.inputBg, borderColor: theme.border }]}>
                        <TouchableOpacity testID={`play-recording-${call.call_id}`} style={[styles.playBtn, { backgroundColor: theme.accent }]}>
                          <Ionicons name="play" size={16} color="#FFF" />
                        </TouchableOpacity>
                        <View style={[styles.waveform, { backgroundColor: theme.border }]}>
                          {[...Array(20)].map((_, i) => (
                            <View key={i} style={[styles.waveBar, { height: 4 + Math.random() * 16, backgroundColor: theme.primary }]} />
                          ))}
                        </View>
                        <Text style={[styles.playerDuration, { color: theme.muted }]}>{formatDuration(call.duration_seconds)}</Text>
                      </View>
                    )}

                    {/* Transcript */}
                    {call.transcript && (
                      <TouchableOpacity testID={`transcript-toggle-${call.call_id}`} onPress={() => setExpandedTranscript(isExpanded ? null : call.call_id)}>
                        <View style={[styles.transcriptHeader, { borderTopColor: theme.border }]}>
                          <Ionicons name="document-text" size={14} color={theme.primary} />
                          <Text style={[styles.transcriptLabel, { color: theme.primary }]}>Transcript</Text>
                          <Ionicons name={isExpanded ? 'chevron-up' : 'chevron-down'} size={14} color={theme.primary} />
                        </View>
                        {isExpanded && <Text style={[styles.transcriptText, { color: theme.textSecondary }]}>{call.transcript}</Text>}
                      </TouchableOpacity>
                    )}

                    {/* Actions */}
                    <View style={styles.callActions}>
                      {!call.outcome && (
                        <TouchableOpacity
                          testID={`set-outcome-${call.call_id}`}
                          style={[styles.actionBtn, { borderColor: theme.primary }]}
                          onPress={() => { setSelectedCall(call); setShowOutcomeModal(true); }}
                        >
                          <Ionicons name="flag" size={14} color={theme.primary} />
                          <Text style={[styles.actionBtnText, { color: theme.primary }]}>Set Outcome</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                );
              })
            )}
          </View>
        )}

        <View style={{ height: 24 }} />
      </ScrollView>

      {/* Call Modal */}
      <Modal visible={showCallModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>Call {lead.first_name}</Text>
              <TouchableOpacity testID="close-call-modal" onPress={() => setShowCallModal(false)}>
                <Ionicons name="close" size={24} color={theme.text} />
              </TouchableOpacity>
            </View>
            <Text style={[styles.modalSubtitle, { color: theme.muted }]}>Choose a voice provider to make the call</Text>
            <TouchableOpacity testID="call-via-vapi" style={[styles.providerBtn, { borderColor: '#7C3AED' }]} onPress={() => initiateCall('vapi')} disabled={callingInProgress}>
              <Ionicons name="mic" size={24} color="#7C3AED" />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={[styles.providerName, { color: theme.text }]}>VAPI AI Agent</Text>
                <Text style={[styles.providerDesc, { color: theme.muted }]}>AI voice agent with transcription</Text>
              </View>
              {callingInProgress ? <ActivityIndicator color="#7C3AED" /> : <Ionicons name="chevron-forward" size={20} color="#7C3AED" />}
            </TouchableOpacity>
            <TouchableOpacity testID="call-via-twilio" style={[styles.providerBtn, { borderColor: '#F22F46' }]} onPress={() => initiateCall('twilio')} disabled={callingInProgress}>
              <Ionicons name="call" size={24} color="#F22F46" />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={[styles.providerName, { color: theme.text }]}>Twilio</Text>
                <Text style={[styles.providerDesc, { color: theme.muted }]}>Direct phone call with recording</Text>
              </View>
              {callingInProgress ? <ActivityIndicator color="#F22F46" /> : <Ionicons name="chevron-forward" size={20} color="#F22F46" />}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Outcome Modal */}
      <Modal visible={showOutcomeModal} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>Call Outcome</Text>
              <TouchableOpacity testID="close-outcome-modal" onPress={() => setShowOutcomeModal(false)}>
                <Ionicons name="close" size={24} color={theme.text} />
              </TouchableOpacity>
            </View>
            <View style={styles.outcomeGrid}>
              {OUTCOME_OPTIONS.map(opt => (
                <TouchableOpacity
                  key={opt.key}
                  testID={`outcome-${opt.key}`}
                  style={[styles.outcomeOption, selectedOutcome === opt.key && { backgroundColor: opt.color + '20', borderColor: opt.color }]}
                  onPress={() => setSelectedOutcome(opt.key)}
                >
                  <Ionicons name={opt.icon as any} size={20} color={opt.color} />
                  <Text style={[styles.outcomeOptionText, { color: selectedOutcome === opt.key ? opt.color : theme.text }]}>{opt.label}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={[styles.fieldLabel, { color: theme.muted }]}>NOTES</Text>
            <TextInput
              testID="outcome-notes-input"
              style={[styles.notesInput, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
              placeholder="Add call notes..."
              placeholderTextColor={theme.muted}
              value={callNotes}
              onChangeText={setCallNotes}
              multiline
              numberOfLines={3}
            />
            <TouchableOpacity testID="save-outcome-btn" style={[styles.saveBtn, { backgroundColor: theme.primary }]} onPress={updateOutcome}>
              <Text style={styles.saveBtnText}>Save Outcome</Text>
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
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, gap: 12 },
  backBtn: { padding: 4 },
  headerTitle: { flex: 1, fontSize: 18, fontWeight: '700' },
  callBtn: { width: 40, height: 40, borderRadius: 20, justifyContent: 'center', alignItems: 'center' },
  scrollContent: { padding: 16 },
  leadCard: { borderRadius: 8, borderWidth: 1, padding: 16, marginBottom: 12 },
  leadCardTop: { flexDirection: 'row', alignItems: 'center' },
  avatar: { width: 50, height: 50, borderRadius: 25, justifyContent: 'center', alignItems: 'center' },
  avatarText: { color: '#FFF', fontSize: 18, fontWeight: '700' },
  leadName: { fontSize: 20, fontWeight: '800', letterSpacing: -0.5 },
  leadEmail: { fontSize: 13, marginTop: 2 },
  leadCompany: { fontSize: 13, marginTop: 2 },
  scoreBadge: { alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10 },
  scoreValue: { fontSize: 24, fontWeight: '800' },
  scoreLabel: { fontSize: 9, fontWeight: '600', letterSpacing: 0.5 },
  tagRow: { flexDirection: 'row', gap: 6, marginTop: 12 },
  tag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4 },
  tagText: { fontSize: 9, fontWeight: '700', letterSpacing: 0.8 },
  tabRow: { flexDirection: 'row', borderRadius: 8, borderWidth: 1, marginBottom: 12, overflow: 'hidden' },
  tabItem: { flex: 1, paddingVertical: 12, alignItems: 'center' },
  tabText: { fontSize: 14, fontWeight: '600' },
  sectionCard: { borderRadius: 8, borderWidth: 1, padding: 16, marginBottom: 12 },
  sectionTitle: { fontSize: 16, fontWeight: '700', marginBottom: 12 },
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10 },
  detailLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  detailLabel: { fontSize: 13 },
  detailValue: { fontSize: 14, fontWeight: '600', maxWidth: '50%', textAlign: 'right' },
  analyzeBtn: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6, gap: 4 },
  analyzeBtnText: { fontSize: 13, fontWeight: '600' },
  analysisContent: { gap: 10 },
  analysisItem: { borderLeftWidth: 3, paddingLeft: 12, paddingVertical: 4 },
  analysisLabel: { fontSize: 9, fontWeight: '700', letterSpacing: 1 },
  analysisValue: { fontSize: 14, marginTop: 2, lineHeight: 20 },
  talkingPoint: { fontSize: 13, marginTop: 2, lineHeight: 18 },
  rawAnalysis: { fontSize: 13, lineHeight: 20 },
  analysisError: { fontSize: 13 },
  emptyText: { fontSize: 13, textAlign: 'center', paddingVertical: 12 },
  timeline: {},
  timelineItem: { flexDirection: 'row', minHeight: 60 },
  timelineLine: { width: 28, alignItems: 'center' },
  timelineDot: { width: 24, height: 24, borderRadius: 12, justifyContent: 'center', alignItems: 'center', zIndex: 1 },
  timelineConnector: { width: 2, flex: 1 },
  timelineContent: { flex: 1, paddingLeft: 10, paddingBottom: 16 },
  timelineTitle: { fontSize: 14, fontWeight: '600' },
  timelineDesc: { fontSize: 12, marginTop: 2 },
  timelineDate: { fontSize: 11, marginTop: 4 },
  callCard: { borderRadius: 8, borderWidth: 1, padding: 14, marginBottom: 10 },
  callCardTop: { flexDirection: 'row', alignItems: 'center' },
  callIcon: { width: 38, height: 38, borderRadius: 19, justifyContent: 'center', alignItems: 'center' },
  callTitle: { fontSize: 15, fontWeight: '700' },
  callDate: { fontSize: 12, marginTop: 2 },
  outcomeBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 4, gap: 4 },
  outcomeText: { fontSize: 10, fontWeight: '700' },
  summaryBox: { flexDirection: 'row', marginTop: 10, padding: 10, borderRadius: 6, borderWidth: 1, gap: 8, alignItems: 'flex-start' },
  summaryText: { flex: 1, fontSize: 13, lineHeight: 18 },
  callNotes: { fontSize: 13, marginTop: 8, lineHeight: 18 },
  playerBar: { flexDirection: 'row', alignItems: 'center', marginTop: 10, borderRadius: 6, borderWidth: 1, padding: 8, gap: 8 },
  playBtn: { width: 32, height: 32, borderRadius: 16, justifyContent: 'center', alignItems: 'center' },
  waveform: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 2, height: 24, borderRadius: 4, paddingHorizontal: 4 },
  waveBar: { width: 2, borderRadius: 1 },
  playerDuration: { fontSize: 12, fontWeight: '600' },
  transcriptHeader: { flexDirection: 'row', alignItems: 'center', marginTop: 10, paddingTop: 10, borderTopWidth: 1, gap: 6 },
  transcriptLabel: { flex: 1, fontSize: 13, fontWeight: '600' },
  transcriptText: { fontSize: 13, lineHeight: 20, marginTop: 8 },
  callActions: { flexDirection: 'row', marginTop: 10, gap: 8 },
  actionBtn: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 6, borderWidth: 1, gap: 4 },
  actionBtnText: { fontSize: 13, fontWeight: '600' },
  emptyCallState: { alignItems: 'center', paddingVertical: 24 },
  startCallBtn: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8, marginTop: 12, gap: 6 },
  startCallText: { color: '#FFF', fontSize: 14, fontWeight: '600' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { borderTopLeftRadius: 16, borderTopRightRadius: 16, borderWidth: 1, borderBottomWidth: 0, padding: 24 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  modalTitle: { fontSize: 18, fontWeight: '700' },
  modalSubtitle: { fontSize: 13, marginBottom: 16 },
  providerBtn: { flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: 8, borderWidth: 1, marginBottom: 10 },
  providerName: { fontSize: 15, fontWeight: '700' },
  providerDesc: { fontSize: 12, marginTop: 2 },
  outcomeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  outcomeOption: { width: '48%', flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 8, borderWidth: 1, borderColor: 'transparent', gap: 8 },
  outcomeOptionText: { fontSize: 13, fontWeight: '600' },
  fieldLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 1.2, marginBottom: 6 },
  notesInput: { borderRadius: 6, borderWidth: 1, padding: 12, fontSize: 14, minHeight: 80, textAlignVertical: 'top' },
  saveBtn: { height: 48, borderRadius: 8, justifyContent: 'center', alignItems: 'center', marginTop: 14 },
  saveBtnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
});
