// AthleteCoin design tokens — black + sports orange (from the Figma), with a cool
// "lab" accent for scientific data on ISO Connect.
export const colors = {
  bg: '#0A0A09',
  bgElevated: '#100F0D',
  surface: '#161513',
  card: '#1C1B18',
  cardHigh: '#24231F',
  border: '#2E2C28',
  divider: '#23221F',

  text: '#F5F3EF',
  textDim: '#A6A39C',
  textMute: '#6F6C66',

  brand: '#D26A13', // AthleteCoin orange
  brandHot: '#FF7A1A',
  brandSoft: 'rgba(210,106,19,0.16)',

  lab: '#3FD0FF', // scientific / velocity
  labSoft: 'rgba(63,208,255,0.14)',
  volt: '#C6FF3D', // power / watts highlight
  voltSoft: 'rgba(198,255,61,0.14)',
  good: '#2BD67B',
  warn: '#FFB020',
  bad: '#FF4D4D',
  concentric: '#FF7A1A',
  eccentric: '#3FD0FF',
} as const;

export const radius = { sm: 8, md: 14, lg: 20, xl: 28, pill: 999 } as const;
export const space = (n: number) => n * 4;

export const type = {
  display: { fontSize: 44, fontWeight: '800' as const, letterSpacing: -1.5 },
  h1: { fontSize: 28, fontWeight: '800' as const, letterSpacing: -0.5 },
  h2: { fontSize: 20, fontWeight: '700' as const, letterSpacing: -0.2 },
  h3: { fontSize: 16, fontWeight: '700' as const },
  body: { fontSize: 15, fontWeight: '500' as const },
  small: { fontSize: 13, fontWeight: '500' as const },
  label: { fontSize: 11, fontWeight: '700' as const, letterSpacing: 1.2, textTransform: 'uppercase' as const },
  mono: { fontVariant: ['tabular-nums'] as ('tabular-nums')[] },
} as const;
