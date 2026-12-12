---
description: Safely refactor state structures without breaking existing user data
tags: [refactoring, data-migration, backward-compatibility, javascript]
---

# Backward-Compatibility Data Migration Workflow

## Context

When refactoring how data is stored (e.g., splitting one array into two, renaming fields, changing types), existing saved user data must continue to load correctly. A hard migration (requiring users to reset) is unacceptable for production tools.

## The Pattern: Load-Time Migration

Never mutate saved data on disk. Instead, migrate in memory during the **load** phase, then save the new format naturally on the next write.

## Steps

### 1. Identify Old → New Mapping

```
Old: recurringCosts = [{..., category: 'one-time', ...}, ...]
New: recurringCosts = [...]  // without one-time entries
     oneTimeCosts   = [...]  // one-time entries moved here
```

### 2. Add the New State Variable

```javascript
// 20-state.js
let recurringCosts = [];   // Monthly, quarterly, annual costs (NOT one-time)
let oneTimeCosts   = [];   // One-time expenses for the current month only
```

### 3. Add Migration Logic in the Loader

```javascript
// 30-storage.js — inside loadBackendData()
if (result.oneTimeCosts) {
    oneTimeCosts = result.oneTimeCosts;
} else {
    // Backward-compat: migrate from old format
    oneTimeCosts   = recurringCosts.filter(c => (c.category || 'other') === 'one-time');
    recurringCosts = recurringCosts.filter(c => (c.category || 'other') !== 'one-time');
}
```

### 4. Save the New Format

```javascript
// 30-storage.js — inside saveData()
config: {
    debts, recurringCosts, oneTimeCosts,  // new field included
    incomeEntries, checkpoints, ...
}
```

### 5. Defensive Filters in Core Logic

Even after migration, old data might reappear (test fixtures, manual imports, edge cases). Add defensive filters:

```javascript
// rollover.js — inside calculateMonthRollover()
const cleanRecurring = recurringCosts.filter(c => (c.category || 'other') !== 'one-time');
```

### 6. Update All Readers

Any code that reads the old structure must be updated:

| Before | After |
|--------|-------|
| `recurringCosts.filter(c => c.category !== 'one-time')` | Just use `recurringCosts` |
| `recurringCosts.find(c => c.id === id)` | Search both arrays |
| `recurringCosts.push({..., category: 'one-time'})` | `oneTimeCosts.push({...})` |

### 7. Test the Migration

```javascript
// rollover.test.js
const state = {
    recurringCosts: [
        { id: 'c1', name: 'Rent', amount: 1000, category: 'utility' },
    ],
    oneTimeCosts: [
        { id: 'c2', name: 'Gift', amount: 200 },
    ],
};
```

Also test the defensive filter works on "dirty" input:

```javascript
const dirtyState = {
    recurringCosts: [
        { id: 'c1', name: 'Rent', category: 'utility' },
        { id: 'c2', name: 'Gift', category: 'one-time' }, // should be stripped
    ],
    oneTimeCosts: [],
};
// Assert nextState.recurringCosts has only c1
```

## Checklist

- [ ] New state variable declared
- [ ] Load logic handles both old and new formats
- [ ] Save logic writes new format
- [ ] All readers updated (grep for old field/structure)
- [ ] Defensive filters added to core logic
- [ ] Tests cover both migrated and clean data
- [ ] Export/import includes new field
- [ ] Archive/reset logic handles new field

## Anti-Patterns

❌ **Don't** write a one-time migration script that mutates all saved data on disk — users might have offline copies, exported backups, or HA config snapshots that still use the old format.

❌ **Don't** assume the migration ran successfully — always defend against the old format reappearing.

❌ **Don't** remove support for the old format too quickly — keep the migration path for at least one major version cycle.
