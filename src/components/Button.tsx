import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { useTheme } from '../theme/ThemeProvider';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';

export interface ButtonProps {
  label: string;
  sublabel?: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  loading?: boolean;
  haptic?: 'light' | 'medium' | 'none';
  style?: StyleProp<ViewStyle>;
}

export function Button({
  label,
  sublabel,
  onPress,
  variant = 'primary',
  disabled = false,
  loading = false,
  haptic = 'light',
  style,
}: ButtonProps) {
  const { theme } = useTheme();
  const c = theme.colors;

  let bg = c.accent;
  let fg = c.accentText;
  let borderColor = 'transparent';

  if (variant === 'secondary') {
    bg = c.surface;
    fg = c.text;
    borderColor = c.borderStrong;
  } else if (variant === 'ghost') {
    bg = 'transparent';
    fg = c.textSecondary;
  } else if (variant === 'danger') {
    bg = c.dangerSoft;
    fg = c.danger;
    borderColor = c.danger;
  } else if (variant === 'success') {
    bg = c.successSoft;
    fg = c.success;
    borderColor = c.success;
  }

  const handlePress = () => {
    if (disabled || loading) return;
    if (haptic === 'light') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } else if (haptic === 'medium') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    }
    onPress();
  };

  return (
    <Pressable
      onPress={handlePress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: bg,
          borderColor,
          borderWidth: borderColor === 'transparent' ? 0 : 1,
          borderRadius: theme.radius.md,
          opacity: disabled ? 0.45 : pressed ? 0.8 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : (
        <>
          <Text style={[styles.label, { color: fg }]}>{label}</Text>
          {sublabel ? (
            <Text style={[styles.sublabel, { color: fg, opacity: 0.78 }]}>{sublabel}</Text>
          ) : null}
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    paddingVertical: 11,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
  },
  sublabel: {
    fontSize: 11,
    lineHeight: 14,
    marginTop: 2,
    fontWeight: '500',
  },
});
