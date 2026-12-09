import React, { useState } from 'react';
import { View, Text, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';
import { colors } from '@athx/core';

function useWidth(initial = 320): [number, (e: LayoutChangeEvent) => void] {
  const [w, setW] = useState(initial);
  return [w, (e) => setW(Math.max(80, e.nativeEvent.layout.width))];
}

const pathFrom = (pts: [number, number][]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join('');

/** Multi-series line chart with optional filled area under the first series. */
export function LineChart({
  series, height = 140, min, max, fill = true, grid = 4, yLabel, zeroLine,
}: {
  series: { data: number[]; color: string; width?: number }[];
  height?: number; min?: number; max?: number; fill?: boolean; grid?: number; yLabel?: string; zeroLine?: boolean;
}) {
  const [w, onLayout] = useWidth();
  const all = series.flatMap((s) => s.data);
  const lo = min ?? Math.min(0, ...all);
  const hiRaw = max ?? Math.max(1, ...all);
  const hi = hiRaw === lo ? lo + 1 : hiRaw;
  const padL = 34;
  const iw = w - padL - 4;
  const y = (v: number) => 6 + (1 - (v - lo) / (hi - lo)) * (height - 12);
  return (
    <View onLayout={onLayout}>
      <Svg width={w} height={height}>
        <Defs>
          <LinearGradient id="fillg" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={series[0]?.color ?? colors.brand} stopOpacity={0.35} />
            <Stop offset="1" stopColor={series[0]?.color ?? colors.brand} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        {Array.from({ length: grid + 1 }, (_, i) => {
          const v = lo + ((hi - lo) * i) / grid;
          return (
            <G key={i}>
              <Line x1={padL} x2={w} y1={y(v)} y2={y(v)} stroke={colors.divider} strokeWidth={1} />
              <SvgText x={padL - 6} y={y(v) + 4} fill={colors.textMute} fontSize={9} textAnchor="end">{Math.round(v)}</SvgText>
            </G>
          );
        })}
        {zeroLine && lo < 0 && hi > 0 ? <Line x1={padL} x2={w} y1={y(0)} y2={y(0)} stroke={colors.textMute} strokeDasharray="4,4" /> : null}
        {series.map((s, si) => {
          if (s.data.length < 2) return null;
          const pts = s.data.map((v, i) => [padL + (i / (s.data.length - 1)) * iw, y(v)] as [number, number]);
          const d = pathFrom(pts);
          return (
            <G key={si}>
              {fill && si === 0 ? <Path d={`${d}L${pts[pts.length - 1][0]},${y(Math.max(lo, 0))}L${pts[0][0]},${y(Math.max(lo, 0))}Z`} fill="url(#fillg)" /> : null}
              <Path d={d} stroke={s.color} strokeWidth={s.width ?? 2.2} fill="none" strokeLinejoin="round" />
            </G>
          );
        })}
      </Svg>
      {yLabel ? <Text style={{ position: 'absolute', top: 0, left: padL + 4, color: colors.textMute, fontSize: 10, fontWeight: '700' }}>{yLabel}</Text> : null}
    </View>
  );
}

/** Torque–angle curve: the signature isokinetic plot. Current rep bright, previous rep ghosted. */
export function TorqueAngleChart({
  current, previous, angleRange, torqueMax, height = 200,
}: {
  current: { angle: number; torque: number }[];
  previous?: { angle: number; torque: number }[];
  angleRange: [number, number];
  torqueMax: number;
  height?: number;
}) {
  const [w, onLayout] = useWidth();
  const padL = 36;
  const padB = 18;
  const [a0, a1] = angleRange;
  const tMax = Math.max(20, torqueMax);
  const x = (a: number) => padL + ((a - a0) / (a1 - a0 || 1)) * (w - padL - 6);
  const y = (t: number) => (height - padB) / 2 - (t / tMax) * ((height - padB) / 2 - 6);
  const toPath = (pts: { angle: number; torque: number }[]) => pathFrom(pts.map((p) => [x(p.angle), y(p.torque)]));
  const last = current[current.length - 1];
  return (
    <View onLayout={onLayout}>
      <Svg width={w} height={height}>
        {[-1, -0.5, 0, 0.5, 1].map((f) => (
          <G key={f}>
            <Line x1={padL} x2={w} y1={y(f * tMax)} y2={y(f * tMax)} stroke={f === 0 ? colors.textMute : colors.divider} strokeDasharray={f === 0 ? '3,4' : undefined} />
            <SvgText x={padL - 6} y={y(f * tMax) + 3} fill={colors.textMute} fontSize={9} textAnchor="end">{Math.round(f * tMax)}</SvgText>
          </G>
        ))}
        {[0, 0.25, 0.5, 0.75, 1].map((f) => {
          const a = a0 + (a1 - a0) * f;
          return <SvgText key={f} x={x(a)} y={height - 4} fill={colors.textMute} fontSize={9} textAnchor="middle">{Math.round(a)}°</SvgText>;
        })}
        {previous && previous.length > 1 ? <Path d={toPath(previous)} stroke={colors.textMute} strokeWidth={1.5} fill="none" opacity={0.6} /> : null}
        {current.length > 1 ? <Path d={toPath(current)} stroke={colors.concentric} strokeWidth={2.6} fill="none" strokeLinejoin="round" /> : null}
        {last ? <Circle cx={x(last.angle)} cy={y(last.torque)} r={5} fill={colors.volt} /> : null}
      </Svg>
      <Text style={{ position: 'absolute', top: 2, left: padL + 4, color: colors.textMute, fontSize: 10, fontWeight: '700' }}>N·m</Text>
    </View>
  );
}

/** Circular gauge — used for live watts. */
export function Ring({ value, max, size = 220, stroke = 16, color = colors.volt, children }: { value: number; max: number; size?: number; stroke?: number; color?: string; children?: React.ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const sweep = 0.75; // 270° gauge
  const pct = Math.max(0, Math.min(1, max > 0 ? value / max : 0));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '135deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={colors.cardHigh} strokeWidth={stroke} fill="none" strokeDasharray={`${c * sweep} ${c}`} strokeLinecap="round" />
        {pct > 0.002 ? <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeDasharray={`${c * sweep * pct} ${c}`} strokeLinecap="round" /> : null}
      </Svg>
      {children}
    </View>
  );
}

/** Vertical bars, e.g. per-rep peak torque or work. */
export function Bars({ values, color = colors.brand, height = 90, highlightLast, labels }: { values: number[]; color?: string; height?: number; highlightLast?: boolean; labels?: string[] }) {
  const [w, onLayout] = useWidth();
  const max = Math.max(1, ...values);
  const n = Math.max(values.length, 1);
  const gap = 6;
  const bw = Math.max(4, (w - gap * (n - 1)) / n);
  return (
    <View onLayout={onLayout}>
      <Svg width={w} height={height + (labels ? 14 : 0)}>
        {values.map((v, i) => {
          const h = Math.max(2, (v / max) * height);
          const on = highlightLast ? i === values.length - 1 : true;
          return (
            <G key={i}>
              <Path d={`M${i * (bw + gap)},${height}v${-h + 4}q0,-4 4,-4h${bw - 8}q4,0 4,4v${h - 4}z`} fill={color} opacity={on ? 1 : 0.45} />
              {labels ? <SvgText x={i * (bw + gap) + bw / 2} y={height + 12} fill={colors.textMute} fontSize={9} textAnchor="middle">{labels[i]}</SvgText> : null}
            </G>
          );
        })}
      </Svg>
    </View>
  );
}
