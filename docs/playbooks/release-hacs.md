# Playbook — HACS release

1. Bump version in **`package.json`** and **`src/app/header.js`** (`PANEL_VERSION`, `PANEL_BUILD_DATE`) — never `npm version` alone.
2. `npm test` then `npm run build` (`tests/build.test.js` checks bundle).
3. `npm run release` — see workspace [`.devin/workflows/hacs-deployment.md`](../../../../.devin/workflows/hacs-deployment.md).

Find version exports: [CODE-MAP.md](../CODE-MAP.md) → `header.js`.
