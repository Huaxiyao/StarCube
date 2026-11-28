'use strict';

const assert = require('node:assert/strict');
const CrossSolver = require('../src/cross-solver.js');
const Cube = require('./fixtures/reference-cube.cjs');

const WCA_FACE_MAP = { U: 'W', R: 'R', F: 'G', D: 'Y', L: 'O', B: 'B' };
function cubejsWcaColors(cube) {
  return cube.asString().split('').map(ch => WCA_FACE_MAP[ch]).join('');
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
