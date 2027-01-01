import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Card } from '../../src/components/Card';
import { Chip } from '../../src/components/Chip';
import { EmptyState } from '../../src/components/EmptyState';
import { useDb } from '../../src/db/context';
import {
  getMountainOverview,
  type MountainGroupSummary,
  type MountainOverview,
} from '../../src/db/repositories/mountainRepo';
import { getLocalDateString, selectSmartRotationGroups } from '../../src/domain/mountain';
import { useTheme } from '../../src/theme/ThemeProvider';

type ViewMode = 'all' | 'smart';

export default function MountainScreen() {
  const db = useDb();
  const router = useRouter();
  const { theme } = useTheme();
  const c = theme.colors;

  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<ViewMode>('all');
  const [overview, setOverview] = useState<MountainOverview>({
    groups: [],
    totalGroups: 0,
    revisedTodayCount: 0,
    totalLearnedWords: 0,
  });

  const localDateStr = getLocalDateString();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getMountainOverview(db, getLocalDateString());
      setOverview(data);
    } finally {
      setLoading(false);
    }
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const visibleGroups = useMemo<MountainGroupSummary[]>(() => {
    if (viewMode === 'all') return overview.groups;
    const selectedNums = new Set(
      selectSmartRotationGroups(
        overview.groups.map((g) => g.group),
        localDateStr,
      ),
    );
    return overview.groups.filter((g) => selectedNums.has(g.group));
  }, [overview.groups, viewMode, localDateStr]);

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: c.bg }]}>
        <ActivityIndicator size="small" color={c.textMuted} />
      </View>
    );
  }

  if (overview.totalGroups === 0) {
    return (
      <View style={[styles.container, { backgroundColor: c.bg }]}>
        <EmptyState
          icon="trending-up-outline"
          title="No groups yet"
          description="Entries reviewed in Study automatically organize into cumulative groups here."
          actionLabel="Go to Study"
          onAction={() => router.push('/(tabs)')}
        />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: c.bg }]}>
      <Card muted style={styles.summaryCard}>
        <View style={styles.summaryRow}>
          <View>
            <Text style={[theme.typography.label, { color: c.textMuted }]}>
              TODAY&apos;S PROGRESS
            </Text>
            <Text style={[theme.typography.heading, { color: c.text, marginTop: 2 }]}>
              {overview.revisedTodayCount} / {overview.totalGroups} groups revised today
            </Text>
          </View>
          <Chip label={`${overview.totalLearnedWords} words`} tone="muted" />
        </View>
      </Card>

      <View style={[styles.segmentBar, { backgroundColor: c.surfaceMuted, borderColor: c.border }]}>
        <Pressable
          onPress={() => setViewMode('all')}
          style={[
            styles.segmentBtn,
            viewMode === 'all' && { backgroundColor: c.surface, borderColor: c.border },
          ]}
        >
          <Text
            style={[
              styles.segmentLabel,
              { color: viewMode === 'all' ? c.text : c.textSecondary },
            ]}
          >
            All Groups ({overview.totalGroups})
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setViewMode('smart')}
          style={[
            styles.segmentBtn,
            viewMode === 'smart' && { backgroundColor: c.surface, borderColor: c.border },
          ]}
        >
          <Text
            style={[
              styles.segmentLabel,
              { color: viewMode === 'smart' ? c.text : c.textSecondary },
            ]}
          >
            Smart Rotation ({Math.min(9, overview.totalGroups)})
          </Text>
        </Pressable>
      </View>

      {viewMode === 'smart' ? (
        <Text style={[theme.typography.caption, { color: c.textMuted, marginBottom: 10 }]}>
          Showing 4 most recent groups + 5 rotated older groups for {localDateStr}.
        </Text>
      ) : null}

      <FlatList
        data={visibleGroups}
        keyExtractor={(item) => String(item.group)}
        contentContainerStyle={styles.listContent}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => router.push(`/mountain/${item.group}`)}
            style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
          >
            <Card style={styles.groupCard}>
              <View style={styles.groupLeft}>
                <View style={styles.groupTitleRow}>
                  <Text style={[theme.typography.heading, { color: c.text }]}>
                    Group {item.group}
                  </Text>
                  {item.revisedToday ? (
                    <Ionicons
                      name="checkmark-circle"
                      size={18}
                      color={c.success}
                      style={{ marginLeft: 6 }}
                    />
                  ) : null}
                </View>
                <Text style={[theme.typography.caption, { color: c.textSecondary, marginTop: 2 }]}>
                  {item.wordCount} {item.wordCount === 1 ? 'word' : 'words'}
                  {item.revisedToday && item.todayKnew !== null && item.todayForgot !== null
                    ? ` · Today: ${item.todayKnew} knew, ${item.todayForgot} forgot`
                    : ' · Pending today'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={c.textMuted} />
            </Card>
          </Pressable>
        )}
      />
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
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  summaryCard: {
    marginBottom: 12,
  },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  segmentBar: {
    flexDirection: 'row',
    borderRadius: 10,
    borderWidth: 1,
    padding: 3,
    marginBottom: 10,
  },
  segmentBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  segmentLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  listContent: {
    paddingBottom: 24,
  },
  groupCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  groupLeft: {
    flex: 1,
    paddingRight: 8,
  },
  groupTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
