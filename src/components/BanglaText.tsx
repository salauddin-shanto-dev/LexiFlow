import React from 'react';
import { Text, type TextProps, type TextStyle } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';

export interface BanglaTextProps extends TextProps {
  size?: number;
  weight?: TextStyle['fontWeight'];
  color?: string;
}

export function BanglaText({
  size = 16,
  weight = '400',
  color,
  style,
  children,
  ...rest
}: BanglaTextProps) {
  const { theme } = useTheme();
  const lineHeight = Math.ceil(size * 1.65);

  return (
    <Text
      {...rest}
      style={[
        {
          fontSize: size,
          lineHeight,
          fontWeight: weight,
          color: color ?? theme.colors.text,
          includeFontPadding: true,
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
