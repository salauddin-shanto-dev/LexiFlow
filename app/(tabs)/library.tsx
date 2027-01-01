import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Tabs, useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BanglaText } from '../../src/components/BanglaText';
import { Chip } from '../../src/components/Chip';
import { EmptyState } from '../../src/components/EmptyState';
import { WordFormModal } from '../../src/components/WordFormModal';
import { useDb } from '../../src/db/context';
import {
  getDistinctFilterTokens,
  queryLibrary,
  type DistinctFilterTokens,
} from '../../src/db/repositories/vocabRepo';
import { useTheme } from '../../src/theme/ThemeProvider';
import type { VocabEntry, VocabStatus } from '../../src/types/vocab';

const ROW_HEIGHT = 96;
const STATUS_OPTIONS: readonly VocabStatus[] = ['new', 'learning', 'mastered'];

export default function LibraryScreen() {
  const db = useDb();
  const router = useRouter();
  const { theme } = useTheme();
  const c = theme.colors;

  const [loading, setLoading] = useState(true);
  const [entries, setEntries] = useState<VocabEntry[]>([]);
  const [tokens, setTokens] = useState<DistinctFilterTokens>({
    letters: [],
    categories: [],
    sources: [],
    years: [],
  });

  const [searchDraft, setSearchDraft] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [letter, setLetter] = useState<string | null>(null);
  const [category, setCategory] = useState<string | null>(null);
  const [source, setSource] = useState<string | null>(null);
  const [status, setStatus] = useState<VocabStatus | null>(null);
  const [isLeech, setIsLeech] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);

  // Debounce search by ~200ms
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(searchDraft);
    }, 200);
    return () => clearTimeout(timer);
  }, [searchDraft]);

  const loadTokens = useCallback(async () => {
    const distinct = await getDistinctFilterTokens(db);
    setTokens(distinct);
  }, [db]);

  const loadEntries = useCallback(async () => {
    const rows = await queryLibrary(db, {
      search: searchQuery,
      letter,
      category,
      source,
      status,
      isLeech,
    });
    setEntries(rows);
    setLoading(false);
  }, [db, searchQuery, letter, category, source, status, isLeech]);

  useFocusEffect(
    useCallback(() => {
      void loadTokens();
      void loadEntries();
    }, [loadTokens, loadEntries]),
  );

  useEffect(() => {
    void loadEntries();
  }, [loadEntries]);

  const hasFilters = Boolean(
    searchDraft.trim() || letter || category || source || status || isLeech,
  );

  const clearFilters = () => {
    setSearchDraft('');
    setSearchQuery('');
    setLetter(null);
    setCategory(null);
    setSource(null);
    setStatus(null);
    setIsLeech(false);
  };

  const renderItem = useCallback(
    ({ item }: { item: VocabEntry }) => {
      const dotColor =
        item.status === 'mastered'
          ? c.success
          : item.status === 'learning'
            ? c.info
            : c.borderStrong;

      return (
        <Pressable
          onPress={() => router.push(`/word/${item.id}`)}
          style={({ pressed }) => [
            styles.row,
            {
              backgroundColor: pressed ? c.surfaceMuted : c.surface,
              borderBottomColor: c.border,
            },
          ]}
        >
          <View style={styles.rowTop}>
            <View style={styles.rowTitleWrap}>
              <View style={[styles.statusDot, { backgroundColor: dotColor }]} />
              <Text style={[theme.typography.bodyMedium, { color: c.text }]} numberOfLines={1}>
                {item.word}
              </Text>
              {item.is_leech ? (
                <Ionicons
                  name="alert-circle-outline"
                  size={15}
                  color={c.warning}
                  style={{ marginLeft: 5 }}
                />
              ) : null}
            </View>
            <Text style={[theme.typography.caption, { color: c.textMuted }]}>
              #{item.serial}
            </Text>
          </View>

          {item.meaning_en ? (
            <Text
              style={[theme.typography.caption, { color: c.textSecondary, marginTop: 3 }]}
              numberOfLines={1}
            >
              {item.meaning_en}
            </Text>
          ) : null}

          {item.meaning_bn ? (
            <BanglaText size={14} color={c.textMuted} numberOfLines={1} style={{ marginTop: 2 }}>
              {item.meaning_bn}
            </BanglaText>
          ) : null}
        </Pressable>
      );
    },
    [c, router, theme.typography],
  );

  const getItemLayout = useCallback(
    (_: ArrayLike<VocabEntry> | null | undefined, index: number) => ({
      length: ROW_HEIGHT,
      offset: ROW_HEIGHT * index,
      index,
    }),
    [],
  );

  return (
    <View style={[styles.container, { backgroundColor: c.bg }]}>
      <Tabs.Screen
        options={{
          headerRight: () => (
            <Pressable
              onPress={() => setShowAddModal(true)}
              hitSlop={10}
              style={styles.headerAddBtn}
            >
              <Ionicons name="add" size={24} color={c.text} />
            </Pressable>
          ),
        }}
      />

      <View style={styles.controls}>
        <View
          style={[
            styles.searchBox,
            { backgroundColor: c.surface, borderColor: c.border },
          ]}
        >
          <Ionicons name="search-outline" size={18} color={c.textMuted} />
          <TextInput
            value={searchDraft}
            onChangeText={setSearchDraft}
            placeholder="Search word, meaning, or synonym..."
            placeholderTextColor={c.textMuted}
            style={[styles.searchInput, { color: c.text }]}
          />
          {searchDraft ? (
            <Pressable onPress={() => setSearchDraft('')} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={c.textMuted} />
            </Pressable>
          ) : null}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsScroll}
        >
          {hasFilters ? (
            <Chip label="Clear Filters" tone="danger" onPress={clearFilters} />
          ) : null}

          <Chip
            label="Frequent miss"
            selected={isLeech}
            onPress={() => setIsLeech((v) => !v)}
          />

          {STATUS_OPTIONS.map((st) => (
            <Chip
              key={`st-${st}`}
              label={st.charAt(0).toUpperCase() + st.slice(1)}
              selected={status === st}
              onPress={() => setStatus(status === st ? null : st)}
            />
          ))}

          {tokens.categories.map((cat) => (
            <Chip
              key={`cat-${cat}`}
              label={cat}
              selected={category === cat}
              onPress={() => setCategory(category === cat ? null : cat)}
            />
          ))}

          {tokens.sources.map((src) => (
            <Chip
              key={`src-${src}`}
              label={src}
              selected={source === src}
              onPress={() => setSource(source === src ? null : src)}
            />
          ))}
        </ScrollView>

        {tokens.letters.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.lettersScroll}
          >
            <Chip
              label="All"
              selected={letter === null}
              onPress={() => setLetter(null)}
            />
            {tokens.letters.map((ltr) => (
              <Chip
                key={`ltr-${ltr}`}
                label={ltr}
                selected={letter === ltr}
                onPress={() => setLetter(letter === ltr ? null : ltr)}
              />
            ))}
          </ScrollView>
        ) : null}

        <Text style={[theme.typography.caption, { color: c.textMuted, marginTop: 6 }]}>
          {entries.length} {entries.length === 1 ? 'entry' : 'entries'}
        </Text>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="small" color={c.textMuted} />
        </View>
      ) : (
        <FlatList
          data={entries}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          getItemLayout={getItemLayout}
          initialNumToRender={16}
          maxToRenderPerBatch={16}
          windowSize={9}
          removeClippedSubviews
          ListEmptyComponent={
            <EmptyState
              icon="book-outline"
              title={hasFilters ? 'No matching entries' : 'Library is empty'}
              description={
                hasFilters
                  ? 'Try clearing your search or filter chips.'
                  : 'Tap + to add an entry or import a JSON collection in Settings.'
              }
              actionLabel={hasFilters ? 'Clear Filters' : 'Add Entry'}
              onAction={hasFilters ? clearFilters : () => setShowAddModal(true)}
            />
          }
        />
      )}

      <WordFormModal
        visible={showAddModal}
        onClose={() => setShowAddModal(false)}
        onSaved={() => {
          void loadTokens();
          void loadEntries();
        }}
        onJumpToExisting={(existingId) => {
          router.push(`/word/${existingId}`);
        }}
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
  },
  headerAddBtn: {
    marginRight: 16,
    padding: 4,
  },
  controls: {
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 8,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 42,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    paddingVertical: 0,
  },
  chipsScroll: {
    flexDirection: 'row',
    gap: 6,
    paddingTop: 10,
  },
  lettersScroll: {
    flexDirection: 'row',
    gap: 6,
    paddingTop: 8,
  },
  row: {
    height: ROW_HEIGHT,
    paddingHorizontal: 16,
    paddingVertical: 12,
    justifyContent: 'center',
    borderBottomWidth: 1,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  rowTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginRight: 8,
  },
});
