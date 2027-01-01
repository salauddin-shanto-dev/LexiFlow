import React from 'react';
import { View } from 'react-native';
import { EmptyState } from '../../src/components/EmptyState';
import { useTheme } from '../../src/theme/ThemeProvider';

export default function SettingsScreen() {
  const { theme } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <EmptyState
        icon="options-outline"
        title="Preferences"
        description="Manage reading preferences, imports, and local backups."
      />
    </View>
  );
}
