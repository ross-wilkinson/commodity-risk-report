import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assessTrade, snapHorizon, tailProbability } from '../web/model.js';

const tables = JSON.parse(readFileSync(new URL('../web/tables.json', import.meta.url)));
const base = { side: 'put', price: 70, shortStrike: 62, longStrike: 60, credit: 0.2, dte: 30, balance: 25000, riskPct: 2, dollarsPerPoint: 1000 };

test('snaps to the nearest horizon without blending', () => {
  assert.equal(snapHorizon([14, 21, 30, 45, 60], 33), 30);
  assert.equal(snapHorizon([14, 21, 30, 45, 60], 40), 45);
});

test('tail probability clamps conservatively at both ends', () => {
  assert.equal(tailProbability([0, 0.1, 0.2], [1, 0.3, 0.1], 0), 1);
  assert.equal(tailProbability([0, 0.1, 0.2], [1, 0.3, 0.1], 0.5), 0.1);
  assert.ok(Math.abs(tailProbability([0, 0.1, 0.2], [1, 0.3, 0.1], 0.15) - 0.2) < 1e-12);
});

test('tails fall as the move grows', () => {
  for (const s of Object.values(tables.symbols)) for (const h of Object.values(s.horizons)) {
    for (let i = 1; i < h.put.length; i++) assert.ok(h.put[i] <= h.put[i - 1] && h.call[i] <= h.call[i - 1]);
  }
});

test('default example finds no edge; a richer credit finds one', () => {
  assert.equal(assessTrade(base, tables, 'CL').verdict, 'no-edge');
  assert.equal(assessTrade({ ...base, credit: 0.6 }, tables, 'CL').verdict, 'edge');
});

test('sizing respects the risk limit', () => {
  const r = assessTrade(base, tables, 'CL');
  assert.equal(r.maxLossUsd, 1800);
  assert.equal(r.contracts, 0);
  assert.equal(assessTrade({ ...base, balance: 100000 }, tables, 'CL').contracts, 1);
});

test('rejects malformed spreads', () => {
  assert.ok(assessTrade({ ...base, longStrike: 64 }, tables, 'CL').errors.length > 0);
  assert.ok(assessTrade({ ...base, credit: 2 }, tables, 'CL').errors.length > 0);
  assert.ok(assessTrade({ ...base, shortStrike: 72, longStrike: 70 }, tables, 'CL').errors.length > 0);
});
