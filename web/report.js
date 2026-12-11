import { initThemeToggle } from './theme.js?v=20261211a';
import {
  SIDES, STATUS, VERDICT, buildCalculatorUrl, chartPoints, filterCommodities, formatDate, gateRows, matchingSide, ordinal, pct, resolveFilterSelection, summarize, verdictSentence,
} from './report-model.js?v=20261211a';

initThemeToggle();

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const report = await (await fetch('report.json', { cache: 'no-cache' })).json();
const date = formatDate(report.snapshot_date);
const balance = report.sample_account.balance_usd;
const state = { symbol: report.commodities[0].symbol, side: 'put', filter: 'ALL' };

// ---------- Header and KPI summary ----------

$('eyebrow').textContent = `Commodity options · snapshot of ${date}`;
const sum = summarize(report);
$('intro').textContent =
  `On the morning of ${date}, the engine checked ${sum.total} possible trades across ${report.commodities.length} commodity futures. ` +
  `Here is what it found, for a sample $${balance.toLocaleString('en-US')} account with no other trades.`;

const passingLabels = [];
for (const c of report.commodities) {
  for (const s of ['put', 'call']) {
    if (c.sides[s].verdict === 'APPROVED') {
      passingLabels.push(`${c.symbol} ${SIDES[s].short.toLowerCase()}`);
    }
  }
}

$('summary').innerHTML = [
  ['Trades checked', sum.total, '', `${report.commodities.length} futures · puts & calls`],
  ['Passes', sum.APPROVED, 'good', passingLabels.length ? passingLabels.join(', ') : 'None in snapshot'],
  ['Half size', sum.CONDITIONAL, 'warn', '2+ cautions · 50% size limit'],
  ['Ruled out', sum.DISQUALIFIED, 'bad', 'Failed 1+ of 5 veto checks'],
].map(([k, v, tone, sub]) => `
  <div class="kpiCard">
    <dt class="kpiLabel">${tone ? `<span class="dot ${tone}" aria-hidden="true"></span>` : ''}${k}</dt>
    <dd class="kpiValue ${tone}">${v}</dd>
    <span class="kpiSub">${esc(sub)}</span>
  </div>`).join('');

const chip = (verdict) => {
  const v = VERDICT[verdict];
  return `<span class="chip ${v.tone}"><span class="chip-icon" aria-hidden="true">${v.icon}</span>${v.label}</span>`;
};

// ---------- Filter bar & screening matrix ----------

const FILTERS = [
  ['ALL', `All (${sum.total})`],
  ['APPROVED', `Passes (${sum.APPROVED})`],
  ['CONDITIONAL', `Half size (${sum.CONDITIONAL})`],
  ['DISQUALIFIED', `Ruled out (${sum.DISQUALIFIED})`],
];

function renderBoard() {
  $('verdict-filter').innerHTML = FILTERS.map(([key, label]) =>
    `<button type="button" aria-pressed="${state.filter === key}" data-filter="${key}">${esc(label)}</button>`).join('');

  const rows = filterCommodities(report.commodities, state.filter);

  const tbody = $('board').querySelector('tbody');
  if (!rows.length) {
    tbody.innerHTML = '<tr class="boardEmptyRow"><td colspan="4" class="boardEmpty">No trades match this filter.</td></tr>';
    return;
  }

  tbody.innerHTML = rows.map((c) => {
    const pctile = Math.round(c.price_percentile * 100);
    const activeRow = c.symbol === state.symbol ? ' class="is-row-active"' : '';
    return `
      <tr${activeRow}>
        <th scope="row">
          <div class="cmdCell">
            <span class="cmdSym">${esc(c.symbol)}</span>
            <div class="cmdMeta">
              <span class="cmdName">${esc(c.name)}</span>
              <span class="cmdSub">${esc(c.exchange)} · ${c.days_to_expiry}d DTE</span>
            </div>
          </div>
        </th>
        <td class="pctCell">
          <div class="pctBarWrap">
            <span class="pctTrack" aria-hidden="true"><span class="pctFill" style="width:${pctile}%"></span></span>
            <span class="pctVal">${ordinal(pctile)}</span>
          </div>
        </td>
        ${['put', 'call'].map((s) => {
          const isSelected = c.symbol === state.symbol && s === state.side;
          return `<td class="sideCell" data-side="${s}"><button type="button" class="board-btn${isSelected ? ' is-selected' : ''}" data-symbol="${c.symbol}" data-side="${s}"
            aria-label="${esc(c.name)} ${SIDES[s].short.toLowerCase()}: ${VERDICT[c.sides[s].verdict].label}"><span class="sideMiniLabel" aria-hidden="true">${SIDES[s].short}</span>${chip(c.sides[s].verdict)}</button></td>`;
        }).join('')}
      </tr>`;
  }).join('');
}

$('verdict-filter').addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-filter]');
  if (!btn) return;
  state.filter = btn.dataset.filter;
  const resolved = resolveFilterSelection(report.commodities, state.symbol, state.side, state.filter);
  state.symbol = resolved.symbol;
  state.side = resolved.side;
  render();
});

$('board').addEventListener('click', (e) => {
  const btn = e.target.closest('.board-btn');
  if (!btn) return;
  select(btn.dataset.symbol, btn.dataset.side);
  if (window.innerWidth < 1100) {
    $('detail').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  $('detail').focus({ preventScroll: true });
});

function stepCommodity(delta) {
  const visible = filterCommodities(report.commodities, state.filter);
  if (visible.length <= 1) return;
  const idx = visible.findIndex((c) => c.symbol === state.symbol);
  const nextIdx = idx === -1 ? 0 : (idx + delta + visible.length) % visible.length;
  const nextCommodity = visible[nextIdx];
  select(nextCommodity.symbol, matchingSide(nextCommodity, state.filter, state.side));
}

$('prev-commodity').addEventListener('click', () => stepCommodity(-1));
$('next-commodity').addEventListener('click', () => stepCommodity(1));

// ---------- Pickers ----------

function radios(el, items, current, onPick) {
  el.innerHTML = items.map(([value, label]) =>
    `<button type="button" role="radio" aria-checked="${value === current}" data-value="${value}">${esc(label)}</button>`).join('');
  el.onclick = (e) => {
    const b = e.target.closest('button');
    if (b) onPick(b.dataset.value);
  };
  el.onkeydown = (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    const btns = [...el.querySelectorAll('button')];
    const i = btns.findIndex((b) => b.getAttribute('aria-checked') === 'true');
    const next = btns[(i + (e.key === 'ArrowRight' ? 1 : btns.length - 1)) % btns.length];
    onPick(next.dataset.value);
    el.querySelector(`[data-value="${next.dataset.value}"]`).focus();
    e.preventDefault();
  };
  el.querySelectorAll('button').forEach((b) => { b.tabIndex = b.dataset.value === current ? 0 : -1; });
}

function select(symbol, side) {
  state.symbol = symbol;
  state.side = side;
  render();
}

// ---------- Chart ----------

const R = 18, T = 20, B = 46;
let W = 640, H = 320, L = 50;

function drawChart(c, side) {
  const pts = chartPoints(side);
  const box = $('chart');
  $('tooltip').hidden = true;
  W = Math.max(280, Math.round(box.clientWidth || 640));
  H = W < 480 ? 250 : 320;
  L = W < 480 ? 38 : 50;
  if (!side.priced || pts.length < 5) {
    box.innerHTML = '<p class="note empty">No chart: the engine could not place a strike for this trade.</p>';
    $('chart-table').innerHTML = '';
    return;
  }
  const xMin = 1, xMax = 25;
  const yTop = Math.min(1, Math.ceil(Math.max(...pts.map((p) => Math.max(p.historical_hi ?? 0, p.historical, p.market ?? 0))) * 10) / 10);
  const x = (d) => L + ((d - xMin) / (xMax - xMin)) * (W - L - R);
  const y = (p) => T + (1 - p / yTop) * (H - T - B);
  const line = (key) => {
    let d = '', pen = false;
    for (const p of pts) {
      if (p[key] == null) { pen = false; continue; }
      d += `${pen ? 'L' : 'M'}${x(p.distance_pct).toFixed(1)},${y(p[key]).toFixed(1)}`;
      pen = true;
    }
    return d;
  };
  const banded = pts.filter((p) => p.historical_lo != null && p.historical_hi != null);
  const band = banded.length > 1
    ? `M${banded.map((p) => `${x(p.distance_pct).toFixed(1)},${y(p.historical_hi).toFixed(1)}`).join('L')}` +
      `L${banded.slice().reverse().map((p) => `${x(p.distance_pct).toFixed(1)},${y(p.historical_lo).toFixed(1)}`).join('L')}Z`
    : '';
  const step = yTop <= 0.3 ? 0.05 : yTop <= 0.6 ? 0.1 : 0.2;
  const yTicks = [];
  for (let v = 0; v <= yTop + 1e-9; v += step) yTicks.push(+v.toFixed(2));
  const xTicks = [1, 5, 10, 15, 20, 25];

  const both = pts.filter((p) => p.market != null && p.distance_pct >= 3 && p.distance_pct <= 18);
  let labels = '';
  if (both.length) {
    const at = both.reduce((a, p) => (Math.abs(p.market - p.historical) > Math.abs(a.market - a.historical) ? p : a), both[0]);
    let yh = y(at.historical), ym = y(at.market);
    const marketAbove = ym < yh;
    if (Math.abs(yh - ym) < 18) {
      const mid = (yh + ym) / 2;
      ym = marketAbove ? mid - 9 : mid + 9;
      yh = marketAbove ? mid + 9 : mid - 9;
    }
    const lx = x(at.distance_pct) + 8;
    labels = `<text class="direct" x="${lx}" y="${ym + (marketAbove ? -8 : 16)}">Option prices</text>
      <text class="direct" x="${lx}" y="${yh + (marketAbove ? 16 : -8)}">History</text>`;
  }

  const strike = side.priced ? side.metrics.short_strike_distance_pct : null;
  const strikeMark = strike != null && strike >= xMin && strike <= xMax
    ? `<line class="strike" x1="${x(strike)}" x2="${x(strike)}" y1="${T}" y2="${H - B}"/>
       <text class="strike-label" x="${x(strike) + (strike > 18 ? -6 : 6)}" y="${T + 12}" text-anchor="${strike > 18 ? 'end' : 'start'}">Engine’s strike, ${strike}%</text>`
    : '';

  const dirWord = SIDES[state.side].dir;
  box.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Chance the ${esc(c.name.toLowerCase())} price ends at least a given distance ${dirWord} today’s price: history versus option prices">
      ${yTicks.map((p) => `<line class="gridline" x1="${L}" x2="${W - R}" y1="${y(p)}" y2="${y(p)}"/><text class="tick" x="${L - 8}" y="${y(p) + 4}" text-anchor="end">${Math.round(p * 100)}%</text>`).join('')}
      <line class="axis" x1="${L}" x2="${W - R}" y1="${H - B}" y2="${H - B}"/>
      ${xTicks.map((d) => `<text class="tick" x="${x(d)}" y="${H - B + 18}" text-anchor="middle">${d}%</text>`).join('')}
      <text class="tick axis-title" x="${(L + W - R) / 2}" y="${H - 6}" text-anchor="middle">Distance ${dirWord} today’s price</text>
      ${band ? `<path class="band" d="${band}"/>` : ''}
      ${strikeMark}
      <path class="series hist" d="${line('historical')}"/>
      <path class="series market" d="${line('market')}"/>
      ${labels}
      <line class="crosshair" id="crosshair" y1="${T}" y2="${H - B}" visibility="hidden"/>
      <circle class="hover-dot hist" id="hd-h" r="5" visibility="hidden"/>
      <circle class="hover-dot market" id="hd-m" r="5" visibility="hidden"/>
      <rect class="hit" x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}"/>
    </svg>`;

  const svg = box.querySelector('svg');
  const tip = $('tooltip');
  const hide = () => {
    tip.hidden = true;
    ['crosshair', 'hd-h', 'hd-m'].forEach((id) => svg.getElementById(id).setAttribute('visibility', 'hidden'));
  };
  svg.querySelector('.hit').addEventListener('pointermove', (e) => {
    const r = svg.getBoundingClientRect();
    const sx = ((e.clientX - r.left) / r.width) * W;
    const p = pts.reduce((a, q) => (Math.abs(x(q.distance_pct) - sx) < Math.abs(x(a.distance_pct) - sx) ? q : a), pts[0]);
    const cx = x(p.distance_pct);
    const ch = svg.getElementById('crosshair');
    ch.setAttribute('x1', cx); ch.setAttribute('x2', cx); ch.setAttribute('visibility', 'visible');
    const hh = svg.getElementById('hd-h');
    hh.setAttribute('cx', cx); hh.setAttribute('cy', y(p.historical)); hh.setAttribute('visibility', 'visible');
    const hm = svg.getElementById('hd-m');
    if (p.market != null) {
      hm.setAttribute('cx', cx); hm.setAttribute('cy', y(p.market)); hm.setAttribute('visibility', 'visible');
    } else hm.setAttribute('visibility', 'hidden');
    tip.innerHTML = `<strong>${p.distance_pct.toFixed(1)}% ${dirWord}</strong>
      <span><i class="swatch hist"></i>History ${pct(p.historical, 1)}</span>
      <span><i class="swatch market"></i>Option prices ${p.market == null ? 'no quote' : pct(p.market, 1)}</span>`;
    tip.hidden = false;
    const px = r.left + (cx / W) * r.width;
    const vw = document.documentElement.clientWidth;
    const left = px + 12 + tip.offsetWidth > vw - 8 ? Math.max(8, px - tip.offsetWidth - 12) : px + 12;
    tip.style.left = `${left + window.scrollX}px`;
    tip.style.top = `${e.clientY + window.scrollY - tip.offsetHeight - 12}px`;
  });
  svg.querySelector('.hit').addEventListener('pointerleave', hide);

  $('chart-table').innerHTML = `
    <thead><tr><th scope="col">Distance ${dirWord}</th><th scope="col">History</th><th scope="col">History range</th><th scope="col">Option prices</th></tr></thead>
    <tbody>${pts.map((p) => `<tr><td>${p.distance_pct.toFixed(1)}%</td><td>${pct(p.historical, 1)}</td>
      <td>${p.historical_lo == null ? '–' : `${(p.historical_lo * 100).toFixed(1)}–${pct(p.historical_hi, 1)}`}</td>
      <td>${p.market == null ? '–' : pct(p.market, 1)}</td></tr>`).join('')}</tbody>`;
}

// ---------- Detail ----------

function render() {
  const visible = filterCommodities(report.commodities, state.filter);
  const c = state.symbol ? report.commodities.find((k) => k.symbol === state.symbol) : null;
  renderBoard();

  const visibleIdx = c ? visible.findIndex((k) => k.symbol === c.symbol) : -1;
  $('detail-position').textContent = visible.length && visibleIdx >= 0 ? `${visibleIdx + 1} / ${visible.length}` : '0 / 0';
  $('prev-commodity').disabled = visible.length <= 1;
  $('next-commodity').disabled = visible.length <= 1;

  radios($('side-picker'), [['put', SIDES.put.short], ['call', SIDES.call.short]], state.side, (v) => {
    if (c) select(c.symbol, v);
  });

  if (!c) {
    $('detail-heading').textContent = 'No matching trades';
    $('detail-sub').textContent = 'No commodities in this snapshot match the selected filter.';
    $('detail-meta').textContent = '0 matches';
    $('verdict-line').textContent = 'Choose another verdict filter to inspect a trade.';
    $('load-in-calc').href = 'calculator.html';
    $('chart-title').textContent = 'No curve to display';
    $('chart-caption').textContent = '';
    $('chart').innerHTML = '<p class="note empty">No matching trades for this filter.</p>';
    $('chart-read').textContent = '';
    $('chart-table').innerHTML = '';
    $('gates').innerHTML = '';
    $('season').hidden = true;
    $('season-note').textContent = '';
    return;
  }

  const side = c.sides[state.side];

  $('detail-heading').innerHTML = `${esc(c.name)} ${esc(SIDES[state.side].short.toLowerCase())} ${chip(side.verdict)}`;
  $('detail-sub').textContent =
    `${SIDES[state.side].long}. Options expire ${formatDate(c.expiry_date)}, ${c.days_to_expiry} days after the snapshot.`;
  $('detail-meta').textContent = `${c.exchange} · ${ordinal(Math.round(c.price_percentile * 100))} pctile`;
  $('verdict-line').textContent = verdictSentence(side);
  $('load-in-calc').href = buildCalculatorUrl(c, state.side);

  const dirWord = SIDES[state.side].dir;
  $('chart-title').textContent = `Chance the price ends at least this far ${dirWord} today’s price by expiry`;
  const yrs = `${c.history_start.slice(0, 4)}–${c.history_end.slice(0, 4)}`;
  $('chart-caption').textContent = side.history_windows
    ? `History: ${side.history_windows.toLocaleString('en-US')} past ${side.horizon_days}-day windows from ${yrs} at a similar price level (about ${Math.round(side.independent_windows)} non-overlapping).`
    : '';
  drawChart(c, side);
  $('chart-read').textContent = side.priced
    ? 'Where the option-price line sits above history, buyers pay more for protection than past moves would justify. That gap is what a seller is paid for.'
    : 'The engine could not place a strike on this side, so it was not priced.';

  $('gates').innerHTML = gateRows(c, state.side, balance).map((g) => {
    const s = STATUS[g.status];
    return `<li class="gate">
      <div class="gateTop">
        <span class="gate-name">${esc(g.name)}</span>
        <span class="gate-status ${s.tone}"><span class="chip-icon" aria-hidden="true">${s.icon}</span>${s.label}</span>
      </div>
      <span class="gate-value">${esc(g.value)}</span>
      <span class="gate-meaning">${esc(g.meaning)}</span>
    </li>`;
  }).join('');

  $('season').hidden = !side.seasonal_note;
  $('season-note').textContent = side.seasonal_note || '';
}

// ---------- Limits and footer ----------

const years = report.commodities.map((c) => (Date.parse(c.history_end) - Date.parse(c.history_start)) / 3.156e10);
const spanYears = [Math.floor(Math.min(...years)), Math.round(Math.max(...years))];
$('limits').innerHTML = [
  `This is one morning: ${date}. Prices move every minute, and a result from that day says nothing about today.`,
  'Some option quotes were delayed exchange prices. A thin or stale quote can make the market line jumpy.',
  `History covers between ${spanYears[0]} and ${spanYears[1]} years of daily closes, depending on the commodity. A crisis bigger than any in that window is not in the count.`,
  `The $${balance.toLocaleString('en-US')} account is made up. The room-in-the-account check changes with every real account.`,
  'No option prices, strikes, credits or account details are published here. Only probabilities, percentiles and check results.',
  'It ignores commissions, slippage, taxes and early assignment.',
].map((t) => `<li>${esc(t)}</li>`).join('');

$('footer-asof').textContent = `Snapshot taken ${date}. Report schema version ${report.schema_version}.`;

render();

let lastWidth = $('chart').clientWidth;
new ResizeObserver(() => {
  const w = $('chart').clientWidth;
  if (Math.abs(w - lastWidth) < 8) return;
  lastWidth = w;
  const c = state.symbol ? report.commodities.find((k) => k.symbol === state.symbol) : null;
  if (c) drawChart(c, c.sides[state.side]);
}).observe($('chart'));
