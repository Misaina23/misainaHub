export type ThemeMode = 'light' | 'dark';

export interface MobilePalette {
  bg: string;
  fg: string;
  card: string;
  muted: string;
  mutedFg: string;
  primary: string;
  primaryFg: string;
  highlight: string;
  border: string;
  danger: string;
  warning: string;
}

export const PALETTES: Record<ThemeMode, MobilePalette> = {
  light: {
    bg: '#fffcf1',
    fg: '#24180f',
    card: '#ffffff',
    muted: '#f6f2e7',
    mutedFg: '#706052',
    primary: '#c2400c',
    primaryFg: '#fefcf4',
    highlight: '#124c2a',
    border: '#e9e2d4',
    danger: '#c6001e',
    warning: '#b45309',
  },
  dark: {
    bg: '#140e0a',
    fg: '#f6f2e7',
    card: '#1e1712',
    muted: '#2a221d',
    mutedFg: '#ada393',
    primary: '#ef6c22',
    primaryFg: '#1a0b05',
    highlight: '#4da46b',
    border: 'rgba(255, 255, 255, 0.12)',
    danger: '#f87171',
    warning: '#fbbf24',
  },
};

export function formatMga(amount: number): string {
  return `${Math.round(amount || 0).toLocaleString('fr-FR')} Ar`;
}
