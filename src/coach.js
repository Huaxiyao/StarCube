(function (root) {
  'use strict';

  const commonJS = typeof module !== 'undefined' && module.exports;
  const Stats = commonJS ? require('./stats.js') : root.StarCubeStats;
  const Review = commonJS ? require('./review.js') : root.StarCubeReview;
  const Trainer = commonJS ? require('./formula-trainer.js') : root.StarCubeFormulaTrainer;
  const cases = Trainer.filterPool();
  const recentLimit = 50;
  const seconds = ms => (ms / 1000).toFixed(2) + ' 秒';

  // 与复盘共用本地自然日。调用方传入当前组的时间正序成绩，专项计入练习量，
  // 但不拉低整把均时。旧版没有记录专项类型，按完整成绩处理。
  function collect(records, range, dailyGoal) {
    const goal = Number.isInteger(dailyGoal) && dailyGoal >= 1 && dailyGoal <= 999 ? dailyGoal : 20;
    const recent = [];
    const drills = Object.create(null);
    let count = 0;
    for (let i = records.length - 1; i >= 0; i--) {
      const row = records[i];
      if (!row || !Number.isSafeInteger(row.ms) || row.ms < 0 || Stats.effectiveMs(row) === null) continue;
      const at = Date.parse(row.at);
      if (!Number.isFinite(at) || at > range.periodEnd) continue;
      const full = !row.subset || row.subset === 'full';
      if (at >= range.periodStart) {
        count++;
        if (!full) drills[row.subset] = (drills[row.subset] || 0) + 1;
      } else if (recent.length === recentLimit) break;
      if (recent.length < recentLimit && full) recent.push(row);
    }
    return {
      recent: recent.reverse(), drills,
      daily: { count, goal, ratio: Math.min(1, count / goal), remaining: Math.max(0, goal - count) }
    };
  }

  function summarizeTimes(recent, targetSec) {
    const values = recent.map(Stats.effectiveMs);
    const n = values.length;
    const target = Review.targetProgress(values, targetSec);
    const meanMs = Stats.overallAverage(recent);
    const stddevMs = n < 2 ? null : Math.sqrt(values.reduce((sum, ms) => sum + (ms - meanMs) ** 2, 0) / n);
    // 相邻两组各五把，避免用重叠的滚动窗口放大单次变化。
    const trendMs = n < 10 ? null :
      Stats.overallAverage(recent.slice(-5)) - Stats.overallAverage(recent.slice(-10, -5));
    return {
      meanMs, stddevMs, trendMs,
      target: { ...target, gapMs: n ? meanMs - target.targetMs : null }
    };
  }

  function fullPractice({ meanMs, stddevMs, trendMs, target }, daily) {
    const { validTotal: n, targetSec, gapMs } = target;
    const amount = Math.min(daily.remaining || 5, n < 5 ? 5 - n : 5);
    let reason;
    if (!n) {
      reason = '先按平时的节奏计时，练满 5 把看均时和稳定性。';
    } else if (n < 5) {
      reason = '本组已有 ' + n + ' 把完整成绩，练满 5 把再看稳定性。';
    } else if (trendMs >= Math.max(200, meanMs * 0.03)) {
      reason = '近 5 把比前 5 把慢 ' + seconds(trendMs) + '，放慢出手，减少停顿。';
    } else if (stddevMs > meanMs * 0.15) {
      reason = '近 ' + n + ' 把标准差达 ' + seconds(stddevMs) + '，先匀速连拧，缩小波动。';
    } else if (gapMs >= 5) {
      reason = '近 ' + n + ' 把均时离 Sub-' + targetSec + ' 还差 ' + seconds(gapMs) + '，试着少停一次。';
    } else if (trendMs <= -200) {
      reason = '近 5 把比前 5 把快 ' + seconds(-trendMs) + '，保持这个节奏。';
    } else {
      reason = '近 ' + n + ' 把有 ' + target.metCount + ' 把达到 Sub-' + targetSec + '，试试连续达标。';
    }
    return { title: (daily.remaining ? '' : '下次练习 · ') + '完整复原 ' + amount + ' 把',
      reason, label: '去计时', action: { type: 'timer', subset: 'full' } };
  }

  // 抽测和处方共用目录、间隔与复习权重。每次只取同一系列的一个小题池，
  // 已到期优先于刚刚卡顿，主动标为练习中但尚未抽测的条目也有入口。
  function formulaPractice(study, stats, now, weakest) {
    const pools = new Map();
    let studyingZbll = false;
    for (const { series, id } of cases) {
      if (!pools.has(series)) pools.set(series, { series, mastered: 0, total: 0, due: [], weak: [], practicing: [] });
      const pool = pools.get(series);
      pool.total++;
      const status = study?.[id]?.status;
      if (status === 'mastered') pool.mastered++;
      const entry = stats?.[id];
      const last = entry?.recentAttempts?.at(-1);
      if (series === 'ZBLL' && (status === 'practicing' || status === 'mastered' || last?.at <= now)) studyingZbll = true;
      if (!last) {
        if (status === 'practicing') pool.practicing.push({ id, weight: 0 });
        continue;
      }
      if (last.at > now) continue;
      const due = Trainer.dueAt(entry) <= now;
      if (due || last.rating === 'hard' || last.rating === 'forgot') {
        pool[due ? 'due' : 'weak'].push({ id, weight: Trainer.summarize(entry, now).reviewWeight });
      }
    }
    for (const mode of ['due', 'weak', 'practicing']) {
      const priority = pool => pool[mode].length + (pool.series === weakest ? 3 : 0);
      const pool = [...pools.values()].filter(p => p[mode].length).sort((a, b) => priority(b) - priority(a))[0];
      if (!pool) continue;
      const { series, mastered, total } = pool;
      const eligible = pool[mode];
      const ids = eligible.sort((a, b) => b.weight - a.weight).slice(0, 5).map(item => item.id);
      const reason = mode === 'due' ? eligible.length + ' 条已到复习时间，先巩固容易忘的题。'
        : mode === 'weak' ? eligible.length + ' 条上次卡顿或遗忘，先练到看图就能出手。'
          : '已掌握 ' + mastered + '/' + total + ' 条，抽测标为练习中但还没测过的题。';
      const verb = mode === 'due' ? '复习' : mode === 'weak' ? '巩固' : '抽测';
      return { studyingZbll, card: { title: verb + ' ' + ids.length + ' 条 ' + series, reason, label: '去刷题',
        action: { type: 'formula', mode, filters: { series, ids } } } };
    }
    return { studyingZbll, card: null };
  }

  function phasePractice(phase, phases, count, studyingZbll, drills, crossCount) {
    const { key, avgMs, lossMs } = phase;
    const evidence = (count < 5 ? '仅 ' : '近 ') + count + ' 把，' + phase.label + ' 均时超基准 ' + seconds(lossMs) + '。';
    if (key === 'cross') {
      const left = 5 - (Number.isInteger(crossCount) && crossCount > 0 ? crossCount : 0);
      if (left <= 0) return null;
      const moves = avgMs > 4000 ? 3 : avgMs > 3000 ? 4 : avgMs > 2000 ? 5 : 6;
      return { title: 'Cross 盲拧 · ' + moves + ' 步 × ' + left + ' 题', reason: evidence + '先想再拧。',
        label: '练盲拧', action: { type: 'cross', moves } };
    }
    let subset = key === 'oll' ? 'll' : key;
    // 两段同时超出基准时，缩小到衔接处。只给已经在学 ZBLL 的人安排定向打乱。
    if (key === 'f2l' && phases.some(p => p.key === 'oll' && p.share >= p.baseline + 0.02)) subset = 'lsll';
    if (key !== 'f2l' && studyingZbll && phases.filter(p => p.key === 'oll' || p.key === 'pll').every(p => p.delta > 0)) {
      subset = 'zbll';
    }
    const remaining = 5 - (drills[subset] || 0);
    if (remaining <= 0) return null;
    const [name, cue] = {
      f2l: ['F2L', '预判下一对。'], lsll: ['末槽接顶层', '练末槽到顶层的衔接。'],
      ll: ['顶层 LL', '练 OLL 识别。'], pll: ['纯 PLL', '练排列识别和收尾。'],
      zbll: ['ZBLL', '练顶层一步还原。']
    }[subset];
    return { title: name + ' 专项 · ' + remaining + ' 把', reason: evidence + cue,
      label: '练专项', action: { type: 'timer', subset } };
  }

  function build(records = [], options = {}) {
    const { puzzle = '333', now, dailyGoal, targetSec, study = {}, stats = {} } = options;
    const range = Review.dateRange('today', now);
    const { recent, daily, drills } = collect(Array.isArray(records) ? records : [], range, dailyGoal);
    const result = summarizeTimes(recent, targetSec);
    const prescriptions = [];
    const three = puzzle === '333' || puzzle === '333oh';
    const cfop = Review.cfopPhases(three ? recent : [], 'all');
    const phases = cfop.phases.map(phase => ({ ...phase,
      lossMs: Math.max(0, Math.round(phase.avgMs - phase.baseline * cfop.avgTotalMs)) }));
    if (three) {
      // 不把微小偏差当成瓶颈。按超出基准的秒数排序，至多一个专项和一项盲拧。
      const losses = phases.filter(p => p.lossMs >= 100 && p.share >= p.baseline + 0.01).sort((a, b) => b.lossMs - a.lossMs);
      const main = losses.find(p => p.key !== 'cross');
      const { card, studyingZbll } = formulaPractice(study, stats, range.periodEnd, main?.label);
      for (const phase of losses) {
        if (phase.key !== 'cross' && phase !== main) continue;
        const drill = phasePractice(phase, phases, cfop.count, studyingZbll, drills, options.crossCount);
        if (drill) prescriptions.push(drill);
      }
      if (card) {
        if (cfop.smallSample || card.action.mode === 'due') prescriptions.unshift(card);
        else prescriptions.push(card);
      }
    }
    if (prescriptions.length < 3 && (!prescriptions.length || daily.remaining)) {
      const full = fullPractice(result, daily);
      if (three && !cfop.count && !options.cfopSplits && !prescriptions.length) {
        full.reason += '想看哪一段还有提升空间，可在设置里开启 CFOP 分段计时。';
      }
      prescriptions.push(full);
    }
    return { ...result, daily, phases, splitCount: cfop.count, prescriptions };
  }

  root.StarCubeCoach = { build };
  if (commonJS) module.exports = root.StarCubeCoach;
})(typeof window !== 'undefined' ? window : globalThis);
