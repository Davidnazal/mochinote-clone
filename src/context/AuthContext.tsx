import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { User, Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

export interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: Error | null }>;
  signUp: (email: string, password: string) => Promise<{ error: Error | null; user: User | null }>;
  signOut: () => Promise<void>;
}

function mapAuthError(error: unknown): Error | null {
  if (!error) return null;

  const rawMessage = error instanceof Error ? error.message : String(error);
  const code = error && typeof error === 'object' && 'code' in error ? String((error as { code?: unknown }).code).toLowerCase() : '';
  const msgLower = rawMessage.toLowerCase();

  // Invalid login credentials
  if (
    code === 'invalid_credentials' ||
    msgLower.includes('invalid login credentials') ||
    msgLower.includes('invalid credentials')
  ) {
    return new Error('Email atau kata sandi salah. Silakan periksa kembali.');
  }

  // Email not confirmed
  if (
    code === 'email_not_confirmed' ||
    msgLower.includes('email not confirmed')
  ) {
    return new Error('Email belum diverifikasi. Silakan periksa kotak masuk atau spam email Anda.');
  }

  // User already registered
  if (
    code === 'user_already_exists' ||
    msgLower.includes('user already registered') ||
    msgLower.includes('already registered') ||
    msgLower.includes('email already in use')
  ) {
    return new Error('Email sudah terdaftar. Silakan masuk atau gunakan email lain.');
  }

  // Password length
  if (
    code === 'weak_password' ||
    msgLower.includes('password should be at least') ||
    msgLower.includes('password is too short')
  ) {
    return new Error('Kata sandi minimal harus 6 karakter.');
  }

  // Invalid email format
  if (
    code === 'validation_failed' ||
    msgLower.includes('unable to validate email') ||
    msgLower.includes('invalid email')
  ) {
    return new Error('Format alamat email tidak valid.');
  }

  // Rate limit
  if (
    code === 'over_email_send_rate_limit' ||
    msgLower.includes('rate limit') ||
    msgLower.includes('too many requests')
  ) {
    return new Error('Terlalu banyak percobaan. Silakan coba lagi beberapa saat.');
  }

  // Network / Fetch failure
  if (
    msgLower.includes('failed to fetch') ||
    msgLower.includes('network') ||
    msgLower.includes('connection refused')
  ) {
    return new Error('Gagal terhubung ke server. Periksa koneksi internet Anda.');
  }

  return new Error(rawMessage || 'Terjadi kesalahan pada proses autentikasi.');
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let isMounted = true;

    // Ambil sesi awal dari storage lokal via Supabase client
    supabase.auth
      .getSession()
      .then(({ data: { session: initialSession }, error }) => {
        if (isMounted) {
          if (error) {
            console.error('Gagal mengambil sesi awal:', error);
          }
          setSession(initialSession);
          setUser(initialSession?.user ?? null);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (isMounted) {
          console.error('Error tidak terduga saat mengambil sesi:', err);
          setLoading(false);
        }
      });

    // Langganan perubahan status otentikasi (login, logout, refresh token)
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      if (isMounted) {
        setSession(currentSession);
        setUser(currentSession?.user ?? null);
        setLoading(false);
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const signIn = async (email: string, password: string): Promise<{ error: Error | null }> => {
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        return { error: mapAuthError(error) };
      }

      return { error: null };
    } catch (err) {
      return { error: mapAuthError(err) };
    }
  };

  const signUp = async (
    email: string,
    password: string
  ): Promise<{ error: Error | null; user: User | null }> => {
    try {
      const redirectUrl =
        typeof window !== 'undefined' ? `${window.location.origin}/login` : undefined;

      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: redirectUrl,
        },
      });

      if (error) {
        return { error: mapAuthError(error), user: null };
      }

      return { error: null, user: data.user ?? null };
    } catch (err) {
      return { error: mapAuthError(err), user: null };
    }
  };

  const signOut = async (): Promise<void> => {
    try {
      await supabase.auth.signOut();
    } catch (err) {
      console.error('Gagal keluar sesi:', err);
    } finally {
      setSession(null);
      setUser(null);
    }
  };

  const value: AuthContextType = {
    user,
    session,
    loading,
    signIn,
    signUp,
    signOut,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
