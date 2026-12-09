import React, { useState } from 'react';
import { View } from 'react-native';
import { colors } from '@athx/core';
import { Button, Icon, Logo, Row, Screen, Spacer, T } from '@athx/mobile-kit';

const SLIDES = [
  { title: 'Unleash Your Potential', body: 'Turn every stride, rep and minute of training into real value. Welcome to AthleteCoin.', icon: null },
  { title: 'Train. Track. Earn.', body: 'Connect your ISO machine and wearable over Bluetooth. Your watts, sprints and steps earn ATHX.', icon: 'bolt' as const },
  { title: 'Compete & Collect', body: 'Join or create challenges, climb the leaderboard and collect Athlete cards.', icon: 'trophy' as const },
  { title: 'Connect & Inspire', body: 'Share sessions, follow athletes and build your legacy with a global community.', icon: 'heart' as const },
];

export function Onboarding({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const s = SLIDES[i];
  const last = i === SLIDES.length - 1;
  const I = s.icon ? Icon[s.icon] : null;
  return (
    <Screen scroll={false} style={{ justifyContent: 'space-between' }}>
      <Row style={{ justifyContent: 'flex-end' }}>
        {!last ? <Button small variant="ghost" title="Skip" onPress={onDone} /> : <View style={{ height: 36 }} />}
      </Row>
      <View style={{ alignItems: 'center' }}>
        <View style={{ width: 200, height: 200, borderRadius: 100, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.brand }}>
          {I ? <I color={colors.brand} size={96} /> : <Logo size={120} />}
        </View>
        <Spacer h={36} />
        <T v="h1" style={{ textAlign: 'center' }}>{s.title}</T>
        <T v="body" color={colors.textDim} style={{ textAlign: 'center', marginTop: 12, lineHeight: 22, paddingHorizontal: 12 }}>{s.body}</T>
      </View>
      <View>
        <Row gap={6} style={{ justifyContent: 'center', marginBottom: 22 }}>
          {SLIDES.map((_, k) => (
            <View key={k} style={{ width: k === i ? 22 : 7, height: 7, borderRadius: 7, backgroundColor: k === i ? colors.brand : colors.cardHigh }} />
          ))}
        </Row>
        <Button title={i === 0 ? 'Start Now' : last ? "Let's Go" : 'Continue'} onPress={() => (last ? onDone() : setI(i + 1))} />
        <Spacer h={10} />
      </View>
    </Screen>
  );
}
