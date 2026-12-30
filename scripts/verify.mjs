#!/usr/bin/env node
/**
 * End-to-end verification of the production static bundle (`dist/`).
 *
 * Serves `dist/` under a sub-path (`/atlas/`) with a zero-dependency Node HTTP
 * server to prove relative asset URLs (`base: './'`) work on static hosts like
 * GitHub Pages project sites. Uses playwright-core with a locally installed
 * Chrome/Chromium (set CHROME_PATH to override).
 */
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const OUT_DIR = path.join(ROOT, 'test-results');
const BASE_PREFIX = '/atlas';
const DATASET = JSON.parse(await readFile(path.join(ROOT, 'src/data/centers.json'), 'utf8'));
const EXPECTED_TOTAL = DATASET.centers.length;
const EXPECTED_BY_STATUS = { operating: 0, construction: 0, planned: 0 };
for (const item of DATASET.centers) {
  EXPECTED_BY_STATUS[item.status] = (EXPECTED_BY_STATUS[item.status] || 0) + 1;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ico': 'image/x-icon',
};

function assert(condition, message) {
  if (!condition) throw new Error(`ASSERTION FAILED: ${message}`);
}

async function startStaticServer() {
  const notFound = [];
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', 'http://127.0.0.1');
      const pathname = decodeURIComponent(url.pathname);
      if (pathname !== BASE_PREFIX && !pathname.startsWith(`${BASE_PREFIX}/`)) {
        notFound.push(pathname);
        res.writeHead(404).end('Not under sub-path');
        return;
      }
      let rel = pathname.slice(BASE_PREFIX.length).replace(/^\/+/, '');
      if (!rel) rel = 'index.html';
      const fullPath = path.resolve(DIST, rel);
      if (!fullPath.startsWith(DIST + path.sep) && fullPath !== DIST) {
        res.writeHead(403).end('Forbidden');
        return;
      }
      const body = await readFile(fullPath);
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(fullPath).toLowerCase()] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      res.end(body);
    } catch {
      notFound.push(req.url);
      res.writeHead(404).end('Not found');
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    origin: `http://127.0.0.1:${port}`,
    url: `http://127.0.0.1:${port}${BASE_PREFIX}/`,
    notFound,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

function findChromeExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  ].filter(Boolean);
  return candidates.find((p) => existsSync(p));
}

function attachMonitors(page, origin, sink, label) {
  page.on('pageerror', (err) => sink.pageErrors.push(`[${label}] ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    // Expected when WebGL is intentionally disabled for fallback testing:
    // Three.js logs once, then our code catches it and switches to directory mode.
    if (label === 'no-webgl' && msg.text().includes('Error creating WebGL context')) return;
    sink.consoleErrors.push(`[${label}] ${msg.text()}`);
  });
  page.on('requestfailed', (req) => {
    // Ignore requests intentionally aborted by navigation/cancellation.
    const failure = req.failure()?.errorText || '';
    if (!failure.includes('ERR_ABORTED')) {
      sink.failedRequests.push(`[${label}] ${req.url()} (${failure})`);
    }
  });
  page.on('request', (req) => {
    const u = req.url();
    if (u.startsWith(origin) || u.startsWith('data:') || u.startsWith('blob:')) return;
    sink.externalRequests.push(`[${label}] ${u}`);
  });
}

async function waitForGlobeReady(page) {
  await page.waitForSelector('#app.is-ready', { timeout: 45000 });
  const state = await page.evaluate(() => ({
    loading: document.querySelector('#app')?.classList.contains('is-loading'),
    globeError: document.querySelector('#app')?.classList.contains('has-globe-error'),
    pins: document.querySelectorAll('.pin').length,
  }));
  assert(!state.loading, 'app is still in is-loading after is-ready');
  assert(!state.globeError, 'expected working WebGL globe, got has-globe-error');
  assert(state.pins === EXPECTED_TOTAL, `expected ${EXPECTED_TOTAL} pin elements, got ${state.pins}`);
}

/** Find a pin currently on the front hemisphere and not covered by another element. */
async function findClickablePin(page) {
  return page.evaluate(() => {
    const stageRect = document.querySelector('#stage').getBoundingClientRect();
    const pins = [...document.querySelectorAll('.pin:not([hidden]):not(.is-behind)')];
    for (const el of pins) {
      const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      if (cx < stageRect.left + 16 || cx > stageRect.right - 16) continue;
      if (cy < stageRect.top + 24 || cy > stageRect.bottom - 24) continue;
      const hit = document.elementFromPoint(cx, cy);
      if (hit && hit.closest('.pin') === el) {
        return { id: el.dataset.id || el.getAttribute('data-id'), x: cx, y: cy, label: el.getAttribute('aria-label') };
      }
    }
    return null;
  });
}

async function ensureAutoRotatePaused(page) {
  const btn = page.locator('#rotate-btn');
  if ((await btn.getAttribute('aria-pressed')) === 'true') {
    await btn.click();
    await page.waitForFunction(() => document.querySelector('#rotate-btn')?.getAttribute('aria-pressed') === 'false');
  }
}

/** Globe stage fills and centers on the screen; title layers have no blocking background. */
async function assertCenteredStageAndCleanTitle(page, label) {
  const info = await page.evaluate(() => {
    const stage = document.querySelector('#stage').getBoundingClientRect();
    const heroEl = document.querySelector('#hero');
    const topbarEl = document.querySelector('.topbar');
    const hero = getComputedStyle(heroEl);
    const topbar = getComputedStyle(topbarEl);
    const topbarBefore = getComputedStyle(topbarEl, '::before');
    return {
      stage: { left: stage.left, top: stage.top, width: stage.width, height: stage.height },
      vw: window.innerWidth,
      vh: window.innerHeight,
      heroBg: hero.backgroundColor,
      heroBackdrop: hero.backdropFilter || hero.webkitBackdropFilter || 'none',
      topbarBg: topbar.backgroundColor,
      topbarBackdrop: topbar.backdropFilter || topbar.webkitBackdropFilter || 'none',
      topbarBeforeContent: topbarBefore.content,
      heroPointerEvents: hero.pointerEvents,
    };
  });
  const isClear = (c) => c === 'rgba(0, 0, 0, 0)' || c === 'transparent';
  assert(Math.abs(info.stage.left) < 1 && Math.abs(info.stage.top) < 1, `${label}: stage not at viewport (0,0): ${JSON.stringify(info.stage)}`);
  assert(
    Math.abs(info.stage.width - info.vw) < 2 && Math.abs(info.stage.height - info.vh) < 2,
    `${label}: stage is not full-viewport centered: ${JSON.stringify(info.stage)} vs ${info.vw}x${info.vh}`,
  );
  assert(isClear(info.heroBg), `${label}: hero title has non-transparent background ${info.heroBg}`);
  assert(isClear(info.topbarBg), `${label}: topbar has non-transparent background ${info.topbarBg}`);
  assert(info.topbarBeforeContent === 'none', `${label}: topbar::before scrim still present (${info.topbarBeforeContent})`);
  assert(info.heroBackdrop === 'none' || info.heroBackdrop === '', `${label}: hero has backdrop-filter ${info.heroBackdrop}`);
  assert(info.topbarBackdrop === 'none' || info.topbarBackdrop === '', `${label}: topbar has backdrop-filter ${info.topbarBackdrop}`);
  assert(info.heroPointerEvents === 'none', `${label}: hero blocks pointer interaction with globe`);
}

const report = { steps: [], passed: false };
async function step(name, fn) {
  const started = Date.now();
  try {
    await fn();
    report.steps.push({ name, status: 'pass', ms: Date.now() - started });
    console.log(`  ✓ ${name} (${Date.now() - started} ms)`);
  } catch (error) {
    report.steps.push({ name, status: 'fail', error: error.message });
    console.error(`  ✗ ${name}\n    ${error.stack || error.message}`);
    throw error;
  }
}

const sink = { pageErrors: [], consoleErrors: [], failedRequests: [], externalRequests: [] };
let server;
let browser;

try {
  if (!existsSync(path.join(DIST, 'index.html'))) {
    throw new Error('dist/index.html not found — run `npm run build` before `npm run test:e2e`.');
  }
  await mkdir(OUT_DIR, { recursive: true });
  server = await startStaticServer();
  const executablePath = findChromeExecutable();
  console.log(`[test:e2e] static server ${server.url}`);
  console.log(`[test:e2e] chrome: ${executablePath || '(playwright channel chrome)'}`);

  const launchOptions = {
    headless: true,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-dev-shm-usage'],
  };
  if (executablePath) launchOptions.executablePath = executablePath;
  browser = await chromium.launch(launchOptions);

  // ---------------- Desktop ----------------
  const desktopCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'zh-CN' });
  const page = await desktopCtx.newPage();
  attachMonitors(page, server.origin, sink, 'desktop');

  await step('桌面端：子路径静态加载 + 3D 夜光地球就绪', async () => {
    const resp = await page.goto(server.url, { waitUntil: 'domcontentloaded' });
    assert(resp && resp.status() === 200, `index returned ${resp?.status()}`);
    await waitForGlobeReady(page);
    await page.waitForTimeout(800);
    const visiblePins = await page.locator('.pin:not([hidden]):not(.is-behind)').count();
    assert(visiblePins >= 8, `expected visible front-hemisphere pins, got ${visiblePins}`);
    const h1 = await page.locator('h1').innerText();
    assert(h1.includes('算力') && h1.includes('星图'), `unexpected h1: ${h1}`);
    await assertCenteredStageAndCleanTitle(page, 'desktop');
    await page.screenshot({ path: path.join(OUT_DIR, 'desktop-home-initial.png') });
  });

  await step('桌面端：hover 光点显示悬浮速览卡', async () => {
    await ensureAutoRotatePaused(page);
    const target = await findClickablePin(page);
    assert(target, 'no clickable pin found on desktop');
    await page.mouse.move(target.x, target.y);
    await page.waitForSelector('#peek:not([hidden])', { timeout: 5000 });
    const peekText = await page.locator('#peek').innerText();
    assert(peekText.trim().length > 5, 'peek card is empty');
  });

  await step('桌面端：点击光点展开详情卡（全部字段与来源链接）', async () => {
    const target = await findClickablePin(page);
    assert(target, 'no clickable pin found to click');
    await page.mouse.click(target.x, target.y);
    await page.waitForSelector('#detail-card.is-open', { timeout: 5000 });
    await page.waitForFunction(() => document.querySelector('#app')?.classList.contains('has-detail'));
    const info = await page.evaluate(() => {
      const card = document.querySelector('#detail-card');
      const links = [...card.querySelectorAll('a.source-link')];
      return {
        title: card.querySelector('.detail-title')?.textContent?.trim() || '',
        metric: card.querySelector('.metric__value')?.textContent?.trim() || '',
        facts: [...card.querySelectorAll('.fact')].map((el) => ({
          dt: el.querySelector('dt')?.textContent?.trim(),
          dd: el.querySelector('dd')?.textContent?.trim(),
        })),
        summary: card.querySelector('.detail-summary')?.textContent?.trim() || '',
        links: links.map((a) => ({ href: a.href, target: a.target, rel: a.rel })),
        text: card.textContent,
      };
    });
    assert(info.title.length > 0, 'detail title empty');
    assert(info.metric.length > 0, 'scale metric empty');
    assert(info.facts.length === 5, `expected 5 fact rows, got ${info.facts.length}`);
    const terms = info.facts.map((f) => f.dt);
    for (const required of ['当前状态', '归属 / 运营', '合作企业', '占地面积', '建成 / 投运']) {
      assert(terms.includes(required), `missing fact field "${required}"`);
    }
    assert(info.facts.every((f) => f.dd && f.dd.length > 0), 'some fact values are empty');
    assert(info.summary.length >= 10, 'summary too short');
    assert(info.links.length >= 1, 'no source links rendered');
    assert(info.links.every((l) => l.href.startsWith('https://') || l.href.startsWith('http://')), 'non-http source href');
    assert(info.links.every((l) => l.target === '_blank' && l.rel.includes('noopener')), 'source link missing target/rel');
    await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('#detail-card')).opacity) === 1);
    await page.waitForTimeout(1050); // Let camera flyTo settle for the screenshot.
    await page.screenshot({ path: path.join(OUT_DIR, 'desktop-detail.png') });
  });

  await step('桌面端：状态筛选联动地球光点显隐', async () => {
    await page.click('#detail-close');
    await page.waitForSelector('#detail-card.is-open', { state: 'detached' }).catch(() => {});
    await page.waitForFunction(() => !document.querySelector('#detail-card')?.classList.contains('is-open'));
    for (const [status, expected] of [
      ['construction', EXPECTED_BY_STATUS.construction],
      ['planned', EXPECTED_BY_STATUS.planned],
      ['operating', EXPECTED_BY_STATUS.operating],
      ['all', EXPECTED_TOTAL],
    ]) {
      await page.click(`#quick-filters .chip[data-status="${status}"]`);
      await page.waitForFunction(
        (s) => document.querySelector(`#quick-filters .chip[data-status="${s}"]`)?.getAttribute('aria-pressed') === 'true',
        status,
      );
      const count = await page.locator('.pin:not([hidden])').count();
      assert(count === expected, `filter ${status}: expected ${expected} visible pins, got ${count}`);
    }
  });

  await step('桌面端：节点目录搜索 → 打开详情 → 滚到底部看来源', async () => {
    await page.click('#directory-btn');
    await page.waitForSelector('#directory.is-open');
    await page.waitForFunction(() => document.activeElement?.id === 'directory-search');
    await page.fill('#directory-search', '阿比林');
    await page.waitForFunction(() => document.querySelectorAll('#directory-list .place').length === 1);
    await page.click('#directory-list .place');
    await page.waitForFunction(() => document.querySelector('#detail-card')?.classList.contains('is-open'));
    const title = await page.locator('#detail-card .detail-title').innerText();
    assert(title.includes('阿比林'), `expected Abilene detail, got ${title}`);
    const scrollInfo = await page.evaluate(() => {
      const scroller = document.querySelector('#detail-scroll');
      scroller.scrollTop = scroller.scrollHeight;
      const sr = scroller.getBoundingClientRect();
      const links = [...scroller.querySelectorAll('.source-link')];
      const last = links.at(-1)?.getBoundingClientRect();
      return {
        scrollTop: scroller.scrollTop,
        canScroll: scroller.scrollHeight > scroller.clientHeight + 4,
        lastVisible: last ? last.bottom <= sr.bottom + 2 && last.top >= sr.top - 2 : false,
      };
    });
    assert(!scrollInfo.canScroll || scrollInfo.scrollTop > 0, 'detail scroller did not scroll');
    assert(scrollInfo.lastVisible, 'last source link is not reachable by scrolling detail');
    await page.screenshot({ path: path.join(OUT_DIR, 'desktop-detail-bottom.png') });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('#detail-card')?.classList.contains('is-open'));
  });

  await step('桌面端：关于弹窗、缩放与重置视角、无水平溢出', async () => {
    await page.click('#about-btn');
    await page.waitForSelector('#about-modal.is-open');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('#about-modal')?.classList.contains('is-open'));
    await page.click('#zoom-in');
    await page.click('#zoom-out');
    await page.click('#reset-btn');
    await page.waitForTimeout(1400);
    const labelCheck = await page.evaluate(() => {
      const labels = [...document.querySelectorAll('.pin__label')]
        .filter((el) => getComputedStyle(el).display !== 'none')
        .map((el) => {
          const r = el.getBoundingClientRect();
          return { text: el.textContent, left: r.left, right: r.right, top: r.top, bottom: r.bottom };
        });
      const overlaps = [];
      for (let i = 0; i < labels.length; i += 1) {
        for (let j = i + 1; j < labels.length; j += 1) {
          const a = labels[i];
          const b = labels[j];
          if (!(a.right <= b.left + 1 || a.left >= b.right - 1 || a.bottom <= b.top + 1 || a.top >= b.bottom - 1)) {
            overlaps.push(`${a.text} ↔ ${b.text}`);
          }
        }
      }
      return { count: labels.length, overlaps };
    });
    assert(labelCheck.count >= 4, `expected visible landmark labels at global view, got ${labelCheck.count}`);
    assert(labelCheck.overlaps.length === 0, `landmark labels overlap each other: ${labelCheck.overlaps.join(', ')}`);
    const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    assert(noOverflow, 'desktop has horizontal overflow');
    await page.screenshot({ path: path.join(OUT_DIR, 'desktop-home.png') });
  });

  await step('桌面端：上下拖拽跟手（上拖球面向上、下拖球面向下）', async () => {
    await ensureAutoRotatePaused(page);
    const meanPinPos = () =>
      page.evaluate(() => {
        const out = {};
        for (const el of document.querySelectorAll('.pin:not(.is-behind)')) {
          const r = el.getBoundingClientRect();
          out[el.dataset.id || el.getAttribute('aria-label')] = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        }
        return out;
      });
    const meanDelta = (before, after) => {
      const keys = Object.keys(before).filter((k) => k in after);
      assert(keys.length >= 6, `too few shared pins to measure drag (${keys.length})`);
      const dx = keys.reduce((s, k) => s + (after[k].x - before[k].x), 0) / keys.length;
      const dy = keys.reduce((s, k) => s + (after[k].y - before[k].y), 0) / keys.length;
      return { dx, dy, count: keys.length };
    };
    const dragVertical = async (totalDy) => {
      await page.click('#reset-btn');
      await page.waitForTimeout(1350);
      const start = await meanPinPos();
      const startPt = await page.evaluate(() => {
        for (let y = 380; y <= 620; y += 20) {
          for (let x = 520; x <= 920; x += 20) {
            const el = document.elementFromPoint(x, y);
            if (el && (el.tagName === 'CANVAS' || el.id === 'stage')) return { x, y };
          }
        }
        return { x: 720, y: 460 };
      });
      await page.mouse.move(startPt.x, startPt.y);
      await page.mouse.down();
      for (let i = 1; i <= 10; i += 1) {
        await page.mouse.move(startPt.x, startPt.y + (totalDy * i) / 10);
        await page.waitForTimeout(16);
      }
      await page.mouse.up();
      await page.waitForTimeout(500);
      return meanDelta(start, await meanPinPos());
    };

    // 鼠标往上拖：球面跟手向上移动（光点 screenY 减小）
    const up = await dragVertical(-110);
    assert(up.dy < -20 && Math.abs(up.dx) < 15, `drag UP should move surface UP (screenY decrease): ${JSON.stringify(up)}`);
    // 鼠标往下拖：球面跟手向下移动（光点 screenY 增大）
    const down = await dragVertical(110);
    assert(down.dy > 20 && Math.abs(down.dx) < 15, `drag DOWN should move surface DOWN (screenY increase): ${JSON.stringify(down)}`);
    await page.click('#reset-btn');
    await page.waitForTimeout(1200);
  });

  await step('桌面端：按住光点可拖拽地球而不误弹卡片，轻点光点仍打开详情', async () => {
    await ensureAutoRotatePaused(page);
    await page.click('#reset-btn');
    await page.waitForTimeout(1350);
    const target = await findClickablePin(page);
    assert(target, 'expected at least one clickable pin for pin-drag test');
    const before = await page.locator('#readout-coords').textContent();
    await page.mouse.move(target.x, target.y);
    await page.mouse.down();
    for (let i = 1; i <= 8; i += 1) {
      await page.mouse.move(target.x + i * 2, target.y - i * 10);
      await page.waitForTimeout(16);
    }
    await page.mouse.up();
    await page.waitForTimeout(500);
    const after = await page.locator('#readout-coords').textContent();
    const cardOpen = await page.evaluate(() => document.querySelector('#detail-card')?.classList.contains('is-open'));
    assert(before !== after, `dragging from a pin should rotate the globe (HUD stayed ${before})`);
    assert(!cardOpen, 'dragging from a pin should not open the detail card');
    // 轻点（不拖动）仍然打开详情卡
    const clickTarget = await findClickablePin(page);
    assert(clickTarget, 'expected clickable pin after pin-drag');
    await page.mouse.click(clickTarget.x, clickTarget.y);
    await page.waitForSelector('#detail-card.is-open');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('#detail-card')?.classList.contains('is-open'));
  });

  await desktopCtx.close();

  // ---------------- Mobile ----------------
  const mobileCtx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'zh-CN',
  });
  const mPage = await mobileCtx.newPage();
  attachMonitors(mPage, server.origin, sink, 'mobile');

  await step('移动端（390×844 触屏）：加载、触控与无横向溢出', async () => {
    await mPage.goto(server.url, { waitUntil: 'domcontentloaded' });
    await waitForGlobeReady(mPage);
    await mPage.waitForTimeout(600);
    const noOverflow = await mPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    assert(noOverflow, 'mobile has horizontal overflow');
    await ensureAutoRotatePaused(mPage);
    await assertCenteredStageAndCleanTitle(mPage, 'mobile');
    const mobileAlign = await mPage.evaluate(() => {
      const kicker = document.querySelector('.hero__kicker').getBoundingClientRect();
      const title = document.querySelector('.hero__title').getBoundingClientRect();
      const controls = document.querySelector('#hero-controls').getBoundingClientRect();
      const chips = document.querySelector('#quick-filters');
      return {
        titleOffsetFromKicker: Math.abs(title.left - kicker.left),
        controlsLeft: controls.left,
        controlsRight: window.innerWidth - controls.right,
        chipsOverflow: chips.scrollWidth - chips.clientWidth,
      };
    });
    assert(mobileAlign.titleOffsetFromKicker < 2, `mobile title misaligned with kicker: ${JSON.stringify(mobileAlign)}`);
    assert(
      mobileAlign.controlsLeft <= 16 && mobileAlign.controlsRight <= 16 && mobileAlign.chipsOverflow <= 2,
      `mobile filter bar is clipped or narrowed: ${JSON.stringify(mobileAlign)}`,
    );
    await mPage.screenshot({ path: path.join(OUT_DIR, 'mobile-home.png') });
  });

  await step('移动端：轻触光点展开底部详情抽屉', async () => {
    const target = await findClickablePin(mPage);
    assert(target, 'no tappable pin found on mobile');
    await mPage.touchscreen.tap(target.x, target.y);
    await mPage.waitForSelector('#detail-card.is-open', { timeout: 8000 });
    const box = await mPage.locator('#detail-card').boundingBox();
    assert(box && box.x >= 0 && box.x + box.width <= 391, `mobile detail card overflows viewport: ${JSON.stringify(box)}`);
    await mPage.waitForTimeout(1250);
    const focusCheck = await mPage.evaluate(() => {
      const pin = document.querySelector('.pin.is-active');
      const hero = document.querySelector('#hero').getBoundingClientRect();
      const card = document.querySelector('#detail-card').getBoundingClientRect();
      if (!pin) return { ok: false, reason: 'no .pin.is-active found' };
      const r = pin.getBoundingClientRect();
      const cy = r.top + r.height / 2;
      return { ok: cy < card.top - 8 && cy > hero.bottom - 4, cy, heroBottom: hero.bottom, cardTop: card.top };
    });
    assert(focusCheck.ok, `focused mobile pin not in clear band above drawer: ${JSON.stringify(focusCheck)}`);
    await mPage.screenshot({ path: path.join(OUT_DIR, 'mobile-detail-top.png') });
  });

  await step('移动端：详情内部滚动可看到来源链接', async () => {
    const scrollInfo = await mPage.evaluate(() => {
      const scroller = document.querySelector('#detail-scroll');
      scroller.scrollTop = scroller.scrollHeight;
      const sr = scroller.getBoundingClientRect();
      const links = [...scroller.querySelectorAll('.source-link')];
      const last = links.at(-1)?.getBoundingClientRect();
      return {
        scrollTop: scroller.scrollTop,
        canScroll: scroller.scrollHeight > scroller.clientHeight + 4,
        lastInCard: last ? last.bottom <= sr.bottom + 2 && last.bottom <= window.innerHeight + 2 : false,
        linksCount: links.length,
      };
    });
    assert(scrollInfo.linksCount >= 1, 'mobile detail has no source links');
    assert(!scrollInfo.canScroll || scrollInfo.scrollTop > 0, 'mobile detail scroller did not scroll');
    assert(scrollInfo.lastInCard, 'mobile last source link not reachable inside card');
    await mPage.screenshot({ path: path.join(OUT_DIR, 'mobile-detail-sources.png') });
    await mPage.tap('#detail-close');
    await mPage.waitForFunction(() => !document.querySelector('#detail-card')?.classList.contains('is-open'));
  });

  await step('移动端：目录筛选 + 搜索打开其他节点', async () => {
    await mPage.tap('#directory-btn');
    await mPage.waitForSelector('#directory.is-open');
    await mPage.tap('#directory .chip[data-status="planned"]');
    await mPage.waitForFunction(
      (n) => document.querySelectorAll('#directory-list .place').length === n,
      EXPECTED_BY_STATUS.planned,
    );
    await mPage.fill('#directory-search', '鹿特丹');
    await mPage.waitForFunction(() => document.querySelectorAll('#directory-list .place').length === 1);
    await mPage.tap('#directory-list .place');
    await mPage.waitForFunction(() => document.querySelector('#detail-card')?.classList.contains('is-open'));
    const title = await mPage.locator('#detail-card .detail-title').innerText();
    assert(title.includes('鹿特丹'), `expected Rotterdam title, got ${title}`);
    // Reset filter for cleanliness.
    await mPage.evaluate(() => {
      document.querySelector('#quick-filters .chip[data-status="all"]')?.click();
    });
  });

  await mobileCtx.close();

  // ---------------- WebGL-unavailable fallback ----------------
  const fallbackCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await fallbackCtx.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function getContext(type, ...rest) {
      if (String(type).toLowerCase().includes('webgl')) return null;
      return original.call(this, type, ...rest);
    };
  });
  const fPage = await fallbackCtx.newPage();
  attachMonitors(fPage, server.origin, sink, 'no-webgl');

  await step('无 WebGL 降级：提示降级卡片、禁用场景按钮、目录仍可完整查档', async () => {
    await fPage.goto(server.url, { waitUntil: 'domcontentloaded' });
    await fPage.waitForSelector('#app.has-globe-error.is-ready', { timeout: 20000 });
    assert(await fPage.locator('#globe-fallback').isVisible(), 'fallback notice not visible');
    assert(await fPage.locator('#globe-loader').isHidden(), 'loader still visible in fallback');
    const toolsHidden = await fPage.evaluate(() => getComputedStyle(document.querySelector('.scene-tools')).display === 'none');
    assert(toolsHidden, 'scene tools should be hidden in fallback');

    await fPage.click('#fallback-directory');
    await fPage.waitForSelector('#directory.is-open');
    await fPage.fill('#directory-search', '阿比林');
    await fPage.waitForFunction(() => document.querySelectorAll('#directory-list .place').length === 1);
    await fPage.click('#directory-list .place');
    await fPage.waitForFunction(() => document.querySelector('#detail-card')?.classList.contains('is-open'));
    // Wait for drawer slide-out and detail card fade-in to settle, then verify layout.
    await fPage.waitForFunction(() => {
      const directory = document.querySelector('#directory');
      const fallback = document.querySelector('#globe-fallback');
      const card = document.querySelector('#detail-card');
      return (
        directory.hidden &&
        Number(getComputedStyle(fallback).opacity) === 0 &&
        Number(getComputedStyle(card).opacity) === 1
      );
    }, { timeout: 5000 });
    const title = await fPage.locator('#detail-card .detail-title').innerText();
    assert(title.includes('阿比林'), `fallback detail title unexpected: ${title}`);
    const sourceCount = await fPage.locator('#detail-card .source-link').count();
    assert(sourceCount >= 1, 'fallback detail should still show sources');
    await fPage.screenshot({ path: path.join(OUT_DIR, 'fallback-detail.png') });
  });

  await fallbackCtx.close();

  assert(server.notFound.length === 0, `static server returned 404 for: ${server.notFound.join(', ')}`);
  assert(sink.pageErrors.length === 0, `page errors:\n${sink.pageErrors.join('\n')}`);
  assert(sink.consoleErrors.length === 0, `console errors:\n${sink.consoleErrors.join('\n')}`);
  assert(sink.failedRequests.length === 0, `failed requests:\n${sink.failedRequests.join('\n')}`);
  assert(sink.externalRequests.length === 0, `unexpected external network requests:\n${sink.externalRequests.join('\n')}`);

  report.passed = true;
  console.log('\n[test:e2e] ALL CHECKS PASSED');
  console.log('  - 纯静态自包含：0 外部域名请求、0 404、0 控制台错误、0 页面异常');
  console.log(`  - 截图与报告保存在 ${path.relative(ROOT, OUT_DIR)}/`);
} catch (error) {
  report.passed = false;
  report.error = error.message;
  process.exitCode = 1;
} finally {
  if (browser) await browser.close().catch(() => {});
  if (server) await server.close().catch(() => {});
  if (existsSync(OUT_DIR)) {
    await writeFile(path.join(OUT_DIR, 'verify-report.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  }
}
