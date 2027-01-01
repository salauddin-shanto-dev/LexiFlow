import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Haptics from 'expo-haptics';
import * as Sharing from 'expo-sharing';
import { Ionicons } from '@expo/vector-icons';
import { Button } from '../../src/components/Button';
import { Card } from '../../src/components/Card';
import { Chip } from '../../src/components/Chip';
import { ImportPreviewModal } from '../../src/components/ImportPreviewModal';
import { useDb } from '../../src/db/context';
import {
  commitImportBatch,
  dryRunImport,
  exportAllTables,
  restoreAllTables,
} from '../../src/db/repositories/dataRepo';
import { getSettings, updateSetting } from '../../src/db/repositories/settingsRepo';
import { formatBackupFilename, parseBackupJsonText } from '../../src/domain/backup';
import { parseImportJsonText } from '../../src/domain/importer';
import { speakWord, stopSpeaking } from '../../src/domain/speech';
import { useTheme } from '../../src/theme/ThemeProvider';
import type {
  ImportDryRunResult,
  OneWordFrontMode,
  SettingsMap,
  ThemeMode,
  TtsLanguage,
} from '../../src/types/vocab';

const THEME_OPTIONS: ReadonlyArray<{ id: ThemeMode; label: string }> = [
  { id: 'system', label: 'System' },
  { id: 'light', label: 'Light' },
  { id: 'dark', label: 'Dark' },
];

const ACCENT_OPTIONS: ReadonlyArray<{ id: TtsLanguage; label: string }> = [
  { id: 'en-US', label: 'US (en-US)' },
  { id: 'en-GB', label: 'UK (en-GB)' },
];

const SPEED_OPTIONS: ReadonlyArray<{ value: number; label: string }> = [
  { value: 0.75, label: '0.75x' },
  { value: 0.9, label: '0.9x' },
  { value: 1.0, label: '1.0x' },
];

export default function SettingsScreen() {
  const db = useDb();
  const { theme, themeMode, setThemeMode, reloadTheme } = useTheme();
  const c = theme.colors;

  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<SettingsMap>({
    daily_new_limit: 10,
    mountain_group_size: 15,
    mountain_sync_sm2: true,
    theme: 'system',
    one_word_front_mode: 'meaning',
    schema_version: 1,
    core_seed_version: 1,
    tts_language: 'en-US',
    tts_rate: 0.9,
  });
  const [vocabCount, setVocabCount] = useState(0);

  const [pendingDryRun, setPendingDryRun] = useState<ImportDryRunResult | null>(null);
  const [pendingFileName, setPendingFileName] = useState('');
  const [busyImport, setBusyImport] = useState(false);
  const [busyExport, setBusyExport] = useState(false);
  const [busyRestore, setBusyRestore] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, countRow] = await Promise.all([
        getSettings(db),
        db.getFirstAsync<{ cnt: number }>('SELECT COUNT(*) AS cnt FROM vocab'),
      ]);
      setSettings(s);
      setVocabCount(countRow?.cnt ?? 0);
    } finally {
      setLoading(false);
    }
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      void load();
      return () => {
        stopSpeaking();
      };
    }, [load]),
  );

  const adjustDailyLimit = async (delta: number) => {
    const next = Math.max(1, Math.min(200, settings.daily_new_limit + delta));
    setSettings((prev) => ({ ...prev, daily_new_limit: next }));
    await updateSetting(db, 'daily_new_limit', next);
  };

  const adjustGroupSize = async (delta: number) => {
    const next = Math.max(1, Math.min(200, settings.mountain_group_size + delta));
    setSettings((prev) => ({ ...prev, mountain_group_size: next }));
    await updateSetting(db, 'mountain_group_size', next);
  };

  const toggleSyncSm2 = async (val: boolean) => {
    setSettings((prev) => ({ ...prev, mountain_sync_sm2: val }));
    await updateSetting(db, 'mountain_sync_sm2', val);
  };

  const setFrontMode = async (mode: OneWordFrontMode) => {
    setSettings((prev) => ({ ...prev, one_word_front_mode: mode }));
    await updateSetting(db, 'one_word_front_mode', mode);
  };

  const setTtsLanguage = async (lang: TtsLanguage) => {
    setSettings((prev) => ({ ...prev, tts_language: lang }));
    await updateSetting(db, 'tts_language', lang);
  };

  const setTtsRate = async (rate: number) => {
    setSettings((prev) => ({ ...prev, tts_rate: rate }));
    await updateSetting(db, 'tts_rate', rate);
  };

  const handlePickImportFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        copyToCacheDirectory: true,
        type: ['application/json', 'text/plain', '*/*'],
      });
      if (result.canceled || !result.assets?.[0]) return;

      const asset = result.assets[0];
      const text = await new File(asset.uri).text();
      const rawItems = parseImportJsonText(text);
      const dryRun = await dryRunImport(db, rawItems);

      setPendingFileName(asset.name ?? 'import.json');
      setPendingDryRun(dryRun);
    } catch (err) {
      Alert.alert(
        'Import failed',
        err instanceof Error ? err.message : 'Could not read or parse the selected JSON file.',
      );
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingDryRun || busyImport) return;
    setBusyImport(true);
    try {
      const summary = await commitImportBatch(db, pendingDryRun);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setPendingDryRun(null);
      await load();
      Alert.alert(
        'Import complete',
        `Added ${summary.inserted} new, merged ${summary.merged}, skipped ${summary.skipped}.`,
      );
    } catch (err) {
      Alert.alert('Import error', err instanceof Error ? err.message : 'Unexpected database error.');
    } finally {
      setBusyImport(false);
    }
  };

  const handleExportBackup = async () => {
    if (busyExport) return;
    setBusyExport(true);
    try {
      const payload = await exportAllTables(db);
      const filename = formatBackupFilename();
      const file = new File(Paths.cache, filename);
      file.write(JSON.stringify(payload, null, 2));

      const canShare = await Sharing.isAvailableAsync();
      if (!canShare) {
        Alert.alert('Backup saved', `Saved locally to cache: ${filename}`);
        return;
      }

      await Sharing.shareAsync(file.uri, {
        mimeType: 'application/json',
        dialogTitle: 'Export LexiFlow Backup',
      });
    } catch (err) {
      Alert.alert(
        'Export failed',
        err instanceof Error ? err.message : 'Unable to create backup file.',
      );
    } finally {
      setBusyExport(false);
    }
  };

  const handleRestoreBackup = async () => {
    if (busyRestore) return;
    try {
      const result = await DocumentPicker.getDocumentAsync({
        copyToCacheDirectory: true,
        type: ['application/json', 'text/plain', '*/*'],
      });
      if (result.canceled || !result.assets?.[0]) return;

      const asset = result.assets[0];
      const text = await new File(asset.uri).text();
      const payload = parseBackupJsonText(text);

      Alert.alert(
        'Restore full backup?',
        `This will replace all local data with ${payload.tables.vocab.length} entries, ${payload.tables.review_logs.length} review logs, and ${payload.tables.mountain_sessions.length} group sessions from ${payload.exported_at.slice(0, 10)}.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Overwrite & Restore',
            style: 'destructive',
            onPress: () => {
              void (async () => {
                setBusyRestore(true);
                try {
                  await restoreAllTables(db, payload);
                  await reloadTheme();
                  await load();
                  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                  Alert.alert('Restore complete', 'All local tables have been restored.');
                } catch (err) {
                  Alert.alert(
                    'Restore failed',
                    err instanceof Error ? err.message : 'Database restore error.',
                  );
                } finally {
                  setBusyRestore(false);
                }
              })();
            },
          },
        ],
      );
    } catch (err) {
      Alert.alert(
        'Invalid backup file',
        err instanceof Error ? err.message : 'Could not validate backup JSON.',
      );
    }
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: c.bg }]}>
        <ActivityIndicator size="small" color={c.textMuted} />
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={styles.scrollContent}
    >
      <Text style={[theme.typography.label, { color: c.textMuted, marginBottom: 8 }]}>
        APPEARANCE
      </Text>
      <Card style={styles.card}>
        <Text style={[theme.typography.bodyMedium, { color: c.text, marginBottom: 10 }]}>
          Theme
        </Text>
        <View style={styles.chipRow}>
          {THEME_OPTIONS.map((opt) => (
            <Chip
              key={opt.id}
              label={opt.label}
              selected={themeMode === opt.id}
              onPress={() => void setThemeMode(opt.id)}
            />
          ))}
        </View>
      </Card>

      <Text style={[theme.typography.label, { color: c.textMuted, marginBottom: 8 }]}>
        READING PREFERENCES
      </Text>
      <Card style={styles.card}>
        <StepperRow
          title="Daily new entries"
          subtitle="Maximum new cards introduced per day"
          value={settings.daily_new_limit}
          onDecrement={() => void adjustDailyLimit(-1)}
          onIncrement={() => void adjustDailyLimit(1)}
        />

        <View style={[styles.divider, { backgroundColor: c.border }]} />

        <StepperRow
          title="Mountain group size"
          subtitle="Entries per new group (existing groups stay unchanged)"
          value={settings.mountain_group_size}
          onDecrement={() => void adjustGroupSize(-1)}
          onIncrement={() => void adjustGroupSize(1)}
        />

        <View style={[styles.divider, { backgroundColor: c.border }]} />

        <View style={styles.switchRow}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text style={[theme.typography.bodyMedium, { color: c.text }]}>
              Sync Mountain Forgot to Study
            </Text>
            <Text style={[theme.typography.caption, { color: c.textSecondary }]}>
              Queue forgotten words immediately in Study without resetting intervals
            </Text>
          </View>
          <Switch value={settings.mountain_sync_sm2} onValueChange={(v) => void toggleSyncSm2(v)} />
        </View>

        <View style={[styles.divider, { backgroundColor: c.border }]} />

        <View>
          <Text style={[theme.typography.bodyMedium, { color: c.text, marginBottom: 8 }]}>
            One-Word card front
          </Text>
          <View style={styles.chipRow}>
            <Chip
              label="Meaning First"
              selected={settings.one_word_front_mode === 'meaning'}
              onPress={() => void setFrontMode('meaning')}
            />
            <Chip
              label="Word First"
              selected={settings.one_word_front_mode === 'word'}
              onPress={() => void setFrontMode('word')}
            />
          </View>
        </View>
      </Card>

      <Text style={[theme.typography.label, { color: c.textMuted, marginBottom: 8 }]}>
        PRONUNCIATION
      </Text>
      <Card style={styles.card}>
        <Text style={[theme.typography.bodyMedium, { color: c.text, marginBottom: 8 }]}>
          Accent
        </Text>
        <View style={styles.chipRow}>
          {ACCENT_OPTIONS.map((opt) => (
            <Chip
              key={opt.id}
              label={opt.label}
              selected={settings.tts_language === opt.id}
              onPress={() => void setTtsLanguage(opt.id)}
            />
          ))}
        </View>

        <View style={[styles.divider, { backgroundColor: c.border }]} />

        <Text style={[theme.typography.bodyMedium, { color: c.text, marginBottom: 8 }]}>
          Speech speed
        </Text>
        <View style={styles.chipRow}>
          {SPEED_OPTIONS.map((opt) => (
            <Chip
              key={opt.label}
              label={opt.label}
              selected={Math.abs(settings.tts_rate - opt.value) < 0.01}
              onPress={() => void setTtsRate(opt.value)}
            />
          ))}
        </View>

        <View style={[styles.divider, { backgroundColor: c.border }]} />

        <Button
          label="Preview Voice"
          variant="secondary"
          onPress={() =>
            speakWord('Capricious', {
              language: settings.tts_language,
              rate: settings.tts_rate,
            })
          }
        />
      </Card>

      <Text style={[theme.typography.label, { color: c.textMuted, marginBottom: 8 }]}>
        DATA & BACKUP ({vocabCount} ENTRIES)
      </Text>
      <Card style={styles.card}>
        <Text style={[theme.typography.bodyMedium, { color: c.text }]}>
          Smart JSON Importer
        </Text>
        <Text style={[theme.typography.caption, { color: c.textSecondary, marginTop: 2, marginBottom: 12 }]}>
          Preview New, Merged, and Skipped entries before saving. Never overwrites your progress.
        </Text>
        <Button label="Import JSON Collection" onPress={() => void handlePickImportFile()} />

        <View style={[styles.divider, { backgroundColor: c.border }]} />

        <Text style={[theme.typography.bodyMedium, { color: c.text }]}>
          Full Local Backup
        </Text>
        <Text style={[theme.typography.caption, { color: c.textSecondary, marginTop: 2, marginBottom: 12 }]}>
          Export or restore all vocabulary entries, review history, Mountain sessions, and settings.
        </Text>
        <View style={styles.backupRow}>
          <Button
            label="Export Backup"
            variant="secondary"
            loading={busyExport}
            onPress={() => void handleExportBackup()}
            style={{ flex: 1 }}
          />
          <Button
            label="Restore Backup"
            variant="danger"
            loading={busyRestore}
            onPress={() => void handleRestoreBackup()}
            style={{ flex: 1 }}
          />
        </View>
      </Card>

      <Text style={[theme.typography.caption, { color: c.textMuted, textAlign: 'center', marginTop: 6 }]}>
        LexiFlow · Offline Local Storage · Schema v{settings.schema_version}
      </Text>

      <ImportPreviewModal
        visible={pendingDryRun !== null}
        fileName={pendingFileName}
        dryRun={pendingDryRun}
        committing={busyImport}
        onCancel={() => setPendingDryRun(null)}
        onConfirm={() => void handleConfirmImport()}
      />
    </ScrollView>
  );
}

function StepperRow({
  title,
  subtitle,
  value,
  onDecrement,
  onIncrement,
}: {
  title: string;
  subtitle: string;
  value: number;
  onDecrement: () => void;
  onIncrement: () => void;
}) {
  const { theme } = useTheme();
  const c = theme.colors;

  return (
    <View style={styles.stepperRow}>
      <View style={{ flex: 1, paddingRight: 12 }}>
        <Text style={[theme.typography.bodyMedium, { color: c.text }]}>{title}</Text>
        <Text style={[theme.typography.caption, { color: c.textSecondary }]}>{subtitle}</Text>
      </View>
      <View style={styles.stepperControls}>
        <Pressable
          onPress={onDecrement}
          style={[styles.stepBtn, { backgroundColor: c.surfaceMuted, borderColor: c.border }]}
        >
          <Ionicons name="remove" size={16} color={c.text} />
        </Pressable>
        <Text style={[styles.stepValue, { color: c.text }]}>{value}</Text>
        <Pressable
          onPress={onIncrement}
          style={[styles.stepBtn, { backgroundColor: c.surfaceMuted, borderColor: c.border }]}
        >
          <Ionicons name="add" size={16} color={c.text} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  card: {
    marginBottom: 18,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  divider: {
    height: 1,
    marginVertical: 14,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stepperControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepValue: {
    fontSize: 16,
    fontWeight: '700',
    minWidth: 28,
    textAlign: 'center',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backupRow: {
    flexDirection: 'row',
    gap: 10,
  },
});
