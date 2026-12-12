// Mutation-killer tests for src/core/health.js
import { test, describe } from 'vitest';
import assert from 'node:assert/strict';
import { sanitizeData, countRepairs, FIELD_SPECS } from '../src/core/health.js';

// A payload with one recognized key so sanitizeData does not bail as fatal.
const base = { paidMonth: '2026-8' };

describe('sanitizeData — defaults for absent fields', () => {
    test('every managed field gets its spec default', () => {
        const { data, issues } = sanitizeData({ ...base });
        assert.ok(data);
        for (const spec of FIELD_SPECS) {
            const d = spec.default();
            assert.deepEqual(data[spec.name], d, `${spec.name} should default to ${JSON.stringify(d)}`);
        }
        assert.equal(data.showMortgage, true);
        assert.equal(data.includeMortgageOnTimeline, false);
        assert.equal(data.strategy, 'snowball');
        assert.equal(data.startingBalance, 0);
        assert.ok(issues.every(i => i.severity === 'info'));
    });
});

describe('sanitizeData — fatal inputs', () => {
    test('non-object payloads are fatal with a descriptive issue', () => {
        for (const raw of [null, undefined, 'x', 42, []]) {
            const { data, issues } = sanitizeData(raw);
            assert.equal(data, null);
            assert.equal(issues[0].severity, 'fatal');
            assert.match(issues[0].detail, /data object/i);
        }
    });

    test('objects with no recognized keys are fatal', () => {
        const { data, issues } = sanitizeData({ foo: 'bar', random: [1, 2] });
        assert.equal(data, null);
        assert.equal(issues[0].severity, 'fatal');
        assert.match(issues[0].detail, /recognizable/i);
    });

    test('each recognized key alone is enough to pass the gate', () => {
        for (const key of ['paidMonth', '_meta', 'monthlyBudget', 'debts']) {
            const { data } = sanitizeData({ [key]: key === 'debts' ? [] : 'x' });
            assert.ok(data, `${key} should be recognized`);
        }
    });
});

describe('sanitizeData — field repair', () => {
    test('well-formed records arrays pass through untouched', () => {
        const debts = [{ id: 'd1', balance: 100 }, { id: 'd2', balance: 0 }];
        const { data, issues } = sanitizeData({ ...base, debts });
        assert.deepEqual(data.debts, debts);
        assert.ok(!issues.some(i => i.field === 'debts' && i.severity === 'repaired'));
    });

    test('mixed records arrays keep only well-formed entries', () => {
        const { data, issues } = sanitizeData({
            ...base,
            debts: [{ id: 'd1' }, 'junk', null, 42, { id: 'd2' }],
        });
        assert.deepEqual(data.debts, [{ id: 'd1' }, { id: 'd2' }]);
        const issue = issues.find(i => i.field === 'debts');
        assert.equal(issue.severity, 'repaired');
        assert.match(issue.detail, /dropped 3 of 5/);
    });

    test('strings arrays drop non-string entries', () => {
        const { data } = sanitizeData({ ...base, cardExpenseSkips: ['ok', 42, null, 'fine'] });
        assert.deepEqual(data.cardExpenseSkips, ['ok', 'fine']);
    });

    test('non-finite numbers are repaired to the default', () => {
        for (const bad of [NaN, Infinity, -Infinity, 'lots']) {
            const { data, issues } = sanitizeData({ ...base, startingBalance: bad });
            assert.equal(data.startingBalance, 0);
            assert.ok(issues.some(i => i.field === 'startingBalance' && i.severity === 'repaired'));
        }
    });

    test('non-boolean showMortgage is repaired to default true', () => {
        const { data } = sanitizeData({ ...base, showMortgage: 'yes' });
        assert.equal(data.showMortgage, true);
    });

    test('invalid enum strategy resets to snowball; valid ones pass', () => {
        assert.equal(sanitizeData({ ...base, strategy: 'bogus' }).data.strategy, 'snowball');
        assert.equal(sanitizeData({ ...base, strategy: 'avalanche' }).data.strategy, 'avalanche');
    });

    test('explicit undefined/null fields are treated as absent', () => {
        const { data } = sanitizeData({ ...base, debts: undefined, paidStatus: null });
        assert.deepEqual(data.debts, []);
        assert.deepEqual(data.paidStatus, {});
    });
});

describe('countRepairs', () => {
    test('counts only repaired-severity issues', () => {
        const issues = [
            { field: 'a', severity: 'repaired', detail: '' },
            { field: 'b', severity: 'info', detail: '' },
            { field: 'c', severity: 'fatal', detail: '' },
            { field: 'd', severity: 'repaired', detail: '' },
        ];
        assert.equal(countRepairs(issues), 2);
        assert.equal(countRepairs([]), 0);
        assert.equal(countRepairs(undefined), 0);
    });
});
