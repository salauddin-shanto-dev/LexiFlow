import React, { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { unionStringArray } from '../domain/normalize';
import { useTheme } from '../theme/ThemeProvider';
import { Chip } from './Chip';

export interface TagInputProps {
  label: string;
  placeholder?: string;
  values: string[];
  onChange: (next: string[]) => void;
}

export function TagInput({ label, placeholder, values, onChange }: TagInputProps) {
  const { theme } = useTheme();
  const c = theme.colors;
  const [draft, setDraft] = useState('');

  const commitDraft = (raw: string) => {
    const parts = raw
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length > 0) {
      onChange(unionStringArray(values, parts));
    }
    setDraft('');
  };

  const handleChangeText = (text: string) => {
    if (text.includes(',')) {
      const segments = text.split(',');
      const last = segments.pop() ?? '';
      const completed = segments.map((s) => s.trim()).filter(Boolean);
      if (completed.length > 0) {
        onChange(unionStringArray(values, completed));
      }
      setDraft(last);
    } else {
      setDraft(text);
    }
  };

  const handleRemove = (index: number) => {
    onChange(values.filter((_, i) => i !== index));
  };

  return (
    <View style={styles.wrap}>
      <Text style={[theme.typography.label, { color: c.textSecondary, marginBottom: 6 }]}>
        {label}
      </Text>
      {values.length > 0 ? (
        <View style={styles.chipsRow}>
          {values.map((item, idx) => (
            <Chip
              key={`${item}-${idx}`}
              label={item}
              onRemove={() => handleRemove(idx)}
            />
          ))}
        </View>
      ) : null}
      <TextInput
        value={draft}
        onChangeText={handleChangeText}
        onSubmitEditing={() => commitDraft(draft)}
        onBlur={() => {
          if (draft.trim()) commitDraft(draft);
        }}
        placeholder={placeholder ?? 'Type comma-separated items'}
        placeholderTextColor={c.textMuted}
        returnKeyType="done"
        style={[
          styles.input,
          {
            backgroundColor: c.surface,
            borderColor: c.border,
            color: c.text,
            borderRadius: theme.radius.md,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: 14,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
});
