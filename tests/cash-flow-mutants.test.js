// Mutation-killer tests for src/core/cash-flow.js
import { test, describe } from 'vitest';
import assert from 'node:assert/strict';
import { lowestCashFlowBalance, summarizeCashFlowEvents } from '../src/core/cash-flow.js';

describe('lowestCashFlowBalance', () => {
    test('ignores non-finite balances and returns the lowest valid one', () => {
        const schedule = [
            { balance: 'not-a-number' },
            { balance: 5 },
            { balance: -3 },
            { balance: Infinity },
        ];
        assert.equal(lowestCashFlowBalance(schedule), -3);
    });

    test('returns fallback when every balance is non-finite', () => {
        assert.equal(lowestCashFlowBalance([{ balance: NaN }, { balance: 'x' }], 42), 42);
    });

    test('returns fallback for an empty schedule', () => {
        assert.equal(lowestCashFlowBalance([], 7), 7);
        assert.equal(lowestCashFlowBalance(), 0);
    });
});

describe('summarizeCashFlowEvents', () => {
    test('ignores events with non-finite amounts', () => {
        const events = [
            { type: 'income', amount: 100 },
            { type: 'expense', amount: 'bad' },
            { type: 'expense', amount: 50 },
        ];
        assert.deepEqual(summarizeCashFlowEvents(events), { income: 100, expenditures: 50 });
    });

    test('checkpoint and starting-balance events never count as expenditures', () => {
        const events = [
            { type: 'checkpoint', amount: 999 },
            { type: 'starting-balance', amount: 888 },
            { type: 'bill', amount: 10 },
        ];
        assert.deepEqual(summarizeCashFlowEvents(events), { income: 0, expenditures: 10 });
    });

    test('income events add to income, not expenditures', () => {
        const events = [
            { type: 'income', amount: 200 },
            { type: 'income', amount: 50 },
        ];
        assert.deepEqual(summarizeCashFlowEvents(events), { income: 250, expenditures: 0 });
    });
});
