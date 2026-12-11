import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { THEME_STORAGE_KEY, nextThemeChoice, themeButtonMeta } from '../web/theme.js';

const indexHtml = readFileSync(new URL('../web/index.html', import.meta.url), 'utf8');
const calcHtml = readFileSync(new URL('../web/calculator.html', import.meta.url), 'utf8');
const stylesCss = readFileSync(new URL('../web/styles.css', import.meta.url), 'utf8');
const reportCss = readFileSync(new URL('../web/report.css', import.meta.url), 'utf8');
const reportJs = readFileSync(new URL('../web/report.js', import.meta.url), 'utf8');
const appJs = readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');

function visibleText(html) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z0-9#]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

test('HTML pages contain zero exclamation marks in visible copy', () => {
  for (const [name, html] of [['index.html', indexHtml], ['calculator.html', calcHtml]]) {
    const text = visibleText(html);
    assert.ok(!text.includes('!'), `${name} visible text must not contain exclamation marks`);
  }
});

test('portfolio link phrasing uses "my portfolio" and never "the portfolio"', () => {
  for (const [name, content] of [
    ['index.html', indexHtml],
    ['calculator.html', calcHtml],
    ['report.js', reportJs],
    ['app.js', appJs],
  ]) {
    assert.ok(!/the portfolio/i.test(content), `${name} must not contain "the portfolio"`);
  }
  assert.ok(indexHtml.includes('my portfolio'), 'index.html footer must include "my portfolio"');
  assert.ok(calcHtml.includes('my portfolio'), 'calculator.html footer must include "my portfolio"');
});

test('no legacy top .rw-portfolio-bar exists and bespoke squircle favicon is intact', () => {
  for (const [name, content] of [['index.html', indexHtml], ['calculator.html', calcHtml], ['styles.css', stylesCss]]) {
    assert.ok(!content.includes('rw-portfolio-bar'), `${name} must not include rw-portfolio-bar`);
  }
  const expectedFaviconFragment = "M5 24C11 23 16 17 20 11c2-3 4.5-4 7-4";
  assert.ok(indexHtml.includes(expectedFaviconFragment), 'index.html favicon intact');
  assert.ok(calcHtml.includes(expectedFaviconFragment), 'calculator.html favicon intact');
});

test('ThemeToggle uses rw-commodity:theme and shows destination theme immediately from system', () => {
  assert.equal(THEME_STORAGE_KEY, 'rw-commodity:theme');
  assert.ok(indexHtml.includes("localStorage.getItem('rw-commodity:theme')"));
  assert.ok(calcHtml.includes("localStorage.getItem('rw-commodity:theme')"));

  // From system, first click goes straight to opposite of OS theme.
  assert.equal(nextThemeChoice('system', true), 'light');
  assert.equal(nextThemeChoice('system', false), 'dark');
  assert.equal(themeButtonMeta('system', true).label, 'Switch to light theme');
  assert.equal(themeButtonMeta('system', false).label, 'Switch to dark theme');

  // Cycling from dark/light returns to opposite or system cleanly.
  assert.equal(nextThemeChoice('dark', true), 'system');
  assert.equal(nextThemeChoice('dark', false), 'light');
  assert.equal(nextThemeChoice('light', true), 'dark');
  assert.equal(nextThemeChoice('light', false), 'system');
});

test('footer contains 6 equal-height project cards including canonical Portfolio SVG', () => {
  assert.ok(stylesCss.includes('grid-auto-rows: 1fr;'), 'footer grid must enforce equal row heights');
  assert.ok(stylesCss.includes('height: 100%;'), 'footer cards must stretch to full grid cell height');

  const canonicalPortfolioPath = 'd="M6 17h4.5l2.5-6 4 11 3-7 2 2H26"';
  for (const [name, html] of [['index.html', indexHtml], ['calculator.html', calcHtml]]) {
    const footerMatch = html.match(/<footer[\s\S]*?<\/footer>/i);
    assert.ok(footerMatch, `${name} must have a <footer>`);
    const footer = footerMatch[0];
    assert.ok(footer.includes(canonicalPortfolioPath), `${name} footer must include canonical Portfolio SVG`);
    const cards = footer.match(/class="footerProductCard"/g) || [];
    assert.equal(cards.length, 6, `${name} footer must have exactly 6 product cards`);
    for (const title of [
      'Portfolio',
      'Open Wearable Validation',
      'Cadence-Lock Explorer',
      'Tour de France Simulator',
      'HYROX Conditioning Method',
      'Field Physiology Labs',
    ]) {
      assert.ok(footer.includes(title), `${name} footer must include ${title}`);
    }
  }
});

test('Phase 2C: duplicate #commodity-picker is removed and Master-Detail + pager + handoff button exist', () => {
  assert.ok(!indexHtml.includes('id="commodity-picker"'), 'index.html must not contain duplicate #commodity-picker');
  assert.ok(!reportJs.includes('commodity-picker'), 'report.js must not reference #commodity-picker');
  assert.ok(indexHtml.includes('class="masterDetailWrap"'), 'index.html must wrap board and detail in .masterDetailWrap');
  assert.ok(indexHtml.includes('id="side-picker"'), 'index.html must keep #side-picker in .detailHeader');
  assert.ok(indexHtml.includes('id="prev-commodity"') && indexHtml.includes('id="next-commodity"'), 'index.html must include Prev/Next cycling buttons');
  assert.ok(indexHtml.includes('id="detail-position"'), 'index.html must include k / N position indicator');
  assert.ok(indexHtml.includes('id="load-in-calc"'), 'index.html must include #load-in-calc handoff link');
  assert.ok(reportCss.includes('min-width: 1100px') && reportCss.includes('position: sticky'), 'report.css must style desktop sticky Master-Detail >= 1100px');
});

test('Phase 2C: calculator has 2-column split workbench and handoff notice', () => {
  assert.ok(calcHtml.includes('class="calcWorkbench"'), 'calculator.html must use .calcWorkbench');
  assert.ok(calcHtml.includes('class="panel calcTradeCol"'), 'calculator.html must wrap #trade panel in .calcTradeCol');
  assert.ok(calcHtml.includes('class="calcResultsCol"'), 'calculator.html must wrap results in .calcResultsCol');
  assert.ok(calcHtml.includes('id="handoff-notice"'), 'calculator.html must include #handoff-notice');
  assert.ok(stylesCss.includes('min-width: 1024px') && stylesCss.includes('.calcWorkbench'), 'styles.css must define 2-column calculator workbench >= 1024px');
  assert.ok(appJs.includes('parseCalculatorParams'), 'app.js must parse URLSearchParams via parseCalculatorParams');
});

test('Phase 2C: mobile nav wraps .navLinks and #themeToggle in .navRight with horizontal scroll instead of hiding links', () => {
  for (const [name, html] of [['index.html', indexHtml], ['calculator.html', calcHtml]]) {
    assert.ok(html.includes('<div class="navRight">'), `${name} must wrap navLinks and themeToggle in .navRight`);
  }
  assert.ok(!/\.navLinks\s+a\s*\{\s*display:\s*none/i.test(stylesCss), 'styles.css must not hide .navLinks a on mobile');
  assert.ok(stylesCss.includes('overflow-x: auto;') && stylesCss.includes('scrollbar-width: none;'), 'styles.css must allow horizontal scrolling on mobile .navLinks');
});
