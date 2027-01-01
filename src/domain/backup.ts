import { CURRENT_SCHEMA_VERSION } from '../db/schema';
import type {
  BackupPayload,
  MountainSessionRow,
  ReviewLogRow,
  SettingRow,
  VocabRow,
} from '../types/vocab';

export function parseBackupJsonText(jsonText: string): BackupPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Backup file is not valid JSON.');
  }
  return validateBackupPayload(parsed);
}

export function validateBackupPayload(raw: unknown): BackupPayload {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Invalid backup structure: expected a JSON object.');
  }
  const obj = raw as Record<string, unknown>;

  if (obj.app !== 'LexiFlow') {
    throw new Error('Unrecognized backup file (expected LexiFlow backup).');
  }

  if (
    typeof obj.schema_version !== 'number' ||
    !Number.isInteger(obj.schema_version) ||
    obj.schema_version < 1 ||
    obj.schema_version > CURRENT_SCHEMA_VERSION
  ) {
    throw new Error(
      `Unsupported backup schema_version: ${String(obj.schema_version)} (max supported: ${CURRENT_SCHEMA_VERSION}).`,
    );
  }

  if (typeof obj.exported_at !== 'string' || !obj.exported_at.trim()) {
    throw new Error('Invalid backup metadata: missing exported_at.');
  }

  if (!obj.tables || typeof obj.tables !== 'object' || Array.isArray(obj.tables)) {
    throw new Error('Invalid backup structure: missing tables object.');
  }

  const tables = obj.tables as Record<string, unknown>;
  const requiredTables = ['vocab', 'review_logs', 'mountain_sessions', 'settings'] as const;
  for (const name of requiredTables) {
    if (!Array.isArray(tables[name])) {
      throw new Error(`Invalid backup structure: missing or non-array table "${name}".`);
    }
  }

  const vocab = tables.vocab as VocabRow[];
  const reviewLogs = tables.review_logs as ReviewLogRow[];
  const mountainSessions = tables.mountain_sessions as MountainSessionRow[];
  const settings = tables.settings as SettingRow[];

  const vocabIds = new Set<number>();
  for (const row of vocab) {
    if (
      !row ||
      typeof row !== 'object' ||
      typeof row.id !== 'number' ||
      !Number.isInteger(row.id) ||
      typeof row.word !== 'string' ||
      typeof row.word_normalized !== 'string'
    ) {
      throw new Error('Invalid vocab row in backup payload.');
    }
    if (vocabIds.has(row.id)) {
      throw new Error(`Duplicate vocab id ${row.id} in backup payload.`);
    }
    vocabIds.add(row.id);
  }

  for (const log of reviewLogs) {
    if (
      !log ||
      typeof log !== 'object' ||
      typeof log.vocab_id !== 'number' ||
      !vocabIds.has(log.vocab_id)
    ) {
      throw new Error(
        `Integrity check failed: review_logs references missing vocab_id ${String(log?.vocab_id)}.`,
      );
    }
    if (log.mode !== 'sm2' && log.mode !== 'mountain' && log.mode !== 'quiz') {
      throw new Error(`Invalid review_logs mode: ${String(log.mode)}.`);
    }
  }

  for (const session of mountainSessions) {
    if (
      !session ||
      typeof session !== 'object' ||
      typeof session.session_date !== 'string' ||
      typeof session.mountain_group !== 'number'
    ) {
      throw new Error('Invalid mountain_sessions row in backup payload.');
    }
  }

  for (const setting of settings) {
    if (
      !setting ||
      typeof setting !== 'object' ||
      typeof setting.key !== 'string' ||
      typeof setting.value !== 'string'
    ) {
      throw new Error('Invalid settings row in backup payload.');
    }
  }

  return {
    app: 'LexiFlow',
    schema_version: obj.schema_version,
    exported_at: obj.exported_at,
    tables: {
      vocab,
      review_logs: reviewLogs,
      mountain_sessions: mountainSessions,
      settings,
    },
  };
}

export function formatBackupFilename(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
    '-',
    pad(date.getHours()),
    pad(date.getMinutes()),
    pad(date.getSeconds()),
  ].join('');
  return `lexiflow-backup-${stamp}.json`;
}
