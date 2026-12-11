// Pure functions: no DOM, so they can be tested with `node --test`.

/**
 * Contract size: US dollars per one point of the quoted price.
 * Checked 2026-12-08 against the exchange specs: CL 1,000 bbl, NG 10,000 MMBtu, GC 100 oz (CME);
 * ZC/ZS/ZW 5,000 bu quoted in cents (CBOT); SB 112,000 lb and KC 37,500 lb quoted in cents (ICE).
 */
export const CONTRACTS = {
  CL: { name: 'Crude oil (WTI)', unit: '$/barrel', dollarsPerPoint: 1000 },
  NG: { name: 'Natural gas', unit: '$/MMBtu', dollarsPerPoint: 10000 },
  GC: { name: 'Gold', unit: '$/troy oz', dollarsPerPoint: 100 },
  ZC: { name: 'Corn', unit: 'cents/bushel', dollarsPerPoint: 50 },
  ZS: { name: 'Soybeans', unit: 'cents/bushel', dollarsPerPoint: 50 },
  ZW: { name: 'Wheat', unit: 'cents/bushel', dollarsPerPoint: 50 },
  SB: { name: 'Sugar No. 11', unit: 'cents/lb', dollarsPerPoint: 1120 },
  KC: { name: 'Coffee', unit: 'cents/lb', dollarsPerPoint: 375 },
};

/** Nearest tabulated horizon. No blending between horizons: two empirical CDFs don't average into a third. */
export function snapHorizon(horizons, dte) {
  return horizons.reduce((best, h) => (Math.abs(h - dte) < Math.abs(best - dte) ? h : best), horizons[0]);
}

/**
 * Tail probability at a move size, by linear interpolation on the grid.
 * Below the grid -> 1 (at the money). Beyond the grid -> the last tabulated value, which overstates risk.
 */
export function tailProbability(grid, tail, move) {
  if (move <= grid[0]) return 1;
  const last = grid.length - 1;
  if (move >= grid[last]) return tail[last];
  let i = 1;
  while (grid[i] < move) i++;
  const f = (move - grid[i - 1]) / (grid[i] - grid[i - 1]);
  return tail[i - 1] + f * (tail[i] - tail[i - 1]);
}

/**
 * Everything the page shows for one trade. `table` is tables.symbols[symbol].horizons[h].
 * The break-even probability treats the loss as all-or-nothing: with credit C on width W,
 * expected value is zero when the chance of a full loss is C / W.
 */
export function assessTrade({ side, price, shortStrike, longStrike, credit, dte, balance, riskPct, dollarsPerPoint }, tables, symbol) {
  const horizon = snapHorizon(tables.horizons, dte);
  const table = tables.symbols[symbol].horizons[String(horizon)];
  const width = Math.abs(shortStrike - longStrike);
  const move = side === 'put' ? (price - shortStrike) / price : (shortStrike - price) / price;
  const errors = [];
  if (!(price > 0)) errors.push('Enter a futures price above zero.');
  if (!(width > 0)) errors.push('The long strike must differ from the short strike.');
  if (side === 'put' && !(longStrike < shortStrike)) errors.push('For a put spread the long strike sits below the short strike.');
  if (side === 'call' && !(longStrike > shortStrike)) errors.push('For a call spread the long strike sits above the short strike.');
  if (!(credit > 0) || credit >= width) errors.push('The credit must be above zero and less than the width.');
  if (move <= 0) errors.push('The short strike is in the money. This page only checks out-of-the-money spreads.');
  if (errors.length) return { horizon, errors };

  const empirical = tailProbability(tables.move_grid, table[side], move);
  const breakEven = credit / width;
  const maxLossUsd = (width - credit) * dollarsPerPoint;
  const creditUsd = credit * dollarsPerPoint;
  const expectedUsd = creditUsd * (1 - empirical) - maxLossUsd * empirical;
  const contracts = Math.floor((balance * riskPct) / 100 / maxLossUsd);
  const hits = Math.round(empirical * table.independent_windows);

  let verdict = 'edge';
  if (empirical >= breakEven) verdict = 'no-edge';
  else if (hits < 5) verdict = 'too-thin';

  return {
    horizon,
    errors,
    move,
    width,
    empirical,
    breakEven,
    creditUsd,
    maxLossUsd,
    expectedUsd,
    contracts: Math.max(0, contracts),
    independentWindows: table.independent_windows,
    hits,
    verdict,
  };
}

/**
 * Parse and validate calculator prefill query parameters from URLSearchParams.
 * Only validated fields are returned so inputs are never corrupted or fabricated.
 */
export function parseCalculatorParams(search, contracts = CONTRACTS, tables = null) {
  const params = new URLSearchParams(search || '');
  const rawSymbol = params.get('symbol')?.trim().toUpperCase() || null;
  const rawSide = params.get('side')?.trim().toLowerCase() || null;
  const hasHandoffParam = ['symbol', 'side', 'price', 'short', 'long', 'credit', 'dte'].some((k) => params.has(k));

  let symbol = null;
  let unsupportedSymbol = null;
  if (rawSymbol) {
    const inContracts = Object.hasOwn(contracts, rawSymbol);
    const inTables = !tables || Boolean(tables.symbols?.[rawSymbol]);
    if (inContracts && inTables) symbol = rawSymbol;
    else unsupportedSymbol = rawSymbol;
  }

  const side = rawSide === 'put' || rawSide === 'call' ? rawSide : null;

  const positive = (key) => {
    if (!params.has(key)) return null;
    const raw = params.get(key);
    if (raw == null || raw.trim() === '') return null;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : null;
  };

  const dte = positive('dte');
  const price = positive('price');
  const short = positive('short');
  const long = positive('long');
  const credit = positive('credit');

  return {
    loadedFromReport: hasHandoffParam,
    symbol,
    unsupportedSymbol,
    side,
    values: { dte, price, short, long, credit },
  };
}
