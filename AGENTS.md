---
description: LexiFlow project context, non-negotiable engineering guardrails, and autonomous task-tracker execution rules.
---

# LexiFlow — Workspace Rules

## 1. Source of Truth
- **Spec:** `docs/requirements.md`
- **Architecture & SDK 58 Decisions:** `docs/architecture-notes.md`
- **Execution Queue:** `docs/task-tracker.md`

Use the installed **Superpowers** plugin for TDD, debugging, and verification discipline; follow this file for LexiFlow-specific constraints and autonomous execution.

## 2. Autonomous Task-Tracker Loop
When asked to develop or resume from `docs/task-tracker.md`:
1. Pick the first `[ ] TODO` (or `[~] IN PROGRESS`) task in sequential order (`T01` → `T30`).
2. Mark it `[~] IN PROGRESS` in `docs/task-tracker.md`.
3. Implement strictly the scoped files and acceptance criteria for that task.
4. Run the task's exact verification command(s) and confirm zero errors (load Node 22 via `nvm` if `node` is not on default `PATH`).
5. Mark the task `[x] DONE`, update the **Progress Summary** table, append a 1-line entry to the **Session Handoff Log**, and immediately proceed to the next `[ ] TODO` task without waiting for confirmation.
6. **Phase-End Git Commit:** When the final task of a Phase (`Phase 0`–`Phase 8`) is completed, run full verification (`make test`, or the phase's verification commands for Phase 0 before Jest is wired) to confirm zero errors and all tests pass, then stage all phase changes (including `docs/task-tracker.md`) and commit with a clear message (e.g., `feat(phase-1): implement SQLite WAL schema, domain engines, repos, and tests`). Never push to a remote unless explicitly asked.
7. Pause only for manual device checks (Expo Go / `eas login`) or unresolvable external blockers.

## 3. Non-Negotiable LexiFlow Guardrails

### Stealth Branding (Hard Constraint)
- **Zero** exam, test, BCS, PYQ, Barrons, Uttoron, or study-prep terms anywhere in `app/`, `src/`, `app.json`, `package.json`, icons, splash screen, tab labels, empty states, or input placeholders.
- User-imported dataset fields (`source`, `year`) are rendered neutrally as subtle metadata pills only.

### Stack, Runtime & Pinning
- **Offline-first Android app:** Zero backend, zero auth, zero telemetry, zero runtime network calls.
- **Node.js ≥ 22.13** (`.nvmrc` pinned to `22`) + **Expo SDK 58 (stable)** + **Expo Router** + **TypeScript (`strict: true`)**.
- Install all Expo/React Native packages exclusively via `npx expo install <pkg>` (never manually bump out of sync with SDK 58).
- Use standard `<Tabs>` from `expo-router` for full Light/Dark/System theme parity across Expo Go and EAS APK builds.
- Keep pure domain logic (`src/domain/*`) decoupled from React Native / `expo-sqlite` native bridges so Jest + `ts-jest` runs fast in Node (use Node 22 `node:sqlite` in `tests/helpers/sqliteTestAdapter.ts` for real SQL tests).

### `expo-sqlite` (WAL) & File APIs (SDK 58)
- Initialize SQLite via `<SQLiteProvider databaseName="lexiflow.db" onInit={initDatabase}>` with:
  `PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;`
- **Never use `withExclusiveTransactionAsync`** for operations relying on foreign keys (its isolated connection drops `PRAGMA foreign_keys = ON`). Use `withTransactionAsync` behind an app-level serialized write queue.
- **`expo-file-system`:** Use the modern `File` / `Paths` API (`import { File, Paths } from 'expo-file-system'`), never deprecated top-level legacy functions.
- **`expo-document-picker`:** Always pass `copyToCacheDirectory: true` and `type: ['application/json', 'text/plain', '*/*']`, then validate JSON in-app.

### Dataset, Schema & UI Invariants
- **Ordering:** Queue new cards strictly by `ORDER BY serial_num ASC, id ASC` (never lexicographic `serial` string sort).
- **Exact Comma-Token Filtering (`source`, `year`):** Canonicalize to `", "` on every write; query with SQL `instr(',' || replace(lower(coalesce(col, '')), ', ', ',') || ',', ',' || lower(trim(?)) || ',') > 0` (never `LIKE` or strict `=`) to prevent `"4th"` vs `"44th"` collisions and wildcard bugs.
- **Optional Arrays (`antonyms`, `synonyms`, `examples`):** Hide empty sections in UI; auto-skip Antonym MCQ when `antonyms` is `[]`; exclude target word + all its synonyms/antonyms from Quiz distractors.
- **Bangla UTF-8 Typography:** Render all `meaning_bn` via `<BanglaText>` with `lineHeight >= 1.65 * fontSize`, `includeFontPadding: true`, and no fixed-height vertical clipping.
- **Mountain Immutability:** On a `'new'` card's first SM-2 review, atomically assign `first_learned_at` and `mountain_group` using `COALESCE(...)` inside the same transaction as the SM-2 update and `review_logs` insert; never reassign existing groups later.
- **Non-Destructive Merge & 4-Table Backup:** JSON re-import unions arrays/tokens and fills blank meanings only—never touches SM-2 or Mountain columns. Backup/Restore validates `schema_version` and FK integrity before atomic FK-ordered delete/insert across all 4 tables.

## 4. Standard Commands
- `make dev` — Start Expo dev server for Expo Go on Android (`npx expo start`)
- `make test` — Run strict TypeScript check + Jest suite (`npx tsc --noEmit && npm test`)
- `make release` — Build Android preview APK via EAS cloud and save to `releases/lexiflow-YYYYMMDD-HHMM.apk`
