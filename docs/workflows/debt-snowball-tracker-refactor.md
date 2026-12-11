---
description: Debt Snowball Tracker-specific post-ESM-refactor reference and validation
---

# Debt Snowball Tracker — ESM Refactor Reference

This workflow documents the specific decisions made during the 2026 ES module conversion of the Debt Snowball Tracker. Use it when maintaining or extending the project.

## Source Layout (Post-Refactor)

```
src/
├── core/              # Pure logic — testable in Node.js
│   ├── constants.js
│   ├── date-utils.js
│   ├── pure-utils.js
│   ├── rollover.js
│   └── simulation.js
├── app/               # Browser bundle — DOM/HA dependent
│   ├── index.js       # Entry point: import './card.js'
│   ├── card.js        # DebtSnowballCard custom element
│   ├── state.js       # appState, initDomRefs
│   ├── header.js      # Version info
│   ├── template.js    # PANEL_CSS + PANEL_HTML
│   ├── storage.js     # HA backend persistence
│   ├── advance.js     # Month rollover
│   ├── modals.js      # Modal helpers
│   ├── events.js      # Event listeners
│   ├── render-modals.js
│   ├── render-checkpoints.js
│   ├── render-export.js
│   ├── render-budgets.js
│   ├── render-lists.js
│   ├── render-payment.js
│   ├── render-charts.js
│   └── render-support.js
```

## Import Rules

- **App modules import core logic** via `../core/<module>.js`
- **App modules import shared state** via `./state.js`
- **App modules import other app modules** via `./<module>.js`
- **Tests import core logic** via `tests/helpers.js` (re-exports from `src/core/`)
- **No re-export shims** — each module imports directly from the source

## Build Command

```bash
npm run build   # → node scripts/build-esbuild.js
```

Esbuild bundles `src/app/index.js` into `dist/debt-snowball-card.js` (IIFE format).

## Key Decisions

### Why No `pure.js` Re-Export Hub?

Initially created `src/app/pure.js` to re-export all `src/core/` functions. Deleted because:
- Misleading name (re-exported `appState` which is mutable, not pure)
- Unnecessary indirection — modules should import directly from source
- Made dependency graph opaque

### Why `src/core/` Instead of Flat `src/`?

Before: `src/date-utils.js` mixed with `src/app/*.js` — unclear which files were browser-only vs testable.

After: `src/core/` = pure/testable, `src/app/` = browser-specific. Boundary is explicit.

### Deleted Files

- `scripts/build.js` — concatenation script
- `scripts/prepare-esm.js` — generated fake entry point
- `scripts/split.js` — one-time seed script with hardcoded line numbers
- `src/app/pure.js` — re-export hub
- `src/app/pure-shim.js` — backward compat shim
- `src/app/state-shim.js` — backward compat shim

## Validation Commands

```bash
# Full validation
npm run build && npm test

# Build only
npm run build

# Tests only
npm test

# Individual test suites
npm run test:unit
npm run test:build
npm run test:dates
```

## When Adding a New Module

1. Place in correct directory:
   - Pure logic → `src/core/`
   - DOM/HA code → `src/app/`
2. Add `export` to every top-level function
3. Add `import` for every cross-module dependency
4. Run `npm run build && npm test` before committing
5. Update `docs/MODULAR_ARCHITECTURE.md` if architecture changed
