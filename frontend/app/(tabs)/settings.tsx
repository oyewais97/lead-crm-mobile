import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, Alert, Switch } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../contexts/ThemeContext';
import { useAuth } from '../../contexts/AuthContext';
import { apiGet, apiPost, apiDelete } from '../../utils/api';

export default function SettingsScreen() {
  const { theme, toggleTheme, isDark } = useTheme();
  const { user, logout } = useAuth();
  const [integrations, setIntegrations] = useState<any>({});
  const [loading, setLoading] = useState(true);
  const [expandedSection, setExpandedSection] = useState<string | null>(null);

  // HubSpot
  const [hsToken, setHsToken] = useState('');
  const [hsSaving, setHsSaving] = useState(false);
  const [hsSyncing, setHsSyncing] = useState(false);
  const [hsStatus, setHsStatus] = useState<any>(null);

  // VAPI
  const [vapiKey, setVapiKey] = useState('');
  const [vapiAssistantId, setVapiAssistantId] = useState('');
  const [vapiSaving, setVapiSaving] = useState(false);

  // Twilio
  const [twilioSid, setTwilioSid] = useState('');
  const [twilioToken, setTwilioToken] = useState('');
  const [twilioPhone, setTwilioPhone] = useState('');
  const [twilioSaving, setTwilioSaving] = useState(false);

  useEffect(() => { loadIntegrations(); }, []);

  const loadIntegrations = async () => {
    try {
      const data = await apiGet('/settings/integrations');
      setIntegrations(data);
    } catch (e) { console.log('Settings error:', e); }
    setLoading(false);
  };

  const saveHubSpot = async () => {
    if (!hsToken) return;
    setHsSaving(true);
    try {
      await apiPost('/settings/integrations', { provider: 'hubspot', config: { access_token: hsToken } });
      setHsToken('');
      await loadIntegrations();
      const status = await apiGet('/hubspot/status');
      setHsStatus(status);
    } catch (e) { console.log('Save HS error:', e); }
    setHsSaving(false);
  };

  const syncHubSpot = async () => {
    setHsSyncing(true);
    try {
      const result = await apiPost('/hubspot/sync', { direction: 'both' });
      Alert.alert('Sync Complete', `Synced ${result.synced_contacts} contacts. ${result.errors?.length ? 'Errors: ' + result.errors.join(', ') : ''}`);
    } catch (e: any) { Alert.alert('Sync Error', e.message); }
    setHsSyncing(false);
  };

  const saveVapi = async () => {
    if (!vapiKey) return;
    setVapiSaving(true);
    try {
      await apiPost('/settings/integrations', { provider: 'vapi', config: { api_key: vapiKey, assistant_id: vapiAssistantId } });
      setVapiKey('');
      setVapiAssistantId('');
      await loadIntegrations();
    } catch (e) { console.log('Save VAPI error:', e); }
    setVapiSaving(false);
  };

  const saveTwilio = async () => {
    if (!twilioSid || !twilioToken) return;
    setTwilioSaving(true);
    try {
      await apiPost('/settings/integrations', { provider: 'twilio', config: { account_sid: twilioSid, auth_token: twilioToken, phone_number: twilioPhone } });
      setTwilioSid('');
      setTwilioToken('');
      setTwilioPhone('');
      await loadIntegrations();
    } catch (e) { console.log('Save Twilio error:', e); }
    setTwilioSaving(false);
  };

  const removeIntegration = async (provider: string) => {
    try {
      await apiDelete(`/settings/integrations/${provider}`);
      await loadIntegrations();
    } catch (e) { console.log('Remove error:', e); }
  };

  const IntegrationSection = ({ provider, title, icon, iconColor, children }: any) => {
    const isExpanded = expandedSection === provider;
    const isConfigured = integrations[provider]?.configured;
    return (
      <View style={[styles.sectionCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <TouchableOpacity testID={`settings-${provider}-toggle`} style={styles.sectionHeader} onPress={() => setExpandedSection(isExpanded ? null : provider)}>
          <View style={[styles.sectionIcon, { backgroundColor: iconColor + '15' }]}>
            <Ionicons name={icon} size={20} color={iconColor} />
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>{title}</Text>
            <Text style={[styles.sectionStatus, { color: isConfigured ? theme.success : theme.muted }]}>
              {isConfigured ? 'Connected' : 'Not configured'}
            </Text>
          </View>
          <Ionicons name={isExpanded ? 'chevron-up' : 'chevron-down'} size={20} color={theme.muted} />
        </TouchableOpacity>
        {isExpanded && <View style={[styles.sectionBody, { borderTopColor: theme.border }]}>{children}</View>}
      </View>
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
        <View style={styles.center}><ActivityIndicator size="large" color={theme.primary} /></View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <Text style={[styles.headerTitle, { color: theme.text }]}>Settings</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Profile */}
        <View style={[styles.profileCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={[styles.profileAvatar, { backgroundColor: theme.primary }]}>
            <Text style={styles.profileAvatarText}>{(user?.name?.[0] || 'U').toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.profileName, { color: theme.text }]}>{user?.name || 'User'}</Text>
            <Text style={[styles.profileEmail, { color: theme.muted }]}>{user?.email}</Text>
          </View>
        </View>

        {/* Theme Toggle */}
        <View style={[styles.themeCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
            <Ionicons name={isDark ? 'moon' : 'sunny'} size={20} color={theme.text} />
            <Text style={[styles.themeText, { color: theme.text }]}>Dark Mode</Text>
          </View>
          <Switch testID="dark-mode-switch" value={isDark} onValueChange={toggleTheme} trackColor={{ false: theme.border, true: theme.primary }} thumbColor="#FFF" />
        </View>

        {/* Integrations */}
        <Text style={[styles.sectionLabel, { color: theme.muted }]}>INTEGRATIONS</Text>

        <IntegrationSection provider="hubspot" title="HubSpot CRM" icon="logo-buffer" iconColor="#FF7A59">
          {integrations.hubspot?.configured && (
            <View style={[styles.connectedInfo, { borderBottomColor: theme.border }]}>
              <Ionicons name="checkmark-circle" size={16} color={theme.success} />
              <Text style={[styles.connectedText, { color: theme.success }]}>Connected</Text>
              <TouchableOpacity testID="hubspot-sync-btn" onPress={syncHubSpot} style={[styles.syncBtn, { backgroundColor: theme.primary }]} disabled={hsSyncing}>
                {hsSyncing ? <ActivityIndicator color="#FFF" size="small" /> : <><Ionicons name="sync" size={14} color="#FFF" /><Text style={styles.syncBtnText}>Sync Now</Text></>}
              </TouchableOpacity>
            </View>
          )}
          <Text style={[styles.fieldLabel, { color: theme.muted }]}>PRIVATE APP ACCESS TOKEN</Text>
          <TextInput testID="hubspot-token-input" style={[styles.fieldInput, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]} placeholder="pat-na1-xxxxxxx..." placeholderTextColor={theme.muted} value={hsToken} onChangeText={setHsToken} secureTextEntry />
          <TouchableOpacity testID="hubspot-save-btn" style={[styles.saveBtn, { backgroundColor: theme.primary }]} onPress={saveHubSpot} disabled={hsSaving}>
            {hsSaving ? <ActivityIndicator color="#FFF" size="small" /> : <Text style={styles.saveBtnText}>Save & Connect</Text>}
          </TouchableOpacity>
          {integrations.hubspot?.configured && (
            <TouchableOpacity testID="hubspot-remove-btn" onPress={() => removeIntegration('hubspot')} style={styles.removeBtn}>
              <Text style={[styles.removeText, { color: theme.error }]}>Remove Connection</Text>
            </TouchableOpacity>
          )}
        </IntegrationSection>

        <IntegrationSection provider="vapi" title="VAPI Voice Agent" icon="mic" iconColor="#7C3AED">
          <Text style={[styles.fieldLabel, { color: theme.muted }]}>API KEY</Text>
          <TextInput testID="vapi-key-input" style={[styles.fieldInput, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]} placeholder="vapi_xxxxxxx..." placeholderTextColor={theme.muted} value={vapiKey} onChangeText={setVapiKey} secureTextEntry />
          <Text style={[styles.fieldLabel, { color: theme.muted }]}>ASSISTANT ID (Optional)</Text>
          <TextInput testID="vapi-assistant-input" style={[styles.fieldInput, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]} placeholder="asst_xxxxxxx..." placeholderTextColor={theme.muted} value={vapiAssistantId} onChangeText={setVapiAssistantId} />
          <TouchableOpacity testID="vapi-save-btn" style={[styles.saveBtn, { backgroundColor: '#7C3AED' }]} onPress={saveVapi} disabled={vapiSaving}>
            {vapiSaving ? <ActivityIndicator color="#FFF" size="small" /> : <Text style={styles.saveBtnText}>Save Configuration</Text>}
          </TouchableOpacity>
          {integrations.vapi?.configured && (
            <TouchableOpacity onPress={() => removeIntegration('vapi')} style={styles.removeBtn}>
              <Text style={[styles.removeText, { color: theme.error }]}>Remove</Text>
            </TouchableOpacity>
          )}
        </IntegrationSection>

        <IntegrationSection provider="twilio" title="Twilio" icon="call" iconColor="#F22F46">
          <Text style={[styles.fieldLabel, { color: theme.muted }]}>ACCOUNT SID</Text>
          <TextInput testID="twilio-sid-input" style={[styles.fieldInput, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]} placeholder="ACxxxxxxx..." placeholderTextColor={theme.muted} value={twilioSid} onChangeText={setTwilioSid} />
          <Text style={[styles.fieldLabel, { color: theme.muted }]}>AUTH TOKEN</Text>
          <TextInput testID="twilio-token-input" style={[styles.fieldInput, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]} placeholder="Token..." placeholderTextColor={theme.muted} value={twilioToken} onChangeText={setTwilioToken} secureTextEntry />
          <Text style={[styles.fieldLabel, { color: theme.muted }]}>PHONE NUMBER</Text>
          <TextInput testID="twilio-phone-input" style={[styles.fieldInput, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]} placeholder="+1234567890" placeholderTextColor={theme.muted} value={twilioPhone} onChangeText={setTwilioPhone} keyboardType="phone-pad" />
          <TouchableOpacity testID="twilio-save-btn" style={[styles.saveBtn, { backgroundColor: '#F22F46' }]} onPress={saveTwilio} disabled={twilioSaving}>
            {twilioSaving ? <ActivityIndicator color="#FFF" size="small" /> : <Text style={styles.saveBtnText}>Save Configuration</Text>}
          </TouchableOpacity>
          {integrations.twilio?.configured && (
            <TouchableOpacity onPress={() => removeIntegration('twilio')} style={styles.removeBtn}>
              <Text style={[styles.removeText, { color: theme.error }]}>Remove</Text>
            </TouchableOpacity>
          )}
        </IntegrationSection>

        {/* Logout */}
        <TouchableOpacity testID="logout-btn" style={[styles.logoutBtn, { borderColor: theme.error }]} onPress={logout}>
          <Ionicons name="log-out-outline" size={20} color={theme.error} />
          <Text style={[styles.logoutText, { color: theme.error }]}>Sign Out</Text>
        </TouchableOpacity>

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  header: { paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1 },
  headerTitle: { fontSize: 22, fontWeight: '800', letterSpacing: -0.5 },
  scrollContent: { padding: 16 },
  profileCard: { flexDirection: 'row', alignItems: 'center', padding: 16, borderRadius: 8, borderWidth: 1, marginBottom: 12 },
  profileAvatar: { width: 48, height: 48, borderRadius: 24, justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  profileAvatarText: { color: '#FFF', fontSize: 20, fontWeight: '700' },
  profileName: { fontSize: 17, fontWeight: '700' },
  profileEmail: { fontSize: 13, marginTop: 2 },
  themeCard: { flexDirection: 'row', alignItems: 'center', padding: 16, borderRadius: 8, borderWidth: 1, marginBottom: 16 },
  themeText: { fontSize: 15, fontWeight: '600', marginLeft: 10 },
  sectionLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 1.5, marginBottom: 10, marginLeft: 4 },
  sectionCard: { borderRadius: 8, borderWidth: 1, marginBottom: 10, overflow: 'hidden' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', padding: 14 },
  sectionIcon: { width: 36, height: 36, borderRadius: 18, justifyContent: 'center', alignItems: 'center' },
  sectionTitle: { fontSize: 15, fontWeight: '700' },
  sectionStatus: { fontSize: 12, marginTop: 2 },
  sectionBody: { padding: 14, borderTopWidth: 1 },
  connectedInfo: { flexDirection: 'row', alignItems: 'center', paddingBottom: 12, marginBottom: 12, borderBottomWidth: 1, gap: 6 },
  connectedText: { flex: 1, fontSize: 13, fontWeight: '600' },
  syncBtn: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6, gap: 4 },
  syncBtnText: { color: '#FFF', fontSize: 12, fontWeight: '600' },
  fieldLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 1.2, marginBottom: 6, marginTop: 10 },
  fieldInput: { height: 44, borderRadius: 6, borderWidth: 1, paddingHorizontal: 12, fontSize: 14 },
  saveBtn: { height: 44, borderRadius: 6, justifyContent: 'center', alignItems: 'center', marginTop: 14 },
  saveBtnText: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  removeBtn: { marginTop: 10, alignItems: 'center' },
  removeText: { fontSize: 13, fontWeight: '600' },
  logoutBtn: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', height: 48, borderRadius: 8, borderWidth: 1, marginTop: 20, gap: 8 },
  logoutText: { fontSize: 15, fontWeight: '600' },
});
