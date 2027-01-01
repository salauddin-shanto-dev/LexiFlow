import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Button } from '../../src/components/Button';
import { EmptyState } from '../../src/components/EmptyState';
import { Flashcard } from '../../src/components/Flashcard';
import { useDb } from '../../src/db/context';
import { getSettings, updateSetting } from '../../src/db/repositories/settingsRepo';
import { getStudyQueue, recordSm2Review } from '../../src/db/repositories/vocabRepo';
import { formatIntervalPreview } from '../../src/domain/sm2';
import { DEFAULT_TTS_LANGUAGE, DEFAULT_TTS_RATE, stopSpeaking } from '../../src/domain/speech';
import { useTheme } from '../../src/theme/ThemeProvider';
import type { OneWordFrontMode, Sm2Rating, TtsLanguage, VocabEntry } from '../../src/types/vocab';

export default function StudyScreen() {
  const db = useDb();
  const router = useRouter();
  const { theme } = useTheme();
  const c = theme.colors;

  const [loading, setLoading] = useState(true);
  const [queue, setQueue] = useState<VocabEntry[]>([]);
  const [dueCount, setDueCount] = useState(0);
  const [newCount, setNewCount] = useState(0);
  const [reviewedToday, setReviewedToday] = useState(0);
  const [totalVocabCount, setTotalVocabCount] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [oneWordMode, setOneWordMode] = useState<OneWordFrontMode>('meaning');
  const [ttsLanguage, setTtsLanguage] = useState<TtsLanguage>(DEFAULT_TTS_LANGUAGE);
  const [ttsRate, setTtsRate] = useState<number>(DEFAULT_TTS_RATE);

  const loadSession = useCallback(async () => {
    setLoading(true);
    try {
      const [settings, study, totalRow] = await Promise.all([
        getSettings(db),
        getStudyQueue(db),
        db.getFirstAsync<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM vocab'),
      ]);
      setOneWordMode(settings.one_word_front_mode);
      setTtsLanguage(settings.tts_language);
      setTtsRate(settings.tts_rate);
      setQueue(study.queue);
      setDueCount(study.dueCount);
      setNewCount(study.newCount);
      setReviewedToday(study.reviewedTodayCount);
      setTotalVocabCount(totalRow?.cnt ?? 0);
      setRevealed(false);
    } finally {
      setLoading(false);
    }
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      void loadSession();
      return () => {
        stopSpeaking();
      };
    }, [loadSession]),
  );

  const toggleOneWordMode = async () => {
    const next: OneWordFrontMode = oneWordMode === 'meaning' ? 'word' : 'meaning';
    setOneWordMode(next);
    await updateSetting(db, 'one_word_front_mode', next);
  };

  const currentCard = queue[0] ?? null;

  const handleRate = async (rating: Sm2Rating) => {
    if (!currentCard || submitting) return;
    stopSpeaking();
    setSubmitting(true);
    try {
      void Haptics.impactAsync(
        rating === 'again'
          ? Haptics.ImpactFeedbackStyle.Medium
          : Haptics.ImpactFeedbackStyle.Light,
      );
      const updated = await recordSm2Review(db, currentCard.id, rating);
      setReviewedToday((prev) => prev + 1);
      if (currentCard.status === 'new') {
        setNewCount((prev) => Math.max(0, prev - 1));
      } else {
        setDueCount((prev) => Math.max(0, prev - 1));
      }

      setQueue((prev) => {
        const rest = prev.slice(1);
        // Re-queue "Again" at the end of the active session for immediate re-drill
        return rating === 'again' ? [...rest, updated] : rest;
      });
      setRevealed(false);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: c.bg }]}>
        <ActivityIndicator size="small" color={c.textMuted} />
      </View>
    );
  }

  if (totalVocabCount === 0) {
    return (
      <View style={[styles.container, { backgroundColor: c.bg }]}>
        <EmptyState
          icon="book-outline"
          title="No entries yet"
          description="Import a JSON collection in Settings or add your first word in Library."
          actionLabel="Open Settings"
          onAction={() => router.push('/(tabs)/settings')}
        />
      </View>
    );
  }

  if (!currentCard) {
    return (
      <View style={[styles.container, { backgroundColor: c.bg }]}>
        <EmptyState
          icon="checkmark-done-outline"
          title="All caught up"
          description={`You reviewed ${reviewedToday} ${reviewedToday === 1 ? 'entry' : 'entries'} today. Continue with cumulative group revision in Mountain.`}
          actionLabel="Go to Mountain"
          onAction={() => router.push('/(tabs)/mountain')}
        />
      </View>
    );
  }

  const sm2State = {
    status: currentCard.status,
    ease_factor: currentCard.ease_factor,
    interval_days: currentCard.interval_days,
    repetitions: currentCard.repetitions,
    lapses: currentCard.lapses,
    is_leech: currentCard.is_leech,
  };

  return (
    <View style={[styles.container, { backgroundColor: c.bg }]}>
      <View style={styles.topBar}>
        <Text style={[theme.typography.caption, { color: c.textSecondary }]}>
          Due {dueCount} · New {newCount} · Today {reviewedToday}
        </Text>
        {currentCard.category === 'One-Word' ? (
          <Pressable
            onPress={() => void toggleOneWordMode()}
            style={[
              styles.togglePill,
              { backgroundColor: c.surfaceMuted, borderColor: c.border },
            ]}
          >
            <Text style={[styles.toggleText, { color: c.textSecondary }]}>
              Front: {oneWordMode === 'meaning' ? 'Meaning' : 'Word'}
            </Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.cardArea}>
        <Flashcard
          entry={currentCard}
          revealed={revealed}
          oneWordFrontMode={oneWordMode}
          ttsLanguage={ttsLanguage}
          ttsRate={ttsRate}
          onReveal={() => {
            void Haptics.selectionAsync();
            setRevealed(true);
          }}
        />
      </View>

      <View style={styles.footer}>
        {!revealed ? (
          <Button
            label="Reveal Answer"
            onPress={() => setRevealed(true)}
            haptic="light"
          />
        ) : (
          <View style={styles.ratingRow}>
            <RatingButton
              label="Again"
              hint={formatIntervalPreview(sm2State, 'again')}
              bg={c.dangerSoft}
              fg={c.danger}
              disabled={submitting}
              onPress={() => void handleRate('again')}
            />
            <RatingButton
              label="Hard"
              hint={formatIntervalPreview(sm2State, 'hard')}
              bg={c.warningSoft}
              fg={c.warning}
              disabled={submitting}
              onPress={() => void handleRate('hard')}
            />
            <RatingButton
              label="Good"
              hint={formatIntervalPreview(sm2State, 'good')}
              bg={c.successSoft}
              fg={c.success}
              disabled={submitting}
              onPress={() => void handleRate('good')}
            />
            <RatingButton
              label="Easy"
              hint={formatIntervalPreview(sm2State, 'easy')}
              bg={c.infoSoft}
              fg={c.info}
              disabled={submitting}
              onPress={() => void handleRate('easy')}
            />
          </View>
        )}
      </View>
    </View>
  );
}

function RatingButton({
  label,
  hint,
  bg,
  fg,
  disabled,
  onPress,
}: {
  label: string;
  hint: string;
  bg: string;
  fg: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.ratingBtn,
        {
          backgroundColor: bg,
          opacity: disabled ? 0.5 : pressed ? 0.78 : 1,
        },
      ]}
    >
      <Text style={[styles.ratingLabel, { color: fg }]}>{label}</Text>
      <Text style={[styles.ratingHint, { color: fg }]}>{hint}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  container: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 14,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    minHeight: 28,
  },
  togglePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  toggleText: {
    fontSize: 12,
    fontWeight: '600',
  },
  cardArea: {
    flex: 1,
  },
  footer: {
    marginTop: 12,
  },
  ratingRow: {
    flexDirection: 'row',
    gap: 8,
  },
  ratingBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ratingLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  ratingHint: {
    fontSize: 11,
    marginTop: 2,
    fontWeight: '500',
    opacity: 0.85,
  },
});
