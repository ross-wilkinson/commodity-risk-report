# Commodity Risk Check (public edition)

A teaching tool. It compares what an option credit spread pays with how often a move that
big has happened in past prices. **Not investment advice.**

- `scripts/build_tables.py` turns daily futures closes into empirical tail-probability tables
  (`web/tables.json`). Raw prices are read from a local folder and never committed.
- `web/` is a static page (no build step): `python -m http.server -d web 8000`.
- Tests: `node --test`.

It is a clean rebuild of the method only. It holds no brokerage connection, no account data
and no trade history. The account balance is typed in by the user and never leaves the page.

Publishing rule (agreed 2026-12-08): only the derived tables in `web/tables.json` are published,
with their build date. Raw Yahoo prices stay local and out of git. Contract sizes were checked
against the CME and ICE specifications on the same date.
