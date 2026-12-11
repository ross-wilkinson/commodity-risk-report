// Pure helpers for the report page: no DOM, so they can be tested with `node --test`.

export const STATUS = {
  PASS: { label: 'Pass', icon: '✓', tone: 'good' },
  WARN: { label: 'Caution', icon: '!', tone: 'warn' },
  FAIL: { label: 'Fail', icon: '✕', tone: 'bad' },
};

export const VERDICT = {
  APPROVED: { label: 'Passes', icon: '✓', tone: 'good', order: 0 },
  CONDITIONAL: { label: 'Half size', icon: '½', tone: 'warn', order: 1 },
  DISQUALIFIED: { label: 'Ruled out', icon: '✕', tone: 'bad', order: 2 },
};

export const SIDES = {
  put: { short: 'Puts', long: 'Short put credit spread, below today’s price', dir: 'below' },
  call: { short: 'Calls', long: 'Short call credit spread, above today’s price', dir: 'above' },
};

export const GATES = [
  { key: 'valuation', name: 'Price level' },
  { key: 'pricing_edge', name: 'Pricing edge' },
  { key: 'season', name: 'Season' },
  { key: 'cushion', name: 'Cushion' },
  { key: 'capacity', name: 'Room in the account' },
];

export const pct = (p, digits = 0) => `${(p * 100).toFixed(digits)}%`;

export function ordinal(n) {
  const r = n % 100;
  if (r >= 11 && r <= 13) return `${n}th`;
  return `${n}${{ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'}`;
}

export function formatDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', {
    month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC',
  });
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** One row per check: name, status, the number behind it, and what it means. */
export function gateRows(commodity, sideKey, balance) {
  const side = commodity.sides[sideKey];
  const m = side.metrics;
  const g = side.gates;
  const pctile = Math.round(commodity.price_percentile * 100);
  const rows = [];

  const valuation = {
    put: {
      PASS: 'Below the 65th percentile, so the price is not near a cyclical high.',
      WARN: 'At or above the 65th percentile. High prices have further to fall.',
      FAIL: 'Near a cyclical high just before harvest or delivery season.',
    },
    call: {
      PASS: 'Above the 35th percentile, so the price is not near a cyclical low.',
      WARN: 'At or below the 35th percentile. Low prices have further to rise.',
      FAIL: 'At or below the 25th percentile, a cyclical low.',
    },
  }[sideKey][g.valuation];
  rows.push({ ...GATES[0], status: g.valuation, value: `${ordinal(pctile)} percentile`, meaning: valuation });

  let edge;
  if (!side.priced) edge = 'No strike had a usable two-sided quote, so there is nothing to price.';
  else if (g.pricing_edge === 'FAIL') edge = 'The option pays less than the average loss in past windows. No edge.';
  else if (g.pricing_edge === 'WARN' && m.coverage_ratio < 1.5) edge = 'The option pays more than the average past loss, but by less than 1.5 times.';
  else if (g.pricing_edge === 'WARN') edge = 'The ratio is healthy, but the edge is under $200 a contract.';
  else edge = 'The option pays at least 1.5 times the average loss in past windows.';
  rows.push({
    ...GATES[1], status: g.pricing_edge,
    value: m.coverage_ratio == null ? 'Not priced' : `${m.coverage_ratio.toFixed(2)}×`,
    meaning: edge,
  });

  const flag = m.seasonal_flag;
  const season = {
    AVOID: 'The expiry month has a record of large moves against this trade.',
    PREFER: 'The expiry month has historically favored this side.',
    NEUTRAL: g.season === 'WARN'
      ? 'Harvest or delivery season, with no seasonal edge to offset it.'
      : 'No reliable seasonal pattern for the expiry month.',
  }[flag];
  rows.push({ ...GATES[2], status: g.season, value: flag[0] + flag.slice(1).toLowerCase(), meaning: season });

  let cushion;
  if (!side.priced) cushion = 'No strike to test.';
  else if (g.cushion === 'FAIL') cushion = 'In 55% or more of past windows, the price got halfway to the strike.';
  else if (m.touch_probability >= 0.4 && m.short_strike_distance_pct < 6) cushion = 'In 40% or more of past windows, the price got halfway to the strike. The strike is also under 6% away.';
  else if (m.touch_probability >= 0.4) cushion ='In 40% or more of past windows, the price got halfway to the strike.';
  else if (g.cushion === 'WARN') cushion = 'The strike sits less than 6% from today’s price.';
  else cushion = 'The price rarely got halfway to the strike, and the strike is at least 6% away.';
  rows.push({
    ...GATES[3], status: g.cushion,
    value: side.priced ? `${pct(m.touch_probability)} halfway · ${m.short_strike_distance_pct}% away` : 'Not priced',
    meaning: cushion,
  });

  const n = m.sample_account_contracts;
  const usd = `$${balance.toLocaleString('en-US')}`;
  let capacity;
  if (!side.priced) capacity = 'No strike to size.';
  else if (g.capacity === 'FAIL') capacity = `A ${usd} sample account cannot hold one contract within its limits.`;
  else if (g.capacity === 'WARN') capacity = 'A related group of commodities is near its 40% limit.';
  else capacity = `A ${usd} sample account can hold ${plural(n, 'contract')} within its limits.`;
  rows.push({ ...GATES[4], status: g.capacity, value: side.priced ? plural(n, 'contract') : 'Not priced', meaning: capacity });

  return rows;
}

/** A one-sentence reason for the verdict. */
export function verdictSentence(side) {
  const fails = GATES.filter((g) => side.gates[g.key] === 'FAIL').map((g) => g.name.toLowerCase());
  const warns = GATES.filter((g) => side.gates[g.key] === 'WARN').map((g) => g.name.toLowerCase());
  const list = (a) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
  if (side.verdict === 'DISQUALIFIED') return `Ruled out: it fails the ${list(fails)} ${fails.length === 1 ? 'check' : 'checks'}.`;
  if (side.verdict === 'CONDITIONAL') return `Allowed at half size: cautions on ${list(warns)}.`;
  if (warns.length) return `Passes, with one caution on ${list(warns)}.`;
  return 'Passes every check.';
}

export function summarize(report) {
  const counts = { APPROVED: 0, CONDITIONAL: 0, DISQUALIFIED: 0 };
  for (const c of report.commodities) for (const s of Object.values(c.sides)) counts[s.verdict] += 1;
  return { total: report.commodities.length * 2, ...counts };
}

/** Points where both lines exist, for the chart and the table view. */
export function chartPoints(side) {
  return side.curve.filter((p) => p.historical != null);
}

/** Commodities with at least one side matching the active verdict filter. */
export function filterCommodities(commodities, filter) {
  if (!filter || filter === 'ALL') return commodities;
  return commodities.filter((c) => c.sides.put.verdict === filter || c.sides.call.verdict === filter);
}

/** Pick the active side on a commodity that respects the active filter. */
export function matchingSide(commodity, filter, preferredSide = 'put') {
  if (!commodity) return preferredSide;
  if (!filter || filter === 'ALL') return preferredSide;
  if (commodity.sides[preferredSide]?.verdict === filter) return preferredSide;
  return ['put', 'call'].find((s) => commodity.sides[s]?.verdict === filter) || preferredSide;
}

/**
 * Resolve which (symbol, side) should be inspected after a filter change.
 * Keeps current selection if its (symbol, side) matches; otherwise jumps to the
 * first visible matching commodity and matching side.
 */
export function resolveFilterSelection(commodities, currentSymbol, currentSide, filter) {
  const visible = filterCommodities(commodities, filter);
  if (!visible.length) return { symbol: null, side: currentSide, visible };
  if (!filter || filter === 'ALL') {
    const match = visible.find((c) => c.symbol === currentSymbol) || visible[0];
    return { symbol: match.symbol, side: currentSide, visible };
  }
  const current = visible.find((c) => c.symbol === currentSymbol);
  if (current && current.sides[currentSide]?.verdict === filter) {
    return { symbol: current.symbol, side: currentSide, visible };
  }
  const first = visible[0];
  return { symbol: first.symbol, side: matchingSide(first, filter, 'put'), visible };
}

/**
 * Build the calculator handoff URL using only real snapshot fields present on
 * the commodity/side object (never fabricating prices, strikes, or credits).
 */
export function buildCalculatorUrl(commodity, sideKey) {
  if (!commodity) return 'calculator.html';
  const params = new URLSearchParams();
  if (commodity.symbol) params.set('symbol', commodity.symbol);
  if (sideKey === 'put' || sideKey === 'call') params.set('side', sideKey);
  if (Number.isFinite(commodity.days_to_expiry) && commodity.days_to_expiry > 0) {
    params.set('dte', String(commodity.days_to_expiry));
  }
  const side = commodity.sides?.[sideKey];
  const optionalPairs = [
    ['price', commodity.price],
    ['short', side?.short_strike],
    ['long', side?.long_strike],
    ['credit', side?.credit],
  ];
  for (const [key, val] of optionalPairs) {
    if (Number.isFinite(val) && val > 0) params.set(key, String(val));
  }
  const qs = params.toString();
  return qs ? `calculator.html?${qs}` : 'calculator.html';
}
