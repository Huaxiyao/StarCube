(function (root) {
  'use strict';

  const commonJS = typeof module !== 'undefined' && module.exports;
  const catalog = commonJS ? require('./formula-catalog.js') : root.StarCubeFormulaCatalog;
  const { parseAlgorithm, inverse } = commonJS ? require('./formula-moves.js') : root.StarCubeFormulaMoves;
  const recentLimit = 5;
  const dayMs = 86400000;
  const aufMoves = ['U', "U'", 'U2'];
  const ratingPenalty = { good: 0, hard: 2, forgot: 4 };
  const cases = Object.entries(catalog).flatMap(([series, entries]) => entries.map(([name, subset, algorithm]) =>
    Object.freeze({ id: series + ':' + name, series, name, subset, algorithm,
      subgroup: series === 'ZBLL' ? subset.replace(/\d+$/, '') : subset })));
  const caseIds = new Set(cases.map(item => item.id));
  const emptyStats = Object.freeze(Object.create(null));

  function matches(filter, value, alternate = value) {
    if (filter === undefined) return true;
    if (Array.isArray(filter)) return filter.includes(value) || filter.includes(alternate);
    return filter === value || filter === alternate;
  }

  function filterPool(filters = {}, study = {}) {
    return cases.filter(item => {
      const entry = Object.hasOwn(study, item.id) ? study[item.id] : undefined;
      return matches(filters.ids, item.id) && matches(filters.series, item.series) && matches(filters.subgroup, item.subgroup, item.subset) &&
        (!filters.favoritesOnly || entry?.favorite === true) && matches(filters.status, entry?.status ?? 'unlearned');
    });
  }

  function invalid(message) {
    const error = new Error(message);
    error.code = 'INVALID_FORMULA_TRAINER';
    return error;
  }

  function isDataProperty(descriptor) {
    return descriptor?.enumerable && Object.hasOwn(descriptor, 'value');
  }

  function checkedKeys(value, fields) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid('公式抽测数据必须是对象');
    const prototype = Object.getPrototypeOf(value);
    if (prototype !== null && prototype !== Object.prototype) throw invalid('公式抽测数据的原型无效');
    const keys = Reflect.ownKeys(value);
    if (keys.some(key => typeof key !== 'string' || !isDataProperty(Object.getOwnPropertyDescriptor(value, key))) ||
        (fields && (keys.length !== fields.length || keys.some(key => !fields.includes(key))))) {
      throw invalid('公式抽测数据包含非法字段');
    }
    return keys;
  }

  function validInteger(value, min = 0, max = Number.MAX_SAFE_INTEGER) {
    return Number.isSafeInteger(value) && value >= min && value <= max;
  }

  function validateAttempt(attempt) {
    checkedKeys(attempt, ['ms', 'rating', 'at']);
    const { ms, rating, at } = attempt;
    if (!validInteger(ms) || !validInteger(at, 0, 8640000000000000) ||
        typeof rating !== 'string' || !Object.hasOwn(ratingPenalty, rating)) {
      throw invalid('公式抽测用时、自评或时间戳无效');
    }
    return Object.freeze({ ms, rating, at });
  }

  function validateEntry(entry) {
    checkedKeys(entry, ['count', 'bestMs', 'consecutiveGood', 'recentAttempts']);
    const { count, bestMs, consecutiveGood, recentAttempts } = entry;
    if (!validInteger(count, 1) || !validInteger(bestMs) || !validInteger(consecutiveGood, 0, count) ||
        !Array.isArray(recentAttempts) || Object.getPrototypeOf(recentAttempts) !== Array.prototype ||
        recentAttempts.length !== Math.min(recentLimit, count) || Reflect.ownKeys(recentAttempts).length !== recentAttempts.length + 1) {
      throw invalid('公式抽测统计格式无效');
    }
    const recent = [];
    for (let index = 0; index < recentAttempts.length; index++) {
      const descriptor = Object.getOwnPropertyDescriptor(recentAttempts, index);
      if (!isDataProperty(descriptor)) throw invalid('公式抽测缺少最近作答');
      recent.push(validateAttempt(descriptor.value));
    }
    const recentBest = Math.min(...recent.map(attempt => attempt.ms));
    let recentStreak = 0;
    while (recent[recent.length - 1 - recentStreak]?.rating === 'good') recentStreak++;
    const fullHistory = count === recent.length;
    if (bestMs > recentBest || (fullHistory && bestMs !== recentBest) ||
        (recentStreak === recent.length && !fullHistory ? consecutiveGood < recentStreak : consecutiveGood !== recentStreak)) {
      throw invalid('公式抽测统计和最近作答不一致');
    }
    return Object.freeze({ count, bestMs, consecutiveGood, recentAttempts: Object.freeze(recent) });
  }

  function validateStats(value) {
    const clean = Object.create(null);
    for (const id of checkedKeys(value)) {
      if (!caseIds.has(id)) throw invalid('公式抽测的 Case 编号无效');
      clean[id] = validateEntry(value[id]);
    }
    return Object.freeze(clean);
  }

  // Timestamps use Unix milliseconds. Recent attempts follow submission order, even after a clock change.
  function recordAttempt(id, previous, attempt) {
    if (!caseIds.has(id)) throw invalid('公式抽测的 Case 编号无效');
    const clean = validateAttempt(attempt);
    const count = (previous?.count ?? 0) + 1;
    if (!Number.isSafeInteger(count)) throw invalid('公式抽测次数超出范围');
    const recentAttempts = [...(previous?.recentAttempts ?? []), clean].slice(-recentLimit);
    return Object.freeze({ count, bestMs: Math.min(previous?.bestMs ?? clean.ms, clean.ms),
      consecutiveGood: clean.rating === 'good' ? (previous?.consecutiveGood ?? 0) + 1 : 0,
      recentAttempts: Object.freeze(recentAttempts) });
  }

  function reviewInterval(entry) {
    const last = entry.recentAttempts.at(-1);
    // A forgotten case is due in six hours. A good streak lengthens the interval up to 30 days.
    const days = last.rating === 'forgot' ? 0.25 : last.rating === 'hard' ? 1 : Math.min(30, 2 ** entry.consecutiveGood);
    return dayMs * days;
  }

  function dueAt(entry) {
    return entry ? entry.recentAttempts.at(-1).at + reviewInterval(entry) : null;
  }

  function summarize(entry, now = Date.now()) {
    if (!entry) return { count: 0, recentAverageMs: null, bestMs: null, consecutiveGood: 0, reviewWeight: 5 };
    const { count, bestMs, consecutiveGood, recentAttempts } = entry;
    const length = recentAttempts.length;
    const recentAverageMs = recentAttempts.reduce((sum, attempt) => sum + attempt.ms, 0) / length;
    const ratingWeight = recentAttempts.reduce((sum, attempt, index) => sum + ratingPenalty[attempt.rating] * (index + 1), 0) /
      (length * (length + 1) / 2);
    const last = recentAttempts[length - 1];
    const overdue = Math.min(10, Math.max(0, now - last.at) / reviewInterval(entry));
    const reviewWeight = 1 + 4 / (1 + Math.sqrt(count)) + Math.min(3, recentAverageMs / 10000) + ratingWeight + overdue;
    return { count, recentAverageMs, bestMs, consecutiveGood, reviewWeight };
  }

  function createSession({ random = Math.random, now = Date.now } = {}) {
    let previous;

    function effectiveAlgorithm(item, study) {
      const custom = Object.hasOwn(study, item.id) ? study[item.id]?.custom : undefined;
      return custom?.active === true ? custom.algorithm : item.algorithm;
    }

    function draw({ filters, study = {}, stats = emptyStats, randomAuf = false } = {}) {
      const pool = filterPool(filters, study);
      if (!pool.length) return null;
      const otherCases = pool.length > 1 ? pool.filter(item => item.id !== previous?.id) : pool;
      // Separate catalog cases can share an algorithm, and therefore the same scramble.
      const otherAlgorithms = previous ? otherCases.filter(item => effectiveAlgorithm(item, study) !== previous.algorithm) : otherCases;
      const eligible = otherAlgorithms.length ? otherAlgorithms : otherCases;
      const timestamp = now();
      let totalWeight = 0;
      const cumulative = eligible.map(item => totalWeight += summarize(stats[item.id], timestamp).reviewWeight);
      const threshold = random() * totalWeight;
      const item = eligible[cumulative.findIndex(weight => weight > threshold)];
      const solutionMoves = parseAlgorithm(effectiveAlgorithm(item, study));
      const algorithm = solutionMoves.join(' ');
      const setupMoves = solutionMoves.slice().reverse().map(inverse);
      let auf = null;
      if (randomAuf) {
        const available = (item.id === previous?.id || algorithm === previous?.algorithm) ?
          aufMoves.filter(move => move !== previous.auf) : aufMoves;
        auf = available[Math.floor(random() * available.length)];
        // Apply AUF to the displayed case. Undo it before applying the effective formula.
        setupMoves.push(auf);
      }
      previous = { id: item.id, algorithm, auf };
      return { ...item, algorithm, setupMoves, auf };
    }

    return { draw };
  }

  const api = { filterPool, createSession, recordAttempt, summarize, dueAt, validateStats, emptyStats, recentLimit };
  root.StarCubeFormulaTrainer = api;
  if (commonJS) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
