# LexiFlow — Application Requirements Specification (V1)

## 1. Product Overview & Non-Negotiable Constraints
- **App Name:** LexiFlow
- **Platform:** Android-only native mobile app (`.apk`), built with **React Native + Expo (SDK 58 stable)**, **Expo Router**, and **TypeScript (strict mode)**.
- **Offline Architecture:** 100% offline-first. Zero backend, zero authentication, zero telemetry, zero network calls required for core functionality.
- **Stealth Aesthetic (CRITICAL):**
  - Minimalist Notion/Linear-style reading & notes aesthetic.
  - **Zero** exam, test, BCS, or study-prep branding anywhere in the app name, icon, splash screen, tab labels, empty states, or UI copy.
  - Full **Light / Dark / System** theme support via centralized design tokens.
  - Clean **Bangla UTF-8** rendering (`meaning_bn`) with generous `lineHeight` (at least `1.6x` font size) and `includeFontPadding: true` on Android so Bangla conjuncts and matras never clip.

## 2. Tech Stack & Packages
- **Core:** Expo SDK 58 (stable), React Native, TypeScript, `expo-router`
- **Database:** `expo-sqlite` (WAL mode, foreign keys enabled)
- **File & Native Utilities:** `expo-document-picker`, `expo-file-system`, `expo-sharing`, `expo-haptics`, `expo-speech`, `@expo/vector-icons`, `react-native-safe-area-context`
- **Testing:** Jest + `ts-jest` (unit tests for SM-2 math, Mountain rotation, token filtering, JSON merge logic)
- **Build & Distribution:**
  - Dev live testing on Android via **Expo Go** (`make dev`).
  - Standalone installable `.apk` via **EAS Build** (`eas.json` with `preview` profile `"buildType": "apk"`, no Android Studio required) automated via `make release` outputting into `releases/`.

## 3. Dataset Contract (`dataset/bcs_core_vocab_complete.json`)
- **Volume:** 1,249+ unique entries (expandable to 5,000+ via future imports and Quick Add).
- **Exact 11-Field Input Schema:**
  ```json
  {
    "serial": "0025",
    "letter": "C",
    "word": "Capricious",
    "meaning_en": "Given to sudden and unaccountable changes of mood, attitude, or behavior; fickle.",
    "meaning_bn": "খেয়ালি, খামখেয়ালি, অস্থিরমতি",
    "synonyms": ["fickle", "whimsical", "unpredictable"],
    "antonyms": ["consistent", "steadfast", "stable"],
    "examples": [
      "Long-term investors avoid markets where tax policy appears capricious."
    ],
    "category": "One-Word",
    "source": "PYQ, Barrons 333, Uttoron (Syn/Ant), Uttoron (One-Word)",
    "year": "40th BCS"
  }


* **Dataset Rules:**
1. New cards MUST be queued strictly by `ORDER BY serial_num ASC` (never alphabetically).
2. `source` and `year` may contain comma-separated values. All filters MUST tokenize and match exact comma-delimited tokens (never strict `=` and never naive substring `LIKE` that confuses `"4th"` with `"44th"`).
3. `antonyms` (or `synonyms`/`examples`) may be `[]`. Hide empty sections cleanly on cards/detail views, and skip Antonym MCQ generation for rows with empty `antonyms`.
4. `word` may contain spaces or hyphens (`"Maiden speech"`, `"Cul-de-sac"`). Deduplication uses `word_normalized = word.trim().toLowerCase().replace(/\s+/g, ' ')`.
5. **Pre-Bundled First-Launch Seeding (Zero-Setup UX):** The 1,249-word core dataset from `dataset/bcs_core_vocab_complete.json` MUST be pre-bundled into the app under a stealth asset path (`assets/data/core_lexicon.json`) and automatically migrated into SQLite on first launch (gated by `settings.core_seed_version`). Users immediately have all 1,249 words ready in Study, Quiz, and Library with zero manual import, while Settings → Smart JSON Importer remains available for future or custom JSON collections.



## 4. Database Schema (SQLite WAL Mode — 4 Tables)

1. **`vocab`**: All 11 JSON fields (`serial`, `serial_num`, `letter`, `word`, `word_normalized UNIQUE`, `meaning_en`, `meaning_bn`, `synonyms_json`, `antonyms_json`, `examples_json`, `category`, `source`, `year`) + SM-2 fields (`status` in `'new'|'learning'|'mastered'`, `ease_factor` default `2.5`, `interval_days` default `0`, `repetitions` default `0`, `due_at`, `last_reviewed_at`, `lapses` default `0`, `is_leech` `0|1`) + Mountain fields (`first_learned_at`, `mountain_group`) + `created_at`, `updated_at`.
* Indexes on `(status, serial_num)`, `(status, due_at)`, `(mountain_group, first_learned_at)`, `(letter)`, `(category)`, `(is_leech)`.


2. **`review_logs`**: `id`, `vocab_id` (FK -> `vocab.id` ON DELETE CASCADE), `mode` (`'sm2' | 'mountain' | 'quiz'`), `rating`, `reviewed_at`.
3. **`mountain_sessions`**: `id`, `session_date` (`YYYY-MM-DD`), `mountain_group`, `total_words`, `knew_count`, `forgot_count`, `completed_at`, with `UNIQUE(session_date, mountain_group)`.
4. **`settings`**: `key PRIMARY KEY`, `value` — seeded defaults:
* `daily_new_limit`: `"10"`
* `mountain_group_size`: `"15"`
* `mountain_sync_sm2`: `"true"`
* `theme`: `"system"`
* `one_word_front_mode`: `"meaning"`
* `schema_version`: `"1"`
* `core_seed_version`: `"0"` (bumped to `"1"` atomically once the pre-bundled core lexicon is seeded)
* `tts_language`: `"en-US"` (`"en-US"` | `"en-GB"`)
* `tts_rate`: `"0.9"` (configurable speech speed, e.g. `0.75` / `0.9` / `1.0`)



## 5. Feature Specifications (5 Bottom Tabs + Quick Add Modal)

### Tab 1: Study (SM-2 Spaced Repetition)

* **Queue Construction:**
1. All due review cards first: `status != 'new' AND due_at <= now` ordered by `due_at ASC`.
2. Followed by remaining daily new cards (`daily_new_limit - newWordsLearnedToday`) ordered by `serial_num ASC`.


* **Card Display:**
* **Front:** Shows `word` for `Synonym/Antonym` and `Editorial`. For `One-Word`, respects `one_word_front_mode` (`"meaning"` shows `meaning_en` on front by default; quick toggle available).
* **Back (Tap to Flip):** Shows `meaning_en`, `meaning_bn` (generous Bangla line-height), pill chips for `synonyms` and `antonyms` (hide section if `[]`), bulleted `examples`, and subtle muted pills for `source` and `year` (if non-null).


* **Ratings & SM-2 Math (`expo-haptics` on tap):**
* **Again:** `repetitions = 0`, `interval_days = 0` (re-queue in current session / due in 10 min), `ease_factor = max(1.3, ef - 0.2)`, `lapses += 1`, set `is_leech = 1` when `lapses >= 5`, `status = 'learning'`.
* **Hard:** `interval_days = repetitions === 0 ? 1 : max(1, interval_days * 1.2)`, `ease_factor = max(1.3, ef - 0.15)`, `status = 'learning'`.
* **Good:** `repetitions += 1`; `rep 1 -> 1 day`, `rep 2 -> 6 days`, `rep >= 3 -> round(interval_days * ef)`; `status = interval_days >= 21 ? 'mastered' : 'learning'`.
* **Easy:** `repetitions += 1`; `rep 1 -> 4 days`, else `round(interval_days * ef * 1.3)`, `ease_factor += 0.15`, `status = interval_days >= 21 ? 'mastered' : 'learning'`.


* **First-Learn Mountain Assignment (Atomic Transaction):**
* When a `'new'` card receives its first review, stamp `first_learned_at = now` and assign `mountain_group` (fill current highest group until count reaches `mountain_group_size`, then increment to next group).
* Log every review in `review_logs` (`mode = 'sm2'`).


* **Empty State:** Clean minimalist completion state showing today's reviewed count and a button to jump to Mountain revision.

### Tab 2: Mountain (Vocab Mountain — Cumulative Revision)

* **Scope:** Lists all learned words (`status != 'new'`), grouped by `mountain_group` (`Group 1`, `Group 2`, ...).
* **Header & Progress:** Displays daily revision progress badge (e.g., `3 / 8 groups revised today`).
* **View Mode Toggle:**
* **All Groups:** Full cumulative list of all Mountain groups.
* **Smart Rotation:** Shows the **4 most recent groups** + **5 deterministically rotated older groups** based on current local date (for 10–15 min quick sessions).


* **Inside a Group (Active Recall):**
* Vertical list of words with meanings hidden by default.
* Tap a row to expand/reveal `meaning_en`, `meaning_bn`, and `synonyms` chips.
* Tap **Knew it** (green) or **Forgot** (red) with haptic feedback; logs to `review_logs` (`mode = 'mountain'`).
* Bottom action bar: **"Re-drill Forgot Only"** toggle/filter + **"Finish Session"** button that upserts `mountain_sessions` for today.
* **SM-2 Sync:** If `mountain_sync_sm2 === true`, tapping **Forgot** sets `due_at = now` and `status = 'learning'` on that `vocab` row without wiping `repetitions`, `ease_factor`, or `mountain_group`.



### Tab 3: Quiz (4-Option MCQ)

* **Question Types:** Meaning MCQ, Synonym MCQ, Antonym MCQ (auto-skips Antonym questions when `antonyms.length === 0`), or Mixed.
* **Filters:** Category, tokenized `source`, tokenized `year`, and **Learned Words Only** toggle.
* **Distractor Logic:** Pulls 3 distinct distractors from the local `vocab` table that do not overlap with the target word's correct answer or synonyms/antonyms.
* **Session UX:** Configurable batch length (10 / 20 / 30), immediate visual feedback on selection, haptics, score summary at end, and logs answers in `review_logs` (`mode = 'quiz'`).

### Tab 4: Library + Quick Add Modal (`+` Header Button)

* **Search:** Debounced instant search across `word`, `meaning_en`, `meaning_bn`, `synonyms_json`, and `antonyms_json`.
* **Filters:** Horizontal scrollable filter chips for `letter` (A–Z), `category`, tokenized `source`, `status` (`new` / `learning` / `mastered`), and `is_leech`.
* **List Performance:** Virtualized `FlatList` with `getItemLayout` / `initialNumToRender` tuning for smooth scrolling across 1,249+ rows.
* **Word Detail / Inline Edit:** Tap any row to view full entry, edit fields inline, toggle `is_leech`, or delete word.
* **Quick Add Modal (`+` Button):**
* Defaults: `category = "Editorial"`, `source = "Daily Star"`.
* Auto-assigns next `serial` (4-digit zero-padded `max(serial_num) + 1`) and `letter` (uppercase first alphabetic character of `word`).
* Comma-to-chip inputs for `synonyms` and `antonyms`, multi-line input for `examples`, optional `year` field.
* Prevents duplicates via `word_normalized` check (offers jump-to-existing or merge).



### Tab 5: Settings & Data

* **Smart JSON Importer:**
* Uses `expo-document-picker` + `expo-file-system` to select a `.json` file.
* Runs a **dry-run analysis** showing counts of **New**, **Merged** (existing `word_normalized` with new synonyms/antonyms/examples/source/year tokens), and **Skipped** (identical duplicates) before committing.
* **Transactional Merge:** Unions unique `synonyms`, `antonyms`, `examples`, `source` tokens, and `year` tokens; fills empty meanings; **NEVER overwrites** SM-2 (`status`, `ease_factor`, `interval_days`, `repetitions`, `due_at`, `lapses`, `is_leech`) or Mountain (`first_learned_at`, `mountain_group`) fields.


* **1-Click Full Backup & Restore:**
* **Export:** Serializes all 4 SQLite tables (`vocab`, `review_logs`, `mountain_sessions`, `settings`) with metadata (`exported_at`, `schema_version`) into a timestamped `lexiflow-backup-YYYYMMDD-HHMMSS.json` and opens Android share sheet via `expo-sharing`.
* **Restore:** Picks backup `.json`, validates structure, confirms destructive overwrite via alert dialog, and restores all 4 tables atomically inside a single SQLite transaction.


* **Preferences:** Controls for `daily_new_limit`, `mountain_group_size`, `mountain_sync_sm2`, `one_word_front_mode`, `theme` (`light` | `dark` | `system`), and **Pronunciation** (`tts_language` US/UK accent, `tts_rate` speech speed, plus a compact "Preview Voice" button).

### Cross-Cutting: 100% Offline Tap-to-Pronounce Audio (`expo-speech`)

* **Reusable `<SpeakButton />`:** Minimalist speaker icon (`volume-medium-outline`) styled with theme tokens. Calls `Speech.stop()` before `Speech.speak(text, { language, rate })` so rapid taps never overlap, calls `e.stopPropagation()` so tapping it never flips cards or expands/collapses rows, respects Android media volume, and fails silently if TTS is unavailable.
* **Study Tab:** Shown on card front **only** when `word` is visible (never shown on front when `category === 'One-Word'` and `one_word_front_mode === 'meaning'`), and always shown next to `word` on card back. Calls `Speech.stop()` on card advance, rating, or screen unmount.
* **Mountain Tab:** Shown next to each word inside a group row (tapping speaks without toggling reveal). Calls `Speech.stop()` on screen unmount.
* **Library Tab (Word Detail):** Shown next to `word` in the Word Detail screen. Calls `Speech.stop()` on screen unmount / edit modal close.
* **Existing-DB & Backup Compatibility:** `tts_language` and `tts_rate` are seeded via `INSERT OR IGNORE` on DB init, resolved with safe fallback defaults in `settingsRepo`, and preserved/backfilled cleanly during 4-table Backup & Restore without breaking older backups.

## 6. Project Structure & Automation (`Makefile` + `eas.json`)

* **`eas.json`:** Must include `preview` profile with `"distribution": "internal"` and `"android": { "buildType": "apk" }`.
* **Root `Makefile`:**
* `make dev`: Starts Expo dev server (`npx expo start`) ready to scan via Expo Go on Android.
* `make test`: Runs TypeScript typecheck (`npx tsc --noEmit`) and Jest unit test suite (`npm test`).
* `make release`: Runs `eas build --platform android --profile preview --non-interactive --wait --json`, extracts the APK artifact URL, creates `releases/` if missing, and downloads the standalone APK to `releases/lexiflow-YYYYMMDD-HHMM.apk`.



## 7. Acceptance Criteria (Definition of Done)

1. `npx tsc --noEmit` passes with zero errors.
2. All Jest unit tests pass (SM-2 scheduling, Mountain group rollover & Smart Rotation, comma-token SQL filtering, dry-run & merge importer, backup/restore round-trip).
3. On a fresh install, the pre-bundled 1,249-word core collection auto-seeds cleanly in `serial_num` order (`1..1249`) without manual import; subsequent launches skip seeding in O(1), and re-importing `bcs_core_vocab_complete.json` via Settings reports 0 New and never alters SM-2/Mountain state.
4. Zero exam/BCS/test strings appear anywhere in app UI, `app.json`, or icons.
5. `make dev` launches Expo Go cleanly and `make release` is wired to output an `.apk` into `releases/`.
6. Offline Tap-to-Pronounce (`expo-speech`) speaks English words using persisted `tts_language` and `tts_rate` without flipping cards or expanding Mountain rows, stops audio cleanly on navigation/card change, and upgrades existing databases & older backups safely.
