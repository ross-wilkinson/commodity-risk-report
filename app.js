import { initThemeToggle } from './theme.js?v=20261211a';
import { CONTRACTS, assessTrade, parseCalculatorParams, tailProbability } from './model.js?v=20261211a';

initThemeToggle();

const $ = (id) => document.getElementById(id);
const pct = (p, digits = 1) => `${(p * 100).toFixed(digits)}%`;
const usd = (v) => `${v < 0 ? '−' : ''}$${Math.abs(Math.round(v)).toLocaleString('en-US')}`;

const tables = await (await fetch('tables.json')).json();

for (const [symbol, c] of Object.entries(CONTRACTS)) {
  const option = document.createElement('option');
  option.value = symbol;
  option.textContent = `${c.name} (${symbol})`;
  $('symbol').append(option);
}
$('asof').textContent = `Tables built ${tables.generated} from daily front-month closes, ${tables.symbols.CL.history_start.slice(0, 4)} to ${tables.symbols.CL.history_end.slice(0, 4)}.`;

const handoff = parseCalculatorParams(window.location.search, CONTRACTS, tables);
if (handoff.symbol) $('symbol').value = handoff.symbol;
if (handoff.side) $('side').value = handoff.side;
for (const key of ['dte', 'price', 'short', 'long', 'credit']) {
  if (handoff.values[key] != null) $(key).value = String(handoff.values[key]);
}
if (handoff.loadedFromReport) {
  const notice = $('handoff-notice');
  const activeContract = CONTRACTS[$('symbol').value];
  const sideLabel = $('side').value === 'call' ? 'Calls' : 'Puts';
  notice.textContent = handoff.unsupportedSymbol
    ? `Loaded from Morning Report · ${handoff.unsupportedSymbol} is not in the calculator tables; showing ${activeContract.name} ${sideLabel}`
    : `Loaded from Morning Report · ${activeContract.name} ${sideLabel}`;
  notice.hidden = false;
}

const VERDICTS = {
  'no-edge': {
    title: 'No edge. Skip this one.',
    body: (r) =>
      `The credit pays for a ${pct(r.breakEven)} chance of a full loss. A move this big happened in ${pct(r.empirical)} of past windows. The market is not overpaying, so there is nothing to sell.`,
  },
  'too-thin': {
    title: 'Too rare to judge.',
    body: (r) =>
      `Only about ${r.hits} independent ${r.horizon}-day windows since 2000 reached this strike. That is too few to tell a real edge from luck.`,
  },
  edge: {
    title: 'The market is paying more than history says it needs.',
    body: (r) =>
      `The credit pays for a ${pct(r.breakEven)} chance of a full loss. A move this big happened in ${pct(r.empirical)} of past windows. That gap is the edge, if the next month looks like the last 26 years.`,
  },
};

function drawCurve(r, symbol, side) {
  const table = tables.symbols[symbol].horizons[String(r.horizon)];
  const grid = tables.move_grid;
  const tail = table[side];
  const W = 640, H = 260, L = 48, R = 16, T = 16, B = 40;
  const maxX = grid[grid.length - 1];
  const x = (m) => L + (m / maxX) * (W - L - R);
  const y = (p) => T + (1 - p) * (H - T - B);
  const path = grid.map((m, i) => `${i ? 'L' : 'M'}${x(m).toFixed(1)},${y(tail[i]).toFixed(1)}`).join('');
  const mx = Math.min(r.move, maxX);
  const yTicks = [0, 0.25, 0.5, 0.75, 1];
  const xTicks = [0, 0.1, 0.2, 0.3];
  $('curve').innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Share of past ${r.horizon}-day windows with a move at least this big">
      ${yTicks.map((p) => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(p)}" y2="${y(p)}"/><text class="tick" x="${L - 8}" y="${y(p) + 4}" text-anchor="end">${p * 100}%</text>`).join('')}
      ${xTicks.map((m) => `<text class="tick" x="${x(m)}" y="${H - B + 18}" text-anchor="middle">${m * 100}%</text>`).join('')}
      <text class="axis-label" x="${(L + W - R) / 2}" y="${H - 4}" text-anchor="middle">Move to the short strike (${side === 'put' ? 'down' : 'up'})</text>
      <line class="breakeven" x1="${L}" x2="${W - R}" y1="${y(r.breakEven)}" y2="${y(r.breakEven)}"/>
      <text class="label" x="${W - R}" y="${y(r.breakEven) - 6}" text-anchor="end">Break-even ${pct(r.breakEven)}</text>
      <path class="curve" d="${path}"/>
      <circle class="marker" cx="${x(mx)}" cy="${y(tailProbability(grid, tail, mx))}" r="5"><title>${pct(r.move)} move: ${pct(r.empirical)} of windows</title></circle>
      <text class="label" x="${x(mx) + 10}" y="${Math.min(y(r.empirical), y(r.breakEven)) - 22}">Your strike: ${pct(r.empirical)}</text>
    </svg>`;
  $('curve-caption').textContent = `Share of ${table.windows.toLocaleString('en-US')} overlapping ${r.horizon}-day windows (about ${table.independent_windows} independent) where the price moved at least this far. The trade has an edge only where the curve sits below the break-even line.`;
}

function render() {
  const symbol = $('symbol').value;
  const side = $('side').value;
  const contract = CONTRACTS[symbol];
  $('units').textContent = `Prices in ${contract.unit}. One point is worth $${contract.dollarsPerPoint.toLocaleString('en-US')} per contract.`;
  const r = assessTrade(
    {
      side,
      price: Number($('price').value),
      shortStrike: Number($('short').value),
      longStrike: Number($('long').value),
      credit: Number($('credit').value),
      dte: Number($('dte').value),
      balance: Number($('balance').value),
      riskPct: Number($('risk').value),
      dollarsPerPoint: contract.dollarsPerPoint,
    },
    tables,
    symbol,
  );
  const verdict = $('verdict');
  if (r.errors.length) {
    verdict.className = 'panel verdict error';
    verdict.innerHTML = `<h2>Check the inputs</h2><ul>${r.errors.map((e) => `<li>${e}</li>`).join('')}</ul>`;
    $('curve').innerHTML = '';
    $('sizing').innerHTML = '';
    return;
  }
  const v = VERDICTS[r.verdict];
  verdict.className = `panel verdict ${r.verdict}`;
  verdict.innerHTML = `<h2>${v.title}</h2><p>${v.body(r)}</p><p class="note">Using the ${r.horizon}-day table, the closest to ${$('dte').value} days.</p>`;
  drawCurve(r, symbol, side);
  $('sizing').innerHTML = [
    ['Credit per contract', usd(r.creditUsd)],
    ['Most you can lose per contract', usd(r.maxLossUsd)],
    ['Contracts within your risk limit', String(r.contracts)],
    ['Average result per contract, if history repeats', usd(r.expectedUsd)],
  ]
    .map(([k, val]) => `<div><dt>${k}</dt><dd>${val}</dd></div>`)
    .join('');
}

$('trade').addEventListener('input', render);
render();
