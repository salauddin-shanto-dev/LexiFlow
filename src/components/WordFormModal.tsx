import React, { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDb } from '../db/context';
import {
  createWord,
  findWordByNormalized,
  mergeIntoExistingWord,
  updateWord,
} from '../db/repositories/vocabRepo';
import { useTheme } from '../theme/ThemeProvider';
import type { VocabEntry, VocabInput } from '../types/vocab';
import { Button } from './Button';
import { Chip } from './Chip';
import { TagInput } from './TagInput';

const CATEGORY_PRESETS = ['Editorial', 'Synonym/Antonym', 'One-Word'] as const;

export interface WordFormModalProps {
  visible: boolean;
  initialEntry?: VocabEntry | null;
  onClose: () => void;
  onSaved: (entry: VocabEntry) => void;
  onJumpToExisting?: (existingId: number) => void;
}

export function WordFormModal({
  visible,
  initialEntry,
  onClose,
  onSaved,
  onJumpToExisting,
}: WordFormModalProps) {
  const db = useDb();
  const { theme } = useTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();

  const isEdit = Boolean(initialEntry);

  const [word, setWord] = useState('');
  const [meaningEn, setMeaningEn] = useState('');
  const [meaningBn, setMeaningBn] = useState('');
  const [synonyms, setSynonyms] = useState<string[]>([]);
  const [antonyms, setAntonyms] = useState<string[]>([]);
  const [examplesText, setExamplesText] = useState('');
  const [category, setCategory] = useState('Editorial');
  const [source, setSource] = useState('Daily Star');
  const [year, setYear] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    if (initialEntry) {
      setWord(initialEntry.word);
      setMeaningEn(initialEntry.meaning_en);
      setMeaningBn(initialEntry.meaning_bn);
      setSynonyms(initialEntry.synonyms);
      setAntonyms(initialEntry.antonyms);
      setExamplesText(initialEntry.examples.join('\n'));
      setCategory(initialEntry.category);
      setSource(initialEntry.source ?? '');
      setYear(initialEntry.year ?? '');
    } else {
      setWord('');
      setMeaningEn('');
      setMeaningBn('');
      setSynonyms([]);
      setAntonyms([]);
      setExamplesText('');
      setCategory('Editorial');
      setSource('Daily Star');
      setYear('');
    }
  }, [visible, initialEntry]);

  const buildPayload = (): VocabInput => ({
    word: word.trim(),
    meaning_en: meaningEn.trim(),
    meaning_bn: meaningBn.trim(),
    synonyms,
    antonyms,
    examples: examplesText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean),
    category: category.trim() || 'Editorial',
    source: source.trim() || null,
    year: year.trim() || null,
  });

  const handleSave = async () => {
    if (saving) return;
    const trimmedWord = word.trim();
    if (!trimmedWord) {
      Alert.alert('Missing word', 'Please enter a word before saving.');
      return;
    }

    const payload = buildPayload();
    setSaving(true);
    try {
      if (isEdit && initialEntry) {
        const updated = await updateWord(db, initialEntry.id, payload);
        onSaved(updated);
        onClose();
        return;
      }

      const duplicate = await findWordByNormalized(db, trimmedWord);
      if (duplicate) {
        setSaving(false);
        Alert.alert(
          'Entry already exists',
          `"${duplicate.word}" is already in your library. Would you like to open it or merge your new notes into it?`,
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Jump to Existing',
              onPress: () => {
                onClose();
                onJumpToExisting?.(duplicate.id);
              },
            },
            {
              text: 'Merge Notes',
              onPress: () => {
                void (async () => {
                  setSaving(true);
                  try {
                    const merged = await mergeIntoExistingWord(db, duplicate.id, payload);
                    onSaved(merged);
                    onClose();
                  } finally {
                    setSaving(false);
                  }
                })();
              },
            },
          ],
        );
        return;
      }

      const created = await createWord(db, payload);
      onSaved(created);
      onClose();
    } catch (err) {
      Alert.alert('Unable to save', err instanceof Error ? err.message : 'Unexpected error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={[styles.container, { backgroundColor: c.bg }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View
          style={[
            styles.header,
            {
              borderBottomColor: c.border,
              paddingTop: Math.max(insets.top, 14),
            },
          ]}
        >
          <Pressable onPress={onClose} hitSlop={10}>
            <Ionicons name="close" size={24} color={c.text} />
          </Pressable>
          <Text style={[theme.typography.heading, { color: c.text }]}>
            {isEdit ? 'Edit Entry' : 'Quick Add'}
          </Text>
          <View style={{ width: 24 }} />
        </View>

        <ScrollView
          contentContainerStyle={[
            styles.form,
            { paddingBottom: Math.max(insets.bottom, 20) + 24 },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <FieldLabel label="WORD *" />
          <TextInput
            value={word}
            onChangeText={setWord}
            placeholder="e.g. Capricious"
            placeholderTextColor={c.textMuted}
            autoCapitalize="sentences"
            style={[styles.input, { backgroundColor: c.surface, borderColor: c.border, color: c.text }]}
          />

          <FieldLabel label="MEANING (ENGLISH)" />
          <TextInput
            value={meaningEn}
            onChangeText={setMeaningEn}
            placeholder="Concise English meaning"
            placeholderTextColor={c.textMuted}
            multiline
            style={[
              styles.input,
              styles.multiline,
              { backgroundColor: c.surface, borderColor: c.border, color: c.text },
            ]}
          />

          <FieldLabel label="MEANING (BANGLA)" />
          <TextInput
            value={meaningBn}
            onChangeText={setMeaningBn}
            placeholder="বাংলা অর্থ"
            placeholderTextColor={c.textMuted}
            multiline
            style={[
              styles.input,
              styles.multiline,
              {
                backgroundColor: c.surface,
                borderColor: c.border,
                color: c.text,
                lineHeight: 26,
                includeFontPadding: true,
              },
            ]}
          />

          <FieldLabel label="CATEGORY" />
          <View style={styles.categoryRow}>
            {CATEGORY_PRESETS.map((preset) => (
              <Chip
                key={preset}
                label={preset}
                selected={category === preset}
                onPress={() => setCategory(preset)}
              />
            ))}
          </View>

          <TagInput
            label="SYNONYMS (COMMA TO ADD)"
            placeholder="fickle, whimsical"
            values={synonyms}
            onChange={setSynonyms}
          />

          <TagInput
            label="ANTONYMS (COMMA TO ADD)"
            placeholder="steadfast, stable"
            values={antonyms}
            onChange={setAntonyms}
          />

          <FieldLabel label="EXAMPLES (ONE PER LINE)" />
          <TextInput
            value={examplesText}
            onChangeText={setExamplesText}
            placeholder="Add example sentences, one per line"
            placeholderTextColor={c.textMuted}
            multiline
            style={[
              styles.input,
              styles.multilineTall,
              { backgroundColor: c.surface, borderColor: c.border, color: c.text },
            ]}
          />

          <FieldLabel label="SOURCE (COMMA-SEPARATED)" />
          <TextInput
            value={source}
            onChangeText={setSource}
            placeholder="Daily Star"
            placeholderTextColor={c.textMuted}
            style={[styles.input, { backgroundColor: c.surface, borderColor: c.border, color: c.text }]}
          />

          <FieldLabel label="TAG / EDITION (OPTIONAL)" />
          <TextInput
            value={year}
            onChangeText={setYear}
            placeholder="Tag / Edition (optional)"
            placeholderTextColor={c.textMuted}
            style={[styles.input, { backgroundColor: c.surface, borderColor: c.border, color: c.text }]}
          />

          <View style={styles.footerBtns}>
            <Button label="Cancel" variant="secondary" onPress={onClose} style={{ flex: 1 }} />
            <Button
              label={isEdit ? 'Save Changes' : 'Add Entry'}
              loading={saving}
              onPress={() => void handleSave()}
              style={{ flex: 1 }}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function FieldLabel({ label }: { label: string }) {
  const { theme } = useTheme();
  return (
    <Text
      style={[
        theme.typography.label,
        { color: theme.colors.textSecondary, marginBottom: 6 },
      ]}
    >
      {label}
    </Text>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  form: {
    padding: 16,
    paddingBottom: 36,
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    marginBottom: 14,
  },
  multiline: {
    minHeight: 68,
    textAlignVertical: 'top',
  },
  multilineTall: {
    minHeight: 92,
    textAlignVertical: 'top',
  },
  categoryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  footerBtns: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
});
