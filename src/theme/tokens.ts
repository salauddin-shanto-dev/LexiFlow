export interface ColorPalette {
  bg: string;
  surface: string;
  surfaceMuted: string;
  border: string;
  borderStrong: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  accent: string;
  accentText: string;
  accentSoft: string;
  danger: string;
  dangerSoft: string;
  warning: string;
  warningSoft: string;
  success: string;
  successSoft: string;
  info: string;
  infoSoft: string;
  pillBg: string;
  pillText: string;
  tabBarBg: string;
  tabBarBorder: string;
  overlay: string;
}

export const lightPalette: ColorPalette = {
  bg: '#FBFBF9',
  surface: '#FFFFFF',
  surfaceMuted: '#F3F2EE',
  border: '#E6E4DD',
  borderStrong: '#D3D0C7',
  text: '#191918',
  textSecondary: '#52514D',
  textMuted: '#86847E',
  accent: '#1F1F1D',
  accentText: '#FFFFFF',
  accentSoft: '#ECEAE3',
  danger: '#C93B3B',
  dangerSoft: '#FCEAEA',
  warning: '#B86B11',
  warningSoft: '#FDF3E6',
  success: '#247A4B',
  successSoft: '#E8F5EE',
  info: '#2563EB',
  infoSoft: '#EBF2FE',
  pillBg: '#EFECE6',
  pillText: '#494844',
  tabBarBg: '#FFFFFF',
  tabBarBorder: '#E6E4DD',
  overlay: 'rgba(20, 20, 19, 0.45)',
};

export const darkPalette: ColorPalette = {
  bg: '#141413',
  surface: '#1C1C1A',
  surfaceMuted: '#252522',
  border: '#2E2E2A',
  borderStrong: '#3F3F3A',
  text: '#F2F1EC',
  textSecondary: '#B5B3AA',
  textMuted: '#7F7D75',
  accent: '#F2F1EC',
  accentText: '#141413',
  accentSoft: '#2A2A26',
  danger: '#E56969',
  dangerSoft: '#351F1F',
  warning: '#E09A48',
  warningSoft: '#342718',
  success: '#52B788',
  successSoft: '#1B3025',
  info: '#60A5FA',
  infoSoft: '#1B283C',
  pillBg: '#272724',
  pillText: '#C9C7BE',
  tabBarBg: '#191917',
  tabBarBorder: '#2C2C28',
  overlay: 'rgba(0, 0, 0, 0.65)',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const radius = {
  sm: 6,
  md: 10,
  lg: 14,
  xl: 18,
  pill: 999,
} as const;

export const typography = {
  title: { fontSize: 22, lineHeight: 28, fontWeight: '700' as const, letterSpacing: -0.3 },
  heading: { fontSize: 18, lineHeight: 24, fontWeight: '600' as const, letterSpacing: -0.2 },
  wordDisplay: { fontSize: 28, lineHeight: 34, fontWeight: '700' as const, letterSpacing: -0.4 },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '400' as const },
  bodyMedium: { fontSize: 15, lineHeight: 22, fontWeight: '500' as const },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '400' as const },
  label: { fontSize: 12, lineHeight: 16, fontWeight: '600' as const, letterSpacing: 0.4 },
} as const;

export interface AppTheme {
  isDark: boolean;
  colors: ColorPalette;
  spacing: typeof spacing;
  radius: typeof radius;
  typography: typeof typography;
}
