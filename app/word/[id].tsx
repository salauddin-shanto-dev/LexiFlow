import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BanglaText } from '../../src/components/BanglaText';
import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { Chip } from '../../src/components/Chip';
import { EmptyState } from '../../src/components/EmptyState';
import { SpeakButton } from '../../src/components/SpeakButton';
import { WordFormModal } from '../../src/components/WordFormModal';
import { useDb } from '../../src/db/context';
import { getSettings } from '../../src/db/repositories/settingsRepo';
import { deleteWord, getWordById, toggleLeech } from '../../src/db/repositories/vocabRepo';
import { parseTokens } from '../../src/domain/normalize';
import { DEFAULT_TTS_LANGUAGE, DEFAULT_TTS_RATE, stopSpeaking } from '../../src/domain/speech';
import { useTheme } from '../../src/theme/ThemeProvider';
import type { TtsLanguage, VocabEntry } from '../../src/types/vocab';

export default function WordDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const wordId = Number.parseInt(id ?? '0', 10);
  const db = useDb();
  const router = useRouter();
  const { theme } = useTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [entry, setEntry] = useState<VocabEntry | null>(null);
  const [showEdit, setShowEdit] = useState(false);
  const [ttsLanguage, setTtsLanguage] = useState<TtsLanguage>(DEFAULT_TTS_LANGUAGE);
  const [ttsRate, setTtsRate] = useState<number>(DEFAULT_TTS_RATE);

  const load = useCallback(async () => {
    if (!Number.isInteger(wordId) || wordId < 1) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [row, settings] = await Promise.all([
        getWordById(db, wordId),
        getSettings(db),
      ]);
      setEntry(row);
      setTtsLanguage(settings.tts_language);
      setTtsRate(settings.tts_rate);
    } finally {
      setLoading(false);
    }
  }, [db, wordId]);

  useEffect(() => {
    void load();
    return () => {
      stopSpeaking();
    };
  }, [load]);

  const handleToggleLeech = async () => {
    if (!entry) return;
    void Haptics.selectionAsync();
    const updated = await toggleLeech(db, entry.id);
    setEntry(updated);
  };

  const handleDelete = () => {
    if (!entry) return;
    Alert.alert(
      'Delete entry?',
      `Remove "${entry.word}" and its review history from this device?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              await deleteWord(db, entry.id);
              router.back();
            })();
          },
        },
      ],
    );
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: c.bg }]}>
        <ActivityIndicator size="small" color={c.textMuted} />
      </View>
    );
  }

  if (!entry) {
    return (
      <View style={[styles.container, { backgroundColor: c.bg }]}>
        <EmptyState
          icon="document-text-outline"
          title="Entry not found"
          description="This entry may have been removed."
          actionLabel="Go Back"
          onAction={() => router.back()}
        />
      </View>
    );
  }

  const sourceTokens = parseTokens(entry.source);
  const yearTokens = parseTokens(entry.year);

  return (
    <View style={[styles.container, { backgroundColor: c.bg }]}>
      <Stack.Screen
        options={{
          title: `#${entry.serial}`,
          headerRight: () => (
            <Pressable onPress={() => setShowEdit(true)} hitSlop={10}>
              <Ionicons name="create-outline" size={22} color={c.text} />
            </Pressable>
          ),
        }}
      />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 16) + 24 },
        ]}
      >
        <Card style={styles.mainCard}>
          <View style={styles.topRow}>
            <View style={styles.pillRow}>
              <Chip label={entry.category} tone="muted" />
              <Chip label={entry.letter} tone="muted" />
              {entry.is_leech ? <Chip label="Frequent miss" tone="warning" /> : null}
            </View>
          </View>

          <View style={styles.wordHeaderRow}>
            <Text style={[theme.typography.wordDisplay, { color: c.text, flex: 1 }]}>
              {entry.word}
            </Text>
            <SpeakButton text={entry.word} language={ttsLanguage} rate={ttsRate} />
          </View>

          {entry.meaning_en ? (
            <View style={styles.section}>
              <Text style={[theme.typography.label, { color: c.textMuted, marginBottom: 4 }]}>
                MEANING
              </Text>
              <Text style={[theme.typography.body, { color: c.text, fontSize: 16, lineHeight: 24 }]}>
                {entry.meaning_en}
              </Text>
            </View>
          ) : null}

          {entry.meaning_bn ? (
            <View style={styles.section}>
              <BanglaText size={18} weight="500" color={c.text}>
                {entry.meaning_bn}
              </BanglaText>
            </View>
          ) : null}

          {entry.synonyms.length > 0 ? (
            <View style={styles.section}>
              <Text style={[theme.typography.label, { color: c.textMuted, marginBottom: 6 }]}>
                SYNONYMS
              </Text>
              <View style={styles.pillRow}>
                {entry.synonyms.map((s) => (
                  <Chip key={s} label={s} tone="success" />
                ))}
              </View>
            </View>
          ) : null}

          {entry.antonyms.length > 0 ? (
            <View style={styles.section}>
              <Text style={[theme.typography.label, { color: c.textMuted, marginBottom: 6 }]}>
                ANTONYMS
              </Text>
              <View style={styles.pillRow}>
                {entry.antonyms.map((a) => (
                  <Chip key={a} label={a} tone="danger" />
                ))}
              </View>
            </View>
          ) : null}

          {entry.examples.length > 0 ? (
            <View style={styles.section}>
              <Text style={[theme.typography.label, { color: c.textMuted, marginBottom: 6 }]}>
                EXAMPLES
              </Text>
              {entry.examples.map((ex, i) => (
                <Text
                  key={i}
                  style={[theme.typography.body, { color: c.textSecondary, marginBottom: 6 }]}
                >
                  • {ex}
                </Text>
              ))}
            </View>
          ) : null}

          {sourceTokens.length > 0 || yearTokens.length > 0 ? (
            <View style={[styles.section, styles.pillRow, { marginBottom: 0 }]}>
              {sourceTokens.map((t) => (
                <Chip key={`src-${t}`} label={t} tone="muted" />
              ))}
              {yearTokens.map((t) => (
                <Chip key={`yr-${t}`} label={t} tone="muted" />
              ))}
            </View>
          ) : null}
        </Card>

        <Card muted style={styles.progressCard}>
          <Text style={[theme.typography.label, { color: c.textMuted, marginBottom: 10 }]}>
            READING PROGRESS
          </Text>
          <View style={styles.metaGrid}>
            <MetaItem label="Status" value={entry.status} />
            <MetaItem
              label="Mountain Group"
              value={entry.mountain_group ? `Group ${entry.mountain_group}` : 'Unassigned'}
            />
            <MetaItem label="Interval" value={`${entry.interval_days}d`} />
            <MetaItem label="Ease" value={entry.ease_factor.toFixed(2)} />
            <MetaItem label="Repetitions" value={String(entry.repetitions)} />
            <MetaItem label="Lapses" value={String(entry.lapses)} />
          </View>
        </Card>

        <View style={styles.actions}>
          <Button
            label={entry.is_leech ? 'Unmark Frequent Miss' : 'Mark Frequent Miss'}
            variant="secondary"
            onPress={() => void handleToggleLeech()}
          />
          <Button label="Edit Entry" variant="secondary" onPress={() => setShowEdit(true)} />
          <Button label="Delete Entry" variant="danger" onPress={handleDelete} />
        </View>
      </ScrollView>

      <WordFormModal
        visible={showEdit}
        initialEntry={entry}
        onClose={() => {
          stopSpeaking();
          setShowEdit(false);
        }}
        onSaved={(updated) => setEntry(updated)}
      />
    </View>
  );
}

function MetaItem({ label, value }: { label: string; value: string }) {
  const { theme } = useTheme();
  return (
    <View style={styles.metaCell}>
      <Text style={[theme.typography.caption, { color: theme.colors.textMuted }]}>{label}</Text>
      <Text style={[theme.typography.bodyMedium, { color: theme.colors.text, marginTop: 2 }]}>
        {value}
      </Text>
    </View>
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
    paddingBottom: 32,
  },
  mainCard: {
    marginBottom: 14,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  wordHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginTop: 10,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  section: {
    marginTop: 16,
  },
  progressCard: {
    marginBottom: 16,
  },
  metaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 12,
  },
  metaCell: {
    width: '50%',
  },
  actions: {
    gap: 10,
  },
});
