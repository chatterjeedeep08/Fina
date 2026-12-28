import { useColorScheme } from 'react-native';

/**
 * Placeholder design tokens. The plan's Tamagui theme moves to Sprint 2;
 * these keep the same names so screens switch over without rework.
 */
export interface Colors {
  background: string;
  surface: string;
  text: string;
  textMuted: string;
  tint: string;
  /** Text on a tint-coloured background. */
  onTint: string;
  border: string;
  positive: string;
  negative: string;
}

const palette: Record<'light' | 'dark', Colors> = {
  light: {
    background: '#FFFFFF',
    surface: '#F4F6F8',
    text: '#0F172A',
    textMuted: '#526071',
    tint: '#0F766E',
    onTint: '#FFFFFF',
    border: '#7B8794',
    positive: '#15803D',
    negative: '#B91C1C',
  },
  dark: {
    background: '#0B1120',
    surface: '#151E2E',
    text: '#E2E8F0',
    textMuted: '#94A3B8',
    tint: '#2DD4BF',
    onTint: '#0B1120',
    border: '#64748B',
    positive: '#4ADE80',
    negative: '#F87171',
  },
};

export const space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;
export const fontSize = { sm: 13, md: 16, lg: 20, xl: 28 } as const;

export function useTheme(): { colors: Colors; scheme: 'light' | 'dark' } {
  const scheme = useColorScheme() === 'dark' ? 'dark' : 'light';
  return { colors: palette[scheme], scheme };
}
