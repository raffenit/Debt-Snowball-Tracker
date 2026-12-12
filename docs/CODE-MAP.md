# Code map — feature → files

Find code by **symbol name**, not line numbers. See [playbooks/](./playbooks/README.md). Workspace: [Projects/docs/AGENT-INDEX.md](../../../docs/AGENT-INDEX.md).

Bundle entry: `src/app/card.js` → `DebtSnowballCard`. Output: `dist/debt-snowball-card.js`.

## Layout

| Area | Path | Role |
| --- | --- | --- |
| Pure logic (unit tested) | `src/core/` | Simulation, sanitize, backups, budgets, dates |
| HA / DOM panel | `src/app/` | Render, storage, events, modals, template |
| Tests | `tests/*.test.js` | `vitest` — mirror `src/core/` coverage |
| Panel shell | `src/app/template.js` | `PANEL_HTML`, `PANEL_CSS` |
| Version strings | `src/app/header.js` | `PANEL_VERSION`, `PANEL_BUILD_DATE` |

## Core (`src/core/`)

| Module | Key exports |
| --- | --- |
| `simulation.js` | `runSimulation`, `runSimulationWithWindfall`, `simulatePayoff`, `getStrategyOrder` |
| `health.js` | `sanitizeData`, `FIELD_SPECS`, `countRepairs` |
| `backups.js` | `filterBackupFields`, `validateBackupData`, `pickBackupSlot` |
| `rollover.js` | `calculateMonthRollover`, `buildRetroArchive` |
| `sanity.js` | `checkDataSanity` |
| `cash-flow.js` | `lowestCashFlowBalance`, `summarizeCashFlowEvents` |
| `card-expenses.js` | `syncCardExpenses`, `computeCardPayoffStatus`, `CARD_AUTOPAY_BUDGET_ID` |
| `budgets.js` | `budgetsForView`, `budgetAmountForMonth`, `reorderBudgets` |
| `date-utils.js` | `currentMonthKey`, `generateRecurringIncomeForMonth`, `addMonthsToKey` |
| `pure-utils.js` | `escHtml`, `formatMoney`, `calcAutoMin` |
| `constants.js` | `STORE_URL_PATH`, `DEFAULT_STRATEGY`, `MAX_SIMULATION_MONTHS` |

## App (`src/app/`)

| Module | Key exports |
| --- | --- |
| `storage.js` | `loadBackendData`, `saveData`, `saveDataAndRender`, `saveArchiveEdit`, `buildSavePayload` |
| `state.js` | `appState`, `initDomRefs` |
| `index.js` | Card bootstrap (imports card) |
| `events.js` | `setupEventListeners` |
| `render-modals.js` | `openDebtModal`, `payoffDebt`, `saveDebt`, `renderUI`, toasts |
| `render-payment.js` | `runSimulation`, `renderPaymentPlan`, `renderVisualization` |
| `render-lists.js` | `renderDebtsList`, `renderIncomeList`, `renderRecurringCostsList` |
| `render-budgets.js` | `renderSpendingBudgets`, budget/expense modals |
| `render-export.js` | `exportData`, `importData`, `BACKUP_FIELDS` (via backup export paths) |
| `render-support.js` | `calcWindfall`, `applyWindfall`, `launchConfetti` |
| `advance.js` | `advanceToNextMonth` |
| `error-report.js` | `reportError`, `initErrorReporting` |
| `modals.js` | Archive modal, `showDataHealthModal` |

## Tests

| Suite | Covers |
| --- | --- |
| `tests/health.test.js` | `sanitizeData`, repairs |
| `tests/backups.test.js` | `filterBackupFields` |
| `tests/rollover.test.js` | Month rollover |
| `tests/app.test.js`, `app.extended.test.js` | Integration-style app behavior |
| `tests/build.test.js` | Bundle exists after build |

Run: `npm test`. Single suite: `npx vitest run tests/<name>.test.js`.
Mutation testing: `npm run test:mutation` (Stryker, `src/core/` only — report
in `reports/mutation/mutation.html`).

## Maintenance

New persisted fields: register in `buildSavePayload`, `FIELD_SPECS`, `filterBackupFields` / `BACKUP_FIELDS` (see [AGENTS.md](../AGENTS.md)). Update this map when adding a new `src/core/` or major `src/app/` module.
