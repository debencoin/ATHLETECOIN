import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

type P = { color: string; size?: number };
const S = ({ size = 24, children }: { size?: number; children: React.ReactNode }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">{children}</Svg>
);
const st = (color: string) => ({ stroke: color, strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const });

export const Icon = {
  home: ({ color, size }: P) => <S size={size}><Path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" {...st(color)} /></S>,
  bolt: ({ color, size }: P) => <S size={size}><Path d="M13 2 4 14h7l-1 8 9-12h-7z" {...st(color)} /></S>,
  compass: ({ color, size }: P) => <S size={size}><Circle cx={12} cy={12} r={9} {...st(color)} /><Path d="m15.5 8.5-2 5-5 2 2-5z" {...st(color)} /></S>,
  wallet: ({ color, size }: P) => <S size={size}><Rect x={3} y={6} width={18} height={14} rx={3} {...st(color)} /><Path d="M3 10h18M16 15h2" {...st(color)} /><Path d="M6 6V5a2 2 0 0 1 2-2h9" {...st(color)} /></S>,
  user: ({ color, size }: P) => <S size={size}><Circle cx={12} cy={8} r={4} {...st(color)} /><Path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" {...st(color)} /></S>,
  bluetooth: ({ color, size }: P) => <S size={size}><Path d="m7 7 10 10-5 4V3l5 4L7 17" {...st(color)} /></S>,
  gauge: ({ color, size }: P) => <S size={size}><Path d="M4 17a8 8 0 1 1 16 0" {...st(color)} /><Path d="m12 17 4-6" {...st(color)} /></S>,
  flask: ({ color, size }: P) => <S size={size}><Path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3" {...st(color)} /><Path d="M7.5 15h9" {...st(color)} /></S>,
  history: ({ color, size }: P) => <S size={size}><Path d="M3 12a9 9 0 1 0 3-6.7L3 8" {...st(color)} /><Path d="M3 3v5h5M12 7v5l3 2" {...st(color)} /></S>,
  settings: ({ color, size }: P) => <S size={size}><Circle cx={12} cy={12} r={3} {...st(color)} /><Path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" {...st(color)} /></S>,
  run: ({ color, size }: P) => <S size={size}><Circle cx={14} cy={4} r={2} {...st(color)} /><Path d="m6 21 4-6 3 2v5M9 11l2-4 4 2 3 3M11 7 7 9l-2 3" {...st(color)} /></S>,
  steps: ({ color, size }: P) => <S size={size}><Path d="M7 14c-1.5 0-3-1.5-3-4.5S5 4 7 4s2.5 2 2.5 4.5S8.5 14 7 14zM17 20c-1.5 0-2.5-2-2.5-4.5S15.5 10 17 10s3 1.5 3 4.5-1.5 5.5-3 5.5z" {...st(color)} /></S>,
  heart: ({ color, size }: P) => <S size={size}><Path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z" {...st(color)} /></S>,
  plus: ({ color, size }: P) => <S size={size}><Path d="M12 5v14M5 12h14" {...st(color)} /></S>,
  check: ({ color, size }: P) => <S size={size}><Path d="m5 12 5 5 9-10" {...st(color)} /></S>,
  chevron: ({ color, size }: P) => <S size={size}><Path d="m9 6 6 6-6 6" {...st(color)} /></S>,
  trophy: ({ color, size }: P) => <S size={size}><Path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 21h8M9 17h6" {...st(color)} /></S>,
  upload: ({ color, size }: P) => <S size={size}><Path d="M12 16V4M7 9l5-5 5 5M4 20h16" {...st(color)} /></S>,
  stop: ({ color, size }: P) => <S size={size}><Rect x={6} y={6} width={12} height={12} rx={2} {...st(color)} /></S>,
};
