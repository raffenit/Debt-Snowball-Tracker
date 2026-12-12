// Contract tests for src/core/constants.js — pins values that mutation
// testing flagged as unasserted (18 surviving mutants).

import { test, describe } from 'vitest';
import assert from 'node:assert/strict';
import {
    STORE_URL_PATH,
    MAX_SIMULATION_MONTHS,
    DEFAULT_STRATEGY,
    DEBT_CHART_COLORS,
} from './helpers.js';

describe('constants', () => {
    test('STORE_URL_PATH points at the hidden storage dashboard', () => {
        assert.equal(STORE_URL_PATH, 'snowball-store');
    });

    test('MAX_SIMULATION_MONTHS caps the payoff horizon', () => {
        assert.equal(MAX_SIMULATION_MONTHS, 1200);
    });

    test('DEFAULT_STRATEGY is snowball', () => {
        assert.equal(DEFAULT_STRATEGY, 'snowball');
    });

    test('DEBT_CHART_COLORS is a non-empty palette of border/bg pairs', () => {
        assert.ok(Array.isArray(DEBT_CHART_COLORS));
        assert.ok(DEBT_CHART_COLORS.length >= 5);
        for (const c of DEBT_CHART_COLORS) {
            assert.equal(typeof c.border, 'string');
            assert.ok(c.border.length > 0);
            assert.equal(typeof c.bg, 'string');
            assert.ok(c.bg.length > 0);
            assert.match(c.border, /^rgba?\(/);
            assert.match(c.bg, /^rgba?\(/);
        }
    });
});
