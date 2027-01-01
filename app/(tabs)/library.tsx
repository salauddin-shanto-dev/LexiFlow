import React from 'react';
import { View } from 'react-native';
import { EmptyState } from '../../src/components/EmptyState';
import { useTheme } from '../../src/theme/ThemeProvider';

export default function LibraryScreen() {
  const { theme } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <EmptyState
        icon="book-outline"
        title="Your collection"
        description="Import a JSON collection or add entries to start reading."
      />
    </View>
  );
}
