import React from 'react';
import { View } from 'react-native';
import { EmptyState } from '../../src/components/EmptyState';
import { useTheme } from '../../src/theme/ThemeProvider';

export default function MountainScreen() {
  const { theme } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <EmptyState
        icon="trending-up-outline"
        title="No groups yet"
        description="Words you review will organize into groups here."
      />
    </View>
  );
}
