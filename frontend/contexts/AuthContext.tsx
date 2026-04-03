import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const API_BASE = process.env.EXPO_PUBLIC_BACKEND_URL || '';

type User = {
  user_id: string;
  email: string;
  name: string;
  picture?: string | null;
};

type AuthContextType = {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name: string) => Promise<void>;
  loginWithGoogle: () => void;
  handleOAuthCallback: (sessionId: string) => Promise<void>;
  logout: () => Promise<void>;
  isAuthenticated: boolean;
};

const AuthContext = createContext<AuthContextType>({
  user: null,
  token: null,
  loading: true,
  login: async () => {},
  register: async () => {},
  loginWithGoogle: () => {},
  handleOAuthCallback: async () => {},
  logout: async () => {},
  isAuthenticated: false,
});

export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const apiCall = useCallback(async (endpoint: string, options: RequestInit = {}) => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> || {}),
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    const response = await fetch(`${API_BASE}/api${endpoint}`, {
      ...options,
      headers,
      credentials: 'include',
    });
    return response;
  }, [token]);

  useEffect(() => {
    loadStoredAuth();
  }, []);

  const loadStoredAuth = async () => {
    try {
      const storedToken = await AsyncStorage.getItem('auth_token');
      if (storedToken) {
        setToken(storedToken);
        const resp = await fetch(`${API_BASE}/api/auth/me`, {
          headers: { 'Authorization': `Bearer ${storedToken}` },
          credentials: 'include',
        });
        if (resp.ok) {
          const userData = await resp.json();
          setUser(userData);
        } else {
          await AsyncStorage.removeItem('auth_token');
          setToken(null);
        }
      }
    } catch (e) {
      console.log('Auth load error:', e);
    }
    setLoading(false);
  };

  const login = async (email: string, password: string) => {
    const resp = await fetch(`${API_BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    if (!resp.ok) {
      const err = await resp.json();
      throw new Error(err.detail || 'Login failed');
    }
    const data = await resp.json();
    setToken(data.token);
    setUser(data.user);
    await AsyncStorage.setItem('auth_token', data.token);
  };

  const register = async (email: string, password: string, name: string) => {
    const resp = await fetch(`${API_BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, name }),
    });
    if (!resp.ok) {
      const err = await resp.json();
      throw new Error(err.detail || 'Registration failed');
    }
    const data = await resp.json();
    setToken(data.token);
    setUser(data.user);
    await AsyncStorage.setItem('auth_token', data.token);
  };

  const loginWithGoogle = () => {
    // REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
    if (typeof window !== 'undefined') {
      const redirectUrl = window.location.origin + '/auth/callback';
      window.location.href = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
    }
  };

  const handleOAuthCallback = async (sessionId: string) => {
    const resp = await fetch(`${API_BASE}/api/auth/session?session_id=${sessionId}`, {
      credentials: 'include',
    });
    if (!resp.ok) throw new Error('OAuth session exchange failed');
    const data = await resp.json();
    setToken(data.token);
    setUser(data.user);
    await AsyncStorage.setItem('auth_token', data.token);
  };

  const logout = async () => {
    try {
      if (token) {
        await fetch(`${API_BASE}/api/auth/logout`, {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${token}` },
          credentials: 'include',
        });
      }
    } catch (e) {}
    setUser(null);
    setToken(null);
    await AsyncStorage.removeItem('auth_token');
  };

  return (
    <AuthContext.Provider value={{
      user,
      token,
      loading,
      login,
      register,
      loginWithGoogle,
      handleOAuthCallback,
      logout,
      isAuthenticated: !!user,
    }}>
      {children}
    </AuthContext.Provider>
  );
}
