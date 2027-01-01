import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import type { QuizQuestion } from '../domain/quiz';
import { useTheme } from '../theme/ThemeProvider';
import { BanglaText } from './BanglaText';
import { Button } from './Button';
import { Card } from './Card';
import { Chip } from './Chip';

export interface QuizSessionViewProps {
  questions: QuizQuestion[];
  onAnswer: (vocabId: number, isCorrect: boolean) => Promise<void>;
  onRetry: () => void;
  onExit: () => void;
}

export function QuizSessionView({
  questions,
  onAnswer,
  onRetry,
  onExit,
}: QuizSessionViewProps) {
  const { theme } = useTheme();
  const c = theme.colors;

  const [index, setIndex] = useState(0);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [missed, setMissed] = useState<QuizQuestion[]>([]);
  const [finished, setFinished] = useState(false);

  const current = questions[index];

  const handleSelect = async (optIndex: number) => {
    if (selectedIdx !== null || !current) return;
    setSelectedIdx(optIndex);
    const isCorrect = optIndex === current.correctIndex;
    if (isCorrect) {
      setCorrectCount((prev) => prev + 1);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else {
      setMissed((prev) => [...prev, current]);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    }
    await onAnswer(current.vocabId, isCorrect);
  };

  const handleNext = () => {
    if (index + 1 >= questions.length) {
      setFinished(true);
    } else {
      setIndex((prev) => prev + 1);
      setSelectedIdx(null);
    }
  };

  if (finished || !current) {
    const accuracy =
      questions.length > 0 ? Math.round((correctCount / questions.length) * 100) : 0;

    return (
      <ScrollView
        style={{ flex: 1, backgroundColor: c.bg }}
        contentContainerStyle={styles.summaryContent}
      >
        <Card style={styles.scoreCard}>
          <Text style={[theme.typography.label, { color: c.textMuted }]}>
            SESSION SUMMARY
          </Text>
          <Text style={[styles.scoreBig, { color: c.text }]}>{accuracy}%</Text>
          <Text style={[theme.typography.body, { color: c.textSecondary }]}>
            {correctCount} of {questions.length} correct
          </Text>
        </Card>

        {missed.length > 0 ? (
          <View style={styles.missedSection}>
            <Text style={[theme.typography.label, { color: c.textMuted, marginBottom: 10 }]}>
              MISSED ENTRIES ({missed.length})
            </Text>
            {missed.map((item, i) => (
              <Card key={`${item.vocabId}-${i}`} style={styles.missedCard}>
                <View style={styles.missedHeader}>
                  <Text style={[theme.typography.heading, { color: c.text }]}>
                    {item.word}
                  </Text>
                  <Chip label={item.kind} tone="muted" />
                </View>
                <Text style={[theme.typography.body, { color: c.success, marginTop: 4 }]}>
                  Answer: {item.correctAnswer}
                </Text>
                {item.meaning_en ? (
                  <Text style={[theme.typography.caption, { color: c.textSecondary, marginTop: 4 }]}>
                    {item.meaning_en}
                  </Text>
                ) : null}
                {item.meaning_bn ? (
                  <BanglaText size={15} color={c.textSecondary} style={{ marginTop: 4 }}>
                    {item.meaning_bn}
                  </BanglaText>
                ) : null}
              </Card>
            ))}
          </View>
        ) : null}

        <View style={styles.summaryActions}>
          <Button label="Retry" variant="secondary" onPress={onRetry} style={{ flex: 1 }} />
          <Button label="New Quiz" onPress={onExit} style={{ flex: 1 }} />
        </View>
      </ScrollView>
    );
  }

  return (
    <View style={[styles.runnerContainer, { backgroundColor: c.bg }]}>
      <View style={styles.runnerHeader}>
        <Text style={[theme.typography.caption, { color: c.textSecondary }]}>
          {index + 1} / {questions.length}
        </Text>
        <Chip label={current.kind.toUpperCase()} tone="muted" />
        <Pressable onPress={onExit} hitSlop={10}>
          <Ionicons name="close" size={22} color={c.textSecondary} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.runnerBody}>
        <Card style={styles.promptCard}>
          <Text style={[theme.typography.caption, { color: c.textMuted, marginBottom: 6 }]}>
            {current.kind === 'meaning'
              ? 'CLOSEST MEANING'
              : current.kind === 'synonym'
                ? 'SYNONYM'
                : 'ANTONYM'}
          </Text>
          <Text style={[theme.typography.wordDisplay, { color: c.text }]}>
            {current.word}
          </Text>
        </Card>

        <View style={styles.optionsList}>
          {current.options.map((option, optIdx) => {
            const isSelected = selectedIdx === optIdx;
            const isCorrectOpt = optIdx === current.correctIndex;
            const locked = selectedIdx !== null;

            let bg = c.surface;
            let border = c.border;
            let textColor = c.text;

            if (locked && isCorrectOpt) {
              bg = c.successSoft;
              border = c.success;
              textColor = c.success;
            } else if (locked && isSelected && !isCorrectOpt) {
              bg = c.dangerSoft;
              border = c.danger;
              textColor = c.danger;
            }

            return (
              <Pressable
                key={`${optIdx}-${option}`}
                disabled={locked}
                onPress={() => void handleSelect(optIdx)}
                style={[
                  styles.optionCard,
                  {
                    backgroundColor: bg,
                    borderColor: border,
                    borderRadius: theme.radius.md,
                  },
                ]}
              >
                <Text style={[theme.typography.bodyMedium, { color: textColor, flex: 1 }]}>
                  {option}
                </Text>
                {locked && isCorrectOpt ? (
                  <Ionicons name="checkmark-circle" size={20} color={c.success} />
                ) : locked && isSelected ? (
                  <Ionicons name="close-circle" size={20} color={c.danger} />
                ) : null}
              </Pressable>
            );
          })}
        </View>

        {selectedIdx !== null && current.meaning_bn ? (
          <Card muted style={styles.hintCard}>
            <BanglaText size={16} color={c.text}>
              {current.meaning_bn}
            </BanglaText>
          </Card>
        ) : null}
      </ScrollView>

      {selectedIdx !== null ? (
        <View style={styles.runnerFooter}>
          <Button
            label={index + 1 >= questions.length ? 'See Summary' : 'Next'}
            onPress={handleNext}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  runnerContainer: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 14,
  },
  runnerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  runnerBody: {
    paddingBottom: 20,
  },
  promptCard: {
    paddingVertical: 22,
    marginBottom: 16,
  },
  optionsList: {
    gap: 10,
  },
  optionCard: {
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  hintCard: {
    marginTop: 14,
  },
  runnerFooter: {
    marginTop: 10,
  },
  summaryContent: {
    padding: 16,
    paddingBottom: 28,
  },
  scoreCard: {
    alignItems: 'center',
    paddingVertical: 24,
    marginBottom: 18,
  },
  scoreBig: {
    fontSize: 40,
    fontWeight: '700',
    marginVertical: 4,
  },
  missedSection: {
    marginBottom: 18,
  },
  missedCard: {
    marginBottom: 10,
  },
  missedHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryActions: {
    flexDirection: 'row',
    gap: 10,
  },
});
