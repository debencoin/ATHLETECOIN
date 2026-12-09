import React from 'react';
import {
  ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View,
  type StyleProp, type TextStyle, type ViewStyle, type TextProps,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { colors, radius, type as typo } from '@athx/core';

// ---------- text ----------
type V = keyof typeof variants;
const variants = {
  display: typo.display,
  h1: typo.h1,
  h2: typo.h2,
  h3: typo.h3,
  body: typo.body,
  small: typo.small,
  label: typo.label,
} as const;

export function T({ v = 'body', color, style, ...p }: TextProps & { v?: V; color?: string }) {
  return <Text {...p} style={[variants[v] as TextStyle, { color: color ?? (v === 'label' || v === 'small' ? colors.textDim : colors.text) }, style]} />;
}

/** Big tabular number with a small unit. */
export function Num({ value, unit, size = 34, color = colors.text, unitColor = colors.textDim, style }: { value: string | number; unit?: string; size?: number; color?: string; unitColor?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'flex-end' }, style]}>
      <Text style={{ color, fontSize: size, fontWeight: '800', letterSpacing: -1, fontVariant: ['tabular-nums'] }}>{value}</Text>
      {unit ? <Text style={{ color: unitColor, fontSize: Math.max(11, size * 0.36), fontWeight: '700', marginLeft: 4, marginBottom: size * 0.12 }}>{unit}</Text> : null}
    </View>
  );
}

// ---------- layout ----------
export function Screen({ children, scroll = true, padded = true, style, refreshControl }: { children: React.ReactNode; scroll?: boolean; padded?: boolean; style?: StyleProp<ViewStyle>; refreshControl?: React.ReactElement<any> }) {
  const inset = useSafeAreaInsets();
  // On wide screens (clinic PCs) keep content in a readable centred column.
  const pad = { paddingTop: inset.top + 8, paddingHorizontal: padded ? 18 : 0, paddingBottom: 110, width: '100%' as const, maxWidth: 1180, alignSelf: 'center' as const };
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {scroll ? (
        <ScrollView contentContainerStyle={[pad, style]} showsVerticalScrollIndicator={false} refreshControl={refreshControl} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, pad, style]}>{children}</View>
      )}
    </View>
  );
}

export function Row({ children, gap = 10, style, align = 'center' }: { children: React.ReactNode; gap?: number; style?: StyleProp<ViewStyle>; align?: ViewStyle['alignItems'] }) {
  return <View style={[{ flexDirection: 'row', alignItems: align, gap }, style]}>{children}</View>;
}

export function Spacer({ h = 16 }: { h?: number }) {
  return <View style={{ height: h }} />;
}

export function Header({ title, kicker, right }: { title: string; kicker?: string; right?: React.ReactNode }) {
  return (
    <Row style={{ justifyContent: 'space-between', marginBottom: 18, marginTop: 6 }} align="flex-end">
      <View style={{ flex: 1 }}>
        {kicker ? <T v="label" color={colors.brand}>{kicker}</T> : null}
        <T v="h1" style={{ marginTop: 2 }}>{title}</T>
      </View>
      {right}
    </Row>
  );
}

export function Card({ children, style, glow, onPress, tone = 'card' }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; glow?: string; onPress?: () => void; tone?: 'card' | 'surface' | 'high' }) {
  const bg = tone === 'surface' ? colors.surface : tone === 'high' ? colors.cardHigh : colors.card;
  const body = (
    <View style={[s.card, { backgroundColor: bg }, glow ? { borderColor: glow, shadowColor: glow, shadowOpacity: 0.35, shadowRadius: 18, elevation: 6 } : null, style]}>
      {children}
    </View>
  );
  return onPress ? <Pressable onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}>{body}</Pressable> : body;
}

// ---------- controls ----------
export function Button({ title, onPress, variant = 'primary', loading, disabled, style, icon, small }: {
  title: string; onPress?: () => void; variant?: 'primary' | 'ghost' | 'outline' | 'danger' | 'volt'; loading?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>; icon?: React.ReactNode; small?: boolean;
}) {
  const bg = { primary: colors.brand, ghost: colors.cardHigh, outline: 'transparent', danger: colors.bad, volt: colors.volt }[variant];
  const fg = variant === 'volt' ? '#0A0A09' : variant === 'outline' ? colors.brand : '#fff';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        s.btn,
        small && { paddingVertical: 9, paddingHorizontal: 14 },
        { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] },
        variant === 'outline' && { borderWidth: 1.5, borderColor: colors.brand },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : (
        <Row gap={8} style={{ justifyContent: 'center' }}>
          {icon}
          <Text style={{ color: fg, fontWeight: '800', fontSize: small ? 13 : 16, letterSpacing: 0.2 }}>{title}</Text>
        </Row>
      )}
    </Pressable>
  );
}

export function Segmented<T extends string | number>({ options, value, onChange, accent = colors.brand }: { options: { label: string; value: T }[]; value: T; onChange: (v: T) => void; accent?: string }) {
  return (
    <View style={s.seg}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable key={String(o.value)} onPress={() => onChange(o.value)} style={[s.segItem, on && { backgroundColor: accent }]}>
            <Text style={{ color: on ? (accent === colors.volt ? '#0A0A09' : '#fff') : colors.textDim, fontWeight: '800', fontSize: 13 }}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chip({ label, on, onPress, color = colors.brand }: { label: string; on?: boolean; onPress?: () => void; color?: string }) {
  return (
    <Pressable onPress={onPress} style={[s.chip, on && { backgroundColor: color, borderColor: color }]}>
      <Text style={{ color: on ? (color === colors.volt ? '#0A0A09' : '#fff') : colors.textDim, fontWeight: '700', fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

export function Badge({ label, color = colors.brand }: { label: string; color?: string }) {
  return (
    <View style={{ backgroundColor: `${color}22`, borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 3, alignSelf: 'flex-start' }}>
      <Text style={{ color, fontSize: 11, fontWeight: '800', letterSpacing: 0.6 }}>{label}</Text>
    </View>
  );
}

export function Dot({ color, size = 8 }: { color: string; size?: number }) {
  return <View style={{ width: size, height: size, borderRadius: size, backgroundColor: color }} />;
}

export function Stat({ label, value, unit, color, style }: { label: string; value: string | number; unit?: string; color?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ flex: 1 }, style]}>
      <T v="label">{label}</T>
      <Num value={value} unit={unit} size={24} color={color ?? colors.text} style={{ marginTop: 4 }} />
    </View>
  );
}

export function Progress({ value, max, color = colors.brand, height = 8 }: { value: number; max: number; color?: string; height?: number }) {
  const pct = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return (
    <View style={{ height, backgroundColor: colors.cardHigh, borderRadius: height, overflow: 'hidden' }}>
      <View style={{ width: `${pct * 100}%`, height, backgroundColor: color, borderRadius: height }} />
    </View>
  );
}

export function Divider() {
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: 12 }} />;
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ marginBottom: 14 }}>
      <T v="label" style={{ marginBottom: 8 }}>{label}</T>
      {children}
    </View>
  );
}

export function KV({ k, v, color }: { k: string; v: string; color?: string }) {
  return (
    <Row style={{ justifyContent: 'space-between', paddingVertical: 7 }}>
      <T v="small">{k}</T>
      <T v="body" color={color} style={{ fontWeight: '700', fontVariant: ['tabular-nums'] }}>{v}</T>
    </Row>
  );
}

// ---------- brand ----------
export function Logo({ size = 40 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Defs>
        <LinearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor={colors.brandHot} />
          <Stop offset="1" stopColor={colors.brand} />
        </LinearGradient>
      </Defs>
      <Path d="M32 4 L60 60 H44 L32 34 L20 60 H4 Z" fill="url(#lg)" />
      <Path d="M35 26 L27 42 H33 L29 56 L41 36 H34 L38 26 Z" fill="#0A0A09" />
    </Svg>
  );
}

export function Wordmark({ sub }: { sub?: string }) {
  return (
    <Row gap={10}>
      <Logo size={30} />
      <View>
        <Text style={{ color: colors.text, fontWeight: '900', fontSize: 18, letterSpacing: 0.5 }}>
          ATHLETE<Text style={{ color: colors.brand }}>COIN</Text>
        </Text>
        {sub ? <T v="label" style={{ fontSize: 9 }}>{sub}</T> : null}
      </View>
    </Row>
  );
}

// ---------- tab bar ----------
export function TabBar<K extends string>({ tabs, active, onChange }: { tabs: { key: K; label: string; icon: (color: string) => React.ReactNode }[]; active: K; onChange: (k: K) => void }) {
  const inset = useSafeAreaInsets();
  return (
    <View style={[s.tabbar, { paddingBottom: Math.max(inset.bottom, 10) }]}>
      {tabs.map((t) => {
        const on = t.key === active;
        const c = on ? colors.brand : colors.textMute;
        return (
          <Pressable key={t.key} onPress={() => onChange(t.key)} style={s.tab} hitSlop={6}>
            {t.icon(c)}
            <Text style={{ color: c, fontSize: 10.5, fontWeight: '800', marginTop: 4, letterSpacing: 0.3 }}>{t.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: radius.lg, padding: 16, borderWidth: 1, borderColor: colors.border },
  btn: { borderRadius: radius.pill, paddingVertical: 15, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
  seg: { flexDirection: 'row', backgroundColor: colors.surface, borderRadius: radius.pill, padding: 4, borderWidth: 1, borderColor: colors.border },
  segItem: { flex: 1, paddingVertical: 9, borderRadius: radius.pill, alignItems: 'center' },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  tabbar: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', backgroundColor: 'rgba(16,15,13,0.97)', borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 },
  tab: { flex: 1, alignItems: 'center' },
});
