// Mutation-killing tests for src/core/simulation.js — precise-value
// assertions targeting survivor mutants from the Stryker report.
// Run with: npx vitest run tests/simulation-mutants.test.js

import { test, describe, beforeEach } from 'vitest';
import assert from 'node:assert/strict';
import {
    runSimulation,
    runSimulationWithWindfall,
    simulatePayoff,
    setDebts,
    setRecurringCosts,
    setIncomeEntries,
} from './helpers.js';
import {
    planHoldTypes,
    simulationStateFrom,
} from '../src/core/simulation.js';
import { MAX_SIMULATION_MONTHS } from './helpers.js';

const debt = (overrides) => ({
    id: 'd1', name: 'Card', balance: 1000, rate: 0,
    minPayment: 100, dueDay: 1, type: 'credit',
    ...overrides,
});

const income = (amount, day = 1, extra = {}) => [{
    id: 'i1', amount, date: `2026-03-${String(day).padStart(2, '0')}`, ...extra,
}];

// ─── Module defaults (fresh module state — must run before any setter) ──────

describe('module defaults', () => {
    test('runSimulation is invalid with untouched module globals', () => {
        assert.equal(runSimulation('snowball').valid, false);
    });

    test('runSimulationWithWindfall allocates nothing with no debts', () => {
        const r = runSimulationWithWindfall(500, 'snowball');
        assert.equal(r.allocation.length, 0);
    });

    test('unset incomeEntries yields an invalid sim, not a NaN cascade', () => {
        // Never call setIncomeEntries — the module global stays at its
        // initial value. With debts set but no income the sim must be invalid.
        setDebts([debt({ balance: 500, minPayment: 100 })]);
        const r = runSimulation('snowball');
        assert.equal(r.valid, false);
    });

    test('unset recurringCosts leaves effectiveBudget intact', () => {
        // Never call setRecurringCosts — costs must default to empty, not
        // corrupt effectiveBudget with NaN.
        setDebts([debt({ balance: 500, minPayment: 100 })]);
        setIncomeEntries(income(1000));
        const r = runSimulation('snowball');
        assert.equal(r.valid, true);
        assert.equal(r.effectiveBudget, 1000);
    });
});

// ─── Budget boundaries ───────────────────────────────────────────────────────

describe('simulatePayoff — budget boundaries', () => {
    const base = (overrides = {}) => ({
        debts: [debt({ balance: 600, minPayment: 500 })],
        incomeEntries: income(500),
        recurringCosts: [],
        ...overrides,
    });

    test('budget exactly equal to min payments is still valid', () => {
        const r = simulatePayoff(base(), 'snowball');
        assert.equal(r.valid, true);
        assert.ok(!r.belowMin);
    });

    test('zero effective budget is invalid even when min payments are zero', () => {
        const r = simulatePayoff({
            debts: [debt({ balance: 100, minPayment: 0 })],
            incomeEntries: income(1000),
            recurringCosts: [{ id: 'c1', amount: 1000, dueDay: 1, paymentMethod: 'bank' }],
        }, 'snowball');
        assert.equal(r.valid, false);
    });

    test('zero income with negative direct cost stays invalid', () => {
        const r = simulatePayoff({
            debts: [debt({ balance: 100, minPayment: 0 })],
            incomeEntries: income(0),
            recurringCosts: [{ id: 'c1', amount: -500, dueDay: 1, paymentMethod: 'bank' }],
        }, 'snowball');
        assert.equal(r.valid, false);
    });

    test('paid-off debts do not count toward min payments', () => {
        const r = simulatePayoff({
            debts: [
                debt({ id: 'zero', balance: 0, minPayment: 999 }),
                debt({ id: 'live', balance: 100, minPayment: 10 }),
            ],
            incomeEntries: income(500),
            recurringCosts: [],
        }, 'snowball');
        assert.equal(r.valid, true);
        assert.ok(!r.belowMin);
    });

    test('card-paid costs do not reduce effective budget', () => {
        const r = simulatePayoff({
            debts: [debt({ balance: 500 })],
            incomeEntries: income(2000),
            recurringCosts: [
                { id: 'card', amount: 500, dueDay: 1, paymentMethod: 'card' },
                { id: 'bank', amount: 300, dueDay: 1, paymentMethod: 'bank' },
            ],
        }, 'snowball');
        assert.equal(r.effectiveBudget, 1700);
        assert.equal(r.totalRecurring, 800);
    });

    test('costs not due this month are excluded from the budget', () => {
        const r = simulatePayoff({
            debts: [debt({ balance: 500 })],
            incomeEntries: income(2000),
            recurringCosts: [
                { id: 'rare', amount: 999, dueDay: 1, paymentMethod: 'bank', intervalMonths: 12, nextDueMonth: '2027-1' },
            ],
        }, 'snowball');
        assert.equal(r.effectiveBudget, 2000);
    });
});

// ─── Result-shape integrity ──────────────────────────────────────────────────

describe('simulatePayoff — result shape', () => {
    test('monthlyTotals and perDebtMonthly carry exact balances', () => {
        const r = simulatePayoff({
            debts: [debt({ balance: 4500, minPayment: 100 })],
            incomeEntries: income(2000),
            recurringCosts: [],
        }, 'snowball');
        assert.equal(r.monthlyTotals.length, r.monthsElapsed + 1);
        assert.equal(r.monthlyTotals[0], 4500);
        assert.equal(r.monthlyTotals[1], 2500);
        assert.equal(r.monthlyTotals[2], 500);
        assert.equal(r.monthlyTotals[3], 0);
        assert.ok(r.monthlyTotals.every(Number.isFinite));
        assert.equal(r.perDebtMonthly['d1'][0], 4500);
        assert.equal(r.perDebtMonthly['d1'][1], 2500);
    });
});

// ─── Simulation cap ──────────────────────────────────────────────────────────

describe('simulatePayoff — month cap', () => {
    test('never-payoff scenario stops at MAX_SIMULATION_MONTHS', () => {
        const r = simulatePayoff({
            debts: [debt({ balance: 100000, rate: 24, minPayment: 100 })],
            incomeEntries: income(100),
            recurringCosts: [],
        }, 'snowball');
        assert.equal(r.valid, true);
        assert.equal(r.monthsElapsed, MAX_SIMULATION_MONTHS);
    });
});

// ─── Interest accrual ────────────────────────────────────────────────────────

describe('simulatePayoff — interest', () => {
    test('interest accrues on the balance before payment', () => {
        const r = simulatePayoff({
            debts: [debt({ balance: 1200, rate: 12, minPayment: 100 })],
            incomeEntries: income(1000),
            recurringCosts: [],
        }, 'snowball');
        assert.equal(r.valid, true);
        assert.ok(Math.abs(r.monthlyTotals[1] - 212) < 0.01,
            `expected ~212 after month 1, got ${r.monthlyTotals[1]}`);
        assert.ok(r.totalInterestPaid > 0);
        assert.ok(r.payoffLog[0].interestPaid > 0);
    });

    test('promo flag without expiry date does not resurrect the rate', () => {
        const r = simulatePayoff({
            debts: [debt({
                balance: 1000, rate: 0, originalRate: 22,
                minPayment: 50, promoZeroInterest: true, promoExpiryDate: null,
            })],
            incomeEntries: income(2000),
            recurringCosts: [],
        }, 'snowball');
        assert.equal(r.valid, true);
        assert.ok(r.totalInterestPaid < 0.01,
            `expected ~0 interest, got ${r.totalInterestPaid}`);
    });

    test('promo expiry on the simulated month boundary still gets 0%', () => {
        // simDate for month 1 is the 1st of next month — an expiry on that
        // exact day must still be inside the promo window (<=, not <).
        const now = new Date();
        const firstOfNext = new Date(now.getFullYear(), now.getMonth() + 1, 1);
        const expiryStr = `${firstOfNext.getFullYear()}-${String(firstOfNext.getMonth() + 1).padStart(2, '0')}-${String(firstOfNext.getDate()).padStart(2, '0')}`;
        const r = simulatePayoff({
            debts: [debt({
                balance: 100, rate: 0, originalRate: 12,
                minPayment: 100, promoZeroInterest: true,
                promoExpiryDate: expiryStr,
            })],
            incomeEntries: income(5000),
            recurringCosts: [],
        }, 'snowball');
        assert.equal(r.valid, true);
        assert.equal(r.monthsElapsed, 1);
        assert.ok(r.totalInterestPaid < 0.01,
            `expected ~0 interest inside promo window, got ${r.totalInterestPaid}`);
    });

    test('expired promo falls back to rate when originalRate is absent', () => {
        const r = simulatePayoff({
            debts: [debt({
                balance: 5000, rate: 10, originalRate: null,
                minPayment: 100, promoZeroInterest: true,
                promoExpiryDate: '2020-01-01',
            })],
            incomeEntries: income(1000),
            recurringCosts: [],
        }, 'snowball');
        assert.equal(r.valid, true);
        assert.ok(r.monthsElapsed > 1);
        assert.ok(r.monthlyTotals.every(Number.isFinite));
        assert.ok(r.totalInterestPaid > 0);
    });
});

// ─── Held (mortgage) debts ───────────────────────────────────────────────────

describe('planHoldTypes', () => {
    const mortgage = { type: 'mortgage', balance: 100000 };

    test('null state yields no hold types', () => {
        assert.deepEqual(planHoldTypes(null), []);
    });

    test('mortgage with positive balance is held by default', () => {
        assert.deepEqual(planHoldTypes({ debts: [mortgage] }), ['mortgage']);
    });

    test('paid-off mortgage is not held', () => {
        assert.deepEqual(planHoldTypes({ debts: [{ ...mortgage, balance: 0 }] }), []);
    });

    test('non-mortgage debts do not trigger a hold', () => {
        assert.deepEqual(planHoldTypes({ debts: [debt({ type: 'credit' })] }), []);
    });

    test('timeline toggle includes the mortgage', () => {
        assert.deepEqual(
            planHoldTypes({ debts: [mortgage], includeMortgageOnTimeline: true }),
            []);
    });
});

describe('simulatePayoff — held types', () => {
    test('held debt interest is excluded from totalInterestPaid', () => {
        const r = simulatePayoff({
            debts: [
                debt({ id: 'house', type: 'mortgage', balance: 100000, rate: 12, minPayment: 100 }),
                debt({ id: 'card', type: 'credit', balance: 100, rate: 0, minPayment: 100 }),
            ],
            incomeEntries: income(2000),
            recurringCosts: [],
            holdMinimumTypes: ['mortgage'],
        }, 'snowball');
        assert.equal(r.valid, true);
        assert.equal(r.monthsElapsed, 1);
        assert.equal(r.totalInterestPaid, 0);
    });
});

// ─── One-time income timing ──────────────────────────────────────────────────

describe('simulatePayoff — one-time income', () => {
    const state = {
        debts: [debt({ balance: 4500, minPayment: 100 })],
        incomeEntries: [
            { id: 'rep', amount: 2000, date: '2026-03-01' },
            { id: 'once', amount: 500, date: '2026-03-01', scheduleType: 'one-time' },
        ],
        recurringCosts: [{ id: 'c', amount: 500, dueDay: 1, paymentMethod: 'bank' }],
    };

    test('one-time income boosts month 1 only', () => {
        const r = simulatePayoff(state, 'snowball');
        assert.equal(r.valid, true);
        assert.equal(r.totalIncome, 2000);
        assert.equal(r.monthsElapsed, 3);
        assert.ok(Math.abs(r.monthlyTotals[1] - 2500) < 0.01);
        assert.ok(Math.abs(r.monthlyTotals[2] - 1000) < 0.01);
        assert.equal(r.monthlyTotals[3], 0);
    });
});

// ─── Zero-balance debts in the payment queue ─────────────────────────────────

describe('simulatePayoff — paid-off debts stay out of targeting', () => {
    test('zero-balance debt does not absorb the extra payment', () => {
        const r = simulatePayoff({
            debts: [
                debt({ id: 'small', balance: 100, minPayment: 50 }),
                debt({ id: 'big', balance: 1000, minPayment: 100 }),
            ],
            incomeEntries: income(500),
            recurringCosts: [],
        }, 'snowball');
        assert.equal(r.valid, true);
        assert.equal(r.monthsElapsed, 3);
    });
});

// ─── Cash-pool accounting ────────────────────────────────────────────────────
// NOTE: the cash pool can never bind in a valid sim — the belowMin guard
// ensures effectiveBudget ≥ sum(minPayments) and per-payment `needed` is
// capped so the monthly total never exceeds monthBudget ≤ available income.
// The pool-exhaustion while-loops and `cashPool -= actual` mutants are
// therefore equivalent; no test can distinguish them.

// ─── Windfall allocation ─────────────────────────────────────────────────────

describe('runSimulationWithWindfall — allocation', () => {
    beforeEach(() => {
        setRecurringCosts([]);
        setIncomeEntries(income(500));
    });

    test('windfall exactly covering the first debt stops allocation', () => {
        setDebts([
            debt({ id: 'small', balance: 200, minPayment: 50 }),
            debt({ id: 'big', balance: 500, minPayment: 50 }),
        ]);
        const r = runSimulationWithWindfall(200, 'snowball');
        assert.equal(r.allocation.length, 1);
        assert.equal(r.allocation[0].applied, 200);
    });
});

// ─── State snapshot mapping ──────────────────────────────────────────────────

describe('simulationStateFrom', () => {
    test('maps workingMonthKey and startingBalance', () => {
        const debts = [debt()];
        const inc = income(500);
        const costs = [{ id: 'c1', amount: 10 }];
        const s = simulationStateFrom({
            debts,
            incomeEntries: inc,
            recurringCosts: costs,
            workingMonthKey: '2026-9',
            startingBalance: 50,
        });
        assert.equal(s.debts, debts);
        assert.equal(s.incomeEntries, inc);
        assert.equal(s.recurringCosts, costs);
        assert.equal(s.monthKey, '2026-9');
        assert.equal(s.startingBalance, 50);
    });
});
