/**
 * 채점 로직 단위 테스트 — `npm test` (= node --test test/)
 * 실행에 외부 의존성이 없습니다.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  WEIGHTS,
  CURVES,
  GRADE_THRESHOLDS,
  interp,
  subScore,
  gradeOf,
  compositeScore,
  brainAge,
  evaluate,
  shareText,
  ageTag,
  strongestMetric,
  weakestMetric,
} from '../assets/scoring.js';

test('가중치 합은 1', () => {
  const sum = Object.values(WEIGHTS).reduce((a, b) => a + b, 0);
  assert.equal(Math.round(sum * 1000) / 1000, 1);
});

test('환산표 앵커는 x 오름차순이고 점수는 0~100', () => {
  for (const [metric, points] of Object.entries(CURVES)) {
    for (let i = 1; i < points.length; i += 1) {
      assert.ok(points[i][0] > points[i - 1][0], `${metric} x 오름차순 위반 @${i}`);
    }
    for (const [, score] of points) {
      assert.ok(score >= 0 && score <= 100, `${metric} 점수 범위 위반: ${score}`);
    }
  }
});

test('interp: 범위 밖은 끝점, 안쪽은 선형', () => {
  const pts = [
    [0, 0],
    [10, 100],
  ];
  assert.equal(interp(pts, -5), 0);
  assert.equal(interp(pts, 0), 0);
  assert.equal(interp(pts, 5), 50);
  assert.equal(interp(pts, 10), 100);
  assert.equal(interp(pts, 99), 100);
  assert.equal(interp(pts, NaN), 100); // 숫자가 아니면 최악 취급
});

test('앵커 값은 표에 적힌 점수 그대로', () => {
  assert.equal(subScore('reaction', 180), 100);
  assert.equal(subScore('reaction', 240), 88);
  assert.equal(subScore('reaction', 280), 75);
  assert.equal(subScore('reaction', 330), 58);
  assert.equal(subScore('reaction', 400), 35);
  assert.equal(subScore('vision', 0), 0);
  assert.equal(subScore('vision', 10), 83);
  assert.equal(subScore('vision', 20), 100);
  assert.equal(subScore('focus', 12), 100);
  assert.equal(subScore('focus', 30), 66);
  assert.equal(subScore('focus', 120), 0);
  assert.equal(subScore('timing', 0), 100);
  assert.equal(subScore('timing', 100), 85);
  assert.equal(subScore('timing', 900), 0);
});

test('앵커 사이 값은 두 점의 중간값', () => {
  // reaction 240(88) ~ 280(75) → 260 은 81.5
  assert.equal(subScore('reaction', 260), 81.5);
  // focus 12(100) ~ 18(92) → 15 는 96
  assert.equal(subScore('focus', 15), 96);
});

test('성과가 나빠질수록 점수는 내려간다 (단조성)', () => {
  const steps = {
    reaction: [150, 200, 250, 300, 350, 450, 600, 800],
    vision: [20, 15, 12, 10, 8, 6, 4, 2, 0],
    focus: [10, 15, 20, 25, 30, 40, 60, 90, 150],
    timing: [0, 20, 50, 100, 200, 350, 550, 800, 1200],
  };
  for (const [metric, values] of Object.entries(steps)) {
    for (let i = 1; i < values.length; i += 1) {
      const prev = subScore(metric, values[i - 1]);
      const next = subScore(metric, values[i]);
      assert.ok(next <= prev, `${metric}: ${values[i - 1]}(${prev}) → ${values[i]}(${next}) 단조성 위반`);
    }
  }
});

test('점수는 0~100 밖으로 나가지 않는다', () => {
  for (const metric of Object.keys(WEIGHTS)) {
    assert.ok(subScore(metric, -99999) >= 0 && subScore(metric, -99999) <= 100);
    assert.ok(subScore(metric, 99999) >= 0 && subScore(metric, 99999) <= 100);
    assert.ok(subScore(metric, undefined) >= 0 && subScore(metric, undefined) <= 100);
    assert.ok(subScore(metric, null) >= 0 && subScore(metric, null) <= 100);
  }
});

test('등급 경계값', () => {
  assert.equal(gradeOf('reaction', 240), 'S');
  assert.equal(gradeOf('reaction', 240.1), 'A');
  assert.equal(gradeOf('reaction', 280), 'A');
  assert.equal(gradeOf('reaction', 330), 'B');
  assert.equal(gradeOf('reaction', 331), 'C');
  assert.equal(gradeOf('vision', 10), 'S');
  assert.equal(gradeOf('vision', 9), 'A');
  assert.equal(gradeOf('vision', 7), 'A');
  assert.equal(gradeOf('vision', 4), 'B');
  assert.equal(gradeOf('vision', 3), 'C');
  assert.equal(gradeOf('focus', 20), 'S');
  assert.equal(gradeOf('focus', 27), 'A');
  assert.equal(gradeOf('focus', 38), 'B');
  assert.equal(gradeOf('focus', 38.1), 'C');
  assert.equal(gradeOf('timing', 70), 'S');
  assert.equal(gradeOf('timing', 130), 'A');
  assert.equal(gradeOf('timing', 250), 'B');
  assert.equal(gradeOf('timing', 251), 'C');
  for (const metric of Object.keys(WEIGHTS)) {
    assert.ok(['S', 'A', 'B', 'C'].includes(gradeOf(metric, 99999)));
    assert.ok(['S', 'A', 'B', 'C'].includes(gradeOf(metric, undefined)));
  }
});

test('종합점수는 가중 평균', () => {
  assert.equal(compositeScore({ reaction: 100, vision: 100, focus: 100, timing: 100 }), 100);
  assert.equal(compositeScore({ reaction: 0, vision: 0, focus: 0, timing: 0 }), 0);
  // 100*0.3 + 50*0.25 + 80*0.25 + 20*0.2 = 30 + 12.5 + 20 + 4 = 66.5
  assert.equal(compositeScore({ reaction: 100, vision: 50, focus: 80, timing: 20 }), 66.5);
  // 값이 비어도 0점으로 계산해 NaN을 내지 않는다
  assert.equal(compositeScore({}), 0);
});

test('뇌 나이는 21~55세', () => {
  assert.equal(brainAge(100), 21);
  assert.equal(brainAge(0), 55);
  assert.equal(brainAge(50), 38); // 21 + 50*0.34 = 38
  for (let c = -50; c <= 150; c += 1) {
    const age = brainAge(c);
    assert.ok(age >= 21 && age <= 55, `composite ${c} → ${age}`);
  }
});

test('완벽한 기록은 21세, 최악은 55세', () => {
  const best = evaluate({
    reactionMs: 180,
    visionFinds: 20,
    focusSeconds: 12,
    timingErrorMs: 0,
  });
  assert.equal(best.composite, 100);
  assert.equal(best.brainAge, 21);
  assert.deepEqual(best.grades, { reaction: 'S', vision: 'S', focus: 'S', timing: 'S' });

  const worst = evaluate({
    reactionMs: 900,
    visionFinds: 0,
    focusSeconds: 200,
    timingErrorMs: 3000,
  });
  assert.equal(worst.composite, 0);
  assert.equal(worst.brainAge, 55);
  assert.deepEqual(worst.grades, { reaction: 'C', vision: 'C', focus: 'C', timing: 'C' });
});

test('중간 기록의 기대값', () => {
  const r = evaluate({
    reactionMs: 280, // 75점 A
    visionFinds: 7, // 68점 A
    focusSeconds: 30, // 66점 B
    timingErrorMs: 130, // 79.6점 A
  });
  assert.equal(r.subs.reaction, 75);
  assert.equal(r.subs.vision, 69); // 6(64) ~ 8(74) 사이
  assert.equal(r.subs.focus, 66);
  assert.equal(r.subs.timing, 79.6); // 100(85) ~ 150(76) 사이
  assert.equal(r.grades.reaction, 'A');
  assert.equal(r.grades.focus, 'B');
  // 75*0.3 + 69*0.25 + 66*0.25 + 79.6*0.2 = 22.5 + 17.25 + 16.5 + 15.92 = 72.17 → 72.2
  assert.equal(r.composite, 72.2);
  assert.equal(r.brainAge, 30); // 21 + 27.8*0.34 = 30.45 → 30
  assert.ok(r.comment.includes('['));
  assert.ok(r.tag.tier.length > 0);
});

test('강점/약점 항목 판정', () => {
  const subs = { reaction: 40, vision: 90, focus: 60, timing: 75 };
  assert.equal(strongestMetric(subs), 'vision');
  assert.equal(weakestMetric(subs), 'reaction');
  assert.equal(strongestMetric({ reaction: 50, vision: 50, focus: 50, timing: 50 }), 'reaction');
});

test('나이대 문구는 경계에서 정확히 갈린다', () => {
  assert.equal(ageTag(21).tier, '번개 두뇌');
  assert.equal(ageTag(24).tier, '번개 두뇌');
  assert.equal(ageTag(25).tier, '청춘 두뇌');
  assert.equal(ageTag(55).tier, '무념 두뇌');
});

test('공유 텍스트에 핵심 값이 모두 들어간다', () => {
  const r = evaluate({ reactionMs: 251, visionFinds: 9, focusSeconds: 27.4, timingErrorMs: 88 });
  const text = shareText(r);
  assert.ok(text.includes(`뇌 나이 ${r.brainAge}세`));
  assert.ok(text.includes('251ms'));
  assert.ok(text.includes('9개'));
  assert.ok(text.includes('27.40초'));
  assert.ok(text.includes('88ms'));
  assert.ok(text.includes('https://yeonggyulim.github.io/brain-age-test/'));
});

test('반올림 표시가 어긋나지 않는다', () => {
  // 3자리 오차가 반올림되어 등급 문구와 숫자가 따로 놀지 않는지
  const r = evaluate({ reactionMs: 240.4, visionFinds: 10, focusSeconds: 20, timingErrorMs: 70 });
  assert.equal(r.grades.reaction, 'A');
  assert.equal(Math.round(r.metrics.reactionMs), 240);
});

test('모든 항목이 바닥이면 "약점 없음" 대신 격려 문구', () => {
  const floor = evaluate({ reactionMs: 900, visionFinds: 0, focusSeconds: 200, timingErrorMs: 3000 });
  assert.ok(!floor.comment.includes('약점이 없습니다'));
  assert.ok(floor.comment.includes('한 번 더'));

  // 한 항목이라도 30점 이상이면 평소의 강점/약점 문구를 쓴다
  const normal = evaluate({ reactionMs: 280, visionFinds: 0, focusSeconds: 200, timingErrorMs: 3000 });
  assert.ok(normal.comment.startsWith('신호가') || normal.comment.startsWith('숫자를') || normal.comment.startsWith('3초') || normal.comment.startsWith('격자'));
  assert.ok(normal.comment.includes(normal.tag.tier));
});
