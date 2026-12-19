import { Highlights } from './Media';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import { colors, type Challenge, type WalletView, type Post } from '@athx/core';
import { Badge, Button, Card, useDevices, Icon, Input, Num, Row, Screen, Spacer, T, useAuth, Wordmark } from '@athx/mobile-kit';

import { TrainingHero } from './TrainingHero';

export function HomeScreen({ goPlay }: { goPlay: () => void }) {
  const { api, user } = useAuth();
  const [posts, setPosts] = useState<Post[]>([]);
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [wallet, setWallet] = useState<WalletView | null>(null);
  const { connections } = useDevices();
  const connected = !!(connections.iso || connections.wristband);
  const history = wallet?.history ?? [];
  const peak = Math.max(0, ...history.map(e => Number(e.meta?.peakW) || 0));
  const stats = [
    { label: 'Peak W', value: peak ? Math.round(peak) : '—', icon: Icon.gauge, color: colors.volt },
    { label: 'ISO sets', value: history.filter(e => e.kind === 'iso_set').length, icon: Icon.bolt, color: colors.brandHot },
    { label: 'Sprints', value: history.filter(e => e.kind === 'sprint').length, icon: Icon.run, color: colors.lab },
  ];
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [f, c, w] = await Promise.all([api.feed(), api.challenges(), api.wallet()]);
      setPosts(f.posts);
      setChallenges(c.challenges);
      setWallet(w);
      setErr(null);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [api, user]);

  useEffect(() => {
    load();
  }, [load]);

  const share = async () => {
    if (!text.trim()) return;
    const { post } = await api.post({ text: text.trim() });
    setPosts((p) => [post, ...p]);
    setText('');
  };

  return (
    <Screen refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={colors.brand} />}>
      <Row style={{ justifyContent: 'space-between', marginBottom: 18 }}>
        <Wordmark />
        {wallet ? <Badge color={colors.brandHot} label={`${(wallet.pendingAthx + (wallet.onChainAthx ?? 0)).toFixed(2)} ATHX`} /> : !user ? <Badge label="DEMO" color={colors.lab} /> : null}
      </Row>
      <Pressable accessibilityRole="button" accessibilityLabel={connected ? 'Open training' : 'Connect device'} onPress={goPlay} style={({pressed}) => ({opacity: pressed ? 0.82 : 1})}>
        <TrainingHero connected={connected} />
      </Pressable>
      <Row style={{justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap'}}>
        <T v="h2">Performance</T>
        <Row gap={4}>
          <Icon.bluetooth size={16} color={connected ? colors.good : colors.textDim} />
          <T v="small" color={connected ? colors.good : colors.textDim}>{connected ? [connections.iso && 'ISO', connections.wristband && 'Band'].filter(Boolean).join(' + ') + ' connected' : 'No device'}</T>
        </Row>
      </Row>
      <Row gap={8} align="stretch" style={{marginBottom: 18}}>
        {stats.map(({label, value, icon: Symbol, color}) => (
          <View key={label} style={{flex: 1, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.border, backgroundColor: '#171819'}}>
            <Symbol color={color} size={21} />
            <T v="h1" style={{marginTop: 10, fontVariant: ['tabular-nums']}}>{wallet ? value : '—'}</T>
            <T v="small">{label}</T>
          </View>
        ))}
      </Row>
      <Highlights />
      {user ? (
        <Card style={{ marginBottom: 16 }}>
          <Input placeholder="Share a session or a win…" value={text} onChangeText={setText} multiline style={{ minHeight: 60 }} />
          <Row style={{ justifyContent: 'flex-end' }}>
            <Button small title="Post" onPress={share} disabled={!text.trim()} />
          </Row>
        </Card>
      ) : (
        <Card tone="surface" style={{ marginBottom: 16 }}>
          <T v="small">You're in demo mode. Sign in to see the community feed and earn ATHX.</T>
        </Card>
      )}

      {err ? <T v="small" color={colors.warn} style={{ marginBottom: 10 }}>{err}</T> : null}

      {challenges.length ? (
        <>
          <Row style={{ justifyContent: 'space-between', marginBottom: 10 }}>
            <T v="h2">Trending Challenges</T>
          </Row>
          {challenges.slice(0, 3).map((c) => {
            const joined = c.participants.some((p) => p.username === user?.username);
            return (
              <Card key={c.id} style={{ marginBottom: 10 }}>
                <Row style={{ justifyContent: 'space-between' }} align="flex-start">
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <T v="h3">{c.title}</T>
                    <T v="small" style={{ marginTop: 4 }}>{c.description}</T>
                  </View>
                  <Badge label={`${c.rewardAthx} ATHX`} color={colors.volt} />
                </Row>
                <Row style={{ justifyContent: 'space-between', marginTop: 12 }}>
                  <T v="small">{c.participants.length} participants · goal {c.goal.toLocaleString()} {c.unit}</T>
                  {joined ? <Badge label="JOINED" color={colors.good} /> : <Button small title="Join" onPress={async () => { await api.joinChallenge(c.id); load(); }} />}
                </Row>
              </Card>
            );
          })}
          <Spacer h={8} />
        </>
      ) : null}

      {user && <T v="h2" style={{marginBottom: 12}}>Community feed</T>}
      {posts.length === 0 && user ? <T v="small">No posts yet. Be the first to share a session.</T> : null}
      {posts.map((p) => (
        <Card key={p.id} style={{ marginBottom: 10 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Row gap={10}>
              <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center' }}>
                <T v="h3" color={colors.brand}>{p.username.slice(0, 1).toUpperCase()}</T>
              </View>
              <View>
                <T v="h3">{p.username}</T>
                <T v="small">{timeAgo(p.createdAt)}</T>
              </View>
            </Row>
          </Row>
          <T v="body" style={{ marginTop: 10, lineHeight: 21 }}>{p.text}</T>
          {p.workout ? (
            <Card tone="surface" style={{ marginTop: 10, padding: 12 }}>
              <Num value={String(p.workout.athx ?? '')} unit="ATHX" size={20} color={colors.volt} />
            </Card>
          ) : null}
          <Row gap={16} style={{ marginTop: 12 }}>
            <Pressable onPress={async () => { const { post } = await api.like(p.id); setPosts((ps) => ps.map((x) => (x.id === p.id ? post : x))); }}>
              <Row gap={6}>
                <Icon.heart color={p.likedByMe ? colors.brand : colors.textDim} size={18} />
                <T v="small">{p.likes} Likes</T>
              </Row>
            </Pressable>
          </Row>
        </Card>
      ))}
    </Screen>
  );
}

function timeAgo(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}
