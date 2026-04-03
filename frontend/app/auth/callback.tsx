import React, { useEffect, useRef } from 'react';
import { View, ActivityIndicator, StyleSheet, Text } from 'react-native';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';

export default function AuthCallback() {
  const { handleOAuthCallback } = useAuth();
  const { theme } = useTheme();
  const router = useRouter();
  const processed = useRef(false);

  useEffect(() => {
    if (processed.current) return;
    processed.current = true;

    const processOAuth = async () => {
      try {
        let sessionId = '';
        if (typeof window !== 'undefined') {
          const hash = window.location.hash;
          const match = hash.match(/session_id=([^&]+)/);
          if (match) sessionId = match[1];
        }
        if (sessionId) {
          await handleOAuthCallback(sessionId);
          router.replace('/(tabs)/dashboard');
        } else {
          router.replace('/');
        }
      } catch (e) {
        console.error('OAuth callback error:', e);
        router.replace('/');
      }
    };
    processOAuth();
  }, []);

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <ActivityIndicator size="large" color={theme.primary} />
      <Text style={[styles.text, { color: theme.muted }]}>Signing you in...</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  text: { marginTop: 16, fontSize: 14 },
});
