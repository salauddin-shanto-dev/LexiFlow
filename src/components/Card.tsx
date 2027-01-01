import React from 'react';
import { View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';

export interface CardProps extends ViewProps {
  muted?: boolean;
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Card({ muted = false, padded = true, style, children, ...rest }: CardProps) {
  const { theme } = useTheme();

  return (
    <View
      {...rest}
      style={[
        {
          backgroundColor: muted ? theme.colors.surfaceMuted : theme.colors.surface,
          borderColor: theme.colors.border,
          borderWidth: 1,
          borderRadius: theme.radius.lg,
          padding: padded ? theme.spacing.lg : 0,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}
