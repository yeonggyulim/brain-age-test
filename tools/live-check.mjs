/**
 * 로컬/라이브 플레이스루 점검 스크립트 (개발용, 배포 사이트 동작에는 영향 없음)
 *   BASE=http://127.0.0.1:8000/ node tools/local-check.mjs
 * 4단계를 실제로 클릭해 끝까지 플레이하고 콘솔 오류·결과 카드 저장을 확인한다.
 */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('/workspace/.npm/_npx/fc547a91186bf919/node_modules/playwright');

const BASE = process.env.BASE || 'https://yeonggyulim.github.io/brain-age-test/';
const OUT = process.env.OUT || '/workspace/browser';
fs.mkdirSync(OUT, { recursive: true });

const log = (...a) => console.log(...a);
let LABEL = 'run';

async function playReaction(page) {
  const values = [];
  for (let round = 0; round < 3; round += 1) {
    await page.click('#s1-signal');
    await page.waitForSelector('#s1-signal.is-go', { timeout: 6000 });
    await page.click('#s1-signal');
    await page.waitForFunction(
      (n) => document.querySelectorAll('#s1-dots .dot.is-on').length === n,
      round + 1,
      { timeout: 4000 }
    );
    values.push(await page.textContent('#s1-big'));
  }
  return values;
}

async function playVision(page, finds = 8) {
  await page.waitForSelector('#s2-grid .tile', { timeout: 6000 });
  let found = 0;
  const clicks = [];
  while (found < finds) {
    const spot = await page.evaluate(() => {
      const tiles = [...document.querySelectorAll('#s2-grid .tile')];
      if (!tiles.length) return null;
      const colors = tiles.map((t) => getComputedStyle(t).backgroundColor);
      const counts = new Map();
      colors.forEach((c) => counts.set(c, (counts.get(c) || 0) + 1));
      let odd = colors[0];
      for (const [c, n] of counts) if (n === 1) odd = c;
      const i = colors.indexOf(odd);
      const r = tiles[i].getBoundingClientRect();
      return { i, x: r.x + r.width / 2, y: r.y + r.height / 2, colors: new Set(colors).size };
    });
    if (!spot) break;
    const before = Number(await page.textContent('#s2-count'));
    await page.mouse.click(spot.x, spot.y);
    await page.waitForTimeout(200);
    const after = Number(await page.textContent('#s2-count'));
    clicks.push({ idx: spot.i, uniqueColors: spot.colors, before, after });
    if (after > before) found += 1;
    if (found === 3) {
      await page.screenshot({ path: path.join(OUT, `${LABEL}-03b-stage2-play.png`), fullPage: true });
    }
    const remaining = await page.textContent('#s2-time');
    if (Number.parseFloat(remaining) <= 0) break;
  }
  // 15초 타이머가 끝날 때까지 대기
  await page.waitForSelector('#s2-overlay:not([hidden])', { timeout: 20000 }).catch(() => {});
  const count = await page.textContent('#s2-count');
  return { clicked: found, count, clicks };
}

async function playFocus(page) {
  await page.waitForSelector('#s3-grid .num-cell', { timeout: 6000 });
  await page.waitForFunction(() => document.querySelector('#s3-overlay').hidden, null, { timeout: 4000 });
  for (let n = 1; n <= 16; n += 1) {
    await page.click(`#s3-grid .num-cell[data-value="${n}"]`);
    if (n === 8) await page.screenshot({ path: path.join(OUT, `${LABEL}-04b-stage3-play.png`), fullPage: true });
  }
  return page.textContent('#s3-timer');
}

async function playTiming(page) {
  await page.click('#s4-btn');
  await page.waitForTimeout(1250);
  await page.screenshot({ path: path.join(OUT, `${LABEL}-05b-stage4-hidden.png`), fullPage: true });
  await page.waitForTimeout(1800);
  await page.click('#s4-btn');
  await page.waitForSelector('[data-screen="result"].is-active', { timeout: 6000 });
  return page.textContent('#s4-log');
}

async function check(label, viewport, isMobile) {
  LABEL = label;
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport,
    deviceScaleFactor: 2,
    isMobile,
    hasTouch: isMobile,
    acceptDownloads: true,
    locale: 'ko-KR',
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });

  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.screenshot({ path: path.join(OUT, `${label}-01-intro.png`), fullPage: true });

  await page.click('#btn-start');
  await page.waitForSelector('[data-screen="s1"].is-active');
  const reaction = await playReaction(page);
  await page.screenshot({ path: path.join(OUT, `${label}-02-stage1.png`), fullPage: true });

  await page.waitForSelector('[data-screen="s2"].is-active', { timeout: 6000 });
  await page.screenshot({ path: path.join(OUT, `${label}-03-stage2.png`), fullPage: true });
  const vision = await playVision(page, 8);

  await page.waitForSelector('[data-screen="s3"].is-active', { timeout: 25000 });
  await page.screenshot({ path: path.join(OUT, `${label}-04-stage3.png`), fullPage: true });
  const focus = await playFocus(page);

  await page.waitForSelector('[data-screen="s4"].is-active', { timeout: 6000 });
  await page.screenshot({ path: path.join(OUT, `${label}-05-stage4.png`), fullPage: true });
  const timing = await playTiming(page);

  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(OUT, `${label}-06-result.png`), fullPage: true });

  const result = await page.evaluate(() => {
    const r = window.__brainAge.getResult();
    const bars = [...document.querySelectorAll('#r-metrics .m-bar > span')].map((el) => el.style.width);
    return {
      brainAge: r.brainAge,
      composite: r.composite,
      grades: r.grades,
      subs: r.subs,
      comment: r.comment,
      tier: document.querySelector('#r-tier').textContent,
      shownAge: document.querySelector('#r-age').textContent,
      shownScore: document.querySelector('#r-score').textContent,
      shownGrades: [...document.querySelectorAll('#r-metrics .m-grade')].map((el) => el.textContent),
      bars,
      radarPainted: (() => {
        const c = document.querySelector('#radar');
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        let n = 0;
        for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n += 1;
        return n;
      })(),
      best: localStorage.getItem('brainAgeTest:v1'),
    };
  });

  // 결과 카드 PNG 저장
  const dlPromise = page.waitForEvent('download', { timeout: 8000 }).catch(() => null);
  await page.click('#btn-save');
  const dl = await dlPromise;
  let savedCard = null;
  if (dl) {
    const dest = path.join(OUT, `${label}-card.png`);
    await dl.saveAs(dest);
    savedCard = { name: dl.suggestedFilename(), bytes: fs.statSync(dest).size, path: dest };
  }

  // 텍스트 복사 / 공유 버튼
  await page.click('#btn-copy');
  await page.waitForTimeout(300);
  const clip = await page.evaluate(() => navigator.clipboard.readText().catch((e) => `ERR:${e.message}`));
  const copyToast = await page.textContent('#toast');
  await page.click('#btn-share');
  await page.waitForTimeout(500);
  const shareToast = await page.textContent('#toast');

  // 다시 도전 → 인트로 최고기록 칩
  await page.click('#btn-retry');
  await page.waitForSelector('[data-screen="s1"].is-active');
  await page.screenshot({ path: path.join(OUT, `${label}-07-retry.png`), fullPage: true });

  const overlayFit = await page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    clientW: document.documentElement.clientWidth,
  }));

  await browser.close();
  return { label, reaction, vision, focus, timing, result, savedCard, errors, overlayFit, clip, copyToast, shareToast };
}

const runs = [];
runs.push(await check('live-mobile', { width: 390, height: 844 }, true));
runs.push(await check('live-desktop', { width: 1440, height: 900 }, false));

const summary = runs.map((r) => ({
  label: r.label,
  reaction: r.reaction,
  vision: r.vision,
  focus: r.focus,
  timing: r.timing,
  brainAge: r.result.brainAge,
  composite: r.result.composite,
  shownAge: r.result.shownAge,
  shownScore: r.result.shownScore,
  grades: r.result.grades,
  shownGrades: r.result.shownGrades,
  radarPainted: r.result.radarPainted,
  savedCard: r.savedCard,
  clip: (r.clip || '').slice(0, 200),
  copyToast: r.copyToast,
  shareToast: r.shareToast,
  overlayFit: r.overlayFit,
  errors: r.errors,
}));
log(JSON.stringify(summary, null, 2));
fs.writeFileSync(path.join(OUT, 'live-check.json'), JSON.stringify(summary, null, 2));
