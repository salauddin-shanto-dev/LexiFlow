import React from 'react';
import { View } from 'react-native';
import { EmptyState } from '../../src/components/EmptyState';
import { useTheme } from '../../src/theme/ThemeProvider';

export default function QuizScreen() {
  const { theme } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <EmptyState
        icon="checkmark-circle-outline"
        title="Quick check"
        description="Configure a quick multiple-choice session from your notes."
      />
    </View>
  );
}
