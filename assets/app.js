/**
 * 내 반응속도 · 뇌 나이 측정기 — 화면/게임 로직
 * 채점은 assets/scoring.js (순수 모듈) 에서만 계산합니다.
 */
import {
  evaluate,
  shareText,
  WEIGHTS,
  METRIC_LABELS,
  CURVES,
  GRADE_THRESHOLDS,
} from './scoring.js';

const $ = (id) => document.getElementById(id);
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const STORAGE_KEY = 'brainAgeTest:v1';
const SITE_URL = 'https://yeonggyulim.github.io/brain-age-test/';

/* ── 화면 전환 ─────────────────────────────────────────── */
const screens = new Map(
  [...document.querySelectorAll('.screen')].map((el) => [el.dataset.screen, el])
);
let current = 'intro';
const META = { intro: '약 1분', s1: '1 / 4', s2: '2 / 4', s3: '3 / 4', s4: '4 / 4', result: '결과' };

function go(name) {
  if (!screens.has(name)) return;
  if (current === name) return;
  screens.get(current)?.classList.remove('is-active');
  current = name;
  screens.get(name).classList.add('is-active');
  $('topbar-meta').textContent = META[name] ?? '';
  if (!reducedMotion) window.scrollTo({ top: 0, behavior: 'smooth' });
  else window.scrollTo(0, 0);
}

/* ── 토스트 ────────────────────────────────────────────── */
const toastEl = $('toast');
let toastTimer = null;
function toast(message) {
  toastEl.textContent = message;
  toastEl.hidden = false;
  requestAnimationFrame(() => toastEl.classList.add('is-show'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove('is-show');
    setTimeout(() => { toastEl.hidden = true; }, 240);
  }, 2200);
}

/* ── 측정값 상태 ───────────────────────────────────────── */
const metrics = { reactionTimes: [], visionFinds: 0, focusSeconds: 0, timingErrorMs: 0 };
let lastResult = null;

function resetMetrics() {
  metrics.reactionTimes = [];
  metrics.visionFinds = 0;
  metrics.focusSeconds = 0;
  metrics.timingErrorMs = 0;
  lastResult = null;
}

const favg = (list) => list.reduce((a, b) => a + b, 0) / (list.length || 1);

/* ══════════════════════════════════════════════════════════
   1단계 · 순발력 신호등
   ══════════════════════════════════════════════════════════ */
const s1 = {
  signal: $('s1-signal'),
  emoji: $('s1-emoji'),
  big: $('s1-big'),
  sub: $('s1-sub'),
  dots: [...$('s1-dots').children],
  log: $('s1-log'),
  phase: 'idle', // idle | wait | go | early | done
  goAt: 0,
  clicked: false,
  timer: null,
  nextTimer: null,
};

function s1Log(text, kind = '') {
  s1.log.textContent = text;
  s1.log.className = `stage-note${kind ? ` ${kind}` : ''}`;
}

function s1ClearTimers() {
  clearTimeout(s1.timer);
  clearTimeout(s1.nextTimer);
  s1.timer = null;
  s1.nextTimer = null;
}

function s1Arm() {
  s1ClearTimers();
  if (metrics.reactionTimes.length >= 3) return s1Finish();
  s1.phase = 'wait';
  s1.clicked = false;
  s1.goAt = 0;
  s1.signal.className = 'signal is-wait';
  s1.emoji.textContent = '🟡';
  s1.big.textContent = `${metrics.reactionTimes.length + 1}번째 · 기다리세요`;
  s1.sub.textContent = '초록으로 바뀌면 바로 터치';
  s1Log('대기 중… 빨라도 안 됩니다');
  const delay = 1300 + Math.random() * 1900;
  s1.timer = setTimeout(s1Green, delay);
}

function s1Green() {
  s1.phase = 'go';
  s1.clicked = false;
  s1.signal.className = 'signal is-go';
  s1.emoji.textContent = '🟢';
  s1.big.textContent = '지금!';
  s1.sub.textContent = '';
  s1.goAt = performance.now();
  requestAnimationFrame(() => {
    // 실제로 화면에 칠해진 시점 기준으로 보정 (터치가 이미 들어왔으면 건너뜀)
    if (!s1.clicked && s1.phase === 'go') s1.goAt = performance.now();
  });
}

function s1FalseStart() {
  s1ClearTimers();
  s1.phase = 'early';
  s1.signal.className = 'signal is-early';
  s1.emoji.textContent = '⚠️';
  s1.big.textContent = '부정출발!';
  s1.sub.textContent = '초록이 되기 전에 눌렀습니다';
  s1Log('부정출발 · 이번 판은 다시 합니다', 'is-bad');
  s1.nextTimer = setTimeout(s1Arm, 1050);
}

function s1Hit() {
  s1.clicked = true;
  const raw = performance.now() - s1.goAt;
  const ms = Math.max(0, Math.round(raw));
  metrics.reactionTimes.push(ms);
  s1.phase = 'idle';
  s1.signal.className = 'signal is-done';
  s1.emoji.textContent = '⚡';
  const grade = ms <= GRADE_THRESHOLDS.reaction.S ? 'S' : ms <= GRADE_THRESHOLDS.reaction.A ? 'A' : ms <= GRADE_THRESHOLDS.reaction.B ? 'B' : 'C';
  s1.big.textContent = `${ms}ms · ${grade}`;
  s1.sub.textContent = metrics.reactionTimes.length < 3 ? '다음 판 준비' : '3회 측정 완료';
  s1.dots.forEach((dot, i) => dot.classList.toggle('is-on', i < metrics.reactionTimes.length));
  s1Log(
    `${metrics.reactionTimes.map((v) => `${v}ms`).join(' · ')}`,
    'is-good'
  );
  s1.nextTimer = setTimeout(s1Arm, 850);
}

function s1Finish() {
  s1ClearTimers();
  s1.phase = 'done';
  const avg = Math.round(favg(metrics.reactionTimes));
  s1.signal.className = 'signal is-done';
  s1.emoji.textContent = '✅';
  s1.big.textContent = `평균 ${avg}ms`;
  s1.sub.textContent = '2단계로 넘어갑니다';
  s1Log(`3회 평균 ${avg}ms`, 'is-good');
  s1.nextTimer = setTimeout(startS2, 1150);
}

function s1Press() {
  if (s1.phase === 'wait') s1FalseStart();
  else if (s1.phase === 'go') s1Hit();
  else if (s1.phase === 'idle' && metrics.reactionTimes.length < 3) s1Arm();
}

function startS1() {
  resetMetrics();
  s1.phase = 'idle';
  s1ClearTimers();
  s1.signal.className = 'signal';
  s1.emoji.textContent = '🔴';
  s1.big.textContent = '터치해서 시작';
  s1.sub.textContent = '빨강 → 초록 순간을 노리세요';
  s1.dots.forEach((dot) => dot.classList.remove('is-on'));
  s1Log('3회 측정합니다 · 화면 어디든 터치');
  go('s1');
}

s1.signal.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  s1Press();
});
s1.signal.addEventListener('keydown', (e) => {
  if (e.key === ' ' || e.key === 'Enter') {
    e.preventDefault();
    s1Press();
  }
});

/* ══════════════════════════════════════════════════════════
   2단계 · 동체시력 색깔 찾기
   ══════════════════════════════════════════════════════════ */
const S2_DURATION = 15000;
const S2_PENALTY = 800;
const S2_SIZES = [3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 6, 6, 6, 7, 7, 7, 8, 8, 8, 9, 9, 9, 10];

const s2 = {
  grid: $('s2-grid'),
  overlay: $('s2-overlay'),
  overlayBig: $('s2-overlay-big'),
  overlaySub: $('s2-overlay-sub'),
  bar: $('s2-bar'),
  time: $('s2-time'),
  countEl: $('s2-count'),
  log: $('s2-log'),
  running: false,
  count: 0,
  round: 0,
  targetIndex: -1,
  endAt: 0,
  raf: 0,
  startTimer: null,
  lastPointer: 0,
};

function s2Log(text, kind = '') {
  s2.log.textContent = text;
  s2.log.className = `stage-note${kind ? ` ${kind}` : ''}`;
}

function buildS2Round() {
  const size = S2_SIZES[Math.min(s2.round, S2_SIZES.length - 1)];
  const delta = Math.max(5, Math.round(26 - s2.round * 1.9));
  const base = [70 + Math.random() * 110, 70 + Math.random() * 110, 70 + Math.random() * 110];
  const dir = Math.random() < 0.5 ? -1 : 1;
  const target = base.map((v) => Math.min(250, Math.max(6, v + dir * delta)));
  const changed = target.some((v, i) => Math.abs(v - base[i]) >= delta * 0.5);
  const targetColor = changed ? target : base.map((v) => Math.min(250, Math.max(6, v - dir * delta)));
  const toCss = (c) => `rgb(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])})`;

  const total = size * size;
  s2.targetIndex = Math.floor(Math.random() * total);

  s2.grid.style.gridTemplateColumns = `repeat(${size}, 1fr)`;
  s2.grid.style.gap = size >= 8 ? '4px' : '6px';
  const frag = document.createDocumentFragment();
  for (let i = 0; i < total; i += 1) {
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'tile';
    tile.dataset.index = String(i);
    tile.style.background = toCss(i === s2.targetIndex ? targetColor : base);
    tile.setAttribute('aria-label', `타일 ${i + 1}`);
    frag.appendChild(tile);
  }
  s2.grid.replaceChildren(frag);
}

function s2Tick() {
  if (!s2.running) return;
  const remain = s2.endAt - performance.now();
  if (remain <= 0) {
    s2.bar.style.width = '0%';
    s2.time.textContent = '0.0s';
    finishS2();
    return;
  }
  s2.bar.style.width = `${(remain / S2_DURATION) * 100}%`;
  s2.time.textContent = `${(remain / 1000).toFixed(1)}s`;
  s2.raf = requestAnimationFrame(s2Tick);
}

function s2Found(tile) {
  s2.count += 1;
  s2.countEl.textContent = String(s2.count);
  s2.round += 1;
  tile.classList.add('is-found');
  s2Log(`${s2.count}개 발견! 판이 어려워집니다`, 'is-good');
  setTimeout(() => {
    if (s2.running) buildS2Round();
  }, 130);
}

function s2Miss() {
  s2.grid.classList.add('is-penalty');
  setTimeout(() => s2.grid.classList.remove('is-penalty'), 320);
  s2.endAt -= S2_PENALTY;
  s2Log(`색이 다릅니다 · 시간 -${S2_PENALTY / 1000}초`, 'is-bad');
}

function s2Tap(e) {
  if (!s2.running) return;
  const tile = e.target.closest?.('.tile');
  if (!tile) return;
  const index = Number(tile.dataset.index);
  if (index === s2.targetIndex) s2Found(tile);
  else s2Miss();
}

s2.grid.addEventListener('pointerdown', (e) => {
  s2.lastPointer = performance.now();
  e.preventDefault();
  s2Tap(e);
});
s2.grid.addEventListener('click', (e) => {
  if (performance.now() - s2.lastPointer < 600) return;
  s2Tap(e);
});

function startS2() {
  s2.count = 0;
  s2.round = 0;
  s2.running = false;
  s2.countEl.textContent = '0';
  s2.bar.style.width = '100%';
  s2.time.textContent = '15.0s';
  s2.grid.replaceChildren();
  s2.overlayBig.textContent = '준비';
  s2.overlaySub.textContent = '색이 다른 한 칸을 찾으세요';
  s2.overlay.hidden = false;
  s2Log('곧 시작합니다');
  go('s2');
  clearTimeout(s2.startTimer);
  s2.startTimer = setTimeout(() => {
    s2.overlay.hidden = true;
    buildS2Round();
    s2.running = true;
    s2.endAt = performance.now() + S2_DURATION;
    cancelAnimationFrame(s2.raf);
    s2.raf = requestAnimationFrame(s2Tick);
    s2Log('다른 한 칸을 찾아 터치!');
  }, 800);
}

function finishS2() {
  s2.running = false;
  cancelAnimationFrame(s2.raf);
  metrics.visionFinds = s2.count;
  s2.overlayBig.textContent = '시간 종료';
  s2.overlaySub.textContent = `찾은 개수 ${s2.count}개`;
  s2.overlay.hidden = false;
  s2Log(`${s2.count}개 · 3단계로 넘어갑니다`, 'is-good');
  setTimeout(startS3, 1150);
}

/* ══════════════════════════════════════════════════════════
   3단계 · 집중력 1→16
   ══════════════════════════════════════════════════════════ */
const s3 = {
  grid: $('s3-grid'),
  overlay: $('s3-overlay'),
  overlayBig: $('s3-overlay-big'),
  next: $('s3-next'),
  timer: $('s3-timer'),
  log: $('s3-log'),
  nextValue: 1,
  running: false,
  startAt: 0,
  raf: 0,
  mistakes: 0,
  startTimer: null,
  lastPointer: 0,
};

function s3Log(text, kind = '') {
  s3.log.textContent = text;
  s3.log.className = `stage-note${kind ? ` ${kind}` : ''}`;
}

function shuffled(n) {
  const arr = Array.from({ length: n }, (_, i) => i + 1);
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function s3Tick() {
  if (!s3.running) return;
  s3.timer.textContent = `${((performance.now() - s3.startAt) / 1000).toFixed(2)}s`;
  s3.raf = requestAnimationFrame(s3Tick);
}

function s3Tap(e) {
  if (!s3.running) return;
  const cell = e.target.closest?.('.num-cell');
  if (!cell) return;
  const value = Number(cell.dataset.value);
  if (value === s3.nextValue) {
    cell.classList.add('is-done');
    s3.nextValue += 1;
    s3.next.textContent = s3.nextValue > 16 ? '완료' : String(s3.nextValue);
    if (s3.nextValue > 16) finishS3();
    else s3Log(`${value} 통과!`, '');
  } else {
    s3.mistakes += 1;
    cell.classList.add('is-wrong');
    setTimeout(() => cell.classList.remove('is-wrong'), 320);
    s3Log(`${s3.nextValue}을(를) 눌러야 합니다 (실수 ${s3.mistakes})`, 'is-bad');
  }
}

s3.grid.addEventListener('pointerdown', (e) => {
  s3.lastPointer = performance.now();
  e.preventDefault();
  s3Tap(e);
});
s3.grid.addEventListener('click', (e) => {
  if (performance.now() - s3.lastPointer < 600) return;
  s3Tap(e);
});

function startS3() {
  s3.nextValue = 1;
  s3.mistakes = 0;
  s3.running = false;
  s3.next.textContent = '1';
  s3.timer.textContent = '0.00s';
  s3.overlayBig.textContent = '준비';
  s3.overlay.hidden = false;
  s3Log('1부터 16까지 순서대로');

  const order = shuffled(16);
  const frag = document.createDocumentFragment();
  for (const value of order) {
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'num-cell';
    cell.dataset.value = String(value);
    cell.textContent = String(value);
    frag.appendChild(cell);
  }
  s3.grid.replaceChildren(frag);
  go('s3');

  clearTimeout(s3.startTimer);
  s3.startTimer = setTimeout(() => {
    s3.overlay.hidden = true;
    s3.running = true;
    s3.startAt = performance.now();
    cancelAnimationFrame(s3.raf);
    s3.raf = requestAnimationFrame(s3Tick);
  }, 800);
}

function finishS3() {
  s3.running = false;
  cancelAnimationFrame(s3.raf);
  const seconds = Math.round((performance.now() - s3.startAt) * 10) / 10000; // 소수 3자리
  metrics.focusSeconds = seconds;
  s3.timer.textContent = `${seconds.toFixed(2)}s`;
  s3.overlayBig.textContent = '완료';
  s3.overlay.hidden = false;
  s3Log(`${seconds.toFixed(2)}초 · 실수 ${s3.mistakes}회 → 마지막 단계`, 'is-good');
  setTimeout(startS4, 1150);
}

/* ══════════════════════════════════════════════════════════
   4단계 · 3.00초 감각
   ══════════════════════════════════════════════════════════ */
const TARGET_MS = 3000;
const s4 = {
  clock: $('s4-clock'),
  num: $('s4-num'),
  unit: $('s4-unit'),
  btn: $('s4-btn'),
  log: $('s4-log'),
  phase: 'idle', // idle | running | done
  startAt: 0,
  raf: 0,
  hideTimer: null,
};

function s4Log(text, kind = '') {
  s4.log.textContent = text;
  s4.log.className = `stage-note${kind ? ` ${kind}` : ''}`;
}

function s4Reset() {
  cancelAnimationFrame(s4.raf);
  clearTimeout(s4.hideTimer);
  s4.phase = 'idle';
  s4.clock.className = 'clock';
  s4.num.textContent = '3.00';
  s4.unit.textContent = '초';
  s4.btn.textContent = '시작';
  s4Log('한 번의 기회입니다');
}

function startS4() {
  s4Reset();
  go('s4');
}

function s4Begin() {
  s4.phase = 'running';
  s4.startAt = performance.now();
  s4.clock.className = 'clock';
  s4.num.textContent = '0.00';
  s4.unit.textContent = '초';
  s4.btn.textContent = '멈추기';
  s4Log('1초 뒤 숫자가 사라집니다 · 3.00초에 멈추세요');
  const hideAt = 1000;
  const loop = () => {
    if (s4.phase !== 'running') return;
    const elapsed = performance.now() - s4.startAt;
    if (elapsed < hideAt) {
      s4.num.textContent = (elapsed / 1000).toFixed(2);
    } else {
      if (!s4.clock.classList.contains('is-hidden')) {
        s4.clock.classList.add('is-hidden');
        s4.num.textContent = '?';
        s4.unit.textContent = '감으로 멈추세요';
      }
    }
    s4.raf = requestAnimationFrame(loop);
  };
  s4.raf = requestAnimationFrame(loop);
}

function s4Stop() {
  if (s4.phase !== 'running') return;
  const elapsed = performance.now() - s4.startAt;
  s4.phase = 'done';
  cancelAnimationFrame(s4.raf);
  const diff = elapsed - TARGET_MS;
  const error = Math.abs(diff);
  metrics.timingErrorMs = error;
  s4.clock.className = 'clock is-done';
  s4.num.textContent = (elapsed / 1000).toFixed(2);
  s4.unit.textContent = '초에 멈춤';
  s4.btn.textContent = '결과 보기';
  const grade = error <= GRADE_THRESHOLDS.timing.S ? 'S' : error <= GRADE_THRESHOLDS.timing.A ? 'A' : error <= GRADE_THRESHOLDS.timing.B ? 'B' : 'C';
  s4Log(
    `오차 ${Math.round(error)}ms (${diff < 0 ? '빠름' : '느림'}) · ${grade}`,
    error <= GRADE_THRESHOLDS.timing.B ? 'is-good' : 'is-bad'
  );
  setTimeout(showResult, 1300);
}

s4.btn.addEventListener('click', () => {
  if (s4.phase === 'idle') s4Begin();
  else if (s4.phase === 'running') s4Stop();
  else showResult();
});
s4.clock.addEventListener('pointerdown', (e) => {
  if (s4.phase === 'running') {
    e.preventDefault();
    s4Stop();
  }
});

/* ══════════════════════════════════════════════════════════
   결과
   ══════════════════════════════════════════════════════════ */
const METRIC_FORMAT = {
  reaction: (v) => ({ text: String(Math.round(v)), unit: 'ms' }),
  vision: (v) => ({ text: String(Math.round(v)), unit: '개' }),
  focus: (v) => ({ text: Number(v).toFixed(2), unit: '초' }),
  timing: (v) => ({ text: String(Math.round(v)), unit: 'ms' }),
};

function metricValue(kind) {
  if (kind === 'reaction') return favg(metrics.reactionTimes);
  if (kind === 'vision') return metrics.visionFinds;
  if (kind === 'focus') return metrics.focusSeconds;
  return metrics.timingErrorMs;
}

function drawRadar(canvas, subs) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  const cx = W / 2;
  const cy = H / 2;
  const R = Math.min(W, H) / 2 - 96;
  const keys = ['reaction', 'vision', 'focus', 'timing'];
  const labels = ['순발력', '동체시력', '집중력', '타이밍'];
  const angleFor = (i) => -Math.PI / 2 + (i * Math.PI) / 2;
  const point = (i, ratio) => [cx + Math.cos(angleFor(i)) * R * ratio, cy + Math.sin(angleFor(i)) * R * ratio];

  ctx.lineWidth = 2;
  for (const ring of [0.25, 0.5, 0.75, 1]) {
    ctx.beginPath();
    keys.forEach((_, i) => {
      const [x, y] = point(i, ring);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.strokeStyle = `rgba(255,255,255,${ring === 1 ? 0.22 : 0.1})`;
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.1)';
  keys.forEach((_, i) => {
    const [x, y] = point(i, 1);
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(x, y);
    ctx.stroke();
  });

  const pts = keys.map((k, i) => point(i, Math.max(0.04, subs[k] / 100)));
  const grad = ctx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, 'rgba(124,92,255,0.55)');
  grad.addColorStop(1, 'rgba(34,211,238,0.35)');
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(199,184,255,0.95)';
  ctx.lineWidth = 3;
  ctx.stroke();

  pts.forEach(([x, y]) => {
    ctx.beginPath();
    ctx.arc(x, y, 5.5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  });

  ctx.font = '800 19px "Pretendard","Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(220,226,255,0.9)';
  labels.forEach((label, i) => {
    const [x, y] = point(i, 1.17);
    ctx.fillText(label, x, y);
  });
}

function readBest() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeBest(result) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      brainAge: result.brainAge,
      composite: result.composite,
      grades: result.grades,
      metrics: {
        reactionMs: Math.round(result.metrics.reactionMs),
        visionFinds: result.metrics.visionFinds,
        focusSeconds: result.metrics.focusSeconds,
        timingErrorMs: Math.round(result.metrics.timingErrorMs),
      },
      at: new Date().toISOString(),
    }));
  } catch {
    /* 저장 불가(프라이빗 모드) — 조용히 넘어감 */
  }
}

function showResult() {
  const result = evaluate({
    reactionMs: metricValue('reaction'),
    visionFinds: metrics.visionFinds,
    focusSeconds: metrics.focusSeconds,
    timingErrorMs: metrics.timingErrorMs,
  });
  lastResult = result;

  $('r-age').textContent = String(result.brainAge);
  $('r-tier').textContent = result.tag.tier;
  $('r-score').textContent = String(Math.round(result.composite));
  $('r-comment').textContent = result.comment;

  const list = $('r-metrics');
  list.replaceChildren();
  ['reaction', 'vision', 'focus', 'timing'].forEach((kind, i) => {
    const { text, unit } = METRIC_FORMAT[kind](metricValue(kind));
    const li = document.createElement('li');
    li.innerHTML = `
      <span class="m-name">${METRIC_LABELS[kind]} <small>${Math.round(WEIGHTS[kind] * 100)}%</small></span>
      <span class="m-value">${text}<small>${unit}</small></span>
      <span class="m-grade" data-g="${result.grades[kind]}">${result.grades[kind]}</span>
      <span class="m-bar"><span style="width:0%"></span></span>`;
    list.appendChild(li);
    const fill = li.querySelector('.m-bar > span');
    setTimeout(() => { fill.style.width = `${result.subs[kind]}%`; }, 60 + i * 90);
  });

  const best = readBest();
  const badge = $('r-badge');
  const bestBar = $('r-best');
  if (best && result.brainAge < best.brainAge) {
    badge.hidden = false;
    bestBar.hidden = false;
    bestBar.innerHTML = `이전 최고 기록 <b>${best.brainAge}세</b>를 <b>${best.brainAge - result.brainAge}살</b> 앞질렀습니다.`;
  } else if (best) {
    badge.hidden = true;
    bestBar.hidden = false;
    bestBar.innerHTML = `내 최고 기록 <b>${best.brainAge}세</b> · 이번 기록 <b>${result.brainAge}세</b>`;
  } else {
    badge.hidden = true;
    bestBar.hidden = false;
    bestBar.innerHTML = '첫 기록입니다. 이 브라우저에 최고 기록이 저장됩니다.';
  }
  if (!best || result.brainAge < best.brainAge) writeBest(result);

  go('result');
  requestAnimationFrame(() => {
    drawRadar($('radar'), result.subs);
    drawCard(result);
  });
}

/* ── 결과 카드 (Canvas) ───────────────────────────────── */
const CARD_W = 1080;
const CARD_H = 1350;
const cardCanvas = $('card-canvas');
let cardBlob = null;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
      if (lines.length === maxLines - 1) break;
    } else {
      line = test;
    }
  }
  if (line && lines.length < maxLines) lines.push(line);
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lineHeight));
  return lines.length;
}

function drawCard(result) {
  const ctx = cardCanvas.getContext('2d');
  const FONT = '"Pretendard","Apple SD Gothic Neo","Noto Sans KR",system-ui,sans-serif';
  const pad = 78;

  const bg = ctx.createLinearGradient(0, 0, CARD_W, CARD_H);
  bg.addColorStop(0, '#0a0f1f');
  bg.addColorStop(0.55, '#120f2b');
  bg.addColorStop(1, '#0a1424');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, CARD_W, CARD_H);

  const glow = ctx.createRadialGradient(CARD_W * 0.5, 0, 0, CARD_W * 0.5, 0, CARD_W * 0.8);
  glow.addColorStop(0, 'rgba(124,92,255,0.5)');
  glow.addColorStop(1, 'rgba(124,92,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, CARD_W, CARD_H * 0.55);

  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  for (let y = 40; y < CARD_H; y += 44) {
    for (let x = 40; x < CARD_W; x += 44) {
      ctx.beginPath();
      ctx.arc(x, y, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 상단 라벨
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `800 26px ${FONT}`;
  ctx.fillStyle = 'rgba(163,173,201,0.95)';
  ctx.fillText('내 반응속도 · 뇌 나이 측정기', pad, 104);

  ctx.font = `900 30px ${FONT}`;
  ctx.fillStyle = '#a3e635';
  ctx.textAlign = 'right';
  ctx.fillText('1분 두뇌 배터리', CARD_W - pad, 104);

  // 예상 뇌 나이
  ctx.textAlign = 'center';
  ctx.font = `800 30px ${FONT}`;
  ctx.fillStyle = 'rgba(203,194,255,0.95)';
  ctx.fillText('예상 뇌 나이', CARD_W / 2, 214);

  const ageGrad = ctx.createLinearGradient(CARD_W * 0.24, 236, CARD_W * 0.76, 424);
  ageGrad.addColorStop(0, '#ffffff');
  ageGrad.addColorStop(0.55, '#c7b8ff');
  ageGrad.addColorStop(1, '#6ee7f9');

  ctx.font = `900 220px ${FONT}`;
  const ageText = String(result.brainAge);
  const ageWidth = ctx.measureText(ageText).width;
  ctx.font = `800 62px ${FONT}`;
  const unitText = '세';
  const unitWidth = ctx.measureText(unitText).width;
  const blockX = CARD_W / 2 - (ageWidth + 20 + unitWidth) / 2;

  ctx.textAlign = 'left';
  ctx.font = `900 220px ${FONT}`;
  ctx.fillStyle = ageGrad;
  ctx.fillText(ageText, blockX, 424);
  ctx.font = `800 62px ${FONT}`;
  ctx.fillStyle = 'rgba(220,226,255,0.8)';
  ctx.fillText(unitText, blockX + ageWidth + 20, 410);

  // 티어 배지
  const tier = result.tag.tier;
  ctx.font = `900 34px ${FONT}`;
  const tierW = ctx.measureText(tier).width + 72;
  const tierX = CARD_W / 2 - tierW / 2;
  const tierGrad = ctx.createLinearGradient(tierX, 0, tierX + tierW, 0);
  tierGrad.addColorStop(0, '#a3e635');
  tierGrad.addColorStop(1, '#34d399');
  ctx.fillStyle = tierGrad;
  roundRect(ctx, tierX, 452, tierW, 60, 30);
  ctx.fill();
  ctx.fillStyle = '#06210f';
  ctx.fillText(tier, CARD_W / 2, 495);

  ctx.font = `700 28px ${FONT}`;
  ctx.fillStyle = 'rgba(163,173,201,0.95)';
  ctx.fillText(`종합 ${Math.round(result.composite)}점 / 100`, CARD_W / 2, 566);

  // 항목 패널
  const panelX = pad;
  const panelY = 620;
  const panelW = CARD_W - pad * 2;
  const panelH = 470;
  ctx.fillStyle = 'rgba(255,255,255,0.055)';
  roundRect(ctx, panelX, panelY, panelW, panelH, 34);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const rows = [
    ['순발력', `${Math.round(result.metrics.reactionMs)}ms`, result.grades.reaction, 'reaction'],
    ['동체시력', `${result.metrics.visionFinds}개`, result.grades.vision, 'vision'],
    ['집중력', `${result.metrics.focusSeconds.toFixed(2)}초`, result.grades.focus, 'focus'],
    ['타이밍 감각', `오차 ${Math.round(result.metrics.timingErrorMs)}ms`, result.grades.timing, 'timing'],
  ];
  const gradeColor = { S: '#34d399', A: '#38bdf8', B: '#fbbf24', C: '#fb7185' };

  rows.forEach(([name, value, grade, key], i) => {
    const y = panelY + 78 + i * 108;
    ctx.textAlign = 'left';
    ctx.font = `800 32px ${FONT}`;
    ctx.fillStyle = '#eef2ff';
    ctx.fillText(name, panelX + 44, y);

    ctx.textAlign = 'right';
    ctx.font = `900 34px ${FONT}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(value, panelX + panelW - 150, y);

    ctx.fillStyle = gradeColor[grade];
    roundRect(ctx, panelX + panelW - 116, y - 38, 72, 52, 16);
    ctx.fill();
    ctx.fillStyle = '#06080f';
    ctx.textAlign = 'center';
    ctx.font = `900 30px ${FONT}`;
    ctx.fillText(grade, panelX + panelW - 80, y);

    // 점수 바
    const barX = panelX + 44;
    const barY = y + 24;
    const barW = panelW - 88;
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    roundRect(ctx, barX, barY, barW, 12, 6);
    ctx.fill();
    const fillW = result.subs[key] <= 0 ? 0 : Math.max(12, (barW * result.subs[key]) / 100);
    const barGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    barGrad.addColorStop(0, '#7c5cff');
    barGrad.addColorStop(1, '#22d3ee');
    if (fillW > 0) {
      ctx.fillStyle = barGrad;
      roundRect(ctx, barX, barY, fillW, 12, 6);
      ctx.fill();
    }
  });

  // 한 줄 평
  ctx.textAlign = 'left';
  ctx.font = `700 30px ${FONT}`;
  ctx.fillStyle = 'rgba(229,233,255,0.95)';
  wrapText(ctx, result.comment, pad + 8, 1160, CARD_W - pad * 2 - 16, 44, 3);

  // 하단
  ctx.font = `800 26px ${FONT}`;
  ctx.fillStyle = 'rgba(163,173,201,0.85)';
  ctx.textAlign = 'left';
  ctx.fillText('yeonggyulim.github.io/brain-age-test', pad, 1290);
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(163,173,201,0.6)';
  ctx.fillText('너도 해봐 👉', CARD_W - pad, 1290);

  cardBlob = null;
  cardCanvas.toBlob((blob) => { cardBlob = blob; }, 'image/png');
}

function saveCard() {
  if (!lastResult) return;
  const trigger = (blob) => {
    if (!blob) {
      toast('카드 생성에 실패했습니다');
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `뇌나이-${lastResult.brainAge}세.png`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast('결과 카드를 저장했습니다');
  };
  if (cardBlob) trigger(cardBlob);
  else cardCanvas.toBlob(trigger, 'image/png');
}

async function copyResult() {
  if (!lastResult) return;
  const text = shareText(lastResult);
  try {
    await navigator.clipboard.writeText(text);
    toast('결과 텍스트를 복사했습니다');
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    toast(ok ? '결과 텍스트를 복사했습니다' : '복사가 막혔습니다. 길게 눌러 복사해 주세요');
  }
}

async function shareResult() {
  if (!lastResult) return;
  const text = shareText(lastResult);
  const nav = navigator;
  try {
    if (cardBlob && nav.canShare && nav.canShare({ files: [new File([cardBlob], 'brain-age.png', { type: 'image/png' })] })) {
      await nav.share({
        files: [new File([cardBlob], 'brain-age.png', { type: 'image/png' })],
        text,
        title: '내 뇌 나이 측정 결과',
      });
      return;
    }
    if (nav.share) {
      await nav.share({ text, title: '내 뇌 나이 측정 결과' });
      return;
    }
  } catch (err) {
    if (err && err.name === 'AbortError') return;
  }
  await copyResult();
}

/* ── 이벤트 연결 ──────────────────────────────────────── */
$('btn-start').addEventListener('click', () => startS1());
$('btn-retry').addEventListener('click', () => startS1());
$('btn-save').addEventListener('click', saveCard);
$('btn-copy').addEventListener('click', copyResult);
$('btn-share').addEventListener('click', shareResult);

/* ── 최고 기록 미리보기 (인트로) ───────────────────────── */
function showIntroBest() {
  const best = readBest();
  const chip = $('intro-best');
  if (!best) {
    chip.hidden = true;
    return;
  }
  const when = new Date(best.at);
  const stamp = Number.isNaN(when.getTime())
    ? ''
    : ` · ${when.getMonth() + 1}/${when.getDate()}`;
  chip.hidden = false;
  chip.textContent = `내 최고 기록 ${best.brainAge}세${stamp}`;
}
showIntroBest();

/* 디버그/검증용: 콘솔에서 결과를 바로 볼 수 있게 노출 (사용 흐름에는 영향 없음) */
window.__brainAge = { evaluate, CURVES, GRADE_THRESHOLDS, WEIGHTS, getResult: () => lastResult };
