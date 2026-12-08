# Commodity options risk report (public edition)

A dated snapshot of how a rules-based options engine checked nine commodity futures on one morning
(November 17, 2026), and why it said no to most trades. **Not investment advice.**

- `web/index.html` is the report. It reads `web/report.json` and draws everything in the browser.
- `web/calculator.html` is a separate teaching calculator: type in a trade and compare its break-even
  with how often moves that big happened in past prices.
- No build step: `python -m http.server -d web 8000`. Tests: `node --test`.

## What is published

`web/report.json` is exported from the private engine by a whitelist script. It holds only derived
numbers: tail probabilities (historical and market-implied) on a percent-distance grid, price
percentiles, seasonal flags, the five check results and verdicts. It never holds account data, open
positions, option prices, strikes, credits or spot prices. The capital check (gate 5) is recomputed for
a hypothetical $250,000 account with no open positions. Tests on both sides assert that no private field
names appear.

The calculator's `web/tables.json` holds only derived tail-probability tables built from daily futures
closes. Raw prices stay local and out of git. Contract sizes were checked against the CME and ICE
specifications on 2026-12-08.

## Method references

- Market-implied probabilities: Breeden DT, Litzenberger RH. Prices of state-contingent claims implicit in
  option prices. *Journal of Business* 1978;51(4):621–651.
- Historical probabilities: empirical (non-parametric) distribution of past moves over the same horizon,
  from days at a similar price level. No normal-distribution assumption.

## Updating the page

GitHub Pages lets browsers cache files for 10 minutes. When `report.js`, `report-model.js` or the CSS
changes, bump the `?v=` tag in `web/index.html` and in the import at the top of `web/report.js`, so
visitors get the matching files straight away. `report.json` is always fetched fresh.
