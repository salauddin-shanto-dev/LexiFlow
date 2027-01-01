import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { parseTokens } from '../domain/normalize';
import { useTheme } from '../theme/ThemeProvider';
import type { OneWordFrontMode, TtsLanguage, VocabEntry } from '../types/vocab';
import { BanglaText } from './BanglaText';
import { Card } from './Card';
import { Chip } from './Chip';
import { SpeakButton } from './SpeakButton';

export interface FlashcardProps {
  entry: VocabEntry;
  revealed: boolean;
  oneWordFrontMode: OneWordFrontMode;
  ttsLanguage?: TtsLanguage;
  ttsRate?: number;
  onReveal: () => void;
}

export function Flashcard({
  entry,
  revealed,
  oneWordFrontMode,
  ttsLanguage,
  ttsRate,
  onReveal,
}: FlashcardProps) {
  const { theme } = useTheme();
  const c = theme.colors;

  const showMeaningOnFront =
    entry.category === 'One-Word' && oneWordFrontMode === 'meaning';

  const sourceTokens = parseTokens(entry.source);
  const yearTokens = parseTokens(entry.year);

  return (
    <Card style={styles.card} padded={false}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.metaTop}>
          <View style={styles.metaLeft}>
            <Chip label={entry.category} tone="muted" />
            {entry.is_leech ? <Chip label="Frequent miss" tone="warning" /> : null}
          </View>
          <Text style={[theme.typography.caption, { color: c.textMuted }]}>
            #{entry.serial}
          </Text>
        </View>

        <Pressable
          onPress={revealed ? undefined : onReveal}
          style={styles.frontBlock}
        >
          {showMeaningOnFront ? (
            <>
              <Text style={[theme.typography.label, { color: c.textMuted, marginBottom: 8 }]}>
                DEFINITION
              </Text>
              <Text style={[theme.typography.heading, { color: c.text, lineHeight: 28 }]}>
                {entry.meaning_en || '—'}
              </Text>
            </>
          ) : (
            <View style={styles.wordRow}>
              <Text style={[theme.typography.wordDisplay, { color: c.text, flex: 1 }]}>
                {entry.word}
              </Text>
              <SpeakButton text={entry.word} language={ttsLanguage} rate={ttsRate} />
            </View>
          )}

          {!revealed ? (
            <Text style={[theme.typography.caption, { color: c.textMuted, marginTop: 28 }]}>
              Tap card to reveal notes
            </Text>
          ) : null}
        </Pressable>

        {revealed ? (
          <View style={[styles.backBlock, { borderTopColor: c.border }]}>
            {showMeaningOnFront ? (
              <View style={styles.section}>
                <Text style={[theme.typography.label, { color: c.textMuted, marginBottom: 4 }]}>
                  WORD
                </Text>
                <View style={styles.wordRow}>
                  <Text style={[theme.typography.wordDisplay, { color: c.text, flex: 1 }]}>
                    {entry.word}
                  </Text>
                  <SpeakButton text={entry.word} language={ttsLanguage} rate={ttsRate} />
                </View>
              </View>
            ) : entry.meaning_en ? (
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
                <View style={styles.chipWrap}>
                  {entry.synonyms.map((s) => (
                    <Chip key={`syn-${s}`} label={s} tone="success" />
                  ))}
                </View>
              </View>
            ) : null}

            {entry.antonyms.length > 0 ? (
              <View style={styles.section}>
                <Text style={[theme.typography.label, { color: c.textMuted, marginBottom: 6 }]}>
                  ANTONYMS
                </Text>
                <View style={styles.chipWrap}>
                  {entry.antonyms.map((a) => (
                    <Chip key={`ant-${a}`} label={a} tone="danger" />
                  ))}
                </View>
              </View>
            ) : null}

            {entry.examples.length > 0 ? (
              <View style={styles.section}>
                <Text style={[theme.typography.label, { color: c.textMuted, marginBottom: 6 }]}>
                  EXAMPLES
                </Text>
                {entry.examples.map((ex, idx) => (
                  <View key={`ex-${idx}`} style={styles.exampleRow}>
                    <Text style={[theme.typography.body, { color: c.textMuted, marginRight: 6 }]}>
                      •
                    </Text>
                    <Text style={[theme.typography.body, { color: c.textSecondary, flex: 1 }]}>
                      {ex}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}

            {sourceTokens.length > 0 || yearTokens.length > 0 ? (
              <View style={[styles.section, styles.metaPillsRow]}>
                {sourceTokens.map((token) => (
                  <Chip key={`src-${token}`} label={token} tone="muted" />
                ))}
                {yearTokens.map((token) => (
                  <Chip key={`yr-${token}`} label={token} tone="muted" />
                ))}
              </View>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    overflow: 'hidden',
  },
  scrollContent: {
    padding: 20,
    flexGrow: 1,
  },
  metaTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },
  metaLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  frontBlock: {
    paddingVertical: 16,
  },
  wordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  backBlock: {
    marginTop: 12,
    paddingTop: 18,
    borderTopWidth: 1,
  },
  section: {
    marginBottom: 16,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  exampleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 6,
  },
  metaPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
    marginBottom: 0,
  },
});
