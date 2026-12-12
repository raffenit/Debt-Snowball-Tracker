// Mutation-killer tests for src/core/budgets.js
import { test, describe } from 'vitest';
import assert from 'node:assert/strict';
import {
    budgetAmountForMonth,
    consumeConvertedExpense,
    reorderBudgets,
} from '../src/core/budgets.js';

describe('budgetAmountForMonth', () => {
    test('returns 0 for a missing budget instead of throwing', () => {
        assert.equal(budgetAmountForMonth(undefined, '2026-3'), 0);
        assert.equal(budgetAmountForMonth(null, '2026-3'), 0);
    });

    test('uses the exception amount only when the month matches', () => {
        const budget = { amount: 100, exception: { month: '2026-3', amount: 50 } };
        assert.equal(budgetAmountForMonth(budget, '2026-3'), 50);
        assert.equal(budgetAmountForMonth(budget, '2026-4'), 100);
    });

    test('returns the base amount when there is no exception', () => {
        assert.equal(budgetAmountForMonth({ amount: 75 }, '2026-3'), 75);
        assert.equal(budgetAmountForMonth({}, '2026-3'), 0);
    });
});

describe('consumeConvertedExpense', () => {
    const mk = () => ([
        { id: 'b1', expenses: [{ id: 'e1', amount: 10, date: '2026-09-01' }] },
        { id: 'b2' }, // no expenses array at all
    ]);

    test('returns null when the budget has no expenses array', () => {
        assert.equal(consumeConvertedExpense(mk(), {
            budgetId: 'b2', expenseId: 'e1', paymentMethod: 'bank', todayISO: '2026-09-15',
        }), null);
    });

    test('removes the expense and reports it', () => {
        const budgets = mk();
        const result = consumeConvertedExpense(budgets, {
            budgetId: 'b1', expenseId: 'e1', paymentMethod: 'bank', todayISO: '2026-09-15',
        });
        assert.equal(result.removed.id, 'e1');
        assert.equal(budgets[0].expenses.length, 0);
    });

    test('cash expense dated today is marked paid (boundary is inclusive)', () => {
        const result = consumeConvertedExpense(mk(), {
            budgetId: 'b1', expenseId: 'e1', paymentMethod: 'bank', todayISO: '2026-09-01',
        });
        assert.equal(result.markPaid, true);
    });

    test('cash expense dated in the future is not marked paid', () => {
        const result = consumeConvertedExpense(mk(), {
            budgetId: 'b1', expenseId: 'e1', paymentMethod: 'bank', todayISO: '2026-08-31',
        });
        assert.equal(result.markPaid, false);
    });

    test('card expenses are never marked paid', () => {
        const result = consumeConvertedExpense(mk(), {
            budgetId: 'b1', expenseId: 'e1', paymentMethod: 'card', todayISO: '2026-09-15',
        });
        assert.equal(result.markPaid, false);
    });
});

describe('reorderBudgets', () => {
    const budgets = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

    test('moves the dragged budget before the target', () => {
        assert.deepEqual(
            reorderBudgets(budgets, 'c', 'a').map(b => b.id),
            ['c', 'a', 'b'],
        );
    });

    test('returns the same reference for no-op moves', () => {
        assert.equal(reorderBudgets(budgets, 'a', 'a'), budgets);
        assert.equal(reorderBudgets(budgets, null, 'a'), budgets);
        assert.equal(reorderBudgets(budgets, 'a', null), budgets);
    });

    test('returns undefined input untouched when ids are missing', () => {
        // Guards the !dragId || !targetId short-circuit: a missing id must
        // return the original value, not an empty array.
        assert.strictEqual(reorderBudgets(undefined, null, 'x'), undefined);
    });

    test('returns the list unchanged when ids are not found', () => {
        const result = reorderBudgets(budgets, 'zzz', 'a');
        assert.deepEqual(result.map(b => b.id), ['a', 'b', 'c']);
    });
});
