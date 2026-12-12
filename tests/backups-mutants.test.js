// Mutation-killer tests for src/core/backups.js
import { test, describe } from 'vitest';
import assert from 'node:assert/strict';
import {
    pickBackupSlot,
    validateBackupData,
    filterBackupFields,
} from '../src/core/backups.js';

const MK = '2026-8'; // September 2026, 0-indexed → html '2026-09'

describe('pickBackupSlot', () => {
    test('returns null for empty or missing slot lists', () => {
        assert.equal(pickBackupSlot([]), null);
        assert.equal(pickBackupSlot(undefined), null);
        assert.equal(pickBackupSlot(null), null);
    });

    test('first empty slot wins even when filled slots exist', () => {
        const slots = [
            { path: '/a', cfg: null },
            { path: '/b', cfg: { _meta: { savedAt: '2026-01-01T00:00:00Z' } } },
        ];
        assert.equal(pickBackupSlot(slots), '/a');
    });

    test('oldest backup by savedAt is overwritten when all slots are full', () => {
        const slots = [
            { path: '/new', cfg: { _meta: { savedAt: '2026-03-01T00:00:00Z' } } },
            { path: '/old', cfg: { _meta: { savedAt: '2026-01-01T00:00:00Z' } } },
            { path: '/mid', cfg: { _meta: { savedAt: '2026-02-01T00:00:00Z' } } },
        ];
        assert.equal(pickBackupSlot(slots), '/old');
    });

    test('unparseable savedAt counts as oldest', () => {
        const slots = [
            { path: '/bad', cfg: { _meta: { savedAt: 'not-a-date' } } },
            { path: '/good', cfg: { _meta: { savedAt: '2026-01-01T00:00:00Z' } } },
        ];
        assert.equal(pickBackupSlot(slots), '/bad');
    });
});

describe('validateBackupData', () => {
    test('returns an error string for unrecognizable payloads', () => {
        assert.equal(typeof validateBackupData({ foo: 1 }), 'string');
        assert.equal(typeof validateBackupData(null), 'string');
        assert.equal(typeof validateBackupData('x'), 'string');
    });

    test('returns null for a usable payload', () => {
        assert.equal(validateBackupData({ debts: [], paidMonth: MK }), null);
    });
});

describe('filterBackupFields — month scoping', () => {
    test('paidStatus and minPayOverrides only apply for the backup month', () => {
        const current = filterBackupFields({
            paidMonth: MK, paidStatus: { e1: true }, minPayOverrides: { d1: 50 },
        }, MK);
        assert.deepEqual(current.paidStatus, { e1: true });
        assert.deepEqual(current.minPayOverrides, { d1: 50 });

        const stale = filterBackupFields({
            paidMonth: '2026-7', paidStatus: { e1: true }, minPayOverrides: { d1: 50 },
        }, MK);
        assert.deepEqual(stale.paidStatus, {});
        assert.deepEqual(stale.minPayOverrides, {});
    });

    test('one-time costs are filtered by addedMonth', () => {
        const fields = filterBackupFields({
            oneTimeCosts: [
                { id: 'a', addedMonth: MK, amount: 10 },
                { id: 'b', addedMonth: '2026-7', amount: 20 },
                { id: 'c', amount: 30 }, // no addedMonth → dropped
            ],
        }, MK);
        assert.deepEqual(fields.oneTimeCosts.map(c => c.id), ['a']);
    });

    test('one-time income is filtered by date prefix; recurring income always kept', () => {
        const fields = filterBackupFields({
            incomeEntries: [
                { id: 'ot-in', scheduleType: 'one-time', date: '2026-09-15', amount: 1 },
                { id: 'ot-out', scheduleType: 'one-time', date: '2026-08-15', amount: 2 },
                { id: 'rec', scheduleType: 'monthly', date: '2026-01-01', amount: 3 },
                { id: 'legacy', date: '2026-08-01', amount: 4 }, // no scheduleType → kept
            ],
        }, MK);
        assert.deepEqual(
            fields.incomeEntries.map(e => e.id).sort(),
            ['legacy', 'ot-in', 'rec'],
        );
    });

    test('budget expenses keep autoCard, undated, and in-month dates only', () => {
        const fields = filterBackupFields({
            spendingBudgets: [{
                id: 'b1',
                expenses: [
                    { id: 'auto', autoCard: true, date: '2020-01-01', amount: 1 },
                    { id: 'undated', amount: 2 },
                    { id: 'in', date: '2026-09-10', amount: 3 },
                    { id: 'out', date: '2026-08-10', amount: 4 },
                ],
            }],
        }, MK);
        assert.deepEqual(
            fields.spendingBudgets[0].expenses.map(e => e.id).sort(),
            ['auto', 'in', 'undated'],
        );
    });
});

describe('filterBackupFields — scalar fields', () => {
    test('missing list/object fields default to empty containers', () => {
        const fields = filterBackupFields({}, MK);
        assert.deepEqual(fields.debts, []);
        assert.deepEqual(fields.recurringCosts, []);
        assert.deepEqual(fields.checkpoints, []);
        assert.deepEqual(fields.cardExpenseSkips, []);
        assert.deepEqual(fields.acknowledgedAlerts, []);
        assert.deepEqual(fields.monthlyArchives, []);
        assert.deepEqual(fields.expenseDefaults, {});
        assert.equal(fields.startingBalance, 0);
    });

    test('invalid strategy falls back to snowball; avalanche passes through', () => {
        assert.equal(filterBackupFields({ strategy: 'bogus' }, MK).strategy, 'snowball');
        assert.equal(filterBackupFields({ strategy: 'avalanche' }, MK).strategy, 'avalanche');
        assert.equal(filterBackupFields({ strategy: 'snowball' }, MK).strategy, 'snowball');
    });

    test('includeMortgageOnTimeline requires strict true', () => {
        assert.equal(filterBackupFields({ includeMortgageOnTimeline: true }, MK).includeMortgageOnTimeline, true);
        assert.equal(filterBackupFields({ includeMortgageOnTimeline: 1 }, MK).includeMortgageOnTimeline, false);
        assert.equal(filterBackupFields({ includeMortgageOnTimeline: 'yes' }, MK).includeMortgageOnTimeline, false);
        assert.equal(filterBackupFields({}, MK).includeMortgageOnTimeline, false);
    });

    test('showMortgage is false only when explicitly false', () => {
        assert.equal(filterBackupFields({ showMortgage: false }, MK).showMortgage, false);
        assert.equal(filterBackupFields({ showMortgage: 0 }, MK).showMortgage, true);
        assert.equal(filterBackupFields({}, MK).showMortgage, true);
    });

    test('babySteps must be a plain object', () => {
        assert.deepEqual(filterBackupFields({ babySteps: 'nope' }, MK).babySteps, {});
        assert.deepEqual(filterBackupFields({ babySteps: 42 }, MK).babySteps, {});
        assert.deepEqual(filterBackupFields({ babySteps: { snowball: true } }, MK).babySteps, { snowball: true });
        assert.deepEqual(filterBackupFields({}, MK).babySteps, {});
    });
});

describe('filterBackupFields — legacy monthlyBudget migration', () => {
    test('migrates a bare monthlyBudget into a dated income entry', () => {
        const fields = filterBackupFields({ monthlyBudget: 5000 }, MK);
        assert.equal(fields.incomeEntries.length, 1);
        const entry = fields.incomeEntries[0];
        assert.equal(entry.label, 'Monthly Budget (migrated)');
        assert.equal(entry.amount, 5000);
        assert.ok(entry.id, 'migrated entry needs an id');
        const now = new Date();
        const expectedDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
        assert.equal(entry.date, expectedDate);
    });

    test('does not migrate when incomeEntries already exist', () => {
        const fields = filterBackupFields({
            monthlyBudget: 5000,
            incomeEntries: [{ id: 'x', amount: 1 }],
        }, MK);
        assert.equal(fields.incomeEntries.length, 1);
        assert.equal(fields.incomeEntries[0].id, 'x');
    });
});
