# Project notes (AgriGrow – Farmer Portal)

Durable, non-obvious facts for the next session.

## Verification without a browser

`check_in_browser` is not available in this client, so visual checks are impossible.
Use these instead — both run headless with the real code:

```bash
npm run typecheck   # strict tsc, must stay clean
npm run build       # tsc + vite build
npm run smoke       # renders every page component with react-dom/server
npm run flow        # drives the service layer against an in-memory demo store
```

`npm run flow` is the important one: it seeds the demo farm, signs in, does a
product create/update/delete cycle, runs pricing + demand + scheme matching,
seeds the reference library and registers a new account. It catches real
data-layer regressions that a typecheck cannot.

**`npm run typecheck` does not cover `functions/`.** The Cloud Functions are a
separate package with their own `tsconfig.json`, so the root `tsc` never sees
them — they can be broken while every other check is green. Verify with:

```bash
cd functions && npm run build
```

(Run `npm install` in `functions/` first; its `node_modules` is not created by
the root install.)

## Security rules tests

`npm run test:rules` runs `rules-test/firestore.rules.test.mjs` against the
Firestore emulator, asserting the invariants the rules file states in comments.
It needs **Java** and `firebase-tools` — neither is installed on this machine, so
the suite cannot be executed here. `node scripts/check-rules-api.mjs` verifies
the test file's imports resolve without either. Do not report the rules suite as
passing unless it was actually run.

## Demo mode gotchas

- The app runs with no `VITE_FIREBASE_*` config against a browser-local store.
  Seeding happens in `ensureDemoSeed()`; the **demo sign-in account row** is
  separate and is created by `authService.ensureDemoAccount()`, called from
  `AppProvider`. If you add a new seed path, call it too or "Open the demo farm"
  fails with "email or password is incorrect".
- The demo store matches documents by `id` **or** `uid` (`rowMatchesId` in
  `src/services/db.ts`) because the seeded user document has a `uid` but no `id`.
  Don't "simplify" that back to `row.id === id`.
- `src/lib/firebase.ts` evaluates `window.location.origin` at module load, so any
  headless harness must stub `window.location` as well as `localStorage`.

## Conventions worth keeping

- Every screen reads through `src/services/db.ts` (`listDocs`, `createDoc`, …) so
  Firebase and demo modes cannot diverge. Never import the Firestore SDK in a page.
- Timestamps are epoch milliseconds (numbers), not Firestore Timestamps, so demo
  and Firestore data sort identically.
- Firestore rules read the `admin` **custom claim**; the `/app/admin` guard in the
  UI is convenience only. `functions/src/admin/setRole.ts` is the only writer.
- Indicative numbers (price, demand, scheme match) must always carry a source line
  and an explicit "indicative" label — the spec and the UI both depend on it.
- `dataMode` is `'firebase' | 'demo'` (not `'firestore'`). It is the switch for
  every data path; `ReferenceSource` is the separate "where did this reference
  row come from" label (`'firestore' | 'demo' | 'bundled'`) and is shown to users,
  so demo data must never be labelled live.
- Farmer points are **derived, never stored** (`src/lib/points.ts`): 10 per active
  listing + 50 per delivered order + 2 per profile-completion percent, 250 per
  level. There is no `points` collection — do not add one, or the dashboard and
  the sidebar will drift from the real records.
- The brand green `#26D153` cannot carry text (2.03:1 on white). It is
  decoration only — icons, fills, glows, chart series. White-on-green surfaces
  (buttons, active nav pill, mic) use `#0B8034` and large green headings use
  `#0E8F3B`; `#817D78` is non-text only. Changing these back breaks AA.
- Card layout uses the shared grid classes in `src/styles/index.css`:
  `.gg-grid-stats`, `.gg-grid-tiles`, `.gg-grid`, `.gg-grid-panels`. Each is
  `repeat(auto-fit, minmax(min(100%, <min>), <max>))`, so a row fills the width
  but no single card grows past "medium". Use them instead of an inline
  `gridTemplateColumns` — an inline `minmax(x, 1fr)` lets one card stretch to
  the full 1560px main width, which is what made cards feel oversized.
  Margins may stay inline (`style={{ marginTop: '1rem' }}`); the class carries
  the columns and gap.
- `table.gg` is `display: block; overflow-x: auto`, so wide tables scroll inside
  their card at every width rather than pushing the page sideways. That relies
  on panels having capped widths — do not remove either half.
- The sidebar's **Export / Import** entries are data export/import of the
  farmer's own records (`/app/export`, `/app/import` — CSV out, validated CSV
  in), not produce trade. `src/lib/csv.ts` holds the writer and the RFC 4180
  parser the importer uses.
