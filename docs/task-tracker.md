# LexiFlow V1 — Implementation Task Tracker

> **Source of Truth:** [requirements.md](file:///home/salauddin-shanto/projects/LexiFlow/docs/requirements.md) · [architecture-notes.md](file:///home/salauddin-shanto/projects/LexiFlow/docs/architecture-notes.md)

## Autonomous Execution Protocol (For Future Agent Sessions)
When instructed to *"start develop following the task-tracker"* (or resume development):
1. Read this file and locate the **first `[ ] TODO` (or `[~] IN PROGRESS`) task** in sequential order (`T01` → `T30`).
2. Mark that task `[~] IN PROGRESS` in this file before editing code.
3. Implement **only** the scoped files and acceptance criteria for that task, adhering strictly to [architecture-notes.md](file:///home/salauddin-shanto/projects/LexiFlow/docs/architecture-notes.md) (Node 22, Expo SDK 58, modern `expo-file-system` `File`/`Paths` API, `withTransactionAsync` for FK safety, `instr()` token matching, Bangla `lineHeight >= 1.65x`, zero exam/BCS strings in app chrome).
4. Run the task's **Verification** command(s) and confirm zero errors.
5. Mark the task `[x] DONE`, update the **Progress Summary** table counts, append a 1-line entry to the **Session Handoff Log**, and immediately continue to the next `[ ] TODO` task.
6. Only pause for human input on manual device checks (Expo Go / EAS login) or hard external blockers; never stop early between automated tasks.

---

## Progress Summary

| Phase | Scope | Tasks | Done | Status |
| :--- | :--- | :---: | :---: | :--- |
| **Phase 0** | Scaffold, Expo SDK 58 Config, `eas.json` & `Makefile` | 4 (`T01`–`T04`) | 4 / 4 | `[x] DONE` |
| **Phase 1** | SQLite WAL DB, DDL, Domain Logic, Repos & Unit Tests | 9 (`T05`–`T13`) | 9 / 9 | `[x] DONE` |
| **Phase 2** | Theme, Stealth UI Primitives & Bangla Typography | 3 (`T14`–`T16`) | 3 / 3 | `[x] DONE` |
| **Phase 3** | Study Tab + SM-2 + Mountain Auto-Assignment | 2 (`T17`–`T18`) | 2 / 2 | `[x] DONE` |
| **Phase 4** | Mountain Tab + Smart Rotation + SM-2 Sync | 2 (`T19`–`T20`) | 2 / 2 | `[x] DONE` |
| **Phase 5** | Quiz Tab (4-Option MCQ) | 2 (`T21`–`T22`) | 2 / 2 | `[x] DONE` |
| **Phase 6** | Library Tab + Word Detail + Quick Add Modal | 3 (`T23`–`T25`) | 3 / 3 | `[x] DONE` |
| **Phase 7** | Settings, Smart JSON Importer & 4-Table Backup/Restore | 3 (`T26`–`T28`) | 3 / 3 | `[x] DONE` |
| **Phase 8** | Final Verification & Stealth Audit | 2 (`T29`–`T30`) | 2 / 2 | `[x] DONE` |
| **Phase 9** | Pre-Bundled Core Lexicon Auto-Seeding (Zero-Setup First Launch) | 3 (`T31`–`T33`) | 3 / 3 | `[x] DONE` |
| **Phase 10** | Offline Tap-to-Pronounce Audio (`expo-speech`) | 6 (`T34`–`T39`) | 6 / 6 | `[x] DONE` |
| **Total** | **LexiFlow V1 + Post-V1** | **39** | **39 / 39** | **100%** |

---

## Phase 0: Scaffold, Expo SDK 58 Config, `eas.json` & `Makefile`

### T01 — Initialize Expo SDK 58 + Expo Router + TypeScript Project
- **Status:** `[x] DONE`
- **Files:** `.nvmrc`, `.gitignore`, `package.json`, `tsconfig.json`, `babel.config.js` (if required by SDK 58)
- **Acceptance Criteria:**
  - `.nvmrc` pins `22` (Node ≥ 22.13); all commands run under Node 22.
  - Project initialized on **Expo SDK 58 (stable)** with `expo-router` and strict TypeScript (`"strict": true` in `tsconfig.json`).
  - Core SDK-aligned packages installed via `npx expo install`: `expo-router`, `expo-sqlite`, `expo-document-picker`, `expo-file-system`, `expo-sharing`, `expo-haptics`, `@expo/vector-icons`, `react-native-safe-area-context`, `react-native-screens`, `expo-linking`, `expo-constants`, `expo-status-bar`.
  - `.gitignore` excludes `node_modules/`, `.expo/`, `releases/*.apk`, and local build caches.
- **Verification:** `npx expo-doctor@latest && npx tsc --noEmit`

### T02 — Configure Stealth `app.json`, Assets & `eas.json`
- **Status:** `[x] DONE`
- **Files:** `app.json`, `eas.json`, `assets/images/icon.png`, `assets/images/adaptive-icon.png`, `assets/images/splash-icon.png`
- **Acceptance Criteria:**
  - `app.json` sets `"name": "LexiFlow"`, `"slug": "lexiflow"`, `"scheme": "lexiflow"`, `"userInterfaceStyle": "automatic"`, `"android": { "package": "com.lexiflow.app" }`, and `expo-router` plugin.
  - Minimalist geometric/typographic stealth icon and splash assets created (zero exam/BCS/test imagery or text).
  - `eas.json` defines `preview` profile with `"distribution": "internal"` and `"android": { "buildType": "apk" }`, plus `production` profile.
- **Verification:** `node -e "const a=require('./app.json'), e=require('./eas.json'); console.assert(a.expo.name==='LexiFlow' && e.build.preview.android.buildType==='apk');"`

### T03 — Configure Jest + `ts-jest` & Root `Makefile`
- **Status:** `[x] DONE`
- **Files:** `jest.config.js`, `Makefile`, `package.json` (`"test": "jest"` script)
- **Acceptance Criteria:**
  - `jest` + `ts-jest` + `@types/jest` installed and configured for pure TypeScript unit/SQL tests under `tests/`.
  - Root `Makefile` implements exact `dev`, `test`, and `release` targets from [architecture-notes.md](file:///home/salauddin-shanto/projects/LexiFlow/docs/architecture-notes.md#L120-L152) (including `jq` array/object handling, `curl -fSL`, `eas` fallback to `npx --yes eas-cli`, and `releases/lexiflow-YYYYMMDD-HHMM.apk` output).
- **Verification:** `make -n dev && make -n test && make -n release && npx jest --passWithNoTests`

### T04 — Define Core TypeScript Domain & Database Types
- **Status:** `[x] DONE`
- **Files:** `src/types/vocab.ts`
- **Acceptance Criteria:**
  - Defines `VocabInput` (11-field JSON contract), `VocabRow` (DB row), `VocabEntry` (hydrated UI model with parsed arrays), `VocabStatus` (`'new' | 'learning' | 'mastered'`), `Sm2Rating` (`'again' | 'hard' | 'good' | 'easy'`), `ReviewMode` (`'sm2' | 'mountain' | 'quiz'`), `ReviewLogRow`, `MountainSessionRow`, `SettingsMap`, `ThemeMode`, `OneWordFrontMode`, `ImportDryRunResult`, and `BackupPayload`.
- **Verification:** `npx tsc --noEmit`

---

## Phase 1: SQLite WAL DB, DDL, Domain Logic, Repositories & Unit Tests

### T05 — SQLite WAL Schema DDL, `DbAdapter`, `DatabaseProvider` & Test Helper
- **Status:** `[x] DONE`
- **Files:** `src/db/schema.ts`, `src/db/adapter.ts`, `src/db/context.tsx`, `tests/helpers/sqliteTestAdapter.ts`
- **Acceptance Criteria:**
  - `schema.ts` defines all 4 tables (`vocab`, `review_logs` with `ON DELETE CASCADE`, `mountain_sessions` with `UNIQUE(session_date, mountain_group)`, `settings`), all 6 required indexes, `CURRENT_SCHEMA_VERSION = 1`, and the 6 default `settings` rows.
  - `adapter.ts` exposes a thin `DbAdapter` interface, a serialized write queue around `withTransactionAsync` (preserving `PRAGMA foreign_keys = ON`), and `initDatabase(db)` enabling `PRAGMA journal_mode = WAL`, `PRAGMA foreign_keys = ON`, and `PRAGMA busy_timeout = 5000`.
  - `context.tsx` wraps `<SQLiteProvider databaseName="lexiflow.db" onInit={initDatabase}>` and exports `useDb()`.
  - `sqliteTestAdapter.ts` provides an in-memory SQLite 3 adapter (via Node 22 `node:sqlite`) for real SQL verification in Jest.
- **Verification:** `npx tsc --noEmit`

### T06 — Normalization, `serial_num` Utilities & Exact Comma-Token SQL Matcher
- **Status:** `[x] DONE`
- **Files:** `src/domain/normalize.ts`, `tests/normalize.test.ts`
- **Acceptance Criteria:**
  - Implements `normalizeWord`, `parseSerialNum`, `formatSerial` (≥ 4-digit zero-pad), `extractLetter` (first alphabetic char uppercase), `parseTokens`, `canonicalizeTokens` (case-insensitive dedup joined with `", "` or `null`), `unionTokens`, `unionStringArray`, and `buildTokenMatchSql(column)`.
  - Unit tests verify `"Maiden speech"` / `"Cul-de-sac"` normalization, `serial_num` ordering past `9999`, and real SQLite `instr()` matching proving `"4th"` does NOT match `"44th"`, while `"Uttoron (Syn/Ant)"`, `"40th BCS"`, and `%`/`_` tokens match accurately.
- **Verification:** `npx jest tests/normalize.test.ts && npx tsc --noEmit`

### T07 — Pure SM-2 Spaced Repetition Engine + Unit Tests
- **Status:** `[x] DONE`
- **Files:** `src/domain/sm2.ts`, `tests/sm2.test.ts`
- **Acceptance Criteria:**
  - Implements exact SM-2 formulas for `again`, `hard`, `good`, `easy`:
    - `again`: `repetitions = 0`, `interval_days = 0`, `due_at = now + 10 min`, `ease_factor = max(1.3, ef - 0.2)`, `lapses += 1`, `is_leech = lapses >= 5 ? 1 : existing`, `status = 'learning'`.
    - `hard`: `interval_days = repetitions === 0 ? 1 : max(1, Math.round(interval_days * 1.2))`, `ease_factor = max(1.3, ef - 0.15)`, `status = 'learning'`.
    - `good`: `repetitions += 1`; rep 1 → `1`, rep 2 → `6`, rep ≥ 3 → `round(interval_days * ef)`; `status = interval_days >= 21 ? 'mastered' : 'learning'`.
    - `easy`: `repetitions += 1`; rep 1 → `4`, else `round(interval_days * ef * 1.3)`, `ease_factor += 0.15`, `status = interval_days >= 21 ? 'mastered' : 'learning'`.
  - Comprehensive unit tests cover all 4 ratings, ease factor `1.3` floor, leech trigger at lapse 5, and mastery transition at `>= 21` days.
- **Verification:** `npx jest tests/sm2.test.ts && npx tsc --noEmit`

### T08 — Pure Mountain Group Rollover & Smart Rotation Engine + Unit Tests
- **Status:** `[x] DONE`
- **Files:** `src/domain/mountain.ts`, `tests/mountain.test.ts`
- **Acceptance Criteria:**
  - Implements `computeNextMountainGroup(latestGroup, latestGroupCount, groupSize)`, `getLocalDateString(date)`, `getLocalDayBoundsIso(date)`, and `selectSmartRotationGroups(allGroupNumbers, localDateStr)`.
  - Smart Rotation returns the 4 highest-numbered groups + 5 deterministically rotated older groups (no duplicates; handles `< 9` total groups gracefully; stable within a local day, rotates across dates).
  - Unit tests cover empty DB → Group 1, filling to `mountain_group_size`, rollover to Group 2, deletion gaps, and multi-day Smart Rotation determinism.
- **Verification:** `npx jest tests/mountain.test.ts && npx tsc --noEmit`

### T09 — `settingsRepo` & `vocabRepo` + SQL Integration Tests
- **Status:** `[x] DONE`
- **Files:** `src/db/repositories/settingsRepo.ts`, `src/db/repositories/vocabRepo.ts`, `tests/vocabRepo.test.ts`
- **Acceptance Criteria:**
  - `settingsRepo`: `getSettings`, `updateSetting` with typed parsing & defaults.
  - `vocabRepo`:
    - `getStudyQueue(now)`: due cards (`status != 'new' AND due_at <= now` ordered `due_at ASC`) followed by remaining daily new cards (`daily_new_limit - newWordsLearnedToday`) ordered `serial_num ASC, id ASC`.
    - `recordSm2Review(vocabId, rating, now)`: single `withTransactionAsync` applying SM-2 math, atomically assigning `mountain_group` and `first_learned_at` via `COALESCE` on first review, and inserting `review_logs (mode='sm2')`.
    - `queryLibrary(filters)`: instant search across `word`, `meaning_en`, `meaning_bn`, `synonyms_json`, `antonyms_json` + filters (`letter`, `category`, exact token `source`, exact token `year`, `status`, `is_leech`).
    - `createWord` (Quick Add with auto-`serial_num`/`serial`/`letter` and duplicate check by `word_normalized`), `updateWord`, `toggleLeech`, `deleteWord` (verifying `ON DELETE CASCADE` on `review_logs`), `getDistinctFilterTokens`.
  - Integration tests verify Study queue ordering, atomic Mountain assignment & immutability, token filtering, and cascade delete.
- **Verification:** `npx jest tests/vocabRepo.test.ts && npx tsc --noEmit`

### T10 — `mountainRepo` + SQL Integration Tests
- **Status:** `[x] DONE`
- **Files:** `src/db/repositories/mountainRepo.ts`, `tests/mountainRepo.test.ts`
- **Acceptance Criteria:**
  - `getMountainOverview(localDateStr)`: all learned groups (`mountain_group IS NOT NULL`) with word counts and today's revision completion status (`revisedTodayCount / totalGroups`).
  - `getMountainGroupWords(group)`: words in `mountain_group` ordered by `first_learned_at ASC, serial_num ASC`.
  - `recordMountainReview(vocabId, outcome, now, syncSm2)`: logs `review_logs (mode='mountain', rating=outcome)`; when `outcome === 'forgot' && syncSm2`, updates `due_at = now` and `status = 'learning'` WITHOUT altering `repetitions`, `ease_factor`, or `mountain_group`.
  - `finishMountainSession(localDateStr, group, total, knew, forgot, now)`: upserts `mountain_sessions` on `UNIQUE(session_date, mountain_group)`.
- **Verification:** `npx jest tests/mountainRepo.test.ts && npx tsc --noEmit`

### T11 — Pure Quiz MCQ Generator & `quizRepo` + Unit Tests
- **Status:** `[x] DONE`
- **Files:** `src/domain/quiz.ts`, `src/db/repositories/quizRepo.ts`, `tests/quiz.test.ts`
- **Acceptance Criteria:**
  - Supports `meaning`, `synonym`, `antonym`, and `mixed` modes.
  - Auto-skips Antonym MCQ when `antonyms.length === 0` (and Synonym MCQ if `synonyms.length === 0`).
  - Pulls 3 distinct distractors from local `vocab` excluding the target word, correct answer, and all of the target's `synonyms` and `antonyms`.
  - `quizRepo` filters by `category`, tokenized `source`, tokenized `year`, and `learnedOnly`, and logs answers to `review_logs (mode='quiz')`.
  - Unit tests verify empty-antonym skipping (including against rows modeled after `Abattoir` / `Ecological`) and zero distractor overlap.
- **Verification:** `npx jest tests/quiz.test.ts && npx tsc --noEmit`

### T12 — Smart JSON Importer (Dry-Run & Non-Destructive Merge) + 1,249-Row Dataset Test
- **Status:** `[x] DONE`
- **Files:** `src/domain/importer.ts`, `src/db/repositories/dataRepo.ts` (import section), `tests/importer.test.ts`
- **Acceptance Criteria:**
  - Dry-run deduplicates within the incoming JSON batch first and categorizes rows into **New**, **Merged**, **Skipped**, and **Invalid**.
  - Transactional commit unions unique `synonyms`, `antonyms`, `examples`, `source` tokens, and `year` tokens; fills only blank meanings; **never** overwrites SM-2 or Mountain columns.
  - Integration test loads the real [bcs_core_vocab_complete.json](file:///home/salauddin-shanto/projects/LexiFlow/dataset/bcs_core_vocab_complete.json) (1,249 words), verifies `serial_num` `1..1249` order, reviews a card (mutating SM-2 + Mountain), re-imports the exact same file, and asserts `0 New / 0 Merged / 1249 Skipped` with SM-2 & Mountain state untouched.
- **Verification:** `npx jest tests/importer.test.ts && npx tsc --noEmit`

### T13 — 4-Table Backup/Restore Validator & Transactional Round-Trip + Tests
- **Status:** `[x] DONE`
- **Files:** `src/domain/backup.ts`, `src/db/repositories/dataRepo.ts` (backup/restore section), `tests/backup.test.ts`
- **Acceptance Criteria:**
  - `exportAllTables` serializes `vocab`, `review_logs`, `mountain_sessions`, `settings` with `{ app: "LexiFlow", schema_version: 1, exported_at, tables }`.
  - `validateBackupPayload` rejects malformed JSON, unsupported `schema_version`, missing tables, or broken `review_logs.vocab_id` foreign keys.
  - `restoreAllTables` executes atomically inside `withTransactionAsync` (FK-safe delete order, FK-safe insert order preserving explicit IDs, backfilling missing default settings).
  - Integration tests verify full 4-table round-trip equality and rollback on invalid payload.
- **Verification:** `npx jest tests/backup.test.ts && make test`

---

## Phase 2: Theme, Stealth UI Primitives & Bangla Typography

### T14 — Centralized Light/Dark/System Design Tokens & `ThemeProvider`
- **Status:** `[x] DONE`
- **Files:** `src/theme/tokens.ts`, `src/theme/ThemeProvider.tsx`
- **Acceptance Criteria:**
  - Minimalist Notion/Linear-style Light & Dark palettes (neutral backgrounds, crisp hairline borders, subtle muted surfaces, accessible semantic accents for Again/Hard/Good/Easy & Knew/Forgot).
  - Spacing, radius, and typography scales defined centrally.
  - `ThemeProvider` resolves `settings.theme` (`'light' | 'dark' | 'system'`) against `useColorScheme()` and exposes `setThemeMode` persisted to `settings`.
- **Verification:** `npx tsc --noEmit`

### T15 — Reusable Stealth UI Primitives & `<BanglaText>`
- **Status:** `[x] DONE`
- **Files:** `src/components/BanglaText.tsx`, `src/components/Card.tsx`, `src/components/Chip.tsx`, `src/components/Button.tsx`, `src/components/EmptyState.tsx`, `src/components/TagInput.tsx`
- **Acceptance Criteria:**
  - `<BanglaText>` enforces `lineHeight: Math.ceil(fontSize * 1.65)` (≥ 1.6x) and `includeFontPadding: true` with no fixed-height clipping.
  - `Button` supports optional `expo-haptics` impact feedback.
  - `TagInput` converts comma-separated input into removable pill chips for `synonyms` / `antonyms`.
  - `EmptyState` uses purely neutral reading/notes copy (zero exam/BCS language).
- **Verification:** `npx tsc --noEmit`

### T16 — Root Layout & 5-Tab Expo Router Navigation Shell
- **Status:** `[x] DONE`
- **Files:** `app/_layout.tsx`, `app/(tabs)/_layout.tsx`, placeholder screens for `index.tsx`, `mountain.tsx`, `quiz.tsx`, `library.tsx`, `settings.tsx`
- **Acceptance Criteria:**
  - Root `app/_layout.tsx` composes `SafeAreaProvider` → `DatabaseProvider` → `ThemeProvider` → `Stack` (including `mountain/[group]` and `word/[id]` routes).
  - Bottom tabs use standard `<Tabs>` from `expo-router` with labels `Study`, `Mountain`, `Quiz`, `Library`, `Settings` and themed `@expo/vector-icons` icons.
  - StatusBar adapts cleanly to Light/Dark theme.
- **Verification:** `npx tsc --noEmit`

---

## Phase 3: Study Tab + SM-2 + Mountain Auto-Assignment

### T17 — Study Tab Flashcard UI & `One-Word` Front Toggle
- **Status:** `[x] DONE`
- **Files:** `app/(tabs)/index.tsx`, `src/components/Flashcard.tsx`
- **Acceptance Criteria:**
  - Loads Study queue via `vocabRepo.getStudyQueue`.
  - Front shows `word` for `Synonym/Antonym` and `Editorial`; for `One-Word`, respects `settings.one_word_front_mode` (`"meaning"` shows `meaning_en` by default) with an in-header quick toggle.
  - Tap-to-flip reveals `meaning_en`, `meaning_bn` (via `<BanglaText>`), pill chips for `synonyms` and `antonyms` (section hidden when `[]`), bulleted `examples` (hidden when `[]`), and subtle muted pills for `source` and non-null `year`.
- **Verification:** `npx tsc --noEmit`

### T18 — SM-2 Rating Bar, Same-Session `Again` Re-Queue & Completion State
- **Status:** `[x] DONE`
- **Files:** `app/(tabs)/index.tsx`
- **Acceptance Criteria:**
  - Displays 4 rating buttons (`Again`, `Hard`, `Good`, `Easy`) with interval preview hints and `expo-haptics` feedback.
  - Calls `vocabRepo.recordSm2Review` (atomic SM-2 update + first-learn `mountain_group` assignment + `review_logs`).
  - `Again` persists `due_at = now + 10 min` and re-appends the card to the end of the current in-memory session queue.
  - Minimalist completion state displays today's reviewed count and a button navigating to `/(tabs)/mountain`.
- **Verification:** `npx tsc --noEmit && npm test`

---

## Phase 4: Mountain Tab + Smart Rotation + SM-2 Sync

### T19 — Mountain Overview Tab & Smart Rotation Toggle
- **Status:** `[x] DONE`
- **Files:** `app/(tabs)/mountain.tsx`
- **Acceptance Criteria:**
  - Displays header progress badge (`X / Y groups revised today`).
  - Segmented toggle between **All Groups** and **Smart Rotation** (using `selectSmartRotationGroups` for 4 most recent + 5 deterministic older groups).
  - Each group row shows group label (`Group N`), word count, and today's revision checkmark/summary; tapping opens `/mountain/[group]`.
  - Neutral empty state when no words have been learned yet.
- **Verification:** `npx tsc --noEmit`

### T20 — Mountain Group Active Recall Screen & SM-2 Sync
- **Status:** `[x] DONE`
- **Files:** `app/mountain/[group].tsx`
- **Acceptance Criteria:**
  - Vertical list of words in the selected group with meanings hidden by default; tapping a row expands `meaning_en`, `meaning_bn` (`<BanglaText>`), and `synonyms` chips.
  - Per-row **Knew it** (green) and **Forgot** (red) buttons trigger haptics and call `mountainRepo.recordMountainReview` (respecting `settings.mountain_sync_sm2`).
  - Bottom action bar includes **"Re-drill Forgot Only"** filter toggle and **"Finish Session"** button that upserts `mountain_sessions` for today's local date and returns to the Mountain tab.
- **Verification:** `npx tsc --noEmit && npm test`

---

## Phase 5: Quiz Tab (4-Option MCQ)

### T21 — Quiz Setup & Tokenized Filter UI
- **Status:** `[x] DONE`
- **Files:** `app/(tabs)/quiz.tsx`
- **Acceptance Criteria:**
  - Setup controls for Question Type (`Meaning`, `Synonym`, `Antonym`, `Mixed`), Category filter, tokenized `source` filter, tokenized `year` filter, **Learned Words Only** toggle, and Batch Length (`10` / `20` / `30`).
  - Displays live eligible word count and disables Start with a clean message if the filtered pool cannot generate questions (e.g., Antonym mode with no eligible rows or `< 4` total vocab entries).
- **Verification:** `npx tsc --noEmit`

### T22 — Active 4-Option MCQ Runner & Score Summary
- **Status:** `[x] DONE`
- **Files:** `app/(tabs)/quiz.tsx`, `src/components/QuizSessionView.tsx`
- **Acceptance Criteria:**
  - Renders 4 shuffled options generated by `generateQuizSession` with immediate correct/incorrect visual highlight and haptic feedback.
  - Logs each answer to `review_logs (mode='quiz')` via `quizRepo.recordQuizReview`.
  - End-of-session score summary shows accuracy, missed words review list (with `<BanglaText>`), and "New Quiz" / "Retry" actions.
- **Verification:** `npx tsc --noEmit && npm test`

---

## Phase 6: Library Tab + Word Detail + Quick Add Modal

### T23 — Virtualized Library Tab with Debounced Search & Filter Chips
- **Status:** `[x] DONE`
- **Files:** `app/(tabs)/library.tsx`
- **Acceptance Criteria:**
  - Header includes `+` button opening Quick Add Modal and total filtered count.
  - Debounced search (~200 ms) queries `word`, `meaning_en`, `meaning_bn`, `synonyms_json`, and `antonyms_json`.
  - Horizontal scrollable filter chips for `letter` (`A`–`Z`), `category`, tokenized `source`, `status` (`new` / `learning` / `mastered`), and `is_leech` (plus "Clear Filters").
  - Virtualized `FlatList` tuned with fixed row height + `getItemLayout`, `initialNumToRender`, and `windowSize` for smooth 1,249+ row scrolling; rows render `word`, truncated `meaning_en`, `<BanglaText>` `meaning_bn`, and status indicator.
- **Verification:** `npx tsc --noEmit`

### T24 — Word Detail & Inline Edit Screen
- **Status:** `[x] DONE`
- **Files:** `app/word/[id].tsx`
- **Acceptance Criteria:**
  - Displays all entry fields (`word`, `serial`, `letter`, `category`, `meaning_en`, `<BanglaText>` `meaning_bn`, `synonyms`/`antonyms`/`examples` hidden when empty, `source`/`year` pills, plus read-only SM-2 & Mountain progress metadata).
  - Inline Edit toggle opens editable form (`WordFormModal` or inline editor) saving changes with canonicalized `source`/`year` and `word_normalized`.
  - Supports toggling `is_leech` and deleting the word via confirmation alert.
- **Verification:** `npx tsc --noEmit`

### T25 — Quick Add Modal (`+` Button) with Duplicate Detection
- **Status:** `[x] DONE`
- **Files:** `src/components/WordFormModal.tsx` (wired into `app/(tabs)/library.tsx`)
- **Acceptance Criteria:**
  - Defaults: `category = "Editorial"`, `source = "Daily Star"`.
  - Auto-assigns next 4-digit `serial` (`max(serial_num) + 1`) and `letter` (uppercase first alphabetic char of `word`).
  - Uses `TagInput` (comma-to-chip) for `synonyms` and `antonyms`, multi-line input for `examples` (one per line), and optional neutral-placeholder `year` field.
  - Checks `word_normalized` before save; if duplicate exists, prompts user to **Jump to Existing** or **Merge** non-destructively.
- **Verification:** `npx tsc --noEmit && npm test`

---

## Phase 7: Settings, Smart JSON Importer & 4-Table Backup/Restore

### T26 — Settings Preferences Controls
- **Status:** `[x] DONE`
- **Files:** `app/(tabs)/settings.tsx`
- **Acceptance Criteria:**
  - Persists and immediately applies `daily_new_limit` (numeric stepper/input), `mountain_group_size` (numeric stepper/input), `mountain_sync_sm2` (switch), `one_word_front_mode` (`"meaning"` / `"word"` segmented toggle), and `theme` (`light` / `dark` / `system`).
- **Verification:** `npx tsc --noEmit`

### T27 — Smart JSON Importer UI (Dry-Run Preview + Transactional Merge)
- **Status:** `[x] DONE`
- **Files:** `app/(tabs)/settings.tsx`, `src/components/ImportPreviewModal.tsx`
- **Acceptance Criteria:**
  - Uses `expo-document-picker` with `copyToCacheDirectory: true` and `type: ['application/json', 'text/plain', '*/*']`.
  - Reads file via modern `expo-file-system` (`new File(asset.uri).text()`).
  - Runs `analyzeImportBatch` and shows a dry-run modal with exact **New**, **Merged**, **Skipped** (and any Invalid) counts before committing.
  - Confirming executes `dataRepo.commitImportBatch` inside a single transaction and refreshes app state with a success summary.
- **Verification:** `npx tsc --noEmit && npm test`

### T28 — 1-Click Full Backup Export & Atomic 4-Table Restore UI
- **Status:** `[x] DONE`
- **Files:** `app/(tabs)/settings.tsx`
- **Acceptance Criteria:**
  - **Export:** Calls `dataRepo.exportAllTables()`, writes `lexiflow-backup-YYYYMMDD-HHMMSS.json` using `new File(Paths.cache, filename)`, and opens Android share sheet via `Sharing.shareAsync(file.uri, { mimeType: 'application/json' })`.
  - **Restore:** Picks backup `.json`, runs `validateBackupPayload`, shows destructive overwrite confirmation `Alert`, executes atomic `dataRepo.restoreAllTables()`, and reloads theme/settings state.
- **Verification:** `npx tsc --noEmit && npm test`

---

## Phase 8: Final Verification & Stealth Audit

### T29 — Stealth Branding Audit, Typecheck & Full Automated Test Suite
- **Status:** `[x] DONE`
- **Files:** Any fixes required by audit
- **Acceptance Criteria:**
  - Automated grep across `app/`, `src/`, `app.json`, `package.json` confirms **zero** exam/BCS/test/study-prep strings in UI copy, placeholders, tab labels, or metadata.
  - `make test` (`npx tsc --noEmit` + full Jest suite) passes with 0 errors and 0 warnings.
  - `npx expo-doctor@latest` passes cleanly.
- **Verification:** `make test && npx expo-doctor@latest && ! grep -rnEi '\b(bcs|exam|pyq|barrons|uttoron)\b' app/ src/ app.json`

### T30 — Expo Go & EAS Preview APK Readiness Check
- **Status:** `[x] DONE`
- **Files:** `docs/task-tracker.md` (final status update)
- **Acceptance Criteria:**
  - Verify `make dev` boots Metro bundler cleanly without runtime or bundle errors.
  - Confirm `eas.json` + `Makefile` `release` target syntax and preflight checks pass (ready to run `make release` once authenticated with `eas login`).
  - Manual device verification checklist logged for user: import `dataset/bcs_core_vocab_complete.json` (1,249 words), re-import idempotency check (0 New), Bangla conjunct rendering check on Android, Light/Dark theme toggle, and backup/restore round-trip.
- **Verification:** `make test && make -n release`

---

## Phase 9: Pre-Bundled Core Lexicon Auto-Seeding (Zero-Setup First Launch)

### T31 — Bundle Stealth Core Lexicon Asset & `core_seed_version` Schema Setting
- **Status:** `[x] DONE`
- **Files:** `assets/data/core_lexicon.json`, `src/db/schema.ts`, `src/types/vocab.ts`, `src/db/repositories/settingsRepo.ts`
- **Acceptance Criteria:**
  - Copy `dataset/bcs_core_vocab_complete.json` to stealth path `assets/data/core_lexicon.json` (1,249 rows, zero `bcs`/exam references in file path or imports).
  - Add `CURRENT_CORE_SEED_VERSION = 1` and `['core_seed_version', '0']` to `DEFAULT_SETTINGS_ENTRIES` in `src/db/schema.ts`.
  - Add `core_seed_version: number` to `SettingsMap` in `src/types/vocab.ts` and parse/persist it in `src/db/repositories/settingsRepo.ts`.
- **Verification:** `npx tsc --noEmit`

### T32 — Implement Atomic First-Launch Auto-Seeder in `initDatabase` & Restore Guard
- **Status:** `[x] DONE`
- **Files:** `src/db/seeder.ts`, `src/db/adapter.ts`, `src/db/repositories/dataRepo.ts`
- **Acceptance Criteria:**
  - `src/db/seeder.ts` exports `seedCoreLexiconIfNeeded(db, seedItems?)`: checks `settings.core_seed_version < CURRENT_CORE_SEED_VERSION`; when needed, runs non-destructive `analyzeImportBatch` + transactional insert/merge of `assets/data/core_lexicon.json` and updates `core_seed_version = '1'` atomically inside a single write transaction.
  - `initDatabase(db)` invokes `seedCoreLexiconIfNeeded` via `createExpoDbAdapter(db)` so the 1,249-word lexicon is pre-populated before screens mount on first launch, and skips in O(1) on subsequent launches.
  - `restoreAllTables` preserves `core_seed_version` from the backup and defaults it to `CURRENT_CORE_SEED_VERSION` when restoring older backups that omit the key, preventing unwanted re-seeding after restore.
- **Verification:** `npx tsc --noEmit`

### T33 — Unit/SQL Tests for Auto-Seeding, Idempotency, Backup Compatibility & Stealth Audit
- **Status:** `[x] DONE`
- **Files:** `tests/seeder.test.ts`
- **Acceptance Criteria:**
  - Verifies fresh DB auto-seeds all 1,249 entries in `serial_num` order (`1..1249`) and sets `core_seed_version = 1`.
  - Verifies second call skips in O(1) and does NOT resurrect a word deleted by the user.
  - Verifies upgrading an existing DB with pre-reviewed words merges non-destructively without touching SM-2 or Mountain state.
  - Verifies re-importing `dataset/bcs_core_vocab_complete.json` after auto-seed reports `0 New / 0 Merged / 1249 Skipped`.
  - Full `make test`, `npx expo-doctor@latest`, stealth grep audit, and Android Metro bundle export pass cleanly.
- **Verification:** `make test && npx expo-doctor@latest && ! grep -rnEi '\b(bcs|exam|pyq|barrons|uttoron)\b' app/ src/ app.json package.json`

---

## Phase 10: Offline Tap-to-Pronounce Audio (`expo-speech`)

### T34 — Install `expo-speech` (SDK 58) & Extend Settings Types / Schema Defaults
- **Status:** `[x] DONE`
- **Files:** `package.json`, `package-lock.json`, `src/types/vocab.ts`, `src/db/schema.ts`
- **Acceptance Criteria:**
  - Install `expo-speech` via `npx expo install expo-speech` (aligned to Expo SDK 58, passes `npx expo-doctor@latest`).
  - Add `TtsLanguage = 'en-US' | 'en-GB'` and `tts_language: TtsLanguage`, `tts_rate: number` to `SettingsMap` in `src/types/vocab.ts`.
  - Add `['tts_language', 'en-US']` and `['tts_rate', '0.9']` to `DEFAULT_SETTINGS_ENTRIES` in `src/db/schema.ts` (seeded via `INSERT OR IGNORE` for existing-DB compatibility).
- **Verification:** `npx expo-doctor@latest && npx tsc --noEmit`

### T35 — Persist `tts_language` & `tts_rate` in `settingsRepo` + Existing-DB & Backup Tests
- **Status:** `[x] DONE`
- **Files:** `src/db/repositories/settingsRepo.ts`, `tests/vocabRepo.test.ts`, `tests/backup.test.ts`
- **Acceptance Criteria:**
  - `getSettings` safely parses `tts_language` (fallback `'en-US'`) and `tts_rate` (clamped `[0.5, 1.5]`, fallback `0.9`), and `updateSetting` persists both keys cleanly.
  - `tests/vocabRepo.test.ts` verifies defaults, updates, and safe fallback when keys are absent in an existing DB.
  - `tests/backup.test.ts` verifies restoring an older backup lacking `tts_language`/`tts_rate` succeeds and backfills defaults via `dataRepo.restoreAllTables`.
- **Verification:** `npx jest tests/vocabRepo.test.ts tests/backup.test.ts && npx tsc --noEmit`

### T36 — TTS Utility (`src/domain/speech.ts`) & Reusable `<SpeakButton />` + Unit Tests
- **Status:** `[x] DONE`
- **Files:** `src/domain/speech.ts`, `src/components/SpeakButton.tsx`, `tests/speech.test.ts`
- **Acceptance Criteria:**
  - `src/domain/speech.ts` exports `speakWord(text, { language, rate })` (always calls `Speech.stop()` before `Speech.speak(...)`, trims empty input, catches errors silently) and `stopSpeaking()`.
  - `src/components/SpeakButton.tsx` renders minimalist `volume-medium-outline` icon matching Light/Dark theme tokens, calls `e.stopPropagation()` on press so parent cards/rows never toggle, and triggers `speakWord` with current `tts_language`/`tts_rate` (or passed overrides).
  - `tests/speech.test.ts` mocks `expo-speech` to verify `stop()` precedes `speak()`, empty text is a no-op, options pass through cleanly, and TTS exceptions fail silently.
- **Verification:** `npx jest tests/speech.test.ts && npx tsc --noEmit`

### T37 — Integrate `<SpeakButton />` & `stopSpeaking()` Lifecycle into Study, Mountain & Library Detail
- **Status:** `[x] DONE`
- **Files:** `src/components/Flashcard.tsx`, `app/(tabs)/index.tsx`, `app/mountain/[group].tsx`, `app/word/[id].tsx`
- **Acceptance Criteria:**
  - **Study (`Flashcard.tsx` & `app/(tabs)/index.tsx`):** Shows `<SpeakButton />` on front ONLY when `word` is displayed (never on `One-Word` front when `one_word_front_mode === 'meaning'`), and always next to `word` on back. Calls `stopSpeaking()` on card rating/advance and screen blur/unmount.
  - **Mountain (`app/mountain/[group].tsx`):** Shows `<SpeakButton />` next to each word in group rows; tapping speaks without expanding/collapsing the row. Calls `stopSpeaking()` on unmount.
  - **Library Detail (`app/word/[id].tsx`):** Shows `<SpeakButton />` next to `word`. Calls `stopSpeaking()` on unmount and when opening/closing the edit modal.
- **Verification:** `npx tsc --noEmit && npm test`

### T38 — Add Pronunciation Controls & Preview Voice to Settings Tab
- **Status:** `[x] DONE`
- **Files:** `app/(tabs)/settings.tsx`
- **Acceptance Criteria:**
  - Compact **Pronunciation** card in Settings with Accent chips (`US (en-US)` / `UK (en-GB)`), Speech Speed chips (`0.75x` / `0.9x` / `1.0x`), and a small **Preview Voice** button that speaks a neutral sample word using the selected accent & speed.
  - Changes persist immediately via `updateSetting` and stop audio on screen unmount.
- **Verification:** `npx tsc --noEmit && npm test`

### T39 — Phase 10 Final Verification, Stealth Audit & Metro Bundle Check
- **Status:** `[x] DONE`
- **Files:** `docs/task-tracker.md` (final status update)
- **Acceptance Criteria:**
  - `make test` (`npx tsc --noEmit` + all Jest suites) passes with 0 errors.
  - `npx expo-doctor@latest` passes cleanly (all checks).
  - Stealth branding grep across `app/`, `src/`, `app.json`, `package.json` returns zero matches.
  - Android Metro bundle export (`npx expo export --platform android`) compiles cleanly with `expo-speech`.
- **Verification:** `make test && npx expo-doctor@latest && ! grep -rnEi '\b(bcs|exam|pyq|barrons|uttoron)\b' app/ src/ app.json package.json`

---

## Session Handoff Log

| Date (Local) | Completed Tasks | Notes / Next Task |
| :--- | :--- | :--- |
| 2027-01-01 | Planning (`docs/architecture-notes.md`, `docs/task-tracker.md`) | Ready to begin autonomous execution at **T01** (`Phase 0`). |
| 2027-01-01 | **T01** | Expo SDK 58.1.5 + strict TS + core native packages installed; `expo-doctor` 20/20 passed. Next: **T02**. |
| 2027-01-01 | **T02** | Stealth `app.json`, `eas.json`, and minimalist PNG icons generated and verified. Next: **T03**. |
| 2027-01-01 | **T03** | Jest + `ts-jest` and root `Makefile` (`dev`, `test`, `release`) configured and verified. Next: **T04**. |
| 2027-01-01 | **T04** | Core domain & DB types defined in `src/types/vocab.ts`; Phase 0 complete (`expo-doctor` 20/20, `tsc` clean). Next: **T05**. |
| 2027-01-01 | **T05** | SQLite WAL schema (4 tables, 6 indexes), `DbAdapter` write queue, `DatabaseProvider`, and `node:sqlite` test adapter complete. Next: **T06**. |
| 2027-01-01 | **T06** | Normalization, `serial_num` utils & `instr()` token SQL matcher implemented and verified (5/5 tests). Next: **T07**. |
| 2027-01-01 | **T07** | Pure SM-2 engine implemented and verified (7/7 tests). Next: **T08**. |
| 2027-01-01 | **T08** | Pure Mountain rollover & Smart Rotation engine implemented and verified (5/5 tests). Next: **T09**. |
| 2027-01-01 | **T09** | `settingsRepo` & `vocabRepo` implemented and verified with real SQLite integration tests (4/4). Next: **T10**. |
| 2027-01-01 | **T10** | `mountainRepo` implemented and verified with SQLite integration tests (2/2). Next: **T11**. |
| 2027-01-01 | **T11** | Quiz MCQ generator & `quizRepo` implemented and verified (empty-antonym skip & zero distractor overlap). Next: **T12**. |
| 2027-01-01 | **T12** | Smart JSON Importer verified on real 1,249-row dataset with idempotent re-import & non-destructive merge. Next: **T13**. |
| 2027-01-01 | **T13** | 4-table backup/restore validator & transactional round-trip verified; Phase 1 complete (8 suites, 27/27 tests, `make test` clean). Next: **T14**. |
| 2027-01-01 | **T14** | Light/Dark/System design tokens and persisted `ThemeProvider` implemented. Next: **T15**. |
| 2027-01-01 | **T15** | Stealth UI primitives (`BanglaText`, `Card`, `Chip`, `Button`, `EmptyState`, `TagInput`) implemented. Next: **T16**. |
| 2027-01-01 | **T16** | Root layout & 5-tab Expo Router shell wired; Phase 2 complete (`make test` clean). Next: **T17**. |
| 2027-01-01 | **T17–T18** | Study tab Flashcard (`One-Word` front toggle, `<BanglaText>`, empty-array hiding), SM-2 rating bar, same-session `Again` re-queue, and completion state complete; Phase 3 verified (`make test`). Next: **T19**. |
| 2027-01-01 | **T19–T20** | Mountain overview (All Groups / Smart Rotation) and active-recall group drill (`Knew it`/`Forgot`, SM-2 sync, Re-drill Forgot, Finish Session) complete; Phase 4 verified (`make test`). Next: **T21**. |
| 2027-01-01 | **T21–T22** | Quiz setup (type, batch, learned-only, tokenized filters) and 4-option MCQ runner + score summary complete; Phase 5 verified (`make test`). Next: **T23**. |
| 2027-01-01 | **T23–T25** | Virtualized Library tab, Word Detail & Inline Edit screen, and Quick Add Modal with duplicate Jump/Merge detection complete; Phase 6 verified (`make test`). Next: **T26**. |
| 2027-01-01 | **T26–T28** | Settings preferences, Smart JSON Importer (`File`/`Paths` + `ImportPreviewModal`), and 1-click 4-table Backup/Restore complete; Phase 7 verified (`make test`). Next: **T29**. |
| 2027-01-01 | **T29–T30** | Stealth audit passed, `expo-doctor` 20/20, `make test` 8/8 suites (27/27 tests), Android Hermes bundle export clean, `make release` ready. **All 30/30 tasks complete.** |
| 2027-01-01 | **Phase 9 Planning** | Added Pre-Bundled Core Lexicon Auto-Seeding (`T31`–`T33`) to requirements, architecture notes, and task tracker. Ready to implement on confirmation. |
| 2027-01-01 | **T31–T33** | Bundled `assets/data/core_lexicon.json`, wired atomic `seedCoreLexiconIfNeeded` into `initDatabase`, guarded `restoreAllTables`, and verified `tests/seeder.test.ts` (9/9 suites, 30/30 tests, `expo-doctor` 20/20, stealth audit & Android bundle export clean). **All 33/33 tasks complete.** |
| 2027-01-01 | **Phase 10 Planning** | Added Offline Tap-to-Pronounce Audio (`expo-speech`, `T34`–`T39`) to requirements, architecture notes, and task tracker. Waiting for user command to begin implementation. |
| 2027-01-01 | **T34–T39** | Implemented 100% Offline Tap-to-Pronounce Audio (`expo-speech`, `tts_language`/`tts_rate` settings, `speech.ts`, `<SpeakButton />`, Study/Mountain/Detail/Settings integration); verified 10/10 Jest suites (35/35 tests), `expo-doctor` 20/20, stealth audit, and Android Hermes bundle export. **All 39/39 tasks complete.** |
