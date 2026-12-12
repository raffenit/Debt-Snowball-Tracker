// Mutation-killer tests for src/core/sanity.js
// Each warning type is triggered and its full shape asserted (id, field,
// severity, detail text, focus/fix/compare payloads) — this kills the large
// population of StringLiteral/ObjectLiteral mutants in the w() calls, plus
// boundary tests for every numeric threshold.
import { test, describe } from 'vitest';
import assert from 'node:assert/strict';
import { checkDataSanity } from '../src/core/sanity.js';

const find = (out, prefix) => out.find(w => w.id.startsWith(prefix));
const base = { workingMonthKey: '2026-8' };

// ─── Duplicate detection ─────────────────────────────────────────────────────

describe('duplicate content rows', () => {
    test('identical income rows flag with full detail and focus', () => {
        const out = checkDataSanity({
            ...base,
            incomeEntries: [
                { id: 'i1', seriesId: 's1', label: 'Pay', amount: 100, date: '2026-09-01' },
                { id: 'i2', seriesId: 's1', label: 'Pay', amount: 100, date: '2026-09-01' },
            ],
        });
        const w = find(out, 'dup-income-');
        assert.ok(w);
        assert.equal(w.field, 'incomeEntries');
        assert.equal(w.severity, 'warning');
        assert.match(w.detail, /2 identical income entries "Pay"/);
        assert.match(w.detail, /\$100 on 2026-09-01/);
        assert.deepEqual(w.focus, { tab: 'income', kind: 'income', ids: ['i1', 'i2'] });
    });

    test('income rows without dates say "no date"; missing label says "income"', () => {
        const out = checkDataSanity({
            ...base,
            incomeEntries: [
                { amount: 5, date: '2026-09-01' },
                { amount: 5, date: '2026-09-01' },
                { amount: 7 },
                { amount: 7 },
            ],
        });
        const dated = find(out, 'dup-income-');
        assert.match(dated.detail, /"income"/);
        assert.match(dated.detail, /\$5 on 2026-09-01/);
        const undated = out.filter(w => w.id.startsWith('dup-income-'));
        assert.equal(undated.length, 2);
        assert.ok(undated.some(w => /no date/.test(w.detail)));
    });

    test('same label+amount+date but different seriesId is NOT a dup', () => {
        const out = checkDataSanity({
            ...base,
            incomeEntries: [
                { seriesId: 'a', label: 'Pay', amount: 100, date: '2026-09-01' },
                { seriesId: 'b', label: 'Pay', amount: 100, date: '2026-09-01' },
            ],
        });
        assert.ok(!out.some(w => w.id.startsWith('dup-income-')));
    });

    test('same amount+date with different labels is NOT a dup', () => {
        const out = checkDataSanity({
            ...base,
            incomeEntries: [
                { label: 'Job A', amount: 100, date: '2026-09-01' },
                { label: 'Job B', amount: 100, date: '2026-09-01' },
            ],
        });
        assert.ok(!out.some(w => w.id.startsWith('dup-income-')));
    });

    test('duplicate bills flag with name, amount, and due day', () => {
        const out = checkDataSanity({
            ...base,
            recurringCosts: [
                { id: 'c1', name: 'Rent', amount: 1000, dueDay: 1 },
                { id: 'c2', name: 'Rent', amount: 1000, dueDay: 1 },
            ],
        });
        const w = find(out, 'dup-cost-');
        assert.ok(w);
        assert.equal(w.field, 'recurringCosts');
        assert.match(w.detail, /2 identical bills "Rent"/);
        assert.match(w.detail, /\$1000, day 1/);
        assert.deepEqual(w.focus, { tab: 'income', kind: 'cost', ids: ['c1', 'c2'] });
    });

    test('duplicate manual expenses flag; autoCard mirrors and undated-vs-dated do not merge', () => {
        const out = checkDataSanity({
            ...base,
            spendingBudgets: [{
                id: 'b1', name: 'Groceries',
                expenses: [
                    { id: 'e1', description: 'Milk', amount: 4, date: '2026-09-01' },
                    { id: 'e2', description: 'Milk', amount: 4, date: '2026-09-01' },
                    { id: 'e3', description: 'Milk', amount: 4, date: '2026-09-01', autoCard: true },
                    { id: 'e4', description: 'Milk', amount: 4, date: '2026-09-01', autoCard: true },
                    { id: 'e5', description: 'Eggs', amount: 3 },
                    { id: 'e6', description: 'Eggs', amount: 3, date: '2026-09-02' },
                ],
            }],
        });
        const dups = out.filter(w => w.id.startsWith('dup-exp-'));
        assert.equal(dups.length, 1, 'only the dated manual pair should dup');
        assert.match(dups[0].detail, /2 identical expenses "Milk"/);
        assert.match(dups[0].detail, /budget "Groceries"/);
        assert.deepEqual(dups[0].focus, { tab: 'budgets', kind: 'expense', ids: ['e1', 'e2'] });
    });
});

describe('duplicate ids', () => {
    test('duplicate ids in every list flag with the right field and focus', () => {
        const out = checkDataSanity({
            ...base,
            debts: [{ id: 'x', balance: 1 }, { id: 'x', balance: 2 }],
            recurringCosts: [{ id: 'y', name: 'A', amount: 1 }, { id: 'y', name: 'B', amount: 2 }],
            oneTimeCosts: [{ id: 'z', amount: 1 }, { id: 'z', amount: 2 }],
            incomeEntries: [{ id: 'w', amount: 1 }, { id: 'w', amount: 2 }],
            checkpoints: [{ id: 'p', day: 1, amount: 1 }, { id: 'p', day: 2, amount: 2 }],
            spendingBudgets: [{ id: 'b', amount: 1 }, { id: 'b', amount: 2 }],
        });
        const byField = Object.fromEntries(
            out.filter(w => w.id.startsWith('dup-ids-')).map(w => [w.field, w]));
        for (const [field, tab, kind] of [
            ['debts', 'debts', 'debt'],
            ['recurringCosts', 'income', 'cost'],
            ['oneTimeCosts', 'income', 'cost'],
            ['incomeEntries', 'income', 'income'],
            ['checkpoints', 'payment-plan', 'checkpoint'],
            ['spendingBudgets', 'budgets', 'budget'],
        ]) {
            const w = byField[field];
            assert.ok(w, `expected dup-ids warning for ${field}`);
            assert.equal(w.severity, 'warning');
            assert.match(w.detail, /duplicate id\(s\)/);
            assert.deepEqual(w.focus, { tab, kind, ids: [field === 'debts' ? 'x' : field === 'recurringCosts' ? 'y' : field === 'oneTimeCosts' ? 'z' : field === 'incomeEntries' ? 'w' : field === 'checkpoints' ? 'p' : 'b'] });
        }
    });

    test('null/undefined ids are skipped, not counted as duplicates', () => {
        const out = checkDataSanity({
            ...base,
            debts: [{}, { balance: 1 }, { balance: 2 }],
        });
        assert.ok(!out.some(w => w.id === 'dup-ids-debts'));
    });

    test('duplicate rows without ids produce an empty focus id list', () => {
        const out = checkDataSanity({
            ...base,
            incomeEntries: [
                { seriesId: 's', label: 'P', amount: 1, date: '2026-09-01' },
                { seriesId: 's', label: 'P', amount: 1, date: '2026-09-01' },
            ],
        });
        const w = find(out, 'dup-income-');
        assert.deepEqual(w.focus.ids, []);
    });
});

// ─── Amount sanity ───────────────────────────────────────────────────────────

describe('amount checks', () => {
    test('negative amounts flag; zero and numeric strings do not', () => {
        const out = checkDataSanity({
            ...base,
            recurringCosts: [
                { id: 'c1', name: 'Bad', label: 'Decoy', amount: -5 },
                { id: 'c2', name: 'Zero', amount: 0 },
                { id: 'c3', name: 'Str', amount: '-5' },
            ],
        });
        const neg = out.filter(w => w.id === 'neg-recurringCosts');
        assert.equal(neg.length, 1);
        assert.match(neg[0].detail, /1 bill\(s\) with negative amounts/);
        assert.match(neg[0].detail, /"Bad" \$-5/); // name wins over label
        assert.deepEqual(neg[0].focus.ids, ['c1']);
    });

    test('negative one-time costs and income flag under their own fields', () => {
        const out = checkDataSanity({
            ...base,
            oneTimeCosts: [{ id: 'o1', description: 'Refund', amount: -10 }],
            incomeEntries: [{ id: 'i1', label: 'Clawback', amount: -50 }],
        });
        assert.ok(find(out, 'neg-oneTimeCosts'));
        assert.ok(find(out, 'neg-incomeEntries'));
    });

    test('description is the last-resort name in negative-amount details', () => {
        const out = checkDataSanity({
            ...base,
            recurringCosts: [{ id: 'c1', description: 'Mystery', amount: -1 }],
        });
        assert.match(find(out, 'neg-recurringCosts').detail, /"Mystery"/);
    });

    test('amounts over $1M flag as notice; exactly $1M does not', () => {
        const out = checkDataSanity({
            ...base,
            recurringCosts: [
                { id: 'c1', name: 'Big', amount: 1_000_001 },
                { id: 'c2', name: 'Edge', amount: 1_000_000 },
                { id: 'c3', name: 'Str', amount: '9999999' },
            ],
        });
        const huge = out.filter(w => w.id === 'huge-recurringCosts');
        assert.equal(huge.length, 1);
        assert.equal(huge[0].severity, 'notice');
        assert.match(huge[0].detail, /1 bill\(s\) over \$1M/);
    });

    test('negative debt balance and out-of-range APR flag per debt', () => {
        const out = checkDataSanity({
            ...base,
            debts: [
                { id: 'd1', name: 'Card', balance: -100, apr: 75 },
                { id: 'd2', name: 'Fine', balance: 0, apr: 0 },
                { id: 'd3', name: 'Edge', balance: 10, apr: 60 },
                { id: 'd4', name: 'Str', balance: 10, apr: 'high' },
            ],
        });
        const neg = find(out, 'neg-debt-d1');
        const apr = find(out, 'apr-d1');
        assert.ok(neg && apr);
        assert.match(neg.detail, /negative balance/);
        assert.match(apr.detail, /unusual APR \(75%\)/);
        assert.ok(!find(out, 'neg-debt-d2'), 'zero balance is not negative');
        assert.ok(!find(out, 'apr-d3'), 'APR 60 is the inclusive boundary');
        assert.ok(!find(out, 'apr-d4'), 'non-numeric APR is skipped');
    });

    test('negative APR also flags', () => {
        const out = checkDataSanity({ ...base, debts: [{ id: 'd1', apr: -0.01 }] });
        assert.ok(find(out, 'apr-d1'));
    });
});

// ─── Dangling references ─────────────────────────────────────────────────────

describe('dangling references', () => {
    test('paid marks for deleted bills flag with a drop-paid fix and no focus', () => {
        const out = checkDataSanity({
            ...base,
            debts: [{ id: 'd1', balance: 1 }],
            paidStatus: { d1: true, ghost1: true, ghost2: false },
        });
        const w = find(out, 'dangling-paid');
        assert.ok(w);
        assert.equal(w.severity, 'notice');
        assert.match(w.detail, /2 paid mark\(s\)/);
        assert.deepEqual(w.fix, { type: 'drop-paid', ids: ['ghost1', 'ghost2'] });
        assert.ok(!('focus' in w));
    });

    test('paid marks on debts and bills are valid references', () => {
        const out = checkDataSanity({
            ...base,
            debts: [{ id: 'd1' }],
            recurringCosts: [{ id: 'c1', name: 'A', amount: 1 }],
            paidStatus: { d1: true, c1: true },
        });
        assert.ok(!out.some(w => w.id === 'dangling-paid'));
    });

    test('card-expense skips are validated by the id after the colon', () => {
        const out = checkDataSanity({
            ...base,
            recurringCosts: [{ id: 'd1', name: 'Card', amount: 1 }],
            cardExpenseSkips: ['cost:d1', 'cost:gone', 'barekey'],
        });
        const w = find(out, 'dangling-skips');
        assert.ok(w);
        assert.match(w.detail, /2 card-expense skip\(s\)/);
        assert.deepEqual(w.fix, { type: 'drop-skips', keys: ['cost:gone', 'barekey'] });
    });

    test('all-valid skips produce no warning', () => {
        const out = checkDataSanity({
            ...base,
            recurringCosts: [{ id: 'd1', name: 'Card', amount: 1 }],
            cardExpenseSkips: ['cost:d1'],
        });
        assert.ok(!out.some(w => w.id === 'dangling-skips'));
    });

    test('expenses linked to a deleted card flag; missing ids and live cards do not', () => {
        const out = checkDataSanity({
            ...base,
            debts: [{ id: 'd1', balance: 1 }],
            spendingBudgets: [{
                id: 'b1',
                expenses: [
                    { id: 'e1', cardDebtId: 'gone', amount: 1 },
                    { id: 'e2', cardDebtId: 'd1', amount: 1 },
                    { cardDebtId: 'gone2', amount: 1 }, // no id → skipped
                ],
            }],
        });
        const w = find(out, 'dangling-carddebt');
        assert.ok(w);
        assert.deepEqual(w.fix, { type: 'clear-card-link', ids: ['e1'] });
        assert.match(w.detail, /1 expense\(s\) charged to a card that no longer exists/);
    });

    test('card-linked bill marked direct flags; card-marked and unlinked do not', () => {
        const out = checkDataSanity({
            ...base,
            debts: [{ id: 'd1', balance: 1 }],
            recurringCosts: [
                { id: 'c1', name: 'Misrouted', amount: 10, cardDebtId: 'd1', paymentMethod: 'direct' },
                { id: 'c2', name: 'Ok', amount: 10, cardDebtId: 'd1', paymentMethod: 'card' },
                { id: 'c3', name: 'Plain', amount: 10, paymentMethod: 'direct' },
            ],
            oneTimeCosts: [
                { id: 'o1', name: 'AlsoBad', amount: 5, cardDebtId: 'd1' },
            ],
        });
        const w = find(out, 'card-method-mismatch');
        assert.ok(w);
        assert.match(w.detail, /2 bill\(s\) linked to a card but marked "direct"/);
        assert.match(w.detail, /"Misrouted"/);
        assert.deepEqual(w.focus.ids.sort(), ['c1', 'o1']);
    });
});

// ─── Month consistency ───────────────────────────────────────────────────────

describe('month consistency', () => {
    test('manual expenses dated outside the working month flag; autoCard, undated, in-month do not', () => {
        const out = checkDataSanity({
            ...base, // workingMonthKey '2026-8' → html '2026-09'
            spendingBudgets: [{
                id: 'b1',
                expenses: [
                    { id: 'e1', date: '2026-08-15', amount: 1 },
                    { id: 'e2', date: '2026-09-01', amount: 1 },
                    { id: 'e3', date: '2020-01-01', autoCard: true, amount: 1 },
                    { id: 'e4', amount: 1 },
                    { id: 'e5', date: '2026-08-20', amount: 1 },
                ],
            }],
        });
        const w = find(out, 'stray-expenses');
        assert.ok(w);
        assert.match(w.detail, /2 manual expense\(s\) dated outside the working month/);
        assert.ok(!('focus' in w) && !('fix' in w) && !('compare' in w));
    });

    test('no workingMonthKey means no stray-expense check and no crash', () => {
        const out = checkDataSanity({
            spendingBudgets: [{ id: 'b1', expenses: [{ date: '2020-01-01', amount: 1 }] }],
        });
        assert.ok(!out.some(w => w.id === 'stray-expenses'));
    });
});

// ─── Month-over-month drift ──────────────────────────────────────────────────

const prevArchive = (over = {}) => ({
    label: 'Prev Month',
    incomeEntries: [{ id: 'p1', label: 'Pay', amount: 100, date: '2026-08-01', scheduleType: 'monthly' }],
    recurringCosts: [{ id: 'pc1', name: 'Rent', amount: 1000, dueDay: 1 }],
    spendingBudgets: [],
    totalIncome: 100,
    totalCosts: 100,
    ...over,
});

describe('month-over-month drift', () => {
    test('income count jump flags with a month-compare payload', () => {
        const out = checkDataSanity({
            ...base,
            monthlyArchives: [prevArchive()],
            incomeEntries: Array.from({ length: 5 }, (_, i) => ({ id: `i${i}`, amount: 10 })),
        });
        const w = find(out, 'count-incomeEntries');
        assert.ok(w);
        assert.match(w.detail, /Income entries count jumped from 1 last month to 5/);
        assert.equal(w.compare.leftTitle, 'Prev Month · 1');
        assert.equal(w.compare.rightTitle, 'This month · 5');
        assert.equal(w.compare.matchDates, false);
        assert.equal(w.compare.leftTotal, 100);
        assert.equal(w.compare.rightTotal, 50);
        assert.equal(w.compare.left[0].name, 'Pay');
        assert.equal(w.compare.left[0].note, 'monthly');
    });

    test('count jump boundary: curr must exceed max(3, old*2)', () => {
        // old=2 → threshold max(3,4)=4; curr=4 does NOT flag, curr=5 does
        const mk = n => checkDataSanity({
            ...base,
            monthlyArchives: [prevArchive({
                incomeEntries: [{ amount: 1 }, { amount: 2 }],
            })],
            incomeEntries: Array.from({ length: n }, (_, i) => ({ id: `i${i}`, amount: 1 })),
        });
        assert.ok(!find(mk(4), 'count-incomeEntries'), '4 is not > max(3, 2*2)=4');
        assert.ok(find(mk(5), 'count-incomeEntries'));
    });

    test('zero old count never flags (guards divide-by-zero style jumps)', () => {
        const out = checkDataSanity({
            ...base,
            monthlyArchives: [prevArchive({ incomeEntries: [] })],
            incomeEntries: Array.from({ length: 10 }, (_, i) => ({ id: `i${i}`, amount: 1 })),
        });
        assert.ok(!out.some(w => w.id === 'count-incomeEntries'));
    });

    test('bill count jump uses bill rows and matchDates=true', () => {
        const out = checkDataSanity({
            ...base,
            monthlyArchives: [prevArchive()],
            recurringCosts: Array.from({ length: 5 }, (_, i) => ({ id: `c${i}`, name: `B${i}`, amount: 10, dueDay: i + 1 })),
        });
        const w = find(out, 'count-recurringCosts');
        assert.ok(w);
        assert.equal(w.compare.matchDates, true);
        assert.equal(w.compare.left[0].name, 'Rent');
        assert.equal(w.compare.left[0].when, 'Day 1');
        assert.equal(w.compare.left[0].note, '');
    });

    test('bill rows expose interval labels, missing names/days fall back', () => {
        const out = checkDataSanity({
            ...base,
            monthlyArchives: [prevArchive({
                recurringCosts: [
                    { amount: 50, intervalMonths: 3, dueDay: 15 },
                    { name: 'Once', amount: 5, intervalMonths: 1 },
                ],
            })],
            recurringCosts: Array.from({ length: 5 }, (_, i) => ({ id: `c${i}`, name: `B${i}`, amount: 1 })),
        });
        const w = find(out, 'count-recurringCosts');
        assert.ok(w);
        const [quarterly, monthly] = w.compare.left;
        assert.equal(quarterly.name, 'Bill');
        assert.equal(quarterly.when, 'Day 15');
        assert.equal(quarterly.note, 'Every 3 months');
        assert.equal(monthly.note, '');
        assert.equal(monthly.when, '');
    });

    test('income-jump fires above 2.5× and reports the ratio', () => {
        const out = checkDataSanity({
            ...base,
            monthlyArchives: [prevArchive()], // totalIncome 100
            incomeEntries: [{ id: 'i1', label: 'P', amount: 300 }],
        });
        const w = find(out, 'income-jump');
        assert.ok(w);
        assert.equal(w.severity, 'warning');
        assert.match(w.detail, /\$300.*3\.0×/);
        assert.equal(w.compare.leftTotal, 100);
        assert.equal(w.compare.rightTotal, 300);
        assert.equal(w.compare.matchDates, false);
    });

    test('income-jump boundary: exactly 2.5× does not flag', () => {
        const out = checkDataSanity({
            ...base,
            monthlyArchives: [prevArchive()],
            incomeEntries: [{ id: 'i1', amount: 250 }],
        });
        assert.ok(!out.some(w => w.id === 'income-jump'));
    });

    test('no prior income total means no jump/drop warnings', () => {
        const out = checkDataSanity({
            ...base,
            monthlyArchives: [prevArchive({ totalIncome: 0, incomeEntries: [] })],
            incomeEntries: [{ id: 'i1', amount: 5000 }],
        });
        assert.ok(!out.some(w => w.id === 'income-jump'));
        assert.ok(!out.some(w => w.id === 'income-drop'));
    });

    test('income-drop fires below 40% but not at exactly 40%', () => {
        const mk = total => checkDataSanity({
            ...base,
            monthlyArchives: [prevArchive()], // totalIncome 100
            incomeEntries: total > 0 ? [{ id: 'i1', amount: total }] : [],
        });
        assert.ok(!find(mk(40), 'income-drop'), '40% is the inclusive boundary');
        const w = find(mk(39), 'income-drop');
        assert.ok(w);
        assert.equal(w.severity, 'notice');
    });

    test('zero current income does not trigger income-drop', () => {
        const out = checkDataSanity({
            ...base,
            monthlyArchives: [prevArchive()],
            incomeEntries: [],
            recurringCosts: [{ id: 'c1', name: 'A', amount: 1 }],
        });
        assert.ok(!out.some(w => w.id === 'income-drop'));
    });

    test('cost-jump falls back to archive totalCosts when bills sum to zero', () => {
        const out = checkDataSanity({
            ...base,
            monthlyArchives: [prevArchive({ recurringCosts: [], totalCosts: 100 })],
            recurringCosts: [{ id: 'c1', name: 'B', amount: 300, dueDay: 1 }],
        });
        const w = find(out, 'cost-jump');
        assert.ok(w);
        assert.match(w.detail, /\$300.*3\.0×/);
        assert.equal(w.compare.matchDates, true);
        assert.equal(w.compare.leftTotal, 100);
        assert.equal(w.compare.rightTotal, 300);
    });

    test('zero previous bill total means no cost-jump', () => {
        const out = checkDataSanity({
            ...base,
            monthlyArchives: [prevArchive({ recurringCosts: [], totalCosts: 0 })],
            recurringCosts: [{ id: 'c1', name: 'B', amount: 500, dueDay: 1 }],
        });
        assert.ok(!out.some(w => w.id === 'cost-jump'));
    });

    test('repeated manual expense across months suggests bill conversion', () => {
        const out = checkDataSanity({
            ...base,
            monthlyArchives: [prevArchive({
                spendingBudgets: [{
                    id: 'b1',
                    expenses: [
                        { description: 'Netflix', amount: 15, date: '2026-08-05' },
                        { description: 'AutoCard', amount: 9, autoCard: true, date: '2026-08-05' },
                    ],
                }],
            })],
            spendingBudgets: [{
                id: 'b1',
                expenses: [
                    { id: 'e1', description: ' netflix ', amount: 15, date: '2026-09-05' },
                    { id: 'e2', description: 'AutoCard', amount: 9, autoCard: true, date: '2026-09-05' },
                    { id: 'e3', description: 'New', amount: 3, date: '2026-09-05' },
                ],
            }],
        });
        const w = find(out, 'repeat-expenses');
        assert.ok(w);
        assert.equal(w.severity, 'notice');
        assert.match(w.detail, /1 expense\(s\) also appeared in Prev Month/);
        assert.match(w.detail, /" netflix "/);
    });

    test('autoCard-only repeats do not trigger the suggestion', () => {
        const out = checkDataSanity({
            ...base,
            monthlyArchives: [prevArchive({
                spendingBudgets: [{
                    expenses: [{ description: 'Auto', amount: 9, autoCard: true, date: '2026-08-05' }],
                }],
            })],
            spendingBudgets: [{
                expenses: [{ description: 'Auto', amount: 9, autoCard: true, date: '2026-09-05' }],
            }],
        });
        assert.ok(!out.some(w => w.id === 'repeat-expenses'));
    });

    test('missing prev label falls back to "last month" in repeat detail', () => {
        const out = checkDataSanity({
            ...base,
            monthlyArchives: [prevArchive({
                label: undefined,
                spendingBudgets: [{ expenses: [{ description: 'X', amount: 1, date: '2026-08-01' }] }],
            })],
            spendingBudgets: [{ expenses: [{ description: 'X', amount: 1, date: '2026-09-01' }] }],
        });
        assert.match(find(out, 'repeat-expenses').detail, /last month/);
    });
});

// ─── Coverage ────────────────────────────────────────────────────────────────

describe('coverage check', () => {
    test('obligations without income flag; either costs OR debts alone suffice', () => {
        for (const state of [
            { recurringCosts: [{ id: 'c1', name: 'A', amount: 1 }] },
            { debts: [{ id: 'd1', balance: 1 }] },
        ]) {
            const out = checkDataSanity({ ...base, ...state });
            const w = find(out, 'no-income');
            assert.ok(w, 'expected no-income warning');
            assert.equal(w.severity, 'notice');
            assert.match(w.detail, /no income is configured/);
            assert.deepEqual(w.focus, { tab: 'income', kind: 'income', ids: [] });
        }
    });

    test('income present means no coverage warning', () => {
        const out = checkDataSanity({
            ...base,
            incomeEntries: [{ id: 'i1', amount: 1 }],
            recurringCosts: [{ id: 'c1', name: 'A', amount: 1 }],
        });
        assert.ok(!out.some(w => w.id === 'no-income'));
    });
});
