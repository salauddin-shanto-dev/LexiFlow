# LexiFlow — Architecture & Engineering Notes

Pre-implementation engineering analysis validating [requirements.md](file:///home/salauddin-shanto/projects/LexiFlow/docs/requirements.md) against Expo SDK 58 and an audit of [bcs_core_vocab_complete.json](file:///home/salauddin-shanto/projects/LexiFlow/dataset/bcs_core_vocab_complete.json).

---

## 1. Expo SDK 58 Stack Validation & Android Guardrails

### Verified Compatibility
- **Runtime Baseline:** Expo SDK 58 (stable) ships with **React Native 0.88**, **React 19.3.0**, Android `compileSdkVersion = 37`, `targetSdkVersion = 36`, and requires **Node.js ≥ 22.13** (local `nvm` has `v22.14.0`; pin `.nvmrc` to `22` so builds never fall back to Node 20).
- **Expo Go Parity:** Every required native package (`expo-router`, `expo-sqlite`, `expo-document-picker`, `expo-file-system`, `expo-sharing`, `expo-haptics`, `expo-speech`, `@expo/vector-icons`, `react-native-safe-area-context`) is a core Expo Go module. Zero custom native code or config plugins are needed.
- **Standalone APK Distribution:** EAS Build `preview` profile with `"distribution": "internal"` and `"android": { "buildType": "apk" }` produces an installable `.apk` in the cloud with zero local Android Studio / Gradle dependency.

### Package Pinning & SDK 58 Pitfalls to Watch
1. **Strict SDK Version Alignment:** Install all Expo and RN packages exclusively via `npx expo install <pkg>` and verify with `npx expo-doctor@latest`. Never manually bump `react`, `react-native`, or `expo-*` versions out of sync with SDK 58.
2. **`expo-file-system` Modern API (Breaking Change since SDK 54):**
   - Legacy functions (`readAsStringAsync`, `writeAsStringAsync`, `documentDirectory`) are deprecated and moved to `expo-file-system/legacy`.
   - Use the modern object-oriented API: `import { File, Paths } from 'expo-file-system'`.
   - Import reading: `await new File(asset.uri).text()`.
   - Backup export: `const file = new File(Paths.cache, filename); file.write(payload); await Sharing.shareAsync(file.uri, { mimeType: 'application/json' });`.
3. **`expo-document-picker` Android SAF Gotchas:**
   - Always pass `copyToCacheDirectory: true` so `expo-file-system` can read the file without Android Scoped Storage `content://` URI failures.
   - Pass `type: ['application/json', 'text/plain', '*/*']` (many Android file managers label `.json` as `application/octet-stream` and gray it out if restricted solely to `application/json`), then validate `.json` / JSON syntax in app code.
4. **`expo-sqlite` WAL Mode & Transaction Isolation:**
   - Initialize via `<SQLiteProvider databaseName="lexiflow.db" onInit={initDb}>` in root `app/_layout.tsx` to avoid leaked handles and `SQLITE_BUSY` errors across Expo Go Fast Refresh reloads.
   - Execute on init:
     ```sql
     PRAGMA journal_mode = WAL;
     PRAGMA foreign_keys = ON;
     PRAGMA busy_timeout = 5000;
     ```
   - **Critical Foreign-Key Caveat:** `withExclusiveTransactionAsync` spawns an isolated SQLite connection where `PRAGMA foreign_keys = ON` does **not** carry over (and cannot be enabled inside an active transaction). Use `withTransactionAsync` on the primary connection (guarded by an app-level async write queue/mutex) for all multi-step writes, word deletions (`ON DELETE CASCADE`), and 4-table backup restores.
5. **Expo Router Tabs:** Use standard `<Tabs>` from `expo-router` (rather than `expo-router/native-tabs`) so custom Light/Dark/System Notion/Linear tokens render identically across Expo Go and standalone Android APKs.
6. **R8 Enabled by Default (SDK 58 Android Release):** Release APKs have R8 shrinking enabled by default. Keep JSON serialization/validation explicit (no reflection-dependent libraries) and smoke-test the first EAS preview APK on a physical Android device.
7. **Testable Architecture:** Keep SM-2 math, Mountain rotation/group assignment, comma-token SQL builders, JSON dry-run/merge logic, and backup validators in pure TypeScript modules decoupled from React Native / `expo-sqlite` native bridges so Jest + `ts-jest` runs fast in Node.

---

## 2. Dataset Audit & Edge-Case Decisions

Audit of [bcs_core_vocab_complete.json](file:///home/salauddin-shanto/projects/LexiFlow/dataset/bcs_core_vocab_complete.json):
- **1,249 rows**, 100% conforming to the 11-field schema; **0** `word_normalized` duplicates; **0** `letter` mismatches.
- `serial`: `"0001"`–`"1249"` (contiguous, all 4-digit numeric strings).
- `category`: `Synonym/Antonym` (986), `One-Word` (263). Quick Add introduces `Editorial`.
- `word`: 12 multi-word entries (`"Maiden speech"`, `"Nota bene"`, etc.) and 5 hyphenated entries (`"Cul-de-sac"`, `"Dilly-dally"`, etc.).
- `antonyms`: **125 rows (10.0%)** are `[]`. (`synonyms` and `examples` have 0 empty rows in the initial file, but Quick Add / future imports may omit them.)
- `source`: 167 multi-value rows; 4 unique tokens (`Uttoron (Syn/Ant)`, `Barrons 333`, `PYQ`, `Uttoron (One-Word)`).
- `year`: **927 rows (74.2%)** are `null`; 322 non-null; 38 multi-value rows; 40 unique tokens (`10th BCS`–`50th BCS`, excluding `19th BCS`).
- `meaning_bn`: **1,138 / 1,249 rows (91.1%)** contain Bangla conjuncts (`U+09CD` hasanta); max length 72 chars.

### Locked-In Edge-Case Rules

1. **`serial_num` vs 4-Digit `serial` Strings**
   - Store both `serial TEXT NOT NULL` (display) and `serial_num INTEGER NOT NULL` (ordering).
   - Queue new cards strictly with `ORDER BY serial_num ASC, id ASC` (backed by `idx_vocab_status_serial`). This remains exact past 9,999 entries where lexicographic string ordering fails (`"10000" < "9999"`).
   - Quick Add assigns `nextNum = COALESCE(MAX(serial_num), 0) + 1` and `serial = String(nextNum).padStart(4, '0')`.

2. **Comma-Separated `source` and `year` Exact Token Matching**
   - **Canonicalize on every write** (import, merge, Quick Add, edit, restore): split by `,`, trim each token, deduplicate case-insensitively (preserving first-seen casing), and join with `", "` (or `null` when empty).
   - **SQL exact token filter using `instr()` (never `LIKE`):**
     ```sql
     instr(',' || replace(lower(coalesce(year, '')), ', ', ',') || ',', ',' || lower(trim(?)) || ',') > 0
     ```
     - Prevents `"4th"` from matching `"44th"` (`,4th,` ≠ `,44th,`).
     - Preserves internal spaces and punctuation (`"Uttoron (Syn/Ant)"`, `"40th BCS"`).
     - Immune to SQL `LIKE` wildcard characters (`%`, `_`).

3. **Empty `antonyms` (and Optional Arrays) in UI & Quiz MCQ**
   - **UI:** Hide `Synonyms`, `Antonyms`, and `Examples` sections completely whenever the respective array is empty.
   - **Quiz MCQ:**
     - Antonym MCQ mode queries only rows where `antonyms_json != '[]'`.
     - Mixed MCQ mode dynamically selects from eligible types for each target word (`meaning`, plus `synonym` if non-empty, plus `antonym` if non-empty).
     - Distractors (3 per question) are drawn from `vocab`, normalized (`trim().toLowerCase()`), deduplicated against each other, and strictly exclude the target word, the correct answer, and all of the target word's own `synonyms` and `antonyms`.

4. **Bangla UTF-8 Conjunct Rendering on Android**
   - Render all `meaning_bn` text via a dedicated `<BanglaText>` / `textStyles.bangla` component/token.
   - Enforce `lineHeight: Math.ceil(fontSize * 1.65)` (strictly `≥ 1.6x`, e.g., `16px → 27px`, `18px → 30px`) and explicit `includeFontPadding: true` on Android.
   - Never apply fixed `height` or tight vertical clipping (`overflow: 'hidden'`) to containers holding Bangla text so top/bottom matras and stacked conjuncts never clip. Rely on Android's native `Noto Sans Bengali` system fallback (zero bundled font overhead).

5. **Atomic `mountain_group` Assignment & SM-2 Session Semantics**
   - On a `'new'` card's first SM-2 review, execute inside one `withTransactionAsync`:
     1. Read `mountain_group_size` (default `15`, clamped `≥ 1`).
     2. Query the highest existing group: `SELECT mountain_group, COUNT(*) AS cnt FROM vocab WHERE mountain_group IS NOT NULL GROUP BY mountain_group ORDER BY mountain_group DESC LIMIT 1`.
     3. Assign `1` if none exists; reuse `mountain_group` if `cnt < mountain_group_size`; otherwise `mountain_group + 1`.
     4. Update `vocab` using `first_learned_at = COALESCE(first_learned_at, ?)` and `mountain_group = COALESCE(mountain_group, ?)` so group membership is immutable once assigned (even if `Again` is tapped, words are deleted from older groups, or `mountain_group_size` is later changed).
     5. Insert into `review_logs (vocab_id, mode, rating, reviewed_at)`.
   - **`Again` rating:** Persist `due_at = now + 10 minutes` in SQLite AND re-queue the card at the end of the active in-memory Study session queue for immediate same-session re-drill.
   - **Daily boundaries & Smart Rotation:** Compute `newWordsLearnedToday` and `mountain_sessions.session_date` (`YYYY-MM-DD`) in **local device time**. Smart Rotation deterministically selects the 4 highest-numbered groups plus 5 older groups via a local-date-seeded offset `(localDayIndex * 5) % olderGroups.length` (wrapping without duplicates), keeping the selection stable all day.

6. **Non-Destructive JSON Re-Import Merging & 4-Table Backup/Restore**
   - **JSON Importer:**
     - Deduplicate within the incoming file first by `word_normalized = word.trim().toLowerCase().replace(/\s+/g, ' ')`.
     - Dry-run computes exact **New**, **Merged**, and **Skipped** (plus any invalid rows) before user confirmation.
     - Transactional merge unions `synonyms`, `antonyms`, `examples`, `source` tokens, and `year` tokens case-insensitively (preserving existing order/casing), fills only blank `meaning_en` / `meaning_bn`, and **never** alters SM-2 or Mountain columns.
   - **Backup & Restore:**
     - Envelope: `{ app: "LexiFlow", schema_version: 1, exported_at, tables: { vocab, review_logs, mountain_sessions, settings } }`.
     - Validate JSON structure, `schema_version <= CURRENT_SCHEMA_VERSION`, and FK integrity (`review_logs.vocab_id ∈ vocab.id`) before mutating the DB.
     - Restore atomically inside `withTransactionAsync`: delete in FK-safe order (`review_logs` → `mountain_sessions` → `vocab` → `settings`), insert in reverse order preserving explicit `id`s (which advances SQLite `sqlite_sequence`), and backfill any missing default `settings` keys.

7. **Stealth Branding Boundary**
   - App name (`LexiFlow`), `app.json` metadata/slug/package (`com.lexiflow.app`), icons, splash screen, tab labels, empty states, and input placeholders (e.g., `"Tag / Edition (optional)"` instead of exam labels) must contain **zero** exam/BCS/test copy.
   - User-imported dataset fields (`source`, `year`) are rendered neutrally as subtle metadata pills.

8. **Pre-Bundled Core Lexicon Seeding (Zero-Setup First Launch)**
   - **Stealth Asset Path:** Copy `dataset/bcs_core_vocab_complete.json` (~795 KB raw, ~180 KB compressed in APK) to `assets/data/core_lexicon.json` so neither `src/` nor `app/` contains `bcs` in any import path or identifier. Metro bundles static JSON imports natively with zero extra native dependencies and identical behavior across Expo Go and EAS Android APKs.
   - **Idempotent Version-Gated Migration (`core_seed_version`):**
     - Seed `settings.core_seed_version = '0'` in `DEFAULT_SETTINGS_ENTRIES`, and define `CURRENT_CORE_SEED_VERSION = 1`.
     - Inside `initDatabase(db)` (executed once by `<SQLiteProvider onInit={initDatabase}>` before screens mount), check `core_seed_version`.
     - When `core_seed_version < CURRENT_CORE_SEED_VERSION`: run `dryRunImport` + `commitImportBatch` (using the exact same non-destructive merge pipeline) against the bundled `core_lexicon.json`, then set `core_seed_version = '1'` atomically inside the same `withTransactionAsync` transaction.
   - **Invariants Preserved:**
     - **Fresh install:** All 1,249 words are ready immediately on first open in `serial_num` order (`1..1249`).
     - **Existing install upgrade:** Non-destructive merge fills only missing words/fields and never alters SM-2 or Mountain state.
     - **Subsequent launches:** O(1) setting check skips seeding instantly; words the user intentionally deletes stay deleted.
     - **Backup/Restore:** `restoreAllTables` preserves `core_seed_version` from the backup (and sets it to `CURRENT_CORE_SEED_VERSION` if restoring an older v1 backup that predates the key) so restored databases never unexpectedly re-seed.

9. **100% Offline Tap-to-Pronounce Audio (`expo-speech`)**
   - **Expo Go & APK Parity:** `expo-speech` ships in Expo Go and uses Android's built-in offline `TextToSpeech` engine with zero network calls, zero extra permissions, and zero config plugins. Install strictly via `npx expo install expo-speech`.
   - **Existing-DB Migration & Backup Safety:**
     - Add `['tts_language', 'en-US']` and `['tts_rate', '0.9']` to `DEFAULT_SETTINGS_ENTRIES` in `src/db/schema.ts` (applied via `INSERT OR IGNORE` in `initDatabase` so existing on-device databases receive the new keys automatically without wiping user settings).
     - `src/db/repositories/settingsRepo.ts` validates and falls back safely to `'en-US'` and `0.9` (clamped to `[0.5, 1.5]`) if keys are absent or malformed.
     - `restoreAllTables` in `src/db/repositories/dataRepo.ts` backfills missing `DEFAULT_SETTINGS_ENTRIES` via `INSERT OR IGNORE`, ensuring older v1 backups that predate `tts_language`/`tts_rate` restore cleanly without errors.
   - **Touch Isolation & Non-Overlapping Playback:**
     - Keep speech option normalization and safe `speakWord` / `stopSpeaking` wrappers in `src/domain/speech.ts` (unit-testable in Node via mocked `expo-speech`).
     - `<SpeakButton />` always calls `Speech.stop()` before `Speech.speak(text, { language, rate })` inside a `try/catch` (failing silently if TTS is unavailable and naturally respecting Android media volume).
     - On press, `<SpeakButton />` invokes `e.stopPropagation()` so tapping the speaker inside a pressable flashcard or Mountain row never flips the card or expands/collapses the row.
   - **Audio Lifecycle Cleanup:**
     - Call `stopSpeaking()` (`Speech.stop()`) on Study card advance/rating/unmount, Mountain group screen unmount, and Word Detail screen unmount / modal close so audio never bleeds across cards or screens.
     - On Study card front, render `<SpeakButton />` **only** when `word` is shown (never when `category === 'One-Word'` and `one_word_front_mode === 'meaning'`).

---

## 3. Confirmed `Makefile` & `eas.json` Specification

### `eas.json`
```json
{
  "cli": {
    "version": ">= 12.0.0",
    "appVersionSource": "local"
  },
  "build": {
    "preview": {
      "distribution": "internal",
      "android": {
        "buildType": "apk"
      }
    },
    "production": {
      "android": {
        "buildType": "app-bundle"
      }
    }
  }
}
```

### Root `Makefile`
```makefile
SHELL := /usr/bin/env bash
.PHONY: dev test release

RELEASES_DIR := releases

dev:
	npx expo start

test:
	npx tsc --noEmit
	npm test

release:
	@set -euo pipefail; \
	command -v jq >/dev/null 2>&1 || { echo "Error: jq is required"; exit 1; }; \
	command -v curl >/dev/null 2>&1 || { echo "Error: curl is required"; exit 1; }; \
	EAS_CMD="eas"; \
	if ! command -v eas >/dev/null 2>&1; then EAS_CMD="npx --yes eas-cli"; fi; \
	echo "Starting EAS cloud Android preview APK build..."; \
	BUILD_JSON=$$($$EAS_CMD build --platform android --profile preview --non-interactive --wait --json); \
	APK_URL=$$(printf '%s' "$$BUILD_JSON" | jq -r '(if type == "array" then .[0] else . end) | .artifacts.buildUrl // empty'); \
	if [ -z "$$APK_URL" ]; then \
		echo "Error: Could not extract artifacts.buildUrl from EAS build output."; \
		exit 1; \
	fi; \
	mkdir -p $(RELEASES_DIR); \
	TIMESTAMP=$$(date +%Y%m%d-%H%M); \
	OUT_FILE="$(RELEASES_DIR)/lexiflow-$$TIMESTAMP.apk"; \
	echo "Downloading APK to $$OUT_FILE..."; \
	curl -fSL "$$APK_URL" -o "$$OUT_FILE"; \
	echo "Release APK saved: $$OUT_FILE"
```

**Implementation Notes on `make release`:**
- Handles both array (`[...]`) and object (`{...}`) JSON outputs from different `eas-cli` versions via `jq`.
- Keeps `stderr` separate from `stdout` so EAS progress logs do not corrupt `BUILD_JSON`.
- Uses `curl -fSL` so HTTP errors fail the target rather than saving an error HTML page as an `.apk`.
- Falls back to `npx --yes eas-cli` if `eas` is not installed globally.
- Add `releases/*.apk` to `.gitignore` so binary artifacts are never committed.
