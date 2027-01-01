import React from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import type { ImportDryRunResult } from '../types/vocab';
import { Button } from './Button';
import { Card } from './Card';

export interface ImportPreviewModalProps {
  visible: boolean;
  fileName: string;
  dryRun: ImportDryRunResult | null;
  committing: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ImportPreviewModal({
  visible,
  fileName,
  dryRun,
  committing,
  onCancel,
  onConfirm,
}: ImportPreviewModalProps) {
  const { theme } = useTheme();
  const c = theme.colors;

  if (!dryRun) return null;

  const hasChanges = dryRun.newCount > 0 || dryRun.mergedCount > 0;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={[styles.backdrop, { backgroundColor: c.overlay }]}>
        <Card style={styles.sheet}>
          <Text style={[theme.typography.heading, { color: c.text }]}>Import Preview</Text>
          <Text
            style={[theme.typography.caption, { color: c.textSecondary, marginTop: 4 }]}
            numberOfLines={1}
          >
            {fileName} · {dryRun.totalInputRows} rows scanned
          </Text>

          <View style={styles.grid}>
            <StatTile label="New" value={dryRun.newCount} color={c.success} bg={c.successSoft} />
            <StatTile label="Merged" value={dryRun.mergedCount} color={c.info} bg={c.infoSoft} />
            <StatTile
              label="Skipped"
              value={dryRun.skippedCount}
              color={c.textSecondary}
              bg={c.surfaceMuted}
            />
            <StatTile
              label="Invalid"
              value={dryRun.invalidCount}
              color={dryRun.invalidCount > 0 ? c.danger : c.textMuted}
              bg={dryRun.invalidCount > 0 ? c.dangerSoft : c.surfaceMuted}
            />
          </View>

          <Text style={[theme.typography.caption, { color: c.textSecondary, marginTop: 12 }]}>
            Existing review history, intervals, and Mountain groups are never overwritten.
          </Text>

          {dryRun.invalidRows.length > 0 ? (
            <View style={[styles.invalidBox, { backgroundColor: c.dangerSoft }]}>
              <Text style={[theme.typography.caption, { color: c.danger, fontWeight: '600' }]}>
                Skipped invalid rows:
              </Text>
              {dryRun.invalidRows.slice(0, 3).map((inv) => (
                <Text key={inv.index} style={[theme.typography.caption, { color: c.danger }]}>
                  • Row {inv.index + 1}: {inv.reason}
                </Text>
              ))}
            </View>
          ) : null}

          <View style={styles.actions}>
            <Button
              label="Cancel"
              variant="secondary"
              disabled={committing}
              onPress={onCancel}
              style={{ flex: 1 }}
            />
            <Button
              label={hasChanges ? 'Confirm Import' : 'Nothing to Import'}
              disabled={!hasChanges}
              loading={committing}
              onPress={onConfirm}
              style={{ flex: 1 }}
            />
          </View>
        </Card>
      </View>
    </Modal>
  );
}

function StatTile({
  label,
  value,
  color,
  bg,
}: {
  label: string;
  value: number;
  color: string;
  bg: string;
}) {
  return (
    <View style={[styles.tile, { backgroundColor: bg }]}>
      <Text style={[styles.tileValue, { color }]}>{value}</Text>
      <Text style={[styles.tileLabel, { color }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
  },
  sheet: {
    padding: 20,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 16,
  },
  tile: {
    width: '48%',
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  tileValue: {
    fontSize: 22,
    fontWeight: '700',
  },
  tileLabel: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  invalidBox: {
    marginTop: 12,
    padding: 10,
    borderRadius: 8,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
});
