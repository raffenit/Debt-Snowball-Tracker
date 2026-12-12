// Mutation-killer tests for src/core/rollover.js
import { test, describe } from 'vitest';
import assert from 'node:assert/strict';
import { calculateMonthRollover, buildRetroArchive } from '../src/core/rollover.js';

const emptyState = {
    debts: [], recurringCosts: [], oneTimeCosts: [], incomeEntries: [],
    checkpoints: [], startingBalance: 0, paidStatus: {}, spendingBudgets: [],
};

describe('calculateMonthRollover — empty/minimal state', () => {
    test('produces a well-formed archive and next state', () => {
        const { archive, nextState } = calculateMonthRollover(
            { ...emptyState }, '2026-8', '2026-9');

        assert.equal(archive.month, '2026-8');
        assert.deepEqual(archive.debts, []);
        assert.deepEqual(archive.checkpoints, []);
        assert.deepEqual(archive.spendingBudgets, []);
        assert.equal(archive.totalIncome, 0);
        assert.equal(archive.totalCosts, 0);
        assert.equal(archive.finalBalance, 0);

        assert.deepEqual(nextState.oneTimeCosts, []);
        assert.deepEqual(nextState.paidStatus, {});
        assert.deepEqual(nextState.minPayOverrides, {});
        assert.equal(nextState.startingBalance, 0);
        assert.equal(nextState.checkpoints.length, 1);
        assert.equal(nextState.checkpoints[0].day, 1);
        assert.equal(nextState.checkpoints[0].amount, 0);
        assert.equal(nextState.checkpoints[0].autoRollover, true);
        assert.ok(nextState.checkpoints[0].id.startsWith('cp_'));
    });
});

describe('calculateMonthRollover — balance math', () => {
    test('zero-balance debts without overrides do not absorb the snowball extra', () => {
        // d1 owes nothing and has no override → excluded from payoff order.
        // d2 should receive minPay + the entire extra, not just its min.
        const state = {
            ...emptyState,
            debts: [
                { id: 'd1', balance: 0, minPayment: 50 },
                { id: 'd2', balance: 500, minPayment: 50, dueDay: 1 },
            ],
            incomeEntries: [
                { id: 'i1', label: 'P', amount: 1000, date: '2026-09-15', scheduleType: 'monthly' },
            ],
        };
        const { archive } = calculateMonthRollover(state, '2026-8', '2026-9');
        // income 1000 − d2 payment min(500, 50 + (1000−50)) = 500 → 500 left
        assert.equal(archive.finalBalance, 500);
    });

    test('zero-balance debt with a min-pay override still pays the override', () => {
        const state = {
            ...emptyState,
            debts: [{ id: 'd1', balance: 0, minPayment: 50, dueDay: 1 }],
            minPayOverrides: { d1: 200 },
            incomeEntries: [
                { id: 'i1', label: 'P', amount: 1000, date: '2026-09-15', scheduleType: 'monthly' },
            ],
        };
        const { archive } = calculateMonthRollover(state, '2026-8', '2026-9');
        // override 200 is a real bill even at zero balance → 1000 − 200 = 800
        assert.equal(archive.finalBalance, 800);
    });
});

describe('calculateMonthRollover — archive snapshot', () => {
    test('archive deep-copies nested state', () => {
        const state = {
            ...emptyState,
            debts: [{ id: 'd1', balance: 10, minPayment: 5 }],
            checkpoints: [{ id: 'cp1', day: 15, amount: 100 }],
            spendingBudgets: [{
                id: 'b1', amount: 200,
                expenses: [{ id: 'e1', amount: 30, date: '2026-09-05' }],
            }],
            paidStatus: { e1: true },
        };
        const { archive } = calculateMonthRollover(state, '2026-8', '2026-9');

        assert.deepEqual(archive.checkpoints, state.checkpoints);
        assert.notEqual(archive.checkpoints, state.checkpoints);
        assert.deepEqual(archive.debts, state.debts);
        assert.notEqual(archive.debts[0], state.debts[0]);
        assert.deepEqual(archive.spendingBudgets[0].expenses, state.spendingBudgets[0].expenses);
        assert.notEqual(archive.spendingBudgets[0].expenses[0], state.spendingBudgets[0].expenses[0]);
        assert.deepEqual(archive.paidStatus, { e1: true });
    });
});

describe('calculateMonthRollover — next-month state', () => {
    test('one-time income dated in the next month carries over; others drop', () => {
        const state = {
            ...emptyState,
            incomeEntries: [
                { id: 'm1', label: 'P', amount: 1000, scheduleType: 'monthly', scheduleDay: 1, date: '2026-09-01' },
                { id: 'ot-in', label: 'Bonus', amount: 300, scheduleType: 'one-time', date: '2026-10-05' },
                { id: 'ot-out', label: 'Old', amount: 200, scheduleType: 'one-time', date: '2026-09-20' },
            ],
        };
        const { nextState } = calculateMonthRollover(state, '2026-8', '2026-9');
        const amounts = nextState.incomeEntries.map(e => e.amount).sort((a, b) => a - b);
        assert.deepEqual(amounts, [300, 1000]);
        assert.ok(nextState.incomeEntries.some(e => e.id === 'ot-in'));
        assert.ok(!nextState.incomeEntries.some(e => e.id === 'ot-out'));
    });

    test('recurring costs in the one-time category are stripped from next month', () => {
        const state = {
            ...emptyState,
            recurringCosts: [
                { id: 'c1', category: 'one-time', amount: 10, dueDay: 1 },
                { id: 'c2', category: 'utility', amount: 20, dueDay: 1 },
            ],
        };
        const { nextState } = calculateMonthRollover(state, '2026-8', '2026-9');
        assert.deepEqual(nextState.recurringCosts.map(c => c.id), ['c2']);
    });

    test('monthly costs pass through unchanged; interval costs advance nextDueMonth', () => {
        const state = {
            ...emptyState,
            recurringCosts: [
                { id: 'm', category: 'utility', amount: 20, dueDay: 1 },
                { id: 'q', category: 'utility', amount: 30, intervalMonths: 3, nextDueMonth: '2026-8' },
            ],
        };
        const { nextState } = calculateMonthRollover(state, '2026-8', '2026-9');
        const byId = Object.fromEntries(nextState.recurringCosts.map(c => [c.id, c]));
        assert.equal(byId.m.nextDueMonth, undefined);
        assert.equal(byId.q.nextDueMonth, '2026-11');
    });
});

describe('buildRetroArchive', () => {
    test('empty state produces a valid retro archive', () => {
        const archive = buildRetroArchive({ ...emptyState }, '2026-7');
        assert.equal(archive.month, '2026-7');
        assert.equal(archive.retro, true);
        assert.deepEqual(archive.debts, []);
        assert.deepEqual(archive.recurringCosts, []);
        assert.deepEqual(archive.oneTimeCosts, []);
        assert.deepEqual(archive.checkpoints, []);
        assert.equal(archive.startingBalance, 0);
        assert.equal(archive.totalIncome, 0);
        assert.equal(archive.totalCosts, 0);
        assert.equal(archive.finalBalance, 0);
    });

    test('projects recurring income and keeps only in-month one-time income', () => {
        const archive = buildRetroArchive({
            ...emptyState,
            incomeEntries: [
                { id: 'm1', label: 'P', amount: 100, scheduleType: 'monthly', scheduleDay: 15, date: '2026-01-15' },
                { id: 'ot-in', label: 'B', amount: 50, scheduleType: 'one-time', date: '2026-08-20' },
                { id: 'ot-out', label: 'C', amount: 60, scheduleType: 'one-time', date: '2026-09-01' },
            ],
        }, '2026-7'); // August 2026 → html '2026-08'

        assert.equal(archive.totalIncome, 150);
        assert.ok(archive.incomeEntries.some(e => e.id === 'm1' || e.amount === 100));
        assert.ok(archive.incomeEntries.some(e => e.id === 'ot-in'));
        assert.ok(!archive.incomeEntries.some(e => e.id === 'ot-out'));
    });

    test('scheduleType wins over the legacy schedule field for one-time detection', () => {
        const archive = buildRetroArchive({
            ...emptyState,
            incomeEntries: [
                // scheduleType 'one-time' must win even though schedule says otherwise
                { id: 'ot', label: 'B', amount: 50, scheduleType: 'one-time', schedule: 'monthly', date: '2026-08-20' },
            ],
        }, '2026-7');
        assert.ok(archive.incomeEntries.some(e => e.id === 'ot'),
            'one-time row dated in month must appear in retro income');
    });

    test('one-time costs are filtered by addedMonth; card costs excluded from totals', () => {
        const archive = buildRetroArchive({
            ...emptyState,
            recurringCosts: [
                { id: 'r1', category: 'utility', amount: 100, dueDay: 1 },
                { id: 'r2', category: 'utility', amount: 50, paymentMethod: 'card', dueDay: 1 },
            ],
            oneTimeCosts: [
                { id: 'ot1', category: 'one-time', addedMonth: '2026-7', amount: 25 },
                { id: 'ot2', category: 'one-time', addedMonth: '2026-8', amount: 99 },
            ],
        }, '2026-7');

        assert.equal(archive.totalCosts, 125); // 100 cash recurring + 25 one-time; card excluded
        assert.deepEqual(archive.oneTimeCosts.map(c => c.id), ['ot1']);
    });

    test('budget exceptions survive only when they belong to the retro month', () => {
        const archive = buildRetroArchive({
            ...emptyState,
            spendingBudgets: [
                { id: 'b1', amount: 100, exception: { month: '2026-7', amount: 5 } },
                { id: 'b2', amount: 100, exception: { month: '2026-6', amount: 9 } },
                { id: 'b3', amount: 100 },
            ],
        }, '2026-7');

        const byId = Object.fromEntries(archive.spendingBudgets.map(b => [b.id, b]));
        assert.deepEqual(byId.b1.exception, { month: '2026-7', amount: 5 });
        assert.equal(byId.b2.exception, null);
        assert.equal(byId.b3.exception, null);
    });
});
