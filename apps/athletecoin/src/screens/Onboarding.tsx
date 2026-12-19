import React, { useState } from 'react';
import { View } from 'react-native';
import { colors } from '@athx/core';
import { Button, Icon, Wordmark, Row, Screen, Spacer, T } from '@athx/mobile-kit';

import { TrainingHero } from './TrainingHero';

const SLIDES = [
  { title: 'Make every rep count', body: 'Track power on an ISO machine or record sprints with your band. Earn ATHX for eligible sessions.', icon: null },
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
    <Screen style={{ flexGrow: 1, justifyContent: 'space-between', paddingBottom: 28, maxWidth: 570 }}>
      <Row style={{ justifyContent: 'space-between', marginBottom: 16 }}>
        <Wordmark />
        {!last ? <Button small variant="ghost" title="Skip" onPress={onDone} /> : <View style={{ height: 36 }} />}
      </Row>
      <View style={{ marginBottom: 28 }}>
        {I ? <>
        <View style={{ alignSelf: 'center', width: 200, height: 200, borderRadius: 100, backgroundColor: colors.brandSoft, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.brand }}>
          <I color={colors.brandHot} size={96} />
        </View>
        <Spacer h={36} /></> : <TrainingHero intro />}
        <T v="h1" style={{ textAlign: 'center' }}>{s.title}</T>
        <T v="body" color={colors.textDim} style={{ textAlign: 'center', marginTop: 12, lineHeight: 22, paddingHorizontal: 12 }}>{s.body}</T>
      </View>
      <View>
        <Row gap={6} style={{ justifyContent: 'center', marginBottom: 22 }}>
          {SLIDES.map((_, k) => (
            <View key={k} style={{ width: k === i ? 22 : 7, height: 7, borderRadius: 7, backgroundColor: k === i ? colors.brand : colors.cardHigh }} />
          ))}
        </Row>
        <Button title={i === 0 ? 'Get started' : last ? "Let's Go" : 'Continue'} onPress={() => (last ? onDone() : setI(i + 1))} />
        <Spacer h={10} />
      </View>
    </Screen>
  );
}
