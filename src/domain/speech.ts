import * as Speech from 'expo-speech';
import type { TtsLanguage } from '../types/vocab';

export const DEFAULT_TTS_LANGUAGE: TtsLanguage = 'en-US';
export const DEFAULT_TTS_RATE = 0.9;

export interface TtsSpeakOptions {
  language: TtsLanguage;
  rate: number;
}

export function normalizeTtsOptions(options?: Partial<TtsSpeakOptions>): TtsSpeakOptions {
  const language: TtsLanguage =
    options?.language === 'en-GB' || options?.language === 'en-US'
      ? options.language
      : DEFAULT_TTS_LANGUAGE;

  const rawRate = options?.rate;
  const rate =
    typeof rawRate === 'number' && Number.isFinite(rawRate)
      ? Math.round(Math.min(1.5, Math.max(0.5, rawRate)) * 100) / 100
      : DEFAULT_TTS_RATE;

  return { language, rate };
}

export function speakWord(text: string, options?: Partial<TtsSpeakOptions>): void {
  const cleaned = text.trim();
  if (!cleaned) return;

  const { language, rate } = normalizeTtsOptions(options);
  try {
    void Speech.stop();
    Speech.speak(cleaned, { language, rate });
  } catch {
    // Fail silently if native TTS is unavailable on the device
  }
}

export function stopSpeaking(): void {
  try {
    void Speech.stop();
  } catch {
    // Fail silently if native TTS is unavailable on the device
  }
}
