import type { DbAdapter } from '../adapter';
import { CURRENT_SCHEMA_VERSION } from '../schema';
import type {
  OneWordFrontMode,
  SettingKey,
  SettingRow,
  SettingsMap,
  ThemeMode,
  TtsLanguage,
} from '../../types/vocab';

const DEFAULT_SETTINGS: SettingsMap = {
  daily_new_limit: 10,
  mountain_group_size: 15,
  mountain_sync_sm2: true,
  theme: 'system',
  one_word_front_mode: 'meaning',
  schema_version: CURRENT_SCHEMA_VERSION,
  core_seed_version: 0,
  tts_language: 'en-US',
  tts_rate: 0.9,
};

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n >= 1 ? n : fallback;
}

function parseNonNegativeInt(raw: string | undefined, fallback: number): number {
  if (raw === undefined) return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

function parseBool(raw: string | undefined, fallback: boolean): boolean {
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  return fallback;
}

function parseTheme(raw: string | undefined): ThemeMode {
  if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
  return DEFAULT_SETTINGS.theme;
}

function parseFrontMode(raw: string | undefined): OneWordFrontMode {
  if (raw === 'meaning' || raw === 'word') return raw;
  return DEFAULT_SETTINGS.one_word_front_mode;
}

function parseTtsLanguage(raw: string | undefined): TtsLanguage {
  if (raw === 'en-US' || raw === 'en-GB') return raw;
  return DEFAULT_SETTINGS.tts_language;
}

function parseTtsRate(raw: string | undefined): number {
  if (raw === undefined) return DEFAULT_SETTINGS.tts_rate;
  const n = Number.parseFloat(raw);
  if (!Number.isFinite(n)) return DEFAULT_SETTINGS.tts_rate;
  return Math.round(Math.min(1.5, Math.max(0.5, n)) * 100) / 100;
}

export async function getSettings(db: DbAdapter): Promise<SettingsMap> {
  const rows = await db.getAllAsync<SettingRow>('SELECT key, value FROM settings');
  const map = new Map<string, string>();
  for (const r of rows) {
    map.set(r.key, r.value);
  }
  return {
    daily_new_limit: parsePositiveInt(map.get('daily_new_limit'), DEFAULT_SETTINGS.daily_new_limit),
    mountain_group_size: parsePositiveInt(
      map.get('mountain_group_size'),
      DEFAULT_SETTINGS.mountain_group_size,
    ),
    mountain_sync_sm2: parseBool(map.get('mountain_sync_sm2'), DEFAULT_SETTINGS.mountain_sync_sm2),
    theme: parseTheme(map.get('theme')),
    one_word_front_mode: parseFrontMode(map.get('one_word_front_mode')),
    schema_version: parsePositiveInt(map.get('schema_version'), DEFAULT_SETTINGS.schema_version),
    core_seed_version: parseNonNegativeInt(
      map.get('core_seed_version'),
      DEFAULT_SETTINGS.core_seed_version,
    ),
    tts_language: parseTtsLanguage(map.get('tts_language')),
    tts_rate: parseTtsRate(map.get('tts_rate')),
  };
}

export async function updateSetting<K extends SettingKey>(
  db: DbAdapter,
  key: K,
  value: SettingsMap[K],
): Promise<void> {
  let serialized: string;
  if (key === 'daily_new_limit' || key === 'mountain_group_size' || key === 'schema_version') {
    serialized = String(Math.max(1, Math.floor(Number(value))));
  } else if (key === 'core_seed_version') {
    serialized = String(Math.max(0, Math.floor(Number(value))));
  } else if (key === 'tts_rate') {
    const clamped = Math.round(Math.min(1.5, Math.max(0.5, Number(value))) * 100) / 100;
    serialized = String(Number.isFinite(clamped) ? clamped : DEFAULT_SETTINGS.tts_rate);
  } else if (key === 'mountain_sync_sm2') {
    serialized = value ? 'true' : 'false';
  } else {
    serialized = String(value);
  }

  await db.withWriteTransaction(async () => {
    await db.runAsync(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      [key, serialized],
    );
  });
}
