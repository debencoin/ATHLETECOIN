import { Feature } from './Media';
import React from 'react';
import { ScrollView, View } from 'react-native';
import { colors } from '@athx/core';
import { Badge, Card, Header, Icon, Logo, Row, Screen, Spacer, T } from '@athx/mobile-kit';

const PLAYER_CARDS = [
  { name: 'Rookie Edition', rarity: 'Epic', perk: '+5% ATHX earnings', price: 2500 },
  { name: 'Speed Series', rarity: 'Rare', perk: '+3% ATHX earnings', price: 1800 },
  { name: 'Power Series', rarity: 'Rare', perk: '+3% watt rewards', price: 1500 },
];
const BOLTS = [
  { name: 'Speed Bolt', perk: '+5% to ATHX earnings', price: 1500 },
  { name: 'Endurance Bolt', perk: '+10% to XP gain', price: 1200 },
  { name: 'Power Bolt', perk: '+3% to watt rewards', price: 1200 },
];
const RARITY: Record<string, string> = { Common: colors.textDim, Rare: colors.lab, Epic: colors.brandHot, Legendary: colors.volt };

export function DiscoverScreen() {
  return (
    <Screen>
      <Header kicker="Discover" title="Marketplace" right={<Badge label="COMING SOON" color={colors.lab} />} />
      <Feature name="jordan" />
      <Card glow={colors.volt} tone="high" style={{ marginBottom: 16 }}>
        <Row gap={14}>
          <Logo size={64} />
          <View style={{ flex: 1 }}>
            <Badge label="LEGENDARY" color={colors.volt} />
            <T v="h2" style={{ marginTop: 6 }}>Legendary Speed Bolt</T>
            <T v="small" style={{ marginTop: 4 }}>Limited AthleteCoin collectible. Utility boosts apply to verified training rewards.</T>
          </View>
        </Row>
      </Card>

      <T v="h2" style={{ marginBottom: 10 }}>Player Cards</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        {PLAYER_CARDS.map((c) => (
          <Card key={c.name} style={{ width: 170 }}>
            <View style={{ height: 120, borderRadius: 12, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}>
              <Icon.user color={RARITY[c.rarity]} size={56} />
            </View>
            <T v="h3">{c.name}</T>
            <T v="small" color={RARITY[c.rarity]}>{c.rarity}</T>
            <T v="small" style={{ marginTop: 4 }}>{c.perk}</T>
            <T v="h3" color={colors.brand} style={{ marginTop: 8 }}>{c.price.toLocaleString()} ATHX</T>
          </Card>
        ))}
      </ScrollView>

      <Spacer />
      <T v="h2" style={{ marginBottom: 10 }}>Lightning Bolts</T>
      {BOLTS.map((b) => (
        <Card key={b.name} style={{ marginBottom: 10 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Row gap={12}>
              <Icon.bolt color={colors.volt} size={30} />
              <View>
                <T v="h3">{b.name}</T>
                <T v="small">{b.perk}</T>
              </View>
            </Row>
            <T v="h3" color={colors.brand}>{b.price.toLocaleString()}</T>
          </Row>
        </Card>
      ))}
      <T v="small" style={{ marginTop: 8 }}>Buying, minting and auctions open when the NFT contracts launch. Earn ATHX now so you're ready.</T>
    </Screen>
  );
}
