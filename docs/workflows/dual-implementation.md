---
description: Managing shared JS logic between Node.js tests and browser bundle with a bundler
tags: [javascript, testing, build, architecture, es-modules]
---

# Shared Logic Between Node and Browser

## Context

Projects that share logic between Node.js tests and a browser bundle have two options:

**Old approach (avoid):** Duplicate the logic — one copy in `src/*.js` for tests, another inline in `src/app/*.js` for the browser bundle. This causes drift and maintenance pain.

**Correct approach:** Maintain a single implementation in `src/core/*.js` (or `src/*.js`). Browser modules in `src/app/*.js` import directly from the shared source. A bundler (esbuild, rollup, webpack) resolves the imports and emits a single self-contained file for the browser.

## Architecture (Debt Snowball Tracker)

```
src/
├── core/              # Single source of truth — pure, testable logic
│   ├── date-utils.js
│   ├── pure-utils.js
│   ├── simulation.js
│   └── rollover.js
└── app/               # Browser bundle — imports from core/
    ├── index.js
    ├── card.js
    ├── storage.js      # import { calculateMonthRollover } from '../core/rollover.js'
    └── render-*.js     # import { formatMoney } from '../core/pure-utils.js'
```

## Rules

### 1. Never Duplicate Logic

If you need a function in both test and browser contexts, put it in `src/core/`. Both test files and browser modules import from there.

### 2. Never Create Re-Export Shims

Do NOT create `src/app/pure.js` that does `export * from '../core/pure-utils.js'`. It adds indirection, hides the real dependency, and creates confusion. Each module should import directly from the source.

**Bad:**
```js
// src/app/pure.js — confusing middleman
export { formatMoney } from '../core/pure-utils.js';

// src/app/storage.js — opaque dependency
import { formatMoney } from './pure.js';
```

**Good:**
```js
// src/app/storage.js — direct, transparent
import { formatMoney } from '../core/pure-utils.js';
```

### 3. Run Build + Tests After Any Core Change

```bash
npm run build   # Bundles src/app/ → dist/ via esbuild
npm test        # Runs all test suites
```

The build test validates that the bundled dist file:
- Is syntactically valid JavaScript
- Contains key functions from each module
- Has no unresolved imports

### 4. Keep Core Pure

`src/core/` modules must have zero DOM dependencies, zero HA API calls, zero browser globals. They should run in Node.js without any mocks. This is what makes them safely shareable.

## Testing Checklist

- [ ] New logic added to `src/core/` (not duplicated in `src/app/`)
- [ ] Browser modules import from `../core/` directly
- [ ] No re-export shims created
- [ ] `npm run build` succeeds
- [ ] `npm test` passes (all suites)
- [ ] Core modules remain pure (no DOM/HA dependencies)

