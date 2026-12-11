'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const CrossSolver = require('../src/cross-solver.js');
const Cube = require('./fixtures/reference-cube.cjs');

const WCA_FACE_MAP = { U: 'W', R: 'R', F: 'G', D: 'Y', L: 'O', B: 'B' };
function cubejsWcaColors(cube) {
  return cube.asString().split('').map(ch => WCA_FACE_MAP[ch]).join('');
}
function cubeAfter(...algorithms) {
  const cube = new Cube();
  algorithms.forEach(algorithm => cube.move(algorithm));
  return cube;
}
const inverseTokens = tokens => tokens.slice().reverse().map(token =>
  token.endsWith('2') ? token : token.endsWith("'") ? token.slice(0, -1) : token + "'");

// 独立 Cross 最优性判定：只用参考魔方（3D 贴纸模型）推导「4 条底棱的 D 面贴纸落在 24 个棱贴纸位置的哪一格」
// 这一状态的转移，再自行 BFS 得到距离表。它不读取被测模块的距离表，用来独立证明「不存在比 N 步更短的解」。
let independentOracleCache = null;
function independentCrossOracle() {
  if (independentOracleCache) return independentOracleCache;
  const FACES = 'URFDLB';
  const BASE = 0x4000;
  const faceCenter = index => index - (index % 9) + 4;
  const edgePairs = new Map();
  // 参考模型中贴纸位置向量就是其所在棱块的位置，|x|+|y|+|z| = 2 的即棱块
  new Cube().stickers.forEach((sticker, index) => {
    const [x, y, z] = sticker.p;
    if (Math.abs(x) + Math.abs(y) + Math.abs(z) !== 2) return;
    const cubie = sticker.p.join(',');
    if (!edgePairs.has(cubie)) edgePairs.set(cubie, []);
    edgePairs.get(cubie).push(index);
  });
  assert.equal(edgePairs.size, 12);
  assert.ok([...edgePairs.values()].every(pair => pair.length === 2));
  const edgeIndexes = [...edgePairs.values()].flat().sort((a, b) => a - b);
  const edgeSlot = new Int8Array(54).fill(-1);
  edgeIndexes.forEach((index, slot) => { edgeSlot[index] = slot; });
  const crossEdges = [...edgePairs.values()]
    .map(pair => ({ home: pair.find(i => i >= 27 && i < 36), side: pair.find(i => i < 27 || i >= 36) }))
    .filter(edge => edge.home !== undefined)
    .sort((a, b) => a.home - b.home);
  assert.equal(edgeIndexes.length, 24);
  assert.equal(crossEdges.length, 4);
  const bySideColor = new Map(crossEdges.map((edge, i) => [FACES[(edge.side / 9) | 0], i]));
  const moves = [];
  for (const face of FACES) {
    for (const suffix of ['', "'", '2']) {
      const cube = new Cube();
      cube.stickers.forEach((sticker, index) => { sticker.color = String.fromCharCode(BASE + index); });
      cube.move(face + suffix);
      const after = cube.asString();
      // owner[位置] = 该位置上贴纸的原始下标
      const owner = Array.from({ length: 54 }, (_, pos) => after.charCodeAt(pos) - BASE);
      const map = new Int8Array(24);
      edgeIndexes.forEach(index => { map[edgeSlot[index]] = edgeSlot[owner.indexOf(index)]; });
      moves.push(map);
    }
  }
  const keyOf = slots => ((slots[0] * 24 + slots[1]) * 24 + slots[2]) * 24 + slots[3];
  const readCross = colors => {
    // 按各面中心把颜色重命名为所在槽位的面名：翻面后侧面中心同样换位，重命名后「已复原十字」才与标准朝向一致
    const rename = new Map(FACES.split('').map((face, i) => [colors.charAt(faceCenter(i * 9)), face]));
    const down = rename.get(colors.charAt(31));
    const slots = [-1, -1, -1, -1];
    for (const [i, j] of edgePairs.values()) {
      const first = rename.get(colors.charAt(i));
      const second = rename.get(colors.charAt(j));
      if (first === down) slots[bySideColor.get(second)] = edgeSlot[i];
      else if (second === down) slots[bySideColor.get(first)] = edgeSlot[j];
    }
    assert.ok(slots.every(slot => slot >= 0), '参考模型未能定位 4 条底棱：' + colors);
    return slots;
  };
  const distances = new Uint8Array(24 * 24 * 24 * 24).fill(255);
  const queue = new Int32Array(24 * 24 * 24 * 24);
  const solvedKey = keyOf(crossEdges.map(edge => edgeSlot[edge.home]));
  distances[solvedKey] = 0;
  queue[0] = solvedKey;
  let reachable = 1;
  for (let head = 0, tail = 1; head < tail; head++) {
    const current = queue[head];
    const depth = distances[current];
    const d = current % 24;
    const c = ((current - d) / 24) % 24;
    const b = ((current - d - c * 24) / 576) % 24;
    const a = (current - d - c * 24 - b * 576) / 13824;
    for (const map of moves) {
      const next = keyOf([map[a], map[b], map[c], map[d]]);
      if (distances[next] !== 255) continue;
      distances[next] = depth + 1;
      queue[tail++] = next;
      reachable++;
    }
  }
  // 12*11*10*9 * 2^4：四条底棱的全部合法状态数
  assert.equal(reachable, 11880 * 16);
  independentOracleCache = {
    distance: cube => distances[keyOf(readCross(cube.asString()))],
    isCrossSolved: cube => {
      const colors = cube.asString();
      return crossEdges.every(edge => colors.charAt(edge.home) === colors.charAt(31) &&
        colors.charAt(edge.side) === colors.charAt(faceCenter(edge.side)));
    }
  };
  return independentOracleCache;
}

const SCRAMBLE_FACE_OPPOSITE = { U: 'D', D: 'U', R: 'L', L: 'R', F: 'B', B: 'F' };
function assertNormalizedScramble(tokens) {
  const faceOrder = 'URFDLB';
  assert.ok(tokens.length >= 10 && tokens.length <= 18, '打乱长度应在 10~18：' + tokens.length);
  tokens.forEach((token, i) => {
    assert.match(token, /^[URFDLB][2']?$/);
    if (i === 0) return;
    const face = token.charAt(0);
    const prev = tokens[i - 1].charAt(0);
    assert.notEqual(face, prev, '相邻同面未合并：' + tokens.slice(i - 1, i + 1).join(' '));
    if (SCRAMBLE_FACE_OPPOSITE[prev] === face) {
      assert.ok(faceOrder.indexOf(face) > faceOrder.indexOf(prev), '相邻对面顺序未规范化：' + tokens.slice(i - 1, i + 1).join(' '));
    }
    if (i > 1) {
      assert.ok(!(SCRAMBLE_FACE_OPPOSITE[prev] === face && face === tokens[i - 2].charAt(0)),
        'X 对面 X 可合并冗余：' + tokens.slice(i - 2, i + 1).join(' '));
    }
  });
}

function test(name, fn) {
  fn();
  console.log('PASS ' + name);
}

test('模块加载不抢占耗时，首次求解在 250ms 内完成表初始化', () => {
  const t0 = Date.now();
  const res = CrossSolver.solveAll("R U R' U'");
  const elapsed = Date.now() - t0;
  assert.equal(res.ok, true);
  assert.ok(elapsed < 250, '首次初始化与六色求解耗时过长：' + elapsed + 'ms');
});

test('已复原与一步/两步逆打乱返回精准 0/1/2 步解法', () => {
  // 对黄底做 U2 R2 F2 L2 B2 D2 等价动作前，测试简单逆序
  const oneMoveY = CrossSolver.solveColor('D', 'Y');
  assert.equal(oneMoveY.ok, true);
  assert.equal(oneMoveY.optimalMoves, 1);
  assert.equal(oneMoveY.solutions[0].text, "D'");

  const twoMoveW = CrossSolver.solveColor("R F", 'W');
  assert.equal(twoMoveW.ok, true);
  assert.equal(twoMoveW.optimalMoves, 2);
  assert.ok(twoMoveW.solutions.length >= 1);

  const solvedY = CrossSolver.solveColor("U R U' R'", 'Y');
  assert.equal(solvedY.ok, true);
  // U R U' R' 会破坏 DR 棱，至少 1 步（实际上 R U R' 只需 R/R' 一部分？其实 U R U' R' 后 DR 在 UR/FR 某处，验证可解）
  assert.ok(solvedY.optimalMoves <= 4);

  const trivialY = CrossSolver.solveColor("U", 'Y');
  assert.equal(trivialY.optimalMoves, 0);
  assert.deepEqual(trivialY.solutions[0].moves, []);
});

test('30 组随机 20 步三阶打乱在全部 6 种底色下均产出 <= 8 步最优解且与 cubejs 逐步一致', () => {
  const expectedDownColor = { W: 'W', Y: 'Y', G: 'G', B: 'B', R: 'R', O: 'O' };
  const t0 = Date.now();
  for (let i = 0; i < 30; i++) {
    const scramble = CrossSolver.randomScramble(20);
    const all = CrossSolver.solveAll(scramble, { maxSolutions: 4 });
    assert.equal(all.ok, true);
    assert.equal(all.ranked.length, 6);
    assert.ok(CrossSolver.COLOR_ORDER.includes(all.bestColor));

    for (const color of CrossSolver.COLOR_ORDER) {
      const res = all.resultsByColor[color];
      assert.ok(res.optimalMoves >= 0 && res.optimalMoves <= 8, color + ' optimalMoves=' + res.optimalMoves);
      assert.ok(res.solutions.length >= 1);
      for (const sol of res.solutions) {
        assert.equal(sol.length, res.optimalMoves);
        // 用独立的 cubejs 逐步比对
        const cube = new Cube();
        cube.move(scramble);
        if (res.setup) cube.move(res.setup);
        assert.equal(cubejsWcaColors(cube), res.orientedColors, 'setup 状态与 cubejs 不一致：' + color);
        if (sol.text) cube.move(sol.text);
        const finalWca = cubejsWcaColors(cube);
        // 检查 D 中心块是否为目标底色，且 4 条底棱归位并与侧面中心同色
        const dCenter = finalWca[31];
        assert.equal(dCenter, expectedDownColor[color]);
        for (const [dIdx, sideIdx, centerIdx] of [[28, 25, 22], [32, 16, 13], [34, 52, 49], [30, 43, 40]]) {
          assert.equal(finalWca[dIdx], dCenter, 'D sticker mismatch on ' + color);
          assert.equal(finalWca[sideIdx], finalWca[centerIdx], 'Side sticker mismatch on ' + color);
        }
      }
    }
  }
  const elapsed = Date.now() - t0;
  assert.ok(elapsed < 1000, '180 次求解总耗时偏高：' + elapsed + 'ms');
});

test('打乱解析兼容全角引号与多余空白，并拦截非法输入', () => {
  const messy = CrossSolver.solveAll("  R\nU’   F2  \t L‘ ");
  assert.equal(messy.ok, true);
  assert.equal(messy.scramble, "R U' F2 L'");

  assert.equal(CrossSolver.solveAll('').ok, false);
  assert.equal(CrossSolver.solveAll('—').ok, false);
  const bad = CrossSolver.solveAll('R U Q2');
  assert.equal(bad.ok, false);
  assert.match(bad.error, /无法识别/);
});

// ===== generateCrossTrainingScramble：定步数 Cross 训练打乱 =====

const TRAINING_MOVES = [1, 2, 3, 4, 5, 6, 7, 8];
// 重点覆盖 3 / 4 / 5 / 6 步
const TRAINING_SAMPLES_PER_COLOR = { 1: 4, 2: 4, 3: 10, 4: 10, 5: 10, 6: 10, 7: 4, 8: 4 };
function eachTrainingCase(callback) {
  let count = 0;
  for (const moves of TRAINING_MOVES) {
    CrossSolver.COLOR_ORDER.forEach((color, colorIndex) => {
      for (let i = 0; i < TRAINING_SAMPLES_PER_COLOR[moves]; i++) {
        callback(moves, color, moves * 100003 + colorIndex * 1009 + i);
        count++;
      }
    });
  }
  return count;
}

test('generateCrossTrainingScramble 默认 4 步白底，返回字段与 solveColor 同格式', () => {
  assert.equal(typeof CrossSolver.generateCrossTrainingScramble, 'function');
  const res = CrossSolver.generateCrossTrainingScramble({ seed: 20261211 });
  assert.equal(res.ok, true);
  assert.equal(res.color, 'W');
  assert.equal(res.targetMoves, 4);
  assert.equal(res.optimalMoves, 4);
  assert.equal(res.scramble, res.scrambleMoves.join(' '));
  assert.equal(res.setup, 'z2');
  assert.equal(res.orientation, '黄顶 / 绿前');
  assertNormalizedScramble(res.scrambleMoves);
  assert.ok(Array.isArray(res.solutions) && res.solutions.length >= 1 && res.solutions.length <= 3);
  for (const sol of res.solutions) {
    assert.equal(sol.length, 4);
    assert.equal(sol.text, sol.moves.join(' '));
  }
  const again = CrossSolver.solveColor(res.scramble, 'W', { maxSolutions: 3 });
  for (const key of ['ok', 'scramble', 'scrambleMoves', 'color', 'label', 'shortLabel', 'hex', 'setup', 'setupMoves',
    'orientation', 'optimalMoves', 'solutions', 'scrambledColors', 'orientedColors']) {
    assert.deepStrictEqual(res[key], again[key], key);
  }
  console.log('   示例：' + res.scramble + '  →  ' + res.solutions[0].text);
});

test('moves = 1~8 × 6 种底色：solveColor 反向校验 optimalMoves 严格等于目标步数，独立参考模型证明不存在更短解', () => {
  const oracle = independentCrossOracle();
  const maxSolutionCounts = {};
  const checked = eachTrainingCase((moves, color, seed) => {
    const label = `moves=${moves} color=${color}`;
    const res = CrossSolver.generateCrossTrainingScramble({ moves, color, seed });
    assert.equal(res.ok, true, label);
    assert.equal(res.color, color, label);
    assert.equal(res.targetMoves, moves, label);
    assert.equal(res.optimalMoves, moves, label);
    assert.equal(res.setup, CrossSolver.CROSS_COLORS[color].setup, label);
    assert.equal(res.orientation, CrossSolver.CROSS_COLORS[color].orientation, label);
    assertNormalizedScramble(res.scrambleMoves);

    // 走公开入口重新求解：目标底色最优步数必须严格等于 N
    const solved = CrossSolver.solveColor(res.scramble, color, { maxSolutions: 8 });
    assert.equal(solved.optimalMoves, moves, label + ' ' + res.scramble);
    assert.deepStrictEqual(res.solutions, solved.solutions.slice(0, res.solutions.length), label);
    maxSolutionCounts[moves] = Math.max(maxSolutionCounts[moves] || 0, solved.solutions.length);
    for (const sol of solved.solutions) assert.equal(sol.length, moves, label);

    // 独立模型给出的真实最短步数也必须恰好是 N：既不会更短，也不会更长
    const scrambled = cubeAfter(res.scramble, res.setup);
    assert.equal(oracle.distance(scrambled), moves, label + ' ' + res.scramble);
    assert.equal(oracle.isCrossSolved(scrambled), false, label);
  });
  console.log('   已校验 ' + checked + ' 组；各步数的最多最优解条数 ' + JSON.stringify(maxSolutionCounts));
});

test('参考魔方验证 scramble + setup + 每条 solution 后目标底色十字完整归位', () => {
  const expectedDownColor = { W: 'W', Y: 'Y', G: 'G', B: 'B', R: 'R', O: 'O' };
  let checked = 0, solutionsChecked = 0;
  eachTrainingCase((moves, color, seed) => {
    const label = `moves=${moves} color=${color}`;
    const res = CrossSolver.generateCrossTrainingScramble({ moves, color, maxSolutions: 8, seed: seed + 7 });
    assert.equal(res.ok, true, label);
    const scrambled = cubeAfter(res.scramble, res.setup);
    const scrambledWca = cubejsWcaColors(scrambled);
    assert.equal(scrambledWca[31], expectedDownColor[color], label + ' 翻面后底面中心应为目标底色');
    assert.equal(scrambledWca, res.orientedColors, label + ' 翻面状态应与 solveColor 一致');
    assert.ok(res.solutions.length >= 1, label);
    for (const sol of res.solutions) {
      assert.equal(sol.length, moves, label);
      const finalWca = cubejsWcaColors(cubeAfter(res.scramble, res.setup, sol.text));
      const dCenter = finalWca[31];
      assert.equal(dCenter, expectedDownColor[color], label);
      for (const [dIdx, sideIdx, centerIdx] of [[28, 25, 22], [32, 16, 13], [34, 52, 49], [30, 43, 40]]) {
        assert.equal(finalWca[dIdx], dCenter, 'D sticker mismatch on ' + label);
        assert.equal(finalWca[sideIdx], finalWca[centerIdx], 'Side sticker mismatch on ' + label);
      }
      solutionsChecked++;
    }
    checked++;
  });
  console.log('   已验证 ' + checked + ' 组打乱、' + solutionsChecked + ' 条最优解');
});

test('打乱格式规范：10~18 步自然长度、无相邻同面与对面冗余、倒背首尾 N 步不能直接还原、多组不重复', () => {
  const oracle = independentCrossOracle();
  const seen = new Set();
  const lengths = new Set();
  const faces = new Set();
  const powers = new Set();
  for (let i = 0; i < 60; i++) {
    const moves = [3, 4, 5, 6][i % 4];
    const color = CrossSolver.COLOR_ORDER[i % 6];
    // 一半用固定 seed 保证可复现，一半走默认加密随机源
    const res = CrossSolver.generateCrossTrainingScramble(i % 2 ? { moves, color } : { moves, color, seed: 900000 + i });
    assert.equal(res.ok, true);
    assertNormalizedScramble(res.scrambleMoves);
    assert.equal(res.scramble, res.scrambleMoves.join(' '));
    assert.ok(res.scrambleMoves.length > moves, '打乱不应退化为目标步数本身');
    seen.add(res.scramble);
    lengths.add(res.scrambleMoves.length);
    res.scrambleMoves.forEach(token => { faces.add(token.charAt(0)); powers.add(token.slice(1)); });

    // 非「一眼看穿」：打乱做完后紧接着倒背首 N 步或尾 N 步（仍在 WCA 朝向，先于翻面），都不能直接还原目标底色十字
    const head = inverseTokens(res.scrambleMoves.slice(0, moves)).join(' ');
    const tail = inverseTokens(res.scrambleMoves.slice(-moves)).join(' ');
    assert.equal(oracle.isCrossSolved(cubeAfter(res.scramble, head, res.setup)), false, '倒背首 ' + moves + ' 步即可还原：' + res.scramble);
    assert.equal(oracle.isCrossSolved(cubeAfter(res.scramble, tail, res.setup)), false, '倒背尾 ' + moves + ' 步即可还原：' + res.scramble);
    // 等价说法：去掉首 N 步 / 尾 N 步后剩下的打乱，其目标底色十字仍未复原
    assert.notEqual(CrossSolver.solveColor(res.scrambleMoves.slice(moves).join(' '), color).optimalMoves, 0);
    assert.notEqual(CrossSolver.solveColor(res.scrambleMoves.slice(0, -moves).join(' '), color).optimalMoves, 0);
    // 完整打乱的逆序当然能还原，作为该项检查自身的对照
    assert.equal(oracle.isCrossSolved(cubeAfter(res.scramble, inverseTokens(res.scrambleMoves).join(' '), res.setup)), true);
    assert.equal(oracle.distance(cubeAfter(res.scramble, res.setup)), moves);
  }
  assert.equal(seen.size, 60, '同参数批次内出现重复打乱');
  assert.ok(lengths.size >= 6, '打乱长度缺少多样性：' + [...lengths].join(','));
  assert.equal(faces.size, 6, '六个面都应出现');
  assert.equal(powers.size, 3, '三种转角都应出现');
  console.log('   60 组长度分布 ' + [...lengths].sort((a, b) => a - b).join('/') + '，去重后 ' + seen.size + ' 组');
});

test('seed 可复现：同 seed 结果一致，不同 seed 结果不同', () => {
  const options = { moves: 5, color: 'R', maxSolutions: 2, seed: 424242 };
  const first = CrossSolver.generateCrossTrainingScramble(options);
  const second = CrossSolver.generateCrossTrainingScramble(options);
  assert.equal(first.ok, true);
  assert.deepStrictEqual(first, second);
  // 数值型字符串 seed 等价于数值 seed
  assert.deepStrictEqual(CrossSolver.generateCrossTrainingScramble({ ...options, seed: '424242' }), first);
  // 入参对象不被改写
  assert.deepStrictEqual(Object.keys(options).sort(), ['color', 'maxSolutions', 'moves', 'seed']);

  const scrambles = new Set();
  for (let seed = 1; seed <= 40; seed++) {
    const res = CrossSolver.generateCrossTrainingScramble({ moves: 4, seed });
    assert.equal(res.ok, true);
    assert.equal(res.optimalMoves, 4);
    scrambles.add(res.scramble);
  }
  assert.equal(scrambles.size, 40, '不同 seed 的打乱出现重复');
});

test('moves 支持数组与 { min, max } 范围，maxSolutions 控制返回的最优解条数', () => {
  const fromPool = (pool, count, extra) => {
    const targets = new Set();
    for (let seed = 1; seed <= count; seed++) {
      const res = CrossSolver.generateCrossTrainingScramble({ moves: pool, seed, ...extra });
      assert.equal(res.ok, true);
      assert.equal(res.optimalMoves, res.targetMoves);
      assertNormalizedScramble(res.scrambleMoves);
      targets.add(res.targetMoves);
    }
    return [...targets].sort();
  };
  // 数组内随机选定；范围对象缺省的一端补到完整区间
  assert.deepStrictEqual(fromPool([3, 4], 60), [3, 4]);
  assert.deepStrictEqual(fromPool({ min: 3, max: 5 }, 90), [3, 4, 5]);
  assert.deepStrictEqual(fromPool({ min: 6 }, 90), [6, 7, 8]);
  assert.deepStrictEqual(fromPool({ max: 2 }, 90), [1, 2]);
  assert.deepStrictEqual(fromPool([4, 4, 4], 12), [4]);
  assert.deepStrictEqual(fromPool('6', 5), [6]);

  for (const moves of [3, 5, 7]) {
    const baseline = CrossSolver.solveColor(
      CrossSolver.generateCrossTrainingScramble({ moves, seed: 99 }).scramble, 'W', { maxSolutions: 8 });
    for (const maxSolutions of [1, 2, 3, 8, 20]) {
      const res = CrossSolver.generateCrossTrainingScramble({ moves, color: 'W', seed: 99, maxSolutions });
      assert.deepStrictEqual(res.solutions, baseline.solutions.slice(0, Math.min(8, maxSolutions)), 'moves=' + moves + ' maxSolutions=' + maxSolutions);
    }
    // 未传 maxSolutions 时默认 3 条
    assert.deepStrictEqual(
      CrossSolver.generateCrossTrainingScramble({ moves, color: 'W', seed: 99 }).solutions,
      baseline.solutions.slice(0, 3));
  }
});

test('非法参数返回 { ok: false, error } 且不抛未捕获异常', () => {
  const generateQuietly = options => {
    let res;
    assert.doesNotThrow(() => { res = CrossSolver.generateCrossTrainingScramble(options); }, JSON.stringify(options));
    return res;
  };
  const invalidMoves = [0, 9, -1, 2.5, NaN, Infinity, 'abc', '', '0', '9', true, false, [], [0], [3, 9], ['x'],
    {}, { min: 5, max: 3 }, { min: 0, max: 3 }, { min: 3, max: 9 }, { min: 2.5 }, new Date(0), () => 4, Symbol('x')];
  for (const moves of invalidMoves) {
    const res = generateQuietly({ moves });
    assert.equal(res.ok, false, 'moves=' + String(moves));
    assert.equal(typeof res.error, 'string');
    assert.ok(res.error.length > 0);
    assert.equal(res.scramble, undefined);
  }
  const invalidColors = ['X', '白', 'white', '', 5, true, {}, [], Symbol('c')];
  for (const color of invalidColors) {
    const res = generateQuietly({ color });
    assert.equal(res.ok, false, 'color=' + String(color));
    assert.match(res.error, /未知 Cross 底色/);
  }
  for (const extra of [{ maxSolutions: Symbol('m') }, { seed: Symbol('s') }]) {
    assert.equal(generateQuietly({ moves: 3, ...extra }).ok, false);
  }
  // 合法边界、大小写与首尾空白
  for (const moves of [1, 8]) {
    assert.equal(generateQuietly({ moves, seed: 1 }).optimalMoves, moves);
  }
  assert.equal(generateQuietly({ color: 'y', seed: 1 }).color, 'Y');
  assert.equal(generateQuietly({ color: ' o ', seed: 1 }).color, 'O');
  assert.equal(generateQuietly({ moves: null, color: null }).targetMoves, 4);
  assert.equal(generateQuietly().targetMoves, 4);
});

test('浏览器全局 StarCubeCrossSolver 挂载 generateCrossTrainingScramble，且与 CommonJS 导出结果一致', () => {
  const sandbox = { window: {} };
  vm.createContext(sandbox);
  for (const name of ['formula-moves.js', 'cross-solver.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', name), 'utf8'), sandbox, { filename: name });
  }
  const BrowserSolver = sandbox.window.StarCubeCrossSolver;
  assert.equal(typeof BrowserSolver.generateCrossTrainingScramble, 'function');
  const plain = value => JSON.parse(JSON.stringify(value));
  const options = { moves: 5, color: 'G', seed: 42 };
  assert.deepStrictEqual(plain(BrowserSolver.generateCrossTrainingScramble(options)), plain(CrossSolver.generateCrossTrainingScramble(options)));
  // 无 crypto 的环境回落到 Math.random，仍能正常生成
  const random = BrowserSolver.generateCrossTrainingScramble({ moves: [6, 7], color: 'O' });
  assert.equal(random.ok, true);
  assert.equal(random.optimalMoves, random.targetMoves);
  assertNormalizedScramble(random.scrambleMoves);
});

test('独立参考模型交叉验证 solveColor：随机打乱在 6 种底色下的 optimalMoves 均为真实最短步数', () => {
  const oracle = independentCrossOracle();
  let checked = 0;
  for (let i = 0; i < 40; i++) {
    const scramble = CrossSolver.randomScramble(20);
    for (const color of CrossSolver.COLOR_ORDER) {
      const res = CrossSolver.solveColor(scramble, color, { maxSolutions: 4 });
      assert.equal(res.optimalMoves, oracle.distance(cubeAfter(scramble, res.setup)), color + ' ' + scramble);
      for (const sol of res.solutions) {
        assert.equal(oracle.isCrossSolved(cubeAfter(scramble, res.setup, sol.text)), true, color + ' ' + scramble);
      }
      checked++;
    }
  }
  console.log('   已交叉验证 ' + checked + ' 次随机打乱求解');
});

test('性能：60 组（3/4/5/6 步各 15 组、覆盖 6 色）总耗时 < 1000ms，3~6 步单次平均 < 15ms', () => {
  // 预热：确保首次 ensureTables 与层级抽样缓存已完成
  CrossSolver.generateCrossTrainingScramble({ moves: 4 });
  const durations = [];
  const start = performance.now();
  for (const moves of [3, 4, 5, 6]) {
    for (let i = 0; i < 15; i++) {
      const t = performance.now();
      const res = CrossSolver.generateCrossTrainingScramble({ moves, color: CrossSolver.COLOR_ORDER[(i + moves) % 6] });
      durations.push(performance.now() - t);
      assert.equal(res.ok, true);
      assert.equal(res.optimalMoves, moves);
    }
  }
  const total = performance.now() - start;
  const average = durations.reduce((sum, value) => sum + value, 0) / durations.length;
  const worst = Math.max(...durations);
  console.log('   实测：60 组总耗时 ' + total.toFixed(2) + 'ms，单次平均 ' + average.toFixed(3) + 'ms，单次最大 ' + worst.toFixed(3) + 'ms');
  assert.ok(total < 1000, '60 组总耗时偏高：' + total + 'ms');
  assert.ok(average < 15, '单次平均耗时偏高：' + average + 'ms');
});
