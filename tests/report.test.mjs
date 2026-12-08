import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gateRows, ordinal, summarize, verdictSentence } from '../web/report-model.js';

const report = JSON.parse(readFileSync(new URL('../web/report.json', import.meta.url)));

// Mirrors FORBIDDEN_KEYS in the private export script: none may ever be published.
const FORBIDDEN = new Set([
  'account', 'net_liquidation', 'nlv', 'initial_margin', 'available_funds', 'excess_liquidity',
  'unrealized_pnl', 'spreads', 'open_book_alerts', 'portfolio_synthesis', 'book_status', 'concentration',
  'c_available', 'market_credit_da', 'pay_over_da', 'credit', 'bid', 'ask', 'strike', 'spot',
  'underlying_spot', 'K_l', 'recommended_ks', 'execution_ticket', 'edge_da', 'margin_proxy_da',
]);

function* keys(obj) {
  if (Array.isArray(obj)) for (const v of obj) yield* keys(v);
  else if (obj && typeof obj === 'object') for (const [k, v] of Object.entries(obj)) { yield k; yield* keys(v); }
}

test('published data holds no account, book or price fields', () => {
  for (const k of keys(report)) assert.ok(!FORBIDDEN.has(k), `forbidden key ${k}`);
  const text = JSON.stringify(report);
  assert.ok(!text.includes('docs/') && !text.includes('.py'), 'repo-internal text leaked');
});

test('every trade has five gates and a known verdict', () => {
  for (const c of report.commodities) {
    for (const side of Object.values(c.sides)) {
      assert.equal(Object.keys(side.gates).length, 5);
      assert.ok(['APPROVED', 'CONDITIONAL', 'DISQUALIFIED'].includes(side.verdict));
    }
  }
});

test('verdicts follow the rule: any fail rules out, two cautions halve', () => {
  for (const c of report.commodities) {
    for (const side of Object.values(c.sides)) {
      const s = Object.values(side.gates);
      const fails = s.filter((x) => x === 'FAIL').length;
      const warns = s.filter((x) => x === 'WARN').length;
      const expected = fails ? 'DISQUALIFIED' : warns >= 2 ? 'CONDITIONAL' : 'APPROVED';
      assert.equal(side.verdict, expected, `${c.symbol}`);
    }
  }
});

test('summary counts add up', () => {
  const s = summarize(report);
  assert.equal(s.APPROVED + s.CONDITIONAL + s.DISQUALIFIED, s.total);
});

test('gate rows explain every check in words', () => {
  const c = report.commodities[0];
  for (const side of ['put', 'call']) {
    const rows = gateRows(c, side, 250000);
    assert.equal(rows.length, 5);
    for (const r of rows) assert.ok(r.meaning && r.value, `${r.key} missing text`);
  }
});

test('verdict sentence names the failing checks', () => {
  const side = { verdict: 'DISQUALIFIED', gates: { valuation: 'PASS', pricing_edge: 'FAIL', season: 'FAIL', cushion: 'PASS', capacity: 'PASS' } };
  assert.equal(verdictSentence(side), 'Ruled out: it fails the pricing edge and season checks.');
});

test('ordinals', () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 94].map(ordinal), ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '94th']);
});
