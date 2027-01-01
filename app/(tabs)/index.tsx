import React from 'react';
import { View } from 'react-native';
import { EmptyState } from '../../src/components/EmptyState';
import { useTheme } from '../../src/theme/ThemeProvider';

export default function StudyScreen() {
  const { theme } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <EmptyState
        icon="layers-outline"
        title="Ready to read"
        description="Your daily cards will appear here."
      />
    </View>
  );
}
