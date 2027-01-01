import React from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeProvider';

export type ChipTone = 'default' | 'muted' | 'success' | 'danger' | 'warning' | 'info';

export interface ChipProps {
  label: string;
  selected?: boolean;
  tone?: ChipTone;
  onPress?: () => void;
  onRemove?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function Chip({
  label,
  selected = false,
  tone = 'default',
  onPress,
  onRemove,
  style,
}: ChipProps) {
  const { theme } = useTheme();
  const c = theme.colors;

  let bg = c.pillBg;
  let fg = c.pillText;
  let borderColor = 'transparent';

  if (selected) {
    bg = c.accent;
    fg = c.accentText;
  } else if (tone === 'muted') {
    bg = c.surfaceMuted;
    fg = c.textMuted;
    borderColor = c.border;
  } else if (tone === 'success') {
    bg = c.successSoft;
    fg = c.success;
  } else if (tone === 'danger') {
    bg = c.dangerSoft;
    fg = c.danger;
  } else if (tone === 'warning') {
    bg = c.warningSoft;
    fg = c.warning;
  } else if (tone === 'info') {
    bg = c.infoSoft;
    fg = c.info;
  }

  const content = (
    <View
      style={[
        styles.chip,
        {
          backgroundColor: bg,
          borderColor,
          borderWidth: borderColor === 'transparent' ? 0 : 1,
          borderRadius: theme.radius.pill,
        },
        style,
      ]}
    >
      <Text style={[styles.label, { color: fg }]} numberOfLines={1}>
        {label}
      </Text>
      {onRemove ? (
        <Pressable onPress={onRemove} hitSlop={8} style={styles.removeBtn}>
          <Ionicons name="close" size={13} color={fg} />
        </Pressable>
      ) : null}
    </View>
  );

  if (onPress) {
    return (
      <Pressable onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}>
        {content}
      </Pressable>
    );
  }
  return content;
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    alignSelf: 'flex-start',
  },
  label: {
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '500',
  },
  removeBtn: {
    marginLeft: 4,
  },
});
