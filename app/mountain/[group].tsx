import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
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
import { useDb } from '../../src/db/context';
import {
  finishMountainSession,
  getMountainGroupWords,
  recordMountainReview,
} from '../../src/db/repositories/mountainRepo';
import { getSettings } from '../../src/db/repositories/settingsRepo';
import { getLocalDateString } from '../../src/domain/mountain';
import { DEFAULT_TTS_LANGUAGE, DEFAULT_TTS_RATE, stopSpeaking } from '../../src/domain/speech';
import { useTheme } from '../../src/theme/ThemeProvider';
import type { MountainOutcome, TtsLanguage, VocabEntry } from '../../src/types/vocab';

export default function MountainGroupScreen() {
  const { group } = useLocalSearchParams<{ group: string }>();
  const groupNum = Number.parseInt(group ?? '0', 10);
  const db = useDb();
  const router = useRouter();
  const { theme } = useTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [words, setWords] = useState<VocabEntry[]>([]);
  const [syncSm2, setSyncSm2] = useState(true);
  const [ttsLanguage, setTtsLanguage] = useState<TtsLanguage>(DEFAULT_TTS_LANGUAGE);
  const [ttsRate, setTtsRate] = useState<number>(DEFAULT_TTS_RATE);
  const [expandedIds, setExpandedIds] = useState<Record<number, boolean>>({});
  const [outcomes, setOutcomes] = useState<Record<number, MountainOutcome>>({});
  const [forgotOnly, setForgotOnly] = useState(false);
  const [finishing, setFinishing] = useState(false);

  const load = useCallback(async () => {
    if (!Number.isInteger(groupNum) || groupNum < 1) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [settings, rows] = await Promise.all([
        getSettings(db),
        getMountainGroupWords(db, groupNum),
      ]);
      setSyncSm2(settings.mountain_sync_sm2);
      setTtsLanguage(settings.tts_language);
      setTtsRate(settings.tts_rate);
      setWords(rows);
    } finally {
      setLoading(false);
    }
  }, [db, groupNum]);

  useEffect(() => {
    void load();
    return () => {
      stopSpeaking();
    };
  }, [load]);

  const toggleExpand = (id: number) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleMark = async (id: number, outcome: MountainOutcome) => {
    void Haptics.impactAsync(
      outcome === 'forgot'
        ? Haptics.ImpactFeedbackStyle.Medium
        : Haptics.ImpactFeedbackStyle.Light,
    );
    setOutcomes((prev) => ({ ...prev, [id]: outcome }));
    await recordMountainReview(db, id, outcome, new Date(), syncSm2);
  };

  const { knewCount, forgotCount } = useMemo(() => {
    let knew = 0;
    let forgot = 0;
    for (const w of words) {
      const o = outcomes[w.id];
      if (o === 'knew') knew += 1;
      else if (o === 'forgot') forgot += 1;
    }
    return { knewCount: knew, forgotCount: forgot };
  }, [words, outcomes]);

  const visibleWords = useMemo(() => {
    if (!forgotOnly) return words;
    return words.filter((w) => outcomes[w.id] === 'forgot');
  }, [words, outcomes, forgotOnly]);

  const handleFinish = async () => {
    if (finishing || !Number.isInteger(groupNum) || groupNum < 1) return;
    stopSpeaking();
    setFinishing(true);
    try {
      await finishMountainSession(
        db,
        getLocalDateString(),
        groupNum,
        words.length,
        knewCount,
        forgotCount,
      );
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      router.back();
    } finally {
      setFinishing(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: c.bg }]}>
      <Stack.Screen options={{ title: `Group ${groupNum || ''}` }} />

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="small" color={c.textMuted} />
        </View>
      ) : words.length === 0 ? (
        <EmptyState
          icon="albums-outline"
          title="Group is empty"
          description="No learned words are currently assigned to this group."
        />
      ) : (
        <>
          <View style={styles.statsBar}>
            <Text style={[theme.typography.caption, { color: c.textSecondary }]}>
              {words.length} words · Knew {knewCount} · Forgot {forgotCount}
            </Text>
            {syncSm2 ? (
              <Text style={[theme.typography.caption, { color: c.textMuted }]}>
                Sync on
              </Text>
            ) : null}
          </View>

          <FlatList
            data={visibleWords}
            keyExtractor={(item) => String(item.id)}
            contentContainerStyle={styles.listContent}
            ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
            ListEmptyComponent={
              <EmptyState
                icon="checkmark-circle-outline"
                title="No forgotten words"
                description="Turn off the filter to view all words in this group."
                actionLabel="Show All"
                onAction={() => setForgotOnly(false)}
              />
            }
            renderItem={({ item }) => {
              const expanded = Boolean(expandedIds[item.id]);
              const outcome = outcomes[item.id];
              return (
                <Card
                  style={[
                    styles.rowCard,
                    outcome === 'knew' && { borderColor: c.success },
                    outcome === 'forgot' && { borderColor: c.danger },
                  ]}
                >
                  <Pressable onPress={() => toggleExpand(item.id)} style={styles.rowHeader}>
                    <View style={{ flex: 1, paddingRight: 8 }}>
                      <Text style={[theme.typography.heading, { color: c.text }]}>
                        {item.word}
                      </Text>
                      {!expanded ? (
                        <Text
                          style={[
                            theme.typography.caption,
                            { color: c.textMuted, marginTop: 2 },
                          ]}
                        >
                          Tap to reveal meaning
                        </Text>
                      ) : null}
                    </View>
                    <View style={styles.rowHeaderRight}>
                      <SpeakButton
                        text={item.word}
                        language={ttsLanguage}
                        rate={ttsRate}
                        size={18}
                      />
                      <Ionicons
                        name={expanded ? 'chevron-up' : 'chevron-down'}
                        size={18}
                        color={c.textMuted}
                      />
                    </View>
                  </Pressable>

                  {expanded ? (
                    <View style={[styles.expandedBox, { borderTopColor: c.border }]}>
                      {item.meaning_en ? (
                        <Text style={[theme.typography.body, { color: c.text }]}>
                          {item.meaning_en}
                        </Text>
                      ) : null}
                      {item.meaning_bn ? (
                        <BanglaText size={16} color={c.textSecondary} style={{ marginTop: 6 }}>
                          {item.meaning_bn}
                        </BanglaText>
                      ) : null}
                      {item.synonyms.length > 0 ? (
                        <View style={styles.synWrap}>
                          {item.synonyms.map((s) => (
                            <Chip key={s} label={s} tone="muted" />
                          ))}
                        </View>
                      ) : null}
                    </View>
                  ) : null}

                  <View style={styles.actionRow}>
                    <Pressable
                      onPress={() => void handleMark(item.id, 'knew')}
                      style={[
                        styles.markBtn,
                        {
                          backgroundColor:
                            outcome === 'knew' ? c.success : c.successSoft,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.markText,
                          { color: outcome === 'knew' ? '#FFFFFF' : c.success },
                        ]}
                      >
                        Knew it
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => void handleMark(item.id, 'forgot')}
                      style={[
                        styles.markBtn,
                        {
                          backgroundColor:
                            outcome === 'forgot' ? c.danger : c.dangerSoft,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.markText,
                          { color: outcome === 'forgot' ? '#FFFFFF' : c.danger },
                        ]}
                      >
                        Forgot
                      </Text>
                    </Pressable>
                  </View>
                </Card>
              );
            }}
          />

          <View
            style={[
              styles.bottomBar,
              {
                backgroundColor: c.surface,
                borderTopColor: c.border,
                paddingBottom: Math.max(insets.bottom, 12) + 4,
              },
            ]}
          >
            <Button
              label={forgotOnly ? 'Show All' : `Re-drill Forgot (${forgotCount})`}
              variant="secondary"
              disabled={!forgotOnly && forgotCount === 0}
              onPress={() => setForgotOnly((prev) => !prev)}
              style={{ flex: 1 }}
            />
            <Button
              label="Finish Session"
              loading={finishing}
              onPress={() => void handleFinish()}
              style={{ flex: 1 }}
            />
          </View>
        </>
      )}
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
  statsBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 20,
  },
  rowCard: {
    padding: 14,
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  expandedBox: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  synWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  markBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 8,
    alignItems: 'center',
  },
  markText: {
    fontSize: 13,
    fontWeight: '600',
  },
  bottomBar: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
});
