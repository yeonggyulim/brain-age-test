/**
 * 내 반응속도 · 뇌 나이 측정기 — 채점 로직
 * ------------------------------------------------------------
 * 이 파일은 화면과 완전히 분리된 "순수 계산" 모듈입니다.
 * 브라우저(app.js)와 단위 테스트(test/scoring.test.mjs, node --test)가 같은 코드를 씁니다.
 *
 * 원칙
 *  - 모든 항목은 0~100점으로 환산한 뒤 가중 평균한다. (투명한 기준표 = CURVES)
 *  - 환산표는 "성과 → 점수" 앵커를 잇는 구간 선형 보간(piecewise linear)이다.
 *    앵커 사이 값은 두 점을 직선으로 이어 계산하므로 누구나 손으로 검산할 수 있다.
 *  - 뇌 나이는 종합점수 100점 → 21세, 0점 → 55세로 1:1 대응시킨다.
 */

/** 항목별 가중치 (합계 1) */
export const WEIGHTS = Object.freeze({
  reaction: 0.3, // 1단계 순발력
  vision: 0.25, // 2단계 동체시력
  focus: 0.25, // 3단계 집중력
  timing: 0.2, // 4단계 타이밍 감각
});

export const METRIC_LABELS = Object.freeze({
  reaction: '순발력',
  vision: '동체시력',
  focus: '집중력',
  timing: '타이밍 감각',
});

/**
 * 항목별 환산표: [측정값, 점수] 앵커. x 오름차순.
 *  - reaction : 평균 반응속도(ms) — 낮을수록 좋음
 *  - vision   : 15초 안에 찾은 개수(개) — 높을수록 좋음
 *  - focus    : 1→16 완료 시간(초) — 낮을수록 좋음
 *  - timing   : 3.00초 오차(ms) — 낮을수록 좋음
 */
export const CURVES = Object.freeze({
  reaction: [
    [180, 100],
    [240, 88],
    [280, 75],
    [330, 58],
    [400, 35],
    [500, 12],
    [650, 0],
  ],
  vision: [
    [0, 0],
    [2, 28],
    [4, 48],
    [6, 64],
    [8, 74],
    [10, 83],
    [12, 90],
    [15, 97],
    [20, 100],
  ],
  focus: [
    [12, 100],
    [18, 92],
    [24, 80],
    [30, 66],
    [40, 48],
    [55, 30],
    [75, 10],
    [120, 0],
  ],
  timing: [
    [0, 100],
    [30, 97],
    [60, 92],
    [100, 85],
    [150, 76],
    [250, 60],
    [400, 40],
    [600, 18],
    [900, 0],
  ],
});

/**
 * 등급 경계. reaction/focus/timing 은 "이 값 이하이면 해당 등급"(낮을수록 좋음),
 * vision 은 "이 값 이상이면 해당 등급"(높을수록 좋음).
 * 이 표를 결과 화면과 README에 그대로 노출해 기준을 숨기지 않는다.
 */
export const GRADE_THRESHOLDS = Object.freeze({
  reaction: { S: 240, A: 280, B: 330 },
  vision: { S: 10, A: 7, B: 4 },
  focus: { S: 20, A: 27, B: 38 },
  timing: { S: 70, A: 130, B: 250 },
});

const HIGHER_IS_BETTER = { vision: true };

/** 구간 선형 보간. 표 범위를 벗어나면 양 끝 점수로 고정한다. */
export function interp(points, x) {
  if (!Array.isArray(points) || points.length === 0) return 0;
  if (!Number.isFinite(x)) return points[points.length - 1][1];
  const first = points[0];
  const last = points[points.length - 1];
  if (x <= first[0]) return first[1];
  if (x >= last[0]) return last[1];
  for (let i = 1; i < points.length; i += 1) {
    const [x2, y2] = points[i];
    if (x <= x2) {
      const [x1, y1] = points[i - 1];
      const span = x2 - x1;
      if (span <= 0) return y2;
      const t = (x - x1) / span;
      return y1 + (y2 - y1) * t;
    }
  }
  return last[1];
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const round1 = (value) => Math.round(value * 10) / 10;

/** 한 항목의 0~100 점수 (소수 1자리). */
export function subScore(metric, value) {
  const curve = CURVES[metric];
  if (!curve) throw new Error(`unknown metric: ${metric}`);
  const v = Number.isFinite(Number(value)) ? Number(value) : HIGHER_IS_BETTER[metric] ? 0 : Infinity;
  return round1(clamp(interp(curve, v), 0, 100));
}

/** 한 항목의 등급 S/A/B/C. */
export function gradeOf(metric, value) {
  const t = GRADE_THRESHOLDS[metric];
  if (!t) throw new Error(`unknown metric: ${metric}`);
  const v = Number.isFinite(Number(value)) ? Number(value) : HIGHER_IS_BETTER[metric] ? -Infinity : Infinity;
  if (HIGHER_IS_BETTER[metric]) {
    if (v >= t.S) return 'S';
    if (v >= t.A) return 'A';
    if (v >= t.B) return 'B';
    return 'C';
  }
  if (v <= t.S) return 'S';
  if (v <= t.A) return 'A';
  if (v <= t.B) return 'B';
  return 'C';
}

/** 가중 평균 종합점수 (0~100). */
export function compositeScore(subs) {
  let sum = 0;
  for (const [metric, weight] of Object.entries(WEIGHTS)) {
    const value = Number(subs[metric]);
    sum += (Number.isFinite(value) ? clamp(value, 0, 100) : 0) * weight;
  }
  return round1(clamp(sum, 0, 100));
}

/** 종합점수 → 예상 뇌 나이(21~55세). 100점 = 21세, 0점 = 55세. */
export function brainAge(composite) {
  const c = clamp(Number.isFinite(Number(composite)) ? Number(composite) : 0, 0, 100);
  return clamp(Math.round(21 + (100 - c) * 0.34), 21, 55);
}

/** 뇌 나이대별 한 줄 요약 문구. */
export function ageTag(brainAgeValue) {
  const age = Number(brainAgeValue);
  if (age <= 24) return { tier: '번개 두뇌', line: '자극이 닿기도 전에 손이 먼저 나갑니다.' };
  if (age <= 30) return { tier: '청춘 두뇌', line: '반사신경이 또래 평균을 웃돕니다.' };
  if (age <= 37) return { tier: '안정 두뇌', line: '정확도와 속도의 균형이 좋습니다.' };
  if (age <= 44) return { tier: '느긋 두뇌', line: '정확한 쪽에 강점이 있는 유형입니다.' };
  if (age <= 50) return { tier: '차분 두뇌', line: '서두르지 않고 확실하게 처리합니다.' };
  return { tier: '무념 두뇌', line: '오늘은 두뇌가 휴가 중일지도 모릅니다.' };
}

/** 가장 약한 항목 (동점이면 가중치 큰 쪽). */
export function weakestMetric(subs) {
  let worst = null;
  for (const metric of Object.keys(WEIGHTS)) {
    if (worst === null || subs[metric] < subs[worst]) worst = metric;
  }
  return worst;
}

/** 가장 강한 항목. */
export function strongestMetric(subs) {
  let best = null;
  for (const metric of Object.keys(WEIGHTS)) {
    if (best === null || subs[metric] > subs[best]) best = metric;
  }
  return best;
}

/** 결과에 붙는 재미있는 한 줄 평. */
export function commentFor(result) {
  const { brainAge: age, subs } = result;
  const tag = ageTag(age).tier;
  const best = strongestMetric(subs);
  const worst = weakestMetric(subs);
  const bestLabel = METRIC_LABELS[best];
  const worstLabel = METRIC_LABELS[worst];
  const isBestWorst = best === worst;

  const praise = {
    reaction: '신호가 켜지기 무섭게 손이 튀어나갑니다',
    vision: '격자 속 한 칸만 달라도 눈이 먼저 잡아냅니다',
    focus: '숫자를 훑는 눈길이 사냥꾼 같습니다',
    timing: '3초의 감각이 절대음감 수준입니다',
  }[best];
  const tease = {
    reaction: '신호를 보고 나서 손이 따라가기까지 한 박자 쉽니다',
    vision: '비슷한 색 앞에서 눈이 잠깐 헤맵니다',
    focus: '숫자를 찾는 동안 시선이 자주 미끄러집니다',
    timing: '3초가 늘 조금 어긋납니다',
  }[worst];

  if (isBestWorst) return `측정값이 모두 비슷해서 두드러진 약점이 없습니다. [${tag}]`;
  return `${praise}. 다만 ${tease}. [${tag}]`;
}

/** 아주 낮은 기록일 때의 문구 (모두 바닥인 경우 "약점이 없다"는 어색한 말을 막는다). */
function floorComment(result) {
  return '오늘은 손끝도 눈도 조금 느긋했습니다. 한 번 더 하면 기록이 확 좋아지는 유형입니다.';
}

/**
 * 전체 평가.
 * @param {{reactionMs:number, visionFinds:number, focusSeconds:number, timingErrorMs:number}} m
 */
export function evaluate(m) {
  const subs = {
    reaction: subScore('reaction', m.reactionMs),
    vision: subScore('vision', m.visionFinds),
    focus: subScore('focus', m.focusSeconds),
    timing: subScore('timing', m.timingErrorMs),
  };
  const grades = {
    reaction: gradeOf('reaction', m.reactionMs),
    vision: gradeOf('vision', m.visionFinds),
    focus: gradeOf('focus', m.focusSeconds),
    timing: gradeOf('timing', m.timingErrorMs),
  };
  const composite = compositeScore(subs);
  const age = brainAge(composite);
  const result = { subs, grades, composite, brainAge: age, metrics: { ...m } };
  result.tag = ageTag(age);
  const weak = Math.max(...Object.values(subs));
  result.comment = weak < 30 ? floorComment(result) : commentFor(result);
  return result;
}

/** 결과 텍스트 (복사/공유용). */
export function shareText(result) {
  const lines = [
    `🧠 내 반응속도 · 뇌 나이 측정기`,
    ``,
    `예상 뇌 나이 ${result.brainAge}세 (${result.tag.tier})`,
    `종합 ${Math.round(result.composite)}점 / 100`,
    ``,
    `⚡ 순발력 ${Math.round(result.metrics.reactionMs)}ms (${result.grades.reaction})`,
    `👀 동체시력 ${result.metrics.visionFinds}개 (${result.grades.vision})`,
    `🎯 집중력 ${result.metrics.focusSeconds.toFixed(2)}초 (${result.grades.focus})`,
    `⏱️ 타이밍 오차 ${Math.round(result.metrics.timingErrorMs)}ms (${result.grades.timing})`,
    ``,
    `너도 해봐 👉 https://yeonggyulim.github.io/brain-age-test/`,
  ];
  return lines.join('\n');
}
