// Mutation-killer tests for src/core/date-utils.js
// Targets surviving mutants in isCostDue*, generateBiweeklyForMonth,
// biweeklySeriesKey, incomeScheduleOf, reconcileLoadedIncome,
// generateRecurringIncomeForMonth, and shiftBiweeklySeries.
import { test, describe } from 'vitest';
import assert from 'node:assert/strict';
import {
    isCostDueThisMonth,
    isCostDueInMonth,
    generateBiweeklyForMonth,
    incomeScheduleOf,
    reconcileLoadedIncome,
    generateRecurringIncomeForMonth,
    shiftBiweeklySeries,
    currentMonthKey,
} from '../src/core/date-utils.js';

describe('isCostDueThisMonth', () => {
    test('one-time cost is due only in its addedMonth', () => {
        const cost = { category: 'one-time', addedMonth: '2020-1', amount: 10 };
        assert.equal(isCostDueThisMonth(cost, '2026-8'), false);
        assert.equal(isCostDueThisMonth({ ...cost, addedMonth: '2026-8' }, '2026-8'), true);
    });

    test('legacy one-time cost with no addedMonth is due every month', () => {
        assert.equal(isCostDueThisMonth({ category: 'one-time' }, '2026-8'), true);
        assert.equal(isCostDueThisMonth({ category: 'one-time' }, '1999-1'), true);
    });

    test('cost with no category is treated as recurring monthly', () => {
        assert.equal(isCostDueThisMonth({ amount: 5 }, '2026-8'), true);
        assert.equal(isCostDueThisMonth({}, '2026-8'), true);
    });

    test('defaults monthKey to the current month', () => {
        const key = currentMonthKey();
        assert.equal(isCostDueThisMonth({ category: 'one-time', addedMonth: key }), true);
        assert.equal(isCostDueThisMonth({ category: 'one-time', addedMonth: '1999-1' }), false);
    });

    test('interval cost is not due before its nextDueMonth', () => {
        const cost = { intervalMonths: 3, nextDueMonth: '2026-10' };
        assert.equal(isCostDueThisMonth(cost, '2026-8'), false);
        assert.equal(isCostDueThisMonth(cost, '2026-10'), true);
    });

    test('interval cost is due every intervalMonths after nextDueMonth', () => {
        const cost = { intervalMonths: 3, nextDueMonth: '2026-8' };
        assert.equal(isCostDueThisMonth(cost, '2026-8'), true);
        assert.equal(isCostDueThisMonth(cost, '2026-9'), false);
        assert.equal(isCostDueThisMonth(cost, '2026-11'), true);
        assert.equal(isCostDueThisMonth(cost, '2027-2'), true);
    });

    test('monthly interval costs are always due', () => {
        assert.equal(isCostDueThisMonth({ intervalMonths: 1 }, '2026-8'), true);
        assert.equal(isCostDueThisMonth({ intervalMonths: 1, nextDueMonth: '2030-1' }, '2026-8'), true);
    });
});

describe('isCostDueInMonth', () => {
    test('one-time cost honors addedMonth', () => {
        assert.equal(isCostDueInMonth({ category: 'one-time', addedMonth: '2026-7' }, '2026-8'), false);
        assert.equal(isCostDueInMonth({ category: 'one-time', addedMonth: '2026-8' }, '2026-8'), true);
        assert.equal(isCostDueInMonth({ category: 'one-time' }, '2026-8'), true);
    });

    test('interval cost boundary: due exactly on nextDueMonth, not before', () => {
        const cost = { intervalMonths: 3, nextDueMonth: '2026-10' };
        assert.equal(isCostDueInMonth(cost, '2026-8'), false);
        assert.equal(isCostDueInMonth(cost, '2026-9'), false);
        assert.equal(isCostDueInMonth(cost, '2026-10'), true);
        assert.equal(isCostDueInMonth(cost, '2026-11'), false);
        assert.equal(isCostDueInMonth(cost, '2027-1'), true);
    });

    test('monthly costs are always due', () => {
        assert.equal(isCostDueInMonth({}, '2026-8'), true);
        assert.equal(isCostDueInMonth({ intervalMonths: 1 }, '2020-0'), true);
    });
});

describe('generateBiweeklyForMonth — exact dates', () => {
    test('produces the exact occurrence dates for a known anchor', () => {
        const entries = generateBiweeklyForMonth('Pay', 100, '2026-03-01', '2026-8');
        assert.deepEqual(entries.map(e => e.date), ['2026-09-13', '2026-09-27']);
    });

    test('includes an occurrence landing exactly on the first of the month', () => {
        const entries = generateBiweeklyForMonth('Pay', 100, '2026-09-01', '2026-8');
        assert.deepEqual(entries.map(e => e.date), ['2026-09-01', '2026-09-15', '2026-09-29']);
    });

    test('includes an occurrence landing exactly on the last day of the month', () => {
        // Feb 2026 has 28 days; anchor 2026-02-14 puts an occurrence on 02-28.
        const entries = generateBiweeklyForMonth('Pay', 100, '2026-02-14', '2026-1');
        assert.deepEqual(entries.map(e => e.date), ['2026-02-14', '2026-02-28']);
    });

    test('entries carry scheduleType biweekly and the anchor date', () => {
        const [e] = generateBiweeklyForMonth('Pay', 100, '2026-03-01', '2026-8');
        assert.equal(e.scheduleType, 'biweekly');
        assert.equal(e.scheduleAnchorDate, '2026-03-01');
        assert.equal(e.label, 'Pay');
        assert.equal(e.amount, 100);
        assert.equal(e.day, 13);
    });
});

describe('incomeScheduleOf', () => {
    test('returns empty string for null/undefined/empty entries', () => {
        assert.equal(incomeScheduleOf(null), '');
        assert.equal(incomeScheduleOf(undefined), '');
        assert.equal(incomeScheduleOf({}), '');
    });

    test('reads scheduleType first, then legacy schedule', () => {
        assert.equal(incomeScheduleOf({ scheduleType: 'biweekly' }), 'biweekly');
        assert.equal(incomeScheduleOf({ schedule: 'one-time' }), 'one-time');
        assert.equal(incomeScheduleOf({ scheduleType: 'MONTHLY ', schedule: 'x' }), 'monthly');
    });
});

describe('reconcileLoadedIncome', () => {
    test('fills missing schedules as monthly and reports changed', () => {
        const { entries, changed } = reconcileLoadedIncome(
            [{ id: 'e1', label: 'Pay', amount: 100, date: '2026-09-15' }], '2026-8');
        assert.equal(changed, true);
        assert.equal(entries[0].scheduleType, 'monthly');
        assert.equal(entries[0].scheduleDay, 15);
    });

    test('returns prepared entries without monthKey (no regeneration)', () => {
        const { entries, changed } = reconcileLoadedIncome([{ label: 'P', amount: 1 }]);
        assert.equal(changed, true);
        assert.equal(entries[0].scheduleType, 'monthly');
    });

    test('does not rewrite rows that already have a schedule', () => {
        const entry = { id: 'e1', scheduleType: 'one-time', date: '2026-09-05', amount: 1 };
        const { entries, changed } = reconcileLoadedIncome([entry], '2026-8');
        assert.equal(changed, false);
        assert.equal(entries[0], entry);
    });

    test('fresh current-month recurring rows are not needlessly regenerated', () => {
        const entry = {
            id: 'e1', scheduleType: 'monthly', scheduleDay: 15,
            date: '2026-09-15', label: 'P', amount: 100,
        };
        const { changed } = reconcileLoadedIncome([entry], '2026-8');
        assert.equal(changed, false);
    });

    test('stale recurring rows regenerate into the working month', () => {
        const { entries, changed } = reconcileLoadedIncome([{
            id: 'e1', scheduleType: 'monthly', scheduleDay: 15,
            date: '2026-01-15', label: 'P', amount: 100,
        }], '2026-8');
        assert.equal(changed, true);
        assert.equal(entries[0].date, '2026-09-15');
        assert.equal(entries[0].scheduleType, 'monthly');
    });

    test('one-time rows dated outside the working month are dropped on regeneration', () => {
        const { entries } = reconcileLoadedIncome([
            { id: 'stale', scheduleType: 'monthly', scheduleDay: 1, date: '2026-01-01', label: 'P', amount: 100 },
            { id: 'ot-in', scheduleType: 'one-time', date: '2026-09-10', amount: 5 },
            { id: 'ot-out', scheduleType: 'one-time', date: '2026-08-10', amount: 6 },
        ], '2026-8');
        const ids = entries.map(e => e.id);
        assert.ok(ids.includes('ot-in'));
        assert.ok(!ids.includes('ot-out'));
        assert.ok(entries.every(e => e.scheduleType !== undefined));
    });
});

describe('generateRecurringIncomeForMonth — biweekly series', () => {
    test('biweekly entry without an anchor falls back to monthly', () => {
        const out = generateRecurringIncomeForMonth([{
            id: 'e1', label: 'P', amount: 100,
            date: '2026-09-15', scheduleType: 'biweekly',
        }], '2026-8');
        assert.equal(out.length, 1);
        assert.equal(out[0].scheduleType, 'monthly');
    });

    test('biweekly series generates occurrences with seriesId-keyed ids', () => {
        const out = generateRecurringIncomeForMonth([{
            id: 'e1', label: 'P', amount: 100,
            scheduleType: 'biweekly', scheduleAnchorDate: '2026-03-01',
        }], '2026-8');
        assert.deepEqual(out.map(e => e.date), ['2026-09-13', '2026-09-27']);
        assert.ok(out.every(e => e.scheduleType === 'biweekly'));
        assert.ok(out.every(e => e.seriesId));
        // idBase prefers the row's own id over the series key
        assert.equal(out[0].id, 'e1_2026-09-13');
    });

    test('two distinct legacy biweekly series (no seriesId) both generate', () => {
        const out = generateRecurringIncomeForMonth([
            { label: 'A', amount: 100, scheduleType: 'biweekly', scheduleAnchorDate: '2026-03-01' },
            { label: 'B', amount: 200, scheduleType: 'biweekly', scheduleAnchorDate: '2026-04-15' },
        ], '2026-8');
        const datesA = out.filter(e => e.label === 'A').map(e => e.date);
        const datesB = out.filter(e => e.label === 'B').map(e => e.date);
        assert.deepEqual(datesA, ['2026-09-13', '2026-09-27']);
        assert.ok(datesB.length >= 2, 'second series must not be deduped away');
    });

    test('monthly entries use scheduleDay over the day embedded in date', () => {
        const out = generateRecurringIncomeForMonth([{
            id: 'e1', label: 'P', amount: 100,
            scheduleType: 'monthly', scheduleDay: 5, date: '2026-01-20',
        }], '2026-8');
        assert.equal(out[0].date, '2026-09-05');
    });

    test('one-time entries are skipped entirely', () => {
        const out = generateRecurringIncomeForMonth([{
            id: 'e1', label: 'Bonus', amount: 500,
            scheduleType: 'one-time', date: '2026-09-15',
        }], '2026-8');
        assert.equal(out.length, 0);
    });
});

describe('shiftBiweeklySeries', () => {
    const series = [
        { id: 's_2026-09-13', seriesId: 's', label: 'P', amount: 100, date: '2026-09-13', scheduleType: 'biweekly', scheduleAnchorDate: '2026-03-01' },
        { id: 's_2026-09-27', seriesId: 's', label: 'P', amount: 100, date: '2026-09-27', scheduleType: 'biweekly', scheduleAnchorDate: '2026-03-01' },
        { id: 'other', label: 'X', amount: 1, date: '2026-09-20', scheduleType: 'monthly' },
    ];

    test('returns entries unchanged when editedId is not found', () => {
        assert.equal(shiftBiweeklySeries(series, 'nope', { date: '2026-09-14' }, '2026-8'), series);
    });

    test('output is sorted by date across series and non-series rows', () => {
        const out = shiftBiweeklySeries(series, 's_2026-09-13',
            { label: 'P', amount: 100, date: '2026-09-14' }, '2026-8');
        const dates = out.map(e => e.date);
        assert.deepEqual(dates, [...dates].sort());
        assert.ok(dates.includes('2026-09-20'), 'non-series row must survive');
    });

    test('regenerated rows carry biweekly scheduleType and seriesId', () => {
        const out = shiftBiweeklySeries(series, 's_2026-09-13',
            { label: 'P2', amount: 150, date: '2026-09-14' }, '2026-8');
        const regen = out.filter(e => e.seriesId === 's');
        assert.ok(regen.length >= 2);
        assert.ok(regen.every(e => e.scheduleType === 'biweekly'));
        assert.ok(regen.every(e => e.amount === 150 && e.label === 'P2'));
        // ids embed the series key and the occurrence date
        assert.ok(regen.every(e => e.id === `s_${e.date}`));
    });
});
