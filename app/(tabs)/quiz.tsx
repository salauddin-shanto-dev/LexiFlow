import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { Chip } from '../../src/components/Chip';
import { EmptyState } from '../../src/components/EmptyState';
import { QuizSessionView } from '../../src/components/QuizSessionView';
import { useDb } from '../../src/db/context';
import {
  getAllVocabForDistractors,
  getQuizTargetPool,
  recordQuizReview,
} from '../../src/db/repositories/quizRepo';
import {
  getDistinctFilterTokens,
  type DistinctFilterTokens,
} from '../../src/db/repositories/vocabRepo';
import {
  countEligibleQuizWords,
  generateQuizSession,
  type QuizQuestion,
} from '../../src/domain/quiz';
import { useTheme } from '../../src/theme/ThemeProvider';
import type { QuizMode, VocabEntry } from '../../src/types/vocab';

const QUIZ_MODES: ReadonlyArray<{ id: QuizMode; label: string }> = [
  { id: 'mixed', label: 'Mixed' },
  { id: 'meaning', label: 'Meaning' },
  { id: 'synonym', label: 'Synonym' },
  { id: 'antonym', label: 'Antonym' },
];

const BATCH_SIZES = [10, 20, 30] as const;

export default function QuizScreen() {
  const db = useDb();
  const router = useRouter();
  const { theme } = useTheme();
  const c = theme.colors;

  const [loading, setLoading] = useState(true);
  const [tokens, setTokens] = useState<DistinctFilterTokens>({
    letters: [],
    categories: [],
    sources: [],
    years: [],
  });
  const [allVocab, setAllVocab] = useState<VocabEntry[]>([]);
  const [targetPool, setTargetPool] = useState<VocabEntry[]>([]);

  const [mode, setMode] = useState<QuizMode>('mixed');
  const [category, setCategory] = useState<string | null>(null);
  const [source, setSource] = useState<string | null>(null);
  const [year, setYear] = useState<string | null>(null);
  const [learnedOnly, setLearnedOnly] = useState(false);
  const [batchSize, setBatchSize] = useState<number>(10);

  const [activeQuestions, setActiveQuestions] = useState<QuizQuestion[] | null>(null);
  const [sessionKey, setSessionKey] = useState(0);

  const loadMetadata = useCallback(async () => {
    setLoading(true);
    try {
      const [distinct, all] = await Promise.all([
        getDistinctFilterTokens(db),
        getAllVocabForDistractors(db),
      ]);
      setTokens(distinct);
      setAllVocab(all);
    } finally {
      setLoading(false);
    }
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      void loadMetadata();
    }, [loadMetadata]),
  );

  useEffect(() => {
    let cancelled = false;
    const refreshPool = async () => {
      const pool = await getQuizTargetPool(db, {
        category,
        source,
        year,
        learnedOnly,
      });
      if (!cancelled) {
        setTargetPool(pool);
      }
    };
    void refreshPool();
    return () => {
      cancelled = true;
    };
  }, [db, category, source, year, learnedOnly, allVocab.length]);

  const eligibleCount = countEligibleQuizWords(targetPool, mode);
  const canStart = allVocab.length >= 4 && eligibleCount > 0;

  const startQuiz = () => {
    const questions = generateQuizSession(targetPool, allVocab, mode, batchSize);
    if (questions.length > 0) {
      setSessionKey((k) => k + 1);
      setActiveQuestions(questions);
    }
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: c.bg }]}>
        <ActivityIndicator size="small" color={c.textMuted} />
      </View>
    );
  }

  if (allVocab.length < 4) {
    return (
      <View style={[styles.container, { backgroundColor: c.bg }]}>
        <EmptyState
          icon="checkmark-circle-outline"
          title="Need at least 4 entries"
          description="Add or import at least 4 vocabulary entries so 4-option choices can be generated."
          actionLabel="Open Settings"
          onAction={() => router.push('/(tabs)/settings')}
        />
      </View>
    );
  }

  if (activeQuestions) {
    return (
      <QuizSessionView
        key={sessionKey}
        questions={activeQuestions}
        onAnswer={(vocabId, isCorrect) => recordQuizReview(db, vocabId, isCorrect)}
        onRetry={startQuiz}
        onExit={() => setActiveQuestions(null)}
      />
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={styles.scrollContent}
    >
      <Card style={styles.sectionCard}>
        <Text style={[theme.typography.label, { color: c.textMuted, marginBottom: 10 }]}>
          QUESTION TYPE
        </Text>
        <View style={styles.chipWrap}>
          {QUIZ_MODES.map((m) => (
            <Chip
              key={m.id}
              label={m.label}
              selected={mode === m.id}
              onPress={() => setMode(m.id)}
            />
          ))}
        </View>
      </Card>

      <Card style={styles.sectionCard}>
        <Text style={[theme.typography.label, { color: c.textMuted, marginBottom: 10 }]}>
          BATCH LENGTH
        </Text>
        <View style={styles.chipWrap}>
          {BATCH_SIZES.map((size) => (
            <Chip
              key={size}
              label={`${size} questions`}
              selected={batchSize === size}
              onPress={() => setBatchSize(size)}
            />
          ))}
        </View>
      </Card>

      <Card style={styles.sectionCard}>
        <View style={styles.switchRow}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text style={[theme.typography.bodyMedium, { color: c.text }]}>
              Learned words only
            </Text>
            <Text style={[theme.typography.caption, { color: c.textSecondary }]}>
              Limit prompts to entries you have already reviewed
            </Text>
          </View>
          <Switch value={learnedOnly} onValueChange={setLearnedOnly} />
        </View>
      </Card>

      {tokens.categories.length > 0 ? (
        <Card style={styles.sectionCard}>
          <Text style={[theme.typography.label, { color: c.textMuted, marginBottom: 10 }]}>
            CATEGORY
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.horizontalChips}>
              <Chip label="All" selected={category === null} onPress={() => setCategory(null)} />
              {tokens.categories.map((cat) => (
                <Chip
                  key={cat}
                  label={cat}
                  selected={category === cat}
                  onPress={() => setCategory(category === cat ? null : cat)}
                />
              ))}
            </View>
          </ScrollView>
        </Card>
      ) : null}

      {tokens.sources.length > 0 ? (
        <Card style={styles.sectionCard}>
          <Text style={[theme.typography.label, { color: c.textMuted, marginBottom: 10 }]}>
            SOURCE
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.horizontalChips}>
              <Chip label="All" selected={source === null} onPress={() => setSource(null)} />
              {tokens.sources.map((src) => (
                <Chip
                  key={src}
                  label={src}
                  selected={source === src}
                  onPress={() => setSource(source === src ? null : src)}
                />
              ))}
            </View>
          </ScrollView>
        </Card>
      ) : null}

      {tokens.years.length > 0 ? (
        <Card style={styles.sectionCard}>
          <Text style={[theme.typography.label, { color: c.textMuted, marginBottom: 10 }]}>
            TAG / EDITION
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.horizontalChips}>
              <Chip label="All" selected={year === null} onPress={() => setYear(null)} />
              {tokens.years.map((yr) => (
                <Chip
                  key={yr}
                  label={yr}
                  selected={year === yr}
                  onPress={() => setYear(year === yr ? null : yr)}
                />
              ))}
            </View>
          </ScrollView>
        </Card>
      ) : null}

      <View style={styles.startBox}>
        <Text style={[theme.typography.caption, { color: c.textSecondary, marginBottom: 10 }]}>
          {eligibleCount > 0
            ? `${eligibleCount} eligible ${eligibleCount === 1 ? 'entry' : 'entries'} matched (up to ${Math.min(batchSize, eligibleCount)} questions)`
            : 'No entries match these filters for the selected question type.'}
        </Text>
        <Button label="Start Session" disabled={!canStart} onPress={startQuiz} />
      </View>
    </ScrollView>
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
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 28,
  },
  sectionCard: {
    marginBottom: 12,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  horizontalChips: {
    flexDirection: 'row',
    gap: 8,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  startBox: {
    marginTop: 6,
  },
});
