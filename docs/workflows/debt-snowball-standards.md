---
description: Debt Snowball Tracker-specific coding standards and best practices
tags: [standards, guidelines, best-practices, debt-snowball]
---

# Debt Snowball Tracker Coding Standards

> See [general-coding-standards.md](./general-coding-standards.md) for shared rules (DRY, deprecation prevention, config management, SOLID).

## Debt Snowball-Specific Configuration

### Build System

This project uses esbuild for bundling. Configuration must reflect this:
- `jsconfig.json` uses `"moduleResolution": "bundler"` (correct for esbuild)
- `"module": "ES2022"` matches `"type": "module"` in package.json
- `npm run build` → bundles `src/app/index.js` → `dist/debt-snowball-card.js` (IIFE)

### HACS Distribution

Releases are published as GitHub releases with the built JS file as an asset:
- `scripts/release.sh` automates: test → build → tag → push → GitHub release
- `hacs.json` defines the HACS manifest
- Version bumps require updating `package.json` and creating a new git tag

---

## Code Review Checklist

Before submitting changes, verify:
- [ ] General standards checklist (see general-coding-standards.md)
- [ ] `jsconfig.json` uses `"moduleResolution": "bundler"`
- [ ] `npm run build` succeeds with no warnings
- [ ] `npm test` passes with 0 failures
