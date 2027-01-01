export type VocabStatus = 'new' | 'learning' | 'mastered';

export type Sm2Rating = 'again' | 'hard' | 'good' | 'easy';

export type MountainOutcome = 'knew' | 'forgot';

export type ReviewMode = 'sm2' | 'mountain' | 'quiz';

export type ThemeMode = 'light' | 'dark' | 'system';

export type OneWordFrontMode = 'meaning' | 'word';

export type TtsLanguage = 'en-US' | 'en-GB';

export type QuizMode = 'meaning' | 'synonym' | 'antonym' | 'mixed';

export interface VocabInput {
  serial?: string;
  letter?: string;
  word: string;
  meaning_en: string;
  meaning_bn: string;
  synonyms?: string[];
  antonyms?: string[];
  examples?: string[];
  category?: string;
  source?: string | null;
  year?: string | null;
}

export interface VocabRow {
  id: number;
  serial: string;
  serial_num: number;
  letter: string;
  word: string;
  word_normalized: string;
  meaning_en: string;
  meaning_bn: string;
  synonyms_json: string;
  antonyms_json: string;
  examples_json: string;
  category: string;
  source: string | null;
  year: string | null;
  status: VocabStatus;
  ease_factor: number;
  interval_days: number;
  repetitions: number;
  due_at: string | null;
  last_reviewed_at: string | null;
  lapses: number;
  is_leech: number;
  first_learned_at: string | null;
  mountain_group: number | null;
  created_at: string;
  updated_at: string;
}

export interface VocabEntry {
  id: number;
  serial: string;
  serial_num: number;
  letter: string;
  word: string;
  word_normalized: string;
  meaning_en: string;
  meaning_bn: string;
  synonyms: string[];
  antonyms: string[];
  examples: string[];
  category: string;
  source: string | null;
  year: string | null;
  status: VocabStatus;
  ease_factor: number;
  interval_days: number;
  repetitions: number;
  due_at: string | null;
  last_reviewed_at: string | null;
  lapses: number;
  is_leech: boolean;
  first_learned_at: string | null;
  mountain_group: number | null;
  created_at: string;
  updated_at: string;
}

export interface ReviewLogRow {
  id: number;
  vocab_id: number;
  mode: ReviewMode;
  rating: string;
  reviewed_at: string;
}

export interface MountainSessionRow {
  id: number;
  session_date: string;
  mountain_group: number;
  total_words: number;
  knew_count: number;
  forgot_count: number;
  completed_at: string;
}

export interface SettingRow {
  key: string;
  value: string;
}

export interface SettingsMap {
  daily_new_limit: number;
  mountain_group_size: number;
  mountain_sync_sm2: boolean;
  theme: ThemeMode;
  one_word_front_mode: OneWordFrontMode;
  schema_version: number;
  core_seed_version: number;
  tts_language: TtsLanguage;
  tts_rate: number;
}

export type SettingKey = keyof SettingsMap;

export interface ImportPreparedNewRow {
  serial: string | null;
  serial_num: number | null;
  letter: string;
  word: string;
  word_normalized: string;
  meaning_en: string;
  meaning_bn: string;
  synonyms: string[];
  antonyms: string[];
  examples: string[];
  category: string;
  source: string | null;
  year: string | null;
}

export interface ImportMergePatch {
  existingId: number;
  word: string;
  word_normalized: string;
  meaning_en: string;
  meaning_bn: string;
  synonyms: string[];
  antonyms: string[];
  examples: string[];
  source: string | null;
  year: string | null;
}

export interface ImportInvalidRow {
  index: number;
  reason: string;
}

export interface ImportDryRunResult {
  totalInputRows: number;
  uniqueValidRows: number;
  newCount: number;
  mergedCount: number;
  skippedCount: number;
  invalidCount: number;
  newRows: ImportPreparedNewRow[];
  mergePatches: ImportMergePatch[];
  invalidRows: ImportInvalidRow[];
}

export interface BackupTables {
  vocab: VocabRow[];
  review_logs: ReviewLogRow[];
  mountain_sessions: MountainSessionRow[];
  settings: SettingRow[];
}

export interface BackupPayload {
  app: 'LexiFlow';
  schema_version: number;
  exported_at: string;
  tables: BackupTables;
}
