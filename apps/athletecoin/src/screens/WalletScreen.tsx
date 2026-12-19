import { Feature } from './Media';
import React, { useCallback, useEffect, useState } from 'react';
import { Linking, RefreshControl, View } from 'react-native';
import { ATHX_TOKEN, colors, isEthAddress, shortAddress, type WalletView } from '@athx/core';
import { Badge, Button, Card, Divider, Header, Input, KV, Num, Progress, Row, Screen, Spacer, T, useAuth } from '@athx/mobile-kit';

const KIND_LABEL: Record<string, string> = { iso_set: 'ISO machine set', sprint: 'Sprint', steps: 'Steps', challenge: 'Challenge', claim: 'Claimed to wallet', bonus: 'Bonus' };

export function WalletScreen() {
  const { api, user } = useAuth();
  const [w, setW] = useState<WalletView | null>(null);
  const [addr, setAddr] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const v = await api.wallet();
      setW(v);
      if (v.address) setAddr(v.address);
    } catch (e) {
      setMsg({ text: (e as Error).message, ok: false });
    } finally {
      setLoading(false);
    }
  }, [api, user]);
  useEffect(() => {
    load();
  }, [load]);

  if (!user)
    return (
      <Screen>
        <Header kicker="Wallet" title="My ATHX" />
        <Feature name="coin" />
        <T v="body" color={colors.textDim}>Sign in to see your ATHX balance and claim rewards.</T>
      </Screen>
    );

  const claim = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await api.claim();
      setMsg({ text: `Sent ${r.athx} ATHX · tx ${shortAddress(r.txHash)}`, ok: true });
      load();
    } catch (e) {
      setMsg({ text: (e as Error).message, ok: false });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={colors.brand} />}>
      <Header kicker="Wallet" title="My ATHX Balance" />
      <Feature name="coin" />
      <Card glow={colors.brand} tone="high" style={{ marginBottom: 12 }}>
        <T v="label" color={colors.brand}>AthleteCoin</T>
        <Num value={((w?.pendingAthx ?? 0) + (w?.onChainAthx ?? 0)).toLocaleString(undefined, { maximumFractionDigits: 2 })} unit="ATHX" size={44} />
        <T v="small" color={colors.good}>+{(w?.weekAthx ?? 0).toFixed(2)} earned this week</T>
        <Divider />
        <KV k="Ready to claim" v={`${(w?.pendingAthx ?? 0).toFixed(2)} ATHX`} color={colors.volt} />
        <KV k="In your wallet (on-chain)" v={w?.onChainAthx != null ? `${w.onChainAthx.toFixed(2)} ATHX` : '—'} />
        <KV k="Today" v={`${(w?.todayAthx ?? 0).toFixed(1)} / ${w?.dailyCapAthx ?? 0}`} />
        <Progress value={w?.todayAthx ?? 0} max={w?.dailyCapAthx ?? 1} color={colors.volt} height={6} />
        <Spacer h={14} />
        <Button title="Claim Rewards" variant="volt" loading={busy} disabled={!w?.pendingAthx || !w.address || !w.payoutsEnabled} onPress={claim} />
        {w && !w.payoutsEnabled ? <T v="small" color={colors.warn} style={{ marginTop: 8 }}>Payouts aren't switched on yet. Your ATHX is saved and can be claimed later.</T> : null}
        {msg ? <T v="small" color={msg.ok ? colors.good : colors.warn} style={{ marginTop: 8 }}>{msg.text}</T> : null}
      </Card>

      <Card style={{ marginBottom: 12 }}>
        <T v="label" style={{ marginBottom: 8 }}>Payout wallet (Ethereum)</T>
        <Input placeholder="0x…" value={addr} onChangeText={setAddr} autoCorrect={false} />
        <Row style={{ justifyContent: 'space-between' }}>
          {w?.address ? <Badge label={shortAddress(w.address)} color={colors.good} /> : <T v="small">Not set</T>}
          <Button small title="Save" disabled={!isEthAddress(addr.trim())} onPress={async () => { await api.setWallet(addr.trim()); load(); }} />
        </Row>
      </Card>

      {w && Object.keys(w.breakdown).length ? (
        <Card style={{ marginBottom: 12 }}>
          <T v="label" style={{ marginBottom: 4 }}>This week's earnings</T>
          {Object.entries(w.breakdown).map(([k, v]) => <KV key={k} k={`+ from ${KIND_LABEL[k] ?? k}`} v={`${v} ATHX`} color={colors.volt} />)}
        </Card>
      ) : null}

      <Row style={{ justifyContent: 'space-between', marginVertical: 8 }}>
        <T v="h2">Transaction History</T>
        <Button small variant="ghost" title="Etherscan" onPress={() => Linking.openURL(ATHX_TOKEN.explorer)} />
      </Row>
      {(w?.history ?? []).map((e) => (
        <Card key={e.id} style={{ marginBottom: 8, padding: 14 }} onPress={e.txHash && !e.txHash.startsWith('0xfake') ? () => Linking.openURL(`https://etherscan.io/tx/${e.txHash}`) : undefined}>
          <Row style={{ justifyContent: 'space-between' }}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <T v="h3">{KIND_LABEL[e.kind] ?? e.kind}</T>
              <T v="small" numberOfLines={1}>{new Date(e.createdAt).toLocaleDateString()} · {e.note}</T>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <T v="h3" color={e.kind === 'claim' ? colors.text : e.status === 'rejected' ? colors.textMute : colors.volt}>{e.kind === 'claim' ? '' : '+'}{e.athx} ATHX</T>
              <T v="small" color={e.status === 'paid' ? colors.good : e.status === 'rejected' ? colors.bad : colors.textDim}>{e.status}</T>
            </View>
          </Row>
        </Card>
      ))}
      <Spacer />
      <T v="small" style={{ textAlign: 'center' }}>ATHX · {shortAddress(ATHX_TOKEN.address)} · Ethereum</T>
    </Screen>
  );
}
