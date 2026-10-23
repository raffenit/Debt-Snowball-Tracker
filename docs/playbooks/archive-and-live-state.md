# Playbook — archive vs live month

## Invariant

Archive browsing must **not** mutate live `appState.debts` / `spendingBudgets`.

## Symbols

| Concern | File | Search |
| --- | --- | --- |
| Archive save routing | `src/app/storage.js` | `saveDataAndRender`, `saveArchiveEdit`, `viewingArchiveIndex` |
| Block payoff/edit in archive | `src/app/render-modals.js` | archive checks on modals, `payoffDebt` |
| Retro snapshot | `src/core/rollover.js` | `buildRetroArchive` |

## Tests

`tests/app.extended.test.js`, `tests/rollover.test.js` — extend when changing archive rules.
