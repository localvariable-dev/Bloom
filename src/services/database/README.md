# BLOOM Database & Persistence Architecture

## Current State (Local-First MVP)

BLOOM runs **100% locally in the browser** with no backend server, cloud database, or external authentication.

All application state is persisted in `window.localStorage` under versioned keys (`bloom:v1:*`) via `src/services/storage/storageService.ts` and exposed to application state through `databaseService` (`src/services/database/databaseService.ts`).

## Why `databaseAdapter.ts` Exists

`databaseAdapter.ts` defines a clean interface separating UI components and React hooks from the underlying persistence mechanism.

When BLOOM is ready for a backend (e.g., PostgreSQL, Supabase, or a custom REST/GraphQL API):

1. Implement a new class conforming to `DatabaseAdapter` (or an async evolution of it) in `src/services/database/`.
2. Replace or wrap the `databaseService` export to call your API endpoints.
3. Add authentication and user-scoped data fetching at the service boundary—without rewriting feature components.

## Entities Covered

- `UserProfile` (`bloom:v1:profile`)
- `PeriodRecord[]` (`bloom:v1:cycles`)
- `SymptomRecord[]` (`bloom:v1:symptoms`)
- `DailyCheckIn[]` (`bloom:v1:checkins`)
- `JournalEntry[]` (`bloom:v1:journal`)
- `CommunityPost[]` & `CommunityComment[]` (`bloom:v1:community` — local demo mode only)
- `AppSettings` (`bloom:v1:settings`)
