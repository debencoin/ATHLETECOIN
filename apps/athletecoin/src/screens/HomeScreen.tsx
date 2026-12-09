import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import { colors, type Challenge, type Post } from '@athx/core';
import { Badge, Button, Card, Chip, Icon, Input, Num, Row, Screen, Spacer, T, useAuth, Wordmark } from '@athx/mobile-kit';

export function HomeScreen({ goPlay }: { goPlay: () => void }) {
  const { api, user } = useAuth();
  const [posts, setPosts] = useState<Post[]>([]);
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [pending, setPending] = useState<number | null>(null);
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
      setPending(w.pendingAthx + (w.onChainAthx ?? 0));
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
        {pending !== null ? (
          <View style={{ backgroundColor: colors.brandSoft, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1, borderColor: colors.brand }}>
            <T v="small" color={colors.text} style={{ fontWeight: '800' }}>{pending.toFixed(2)} ATHX</T>
          </View>
        ) : null}
      </Row>

      <T v="h1">What's new{user ? `, ${user.username}` : ''}?</T>
      <Spacer h={12} />

      <Card glow={colors.brand} tone="high" onPress={goPlay} style={{ marginBottom: 16 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <View style={{ flex: 1 }}>
            <T v="label" color={colors.brand}>Train & Earn</T>
            <T v="h2" style={{ marginTop: 4 }}>Power = ATHX</T>
            <T v="small" style={{ marginTop: 4 }}>Hook up your ISO machine or band and start earning.</T>
          </View>
          <Icon.bolt color={colors.volt} size={44} />
        </Row>
      </Card>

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

      <Row gap={8} style={{ marginBottom: 12 }}>
        <Chip label="For You" on />
        <Chip label="Following" />
        <Chip label="Trending" />
      </Row>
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
