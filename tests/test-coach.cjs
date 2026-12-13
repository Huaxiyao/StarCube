'use strict';

const assert = require('node:assert/strict');
const Coach = require('../src/coach.js');
const Review = require('../src/review.js');
const Trainer = require('../src/formula-trainer.js');

function test(name, check) { check(); console.log('PASS ' + name); }
const now = new Date(2026, 11, 13, 14, 30).getTime();
const midnight = new Date(2026, 11, 13).getTime();
const hour = 3600000;
const iso = time => new Date(time).toISOString();
const record = (ms, extra) => ({ ms, at: iso(now), penalty: 'ok', ...extra });
const repeat = (n, row) => Array.from({ length: n }, () => row);
const split = parts => record(parts.reduce((a, b) => a + b), { splits: parts });
const build = (records, options) => Coach.build(records, { now, ...options });
const card = (plan, type) => plan.prescriptions.find(p => p.action.type === type);
const quiz = plan => card(plan, 'formula')?.action;
const tPerm = 'PLL:T Perm';
const oll = 'OLL:OLL 27';
const attempt = (id, rating, ageHours = 0, prior) =>
  Trainer.recordAttempt(id, prior, { ms: 2600, rating, at: now - ageHours * hour });

test('空组和全 DNF 不虚构均时或达标率，提供有明确把数的起步练习', () => {
  const empty = build([]);
  assert.deepEqual(build(null), empty);
  assert.deepEqual(build([record(10, { penalty: 'dnf' })]), empty);
  assert.deepEqual(empty.daily, { count: 0, goal: 20, ratio: 0, remaining: 20 });
  assert.equal(empty.meanMs, null);
  assert.equal(empty.target.gapMs, null);
  assert.equal(empty.target.metRate, null);
  assert.equal(empty.prescriptions.length, 1);
  assert.deepEqual(empty.prescriptions[0].action, { type: 'timer', subset: 'full' });
  assert.match(empty.prescriptions[0].title, /5 把/);
  for (const dailyGoal of [0, -2, 3.7, '5', 1000, NaN]) assert.deepEqual(build([], { dailyGoal }), empty);
});

test('当地零点至现在两端都计入，排除未来、无效日期、无效毫秒和 DNF', () => {
  const result = build([
    record(11000, { at: iso(midnight - 1) }), record(8000, { at: iso(midnight), penalty: '+2' }),
    null, record(-1), record(NaN), record(999, { at: 'no date' }),
    record(1000, { penalty: 'dnf' }), record(9000), record(1, { at: iso(now + 1) })
  ], { dailyGoal: 1, targetSec: 10, now: new Date(now) });
  assert.deepEqual(result.daily, { count: 2, goal: 1, ratio: 1, remaining: 0 });
  assert.deepEqual(result.target, { targetSec: 10, targetMs: 10000, autoRecommended: false,
    metCount: 2, validTotal: 3, metRate: 2 / 3, gapMs: 0 });
  assert.equal(result.meanMs, 10000);
  assert.equal(result.trendMs, null);
});

test('诊断只取最近 50 把有效整把，自动目标及达标口径与既有复盘一致', () => {
  const recent = [...repeat(25, record(12000)), ...repeat(25, record(16000))];
  const plan = build([record(90000), ...recent, record(20, { penalty: 'dnf' }),
    record(3000, { subset: 'pll' }), record(900, { subset: 'll' })], { dailyGoal: 100 });
  assert.deepEqual(plan.daily, { count: 53, goal: 100, ratio: 0.53, remaining: 47 });
  const { gapMs, ...target } = plan.target;
  assert.deepEqual(target, Review.analyze(recent, 'all', now).target);
  assert.equal(gapMs, -1000);
  assert.equal(plan.meanMs, 14000);
  assert.equal(plan.stddevMs, 2000);
});

test('用相邻五把均值判断趋势，样本不足不推断，按波动与目标差距给出不同练法', () => {
  const fast = repeat(5, record(10000)), slow = repeat(5, record(11000));
  const slower = build([...fast, ...slow]);
  assert.equal(slower.trendMs, 1000);
  assert.match(slower.prescriptions[0].reason, /慢 1\.00 秒/);
  const faster = build([...slow, ...fast]);
  assert.equal(faster.trendMs, -1000);
  assert.match(faster.prescriptions[0].reason, /快 1\.00 秒/);
  const behind = build(slow, { targetSec: 10 });
  assert.equal(behind.target.gapMs, 1000);
  assert.match(behind.prescriptions[0].reason, /Sub-10 还差 1\.00 秒/);
  const variable = build([...fast, record(33000)]);
  assert.equal(variable.trendMs, null);
  assert.match(variable.prescriptions[0].reason, /波动/);
});

test('分段失分用原始秒数，+2 只作用于整把，不纳入专项、DNF 或损坏分段', () => {
  const row = split([4000, 12000, 1500, 2500]);
  const plan = build([{ ...row, penalty: '+2' }, { ...row, penalty: 'dnf' },
    { ...row, subset: 'f2l' }, { ...row, splits: [1, 2, 3, 4] }]);
  assert.equal(plan.daily.count, 3);
  assert.equal(plan.target.validTotal, 2);
  assert.equal(plan.meanMs, 21000);
  assert.equal(plan.splitCount, 1);
  assert.deepEqual(plan.phases.map(p => p.lossMs), [1600, 2000, 0, 0]);
  assert.equal(plan.prescriptions[0].action.subset, 'f2l');
  assert.match(plan.prescriptions[0].reason, /仅 1 把.*2\.00 秒/);
  assert.match(plan.prescriptions[0].title, /4 把/);
});

test('按薄弱分段推荐专项，末槽衔接与高级顶层需匹配分段和学习进度', () => {
  const subset = (parts, study) => card(build(repeat(5, split(parts)), { study }), 'timer').action.subset;
  assert.equal(subset([2400, 10000, 3200, 4400]), 'full');
  assert.equal(subset([2000, 13000, 2000, 3000]), 'f2l');
  assert.equal(subset([1000, 12500, 4000, 2500]), 'lsll');
  assert.equal(subset([2000, 9000, 6000, 3000]), 'll');
  assert.equal(subset([2000, 9000, 2500, 6500]), 'pll');
  assert.equal(subset([2000, 8000, 5000, 5000]), 'll');
  assert.equal(subset([2000, 8000, 5000, 5000], { 'ZBLL:ZBLL 1': { status: 'practicing' } }), 'zbll');
});

test('当天练满 5 把对应专项后回到整把，隔天按本地日期重算', () => {
  const records = [...repeat(5, split([2000, 13000, 2000, 3000])), ...repeat(5, record(9000, { subset: 'f2l' }))];
  assert.equal(card(build(records), 'timer').action.subset, 'full');
  const next = build(records, { now: new Date(2026, 11, 14).getTime() });
  assert.equal(next.daily.count, 0);
  assert.equal(card(next, 'timer').action.subset, 'f2l');
  assert.match(card(next, 'timer').title, /5 把/);
});

test('Cross 盲拧建议在支持的 3–6 步内按实际分段调整，适配单手三阶', () => {
  for (const [ms, moves] of [[6000, 3], [4000, 4], [3000, 5], [2000, 6]]) {
    const plan = build([split([ms, 4000, 1500, 2500])], { puzzle: '333oh' });
    assert.deepEqual(card(plan, 'cross').action, { type: 'cross', moves });
  }
});

test('盲拧处方只推荐当天剩余题量，练满后保留其他活动', () => {
  const rows = repeat(5, split([4000, 12000, 1500, 2500]));
  assert.match(card(build(rows, { crossCount: 3 }), 'cross').title, /4 步 × 2 题/);
  const done = build(rows, { crossCount: 5 });
  assert.equal(card(done, 'cross'), undefined);
  assert.equal(card(done, 'timer').action.subset, 'f2l');
});

test('非三阶成绩不推荐三阶公式、专项或 Cross，也不更改项目', () => {
  const plan = build([split([4000, 12000, 1500, 2500])], { puzzle: '222', stats: { [tPerm]: attempt(tPerm, 'forgot', 10) } });
  assert.deepEqual(plan.prescriptions.map(p => p.action), [{ type: 'timer', subset: 'full' }]);
  assert.deepEqual(plan.phases, []);
});

test('忘了、卡顿和连续秒出的复习边界与抽测引擎共用；提前一毫秒不算到期', () => {
  for (const [rating, hours] of [['forgot', 6], ['hard', 24], ['good', 48]]) {
    const entry = attempt(tPerm, rating, hours);
    const options = { stats: { [tPerm]: entry } };
    assert.equal(quiz(build([], { ...options, now: now - 1 }))?.mode, rating === 'good' ? undefined : 'weak');
    assert.deepEqual(quiz(build([], options)), { type: 'formula', mode: 'due', filters: { series: 'PLL', ids: [tPerm] } });
  }
  const streak = attempt(tPerm, 'good', 96, attempt(tPerm, 'good', 120));
  assert.equal(quiz(build([], { stats: { [tPerm]: streak } })).mode, 'due');
  assert.equal(quiz(build([], { now: now - 1, stats: { [tPerm]: streak } })), undefined);
});

test('待复习优先，重新答对后切换到仍卡顿的题，跳过未来和未知条目', () => {
  const stats = { [tPerm]: attempt(tPerm, 'hard', 30), [oll]: attempt(oll, 'forgot', 2),
    'PLL:Y Perm': attempt('PLL:Y Perm', 'hard', -1), unknown: attempt(tPerm, 'forgot', 48) };
  assert.deepEqual(quiz(build([], { stats })).filters.ids, [tPerm]);
  stats[tPerm] = attempt(tPerm, 'good', 0, stats[tPerm]);
  assert.deepEqual(quiz(build([], { stats })), { type: 'formula', mode: 'weak', filters: { series: 'OLL', ids: [oll] } });
  stats[oll] = attempt(oll, 'good', 0, stats[oll]);
  assert.equal(quiz(build([], { stats })), undefined);
});

test('主动标为练习中的未测公式进入处方，排除已掌握和未学，题池与刷题入口一致', () => {
  const study = { [tPerm]: { status: 'practicing' }, 'PLL:Jb Perm': { status: 'mastered' },
    'PLL:Y Perm': { status: 'unlearned' } };
  const plan = build([], { study });
  assert.equal(quiz(plan).mode, 'practicing');
  assert.deepEqual(Trainer.filterPool(quiz(plan).filters, study).map(item => item.id), [tPerm]);
  assert.match(card(plan, 'formula').reason, /1\/21/);
});

test('同一处方最多五题，有已到期的薄弱题时优先取复习权重较高者', () => {
  const cases = Trainer.filterPool({ series: 'PLL' }).slice(0, 7);
  const stats = Object.fromEntries(cases.map(({ id }, i) => [id, attempt(id, i === 6 ? 'forgot' : 'good', 60)]));
  const { filters } = quiz(build([], { stats }));
  assert.equal(filters.ids.length, 5);
  assert.equal(filters.ids[0], cases[6].id);
  assert.equal(Trainer.filterPool(filters).length, 5);
});

test('同等到期数量先练失分段对应系列，三类行动同屏且同样输入结果稳定', () => {
  const stats = Object.freeze({ [oll]: attempt(oll, 'hard', 24), [tPerm]: attempt(tPerm, 'hard', 24) });
  const records = Object.freeze(repeat(5, Object.freeze(split(Object.freeze([4000, 7000, 2000, 7000])))));
  const plan = build(records, { stats });
  assert.deepEqual(plan, build(records, { stats }));
  assert.deepEqual(plan.prescriptions.map(p => p.action), [
    { type: 'formula', mode: 'due', filters: { series: 'PLL', ids: [tPerm] } },
    { type: 'timer', subset: 'pll' },
    { type: 'cross', moves: 4 }
  ]);
  assert.ok(plan.prescriptions.every(p => p.title && p.reason && p.label));
});
