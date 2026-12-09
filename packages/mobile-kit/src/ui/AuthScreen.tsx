import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, TextInput, View } from 'react-native';
import { colors, radius, type Role } from '@athx/core';
import { useAuth } from '../auth/AuthProvider';
import { Button, Chip, Logo, Row, Screen, Spacer, T } from './ui';

export function Input(p: React.ComponentProps<typeof TextInput>) {
  return (
    <TextInput
      placeholderTextColor={colors.textMute}
      autoCapitalize="none"
      {...p}
      style={[{ backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, color: colors.text, paddingHorizontal: 16, paddingVertical: 14, fontSize: 16, marginBottom: 12 }, p.style]}
    />
  );
}

/** Shared sign-in / create-account screen used by all three apps. */
export function AuthScreen({ appName, tagline, onSkip }: { appName: string; tagline: string; onSkip?: () => void }) {
  const { login, register, offline } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [role, setRole] = useState<Role>('athlete');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const submit = async () => {
    setErr(null);
    if (mode === 'register' && password !== confirm) return setErr('Please check the password is correct');
    setBusy(true);
    try {
      if (mode === 'login') await login(username.trim(), password);
      else await register({ username: username.trim(), email: email.trim(), password, role });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <Spacer h={30} />
        <View style={{ alignItems: 'center' }}>
          <Logo size={72} />
          <Spacer h={14} />
          <T v="h1">{appName}</T>
          <T v="small" style={{ marginTop: 6, textAlign: 'center' }}>{tagline}</T>
        </View>
        <Spacer h={30} />
        <T v="h2" style={{ marginBottom: 14 }}>{mode === 'login' ? 'Welcome back!' : 'Create your account'}</T>
        <Input placeholder={mode === 'login' ? 'Username or email' : 'Username'} value={username} onChangeText={setUsername} />
        {mode === 'register' ? <Input placeholder="Email" keyboardType="email-address" value={email} onChangeText={setEmail} /> : null}
        <Input placeholder="Password" secureTextEntry value={password} onChangeText={setPassword} />
        {mode === 'register' ? (
          <>
            <Input placeholder="Confirm password" secureTextEntry value={confirm} onChangeText={setConfirm} />
            <T v="label" style={{ marginBottom: 8 }}>I am a…</T>
            <Row gap={8} style={{ marginBottom: 16, flexWrap: 'wrap' }}>
              <Chip label="Athlete" on={role === 'athlete'} onPress={() => setRole('athlete')} />
              <Chip label="Fan" on={role === 'fan'} onPress={() => setRole('fan')} />
              <Chip label="Clinician / Coach" on={role === 'clinician'} onPress={() => setRole('clinician')} />
            </Row>
          </>
        ) : null}
        {err ? <T v="small" color={colors.bad} style={{ marginBottom: 12 }}>{err}</T> : null}
        {offline ? <T v="small" color={colors.warn} style={{ marginBottom: 12 }}>No rewards server is set for this build (EXPO_PUBLIC_API_URL). You can still train in demo mode.</T> : null}
        <Button title={mode === 'login' ? 'Log In' : 'Create Account'} onPress={submit} loading={busy} disabled={offline} />
        <Spacer h={14} />
        <Button variant="ghost" title={mode === 'login' ? "Don't have an account? Create one" : 'Already have an account? Log in'} onPress={() => setMode(mode === 'login' ? 'register' : 'login')} />
        {onSkip ? (
          <>
            <Spacer h={10} />
            <Button variant="outline" title="Continue without account (demo)" onPress={onSkip} />
          </>
        ) : null}
        <Spacer h={18} />
        <T v="small" style={{ textAlign: 'center', color: colors.textMute }}>By continuing you agree to the AthleteCoin Terms of Service and Privacy Policy.</T>
      </Screen>
    </KeyboardAvoidingView>
  );
}
