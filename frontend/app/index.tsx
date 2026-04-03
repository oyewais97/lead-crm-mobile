import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, KeyboardAvoidingView, Platform, ActivityIndicator, ScrollView, Image } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function AuthScreen() {
  const { isAuthenticated, loading, login, register, loginWithGoogle } = useAuth();
  const { theme, isDark } = useTheme();
  const router = useRouter();
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!loading && isAuthenticated) {
      router.replace('/(tabs)/dashboard');
    }
  }, [isAuthenticated, loading]);

  if (loading) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: theme.background }]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  const handleSubmit = async () => {
    setError('');
    if (!email || !password) {
      setError('Please fill all fields');
      return;
    }
    if (!isLogin && !name) {
      setError('Please enter your name');
      return;
    }
    setSubmitting(true);
    try {
      if (isLogin) {
        await login(email, password);
      } else {
        await register(email, password, name);
      }
      router.replace('/(tabs)/dashboard');
    } catch (e: any) {
      setError(e.message || 'Authentication failed');
    }
    setSubmitting(false);
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: theme.background }]}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.flex}>
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          {/* Header */}
          <View style={styles.headerSection}>
            <View style={[styles.logoContainer, { backgroundColor: theme.primary }]}>
              <Ionicons name="pulse" size={32} color="#FFFFFF" />
            </View>
            <Text style={[styles.appName, { color: theme.text }]}>LeadFlow CRM</Text>
            <Text style={[styles.tagline, { color: theme.muted }]}>
              AI-Powered Lead Generation & Voice Agent
            </Text>
          </View>

          {/* Auth Card */}
          <View style={[styles.authCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            {/* Toggle tabs */}
            <View style={[styles.tabRow, { borderBottomColor: theme.border }]}>
              <TouchableOpacity
                testID="auth-login-tab"
                style={[styles.tab, isLogin && { borderBottomColor: theme.primary, borderBottomWidth: 2 }]}
                onPress={() => { setIsLogin(true); setError(''); }}
              >
                <Text style={[styles.tabText, { color: isLogin ? theme.primary : theme.muted }]}>Sign In</Text>
              </TouchableOpacity>
              <TouchableOpacity
                testID="auth-register-tab"
                style={[styles.tab, !isLogin && { borderBottomColor: theme.primary, borderBottomWidth: 2 }]}
                onPress={() => { setIsLogin(false); setError(''); }}
              >
                <Text style={[styles.tabText, { color: !isLogin ? theme.primary : theme.muted }]}>Register</Text>
              </TouchableOpacity>
            </View>

            {/* Form */}
            <View style={styles.formSection}>
              {!isLogin && (
                <View style={styles.inputGroup}>
                  <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>FULL NAME</Text>
                  <TextInput
                    testID="auth-name-input"
                    style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
                    placeholder="John Doe"
                    placeholderTextColor={theme.muted}
                    value={name}
                    onChangeText={setName}
                    autoCapitalize="words"
                  />
                </View>
              )}

              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>EMAIL</Text>
                <TextInput
                  testID="auth-email-input"
                  style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
                  placeholder="you@company.com"
                  placeholderTextColor={theme.muted}
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>PASSWORD</Text>
                <TextInput
                  testID="auth-password-input"
                  style={[styles.input, { backgroundColor: theme.inputBg, borderColor: theme.border, color: theme.text }]}
                  placeholder="••••••••"
                  placeholderTextColor={theme.muted}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                />
              </View>

              {error ? (
                <View style={[styles.errorBox, { backgroundColor: theme.error + '15' }]}>
                  <Ionicons name="alert-circle" size={16} color={theme.error} />
                  <Text testID="auth-error" style={[styles.errorText, { color: theme.error }]}>{error}</Text>
                </View>
              ) : null}

              <TouchableOpacity
                testID="auth-submit-btn"
                style={[styles.submitBtn, { backgroundColor: theme.primary }]}
                onPress={handleSubmit}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator color="#FFF" size="small" />
                ) : (
                  <Text style={styles.submitText}>{isLogin ? 'Sign In' : 'Create Account'}</Text>
                )}
              </TouchableOpacity>

              {/* Divider */}
              <View style={styles.dividerRow}>
                <View style={[styles.dividerLine, { backgroundColor: theme.border }]} />
                <Text style={[styles.dividerText, { color: theme.muted }]}>or</Text>
                <View style={[styles.dividerLine, { backgroundColor: theme.border }]} />
              </View>

              {/* Google Auth */}
              <TouchableOpacity
                testID="auth-google-btn"
                style={[styles.googleBtn, { borderColor: theme.border, backgroundColor: theme.surface }]}
                onPress={loginWithGoogle}
              >
                <Ionicons name="logo-google" size={20} color={theme.text} />
                <Text style={[styles.googleText, { color: theme.text }]}>Continue with Google</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  scrollContent: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 40 },
  headerSection: { alignItems: 'center', marginBottom: 32 },
  logoContainer: { width: 64, height: 64, borderRadius: 16, justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  appName: { fontSize: 28, fontWeight: '800', letterSpacing: -1 },
  tagline: { fontSize: 14, marginTop: 4 },
  authCard: { borderRadius: 8, borderWidth: 1, overflow: 'hidden' },
  tabRow: { flexDirection: 'row', borderBottomWidth: 1 },
  tab: { flex: 1, paddingVertical: 14, alignItems: 'center' },
  tabText: { fontSize: 15, fontWeight: '600' },
  formSection: { padding: 24 },
  inputGroup: { marginBottom: 16 },
  inputLabel: { fontSize: 10, fontWeight: '700', letterSpacing: 1.5, marginBottom: 6 },
  input: { height: 48, borderRadius: 6, borderWidth: 1, paddingHorizontal: 14, fontSize: 15 },
  errorBox: { flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 6, marginBottom: 16, gap: 8 },
  errorText: { fontSize: 13, flex: 1 },
  submitBtn: { height: 50, borderRadius: 6, justifyContent: 'center', alignItems: 'center', marginTop: 4 },
  submitText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  dividerRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 20 },
  dividerLine: { flex: 1, height: 1 },
  dividerText: { marginHorizontal: 12, fontSize: 13 },
  googleBtn: { height: 50, borderRadius: 6, borderWidth: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10 },
  googleText: { fontSize: 15, fontWeight: '600' },
});
