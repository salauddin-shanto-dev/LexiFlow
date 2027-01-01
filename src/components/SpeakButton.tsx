import React from 'react';
import {
  Pressable,
  StyleSheet,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useDb } from '../db/context';
import { getSettings } from '../db/repositories/settingsRepo';
import { speakWord } from '../domain/speech';
import { useTheme } from '../theme/ThemeProvider';
import type { TtsLanguage } from '../types/vocab';

export interface SpeakButtonProps {
  text: string;
  language?: TtsLanguage;
  rate?: number;
  size?: number;
  style?: StyleProp<ViewStyle>;
}

export function SpeakButton({
  text,
  language,
  rate,
  size = 20,
  style,
}: SpeakButtonProps) {
  const db = useDb();
  const { theme } = useTheme();
  const c = theme.colors;

  const handlePress = (e: GestureResponderEvent) => {
    e.stopPropagation();
    if (!text.trim()) return;

    if (language !== undefined && rate !== undefined) {
      speakWord(text, { language, rate });
      return;
    }

    void (async () => {
      try {
        const s = await getSettings(db);
        speakWord(text, {
          language: language ?? s.tts_language,
          rate: rate ?? s.tts_rate,
        });
      } catch {
        speakWord(text, { language, rate });
      }
    })();
  };

  return (
    <Pressable
      onPress={handlePress}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={`Pronounce ${text}`}
      style={({ pressed }) => [
        styles.btn,
        {
          backgroundColor: c.surfaceMuted,
          borderColor: c.border,
          opacity: pressed ? 0.65 : 1,
        },
        style,
      ]}
    >
      <Ionicons name="volume-medium-outline" size={size} color={c.textSecondary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
