import React from 'react';
import { Image, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { colors } from '@athx/core';
import { Icon, Row, T } from '@athx/mobile-kit';

export function TrainingHero({ intro = false, connected = false }: {intro?: boolean; connected?: boolean}) {
  const { width } = useWindowDimensions();
  const photoSize = Math.min(528, width - 38);
  const size = Math.min(64, Math.max(32, width * 0.104));
  return (
    <View style={{ backgroundColor: '#090909', overflow: 'hidden', borderRadius: 22, borderWidth: 1, borderColor: '#493326', marginBottom: 18 }}>
      <Image source={require('../../sprint.jpg')} resizeMode="cover" style={{ position: 'absolute', top: 0, right: 0, width: photoSize, height: photoSize }} />
      <View style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id="shade" x1="0%" y1="0%" x2="100%" y2="0%">
              <Stop offset="0%" stopColor="#08090a" />
              <Stop offset="42%" stopColor="#08090a" stopOpacity={0.82} />
              <Stop offset="72%" stopColor="#08090a" stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#shade)" />
        </Svg>
      </View>
      <View style={{ padding: width < 360 ? 15 : 22, minHeight: intro ? 320 : 238, justifyContent: 'space-between' }}>
        <Row gap={6}>
          {[0,1,2].map(k => <View key={k} style={{ backgroundColor: colors.brandHot, width: 5, height: 14, transform: [{skewX: '-22deg'}], opacity: 1-k*0.25 }} />)}
          <T v="label" color="#fff" style={{ marginLeft: 5 }}>{intro ? 'AthleteCoin' : 'Training'}</T>
        </Row>
        <View style={{ marginVertical: 22 }}>
          {(intro ? ['TRAIN.', 'TRACK.', 'EARN.'] : ['TRAIN', '& EARN']).map((word, i) =>
            <T key={word} color={i === (intro ? 2 : 1) ? colors.brandHot : '#fff'} style={{ fontWeight: '900', fontStyle: 'italic', letterSpacing: -1.6, fontSize: size, lineHeight: size * 1.06 }}>{word}</T>)}
        </View>
        {!intro && <Row gap={10} style={{ backgroundColor: colors.brandHot, alignSelf: 'flex-start', paddingVertical: 14, paddingHorizontal: 18, borderRadius: 14 }}>
          <Icon.bolt color="#090909" size={18} />
          <T color="#090909" style={{ fontWeight: '900' }}>{connected ? 'Open training' : 'Connect device'}</T>
        </Row>}
      </View>
    </View>
  );
}
