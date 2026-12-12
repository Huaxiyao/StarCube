'use strict';

const assert = require('node:assert/strict');
const moves = require('../src/formula-moves.js');
const catalog = require('../src/formula-catalog.js');
const ReferenceCube = require('./fixtures/reference-cube.cjs');

const {
  solved, apply, parseAlgorithm, inverse, mirrorFacelets, reflectFacelets,
  mirrorTokens, inverseTokens, mirrorAlgorithm, inverseAlgorithm, transformAlgorithm
} = moves;

const normalize = value => parseAlgorithm(value).join(' ');
const run = (state, tokens) => tokens.reduce(apply, state);
const tokenPattern = /^(?:[URFDLB]w?|[MESxyz])[2']?$/;
const scrambles = ['', 'R U F', "L2 D' B R'", "y' F2 R' U B2"];
const counts = { F2L: 41, OLL: 57, PLL: 21, COLL: 40, ZBLL: 472 };
const ua = "R U' R U R U R U' R' U' R2";
const targets = { F2L: "R U R' U R U2 R'", OLL: ua, COLL: ua };

// The fixture is an independent vector/sticker model. Reflecting x = 0 is the same left/right
// mirror in its basis; swapping the R/L colours makes the mirror reachable from a standard cube.
function reflectReference(cube) {
  const copy = new ReferenceCube();
  copy.stickers = cube.stickers.map(({ color, p, n }) => ({
    color, p: [-p[0], p[1], p[2]], n: [-n[0], n[1], n[2]]
  }));
  return copy;
}

function standardMirrorReference(cube) {
  const copy = reflectReference(cube);
  for (const sticker of copy.stickers) {
    if (sticker.color === 'R') sticker.color = 'L';
    else if (sticker.color === 'L') sticker.color = 'R';
  }
  return copy;
}

function checkReference(algorithm, cases = scrambles) {
  const mirrored = mirrorAlgorithm(algorithm);
  const inverted = inverseAlgorithm(algorithm);
  for (const scramble of cases) {
    const start = new ReferenceCube().move(scramble);
    const expectedStandard = standardMirrorReference(new ReferenceCube().move(scramble).move(algorithm)).asString();
    const actualStandard = standardMirrorReference(start).move(mirrored).asString();
    assert.equal(actualStandard, expectedStandard, algorithm + ' standard-colour mirror disagrees in the reference cube');
    const expectedPure = reflectReference(new ReferenceCube().move(scramble).move(algorithm)).asString();
    const actualPure = reflectReference(new ReferenceCube().move(scramble)).move(mirrored).asString();
    assert.equal(actualPure, expectedPure, algorithm + ' pure geometric mirror disagrees in the reference cube');
    assert.equal(
      new ReferenceCube().move(scramble).move(algorithm).move(inverted).asString(),
      new ReferenceCube().move(scramble).asString(),
      algorithm + ' inverse does not restore the scrambled reference cube'
    );
    assert.equal(
      new ReferenceCube().move(inverted).move(algorithm).asString(),
      new ReferenceCube().asString(),
      algorithm + ' inverse does not commute back to solved'
    );
  }
}

// ===== 1. 18 类基础记号族（含 ' 与 2 修饰符）=====
const knownMirrors = {
  U: "U'", R: "L'", F: "F'", D: "D'", L: "R'", B: "B'",
  Uw: "Uw'", Rw: "Lw'", Fw: "Fw'", Dw: "Dw'", Lw: "Rw'", Bw: "Bw'",
  M: 'M', E: "E'", S: "S'", x: 'x', y: "y'", z: "z'"
};
for (const [base, mirrored] of Object.entries(knownMirrors)) {
  assert.equal(mirrorAlgorithm(base), mirrored, base + ' mirror convention');
  for (const suffix of ['', "'", '2']) {
    const token = base + suffix;
    const canonical = normalize(token);
    const mirror = mirrorAlgorithm(token);
    const inverted = inverseAlgorithm(token);
    assert.match(mirror, tokenPattern, token + ' mirror must stay in the supported notation');
    assert.match(inverted, tokenPattern, token + ' inverse must stay in the supported notation');
    assert.equal(mirrorAlgorithm(mirror), canonical, token + ' must be restored by a second mirror');
    assert.equal(inverseAlgorithm(inverted), canonical, token + ' must be restored by a second inverse');
    for (const state of [solved, run(solved, parseAlgorithm('R U F')), run(solved, parseAlgorithm("L2 D' B R'"))]) {
      const mirrorMove = parseAlgorithm(mirror);
      assert.equal(mirrorFacelets(run(state, parseAlgorithm(token))), run(mirrorFacelets(state), mirrorMove));
      assert.equal(reflectFacelets(run(state, parseAlgorithm(token))), run(reflectFacelets(state), mirrorMove));
      assert.equal(run(run(state, parseAlgorithm(token)), parseAlgorithm(inverted)), state);
      assert.equal(run(run(state, parseAlgorithm(inverted)), parseAlgorithm(token)), state);
    }
    assert.equal(transformAlgorithm(token, 'original'), canonical);
    assert.equal(transformAlgorithm(token, 'mirror'), mirror);
    assert.equal(transformAlgorithm(token, 'inverse'), inverted);
  }
  checkReference(base);
  checkReference(base + "'");
  checkReference(base + '2');
}
assert.equal(mirrorAlgorithm('R2'), 'L2');
assert.equal(mirrorAlgorithm("r u r' u'"), "Lw' Uw' Lw Uw");
assert.equal(mirrorAlgorithm('R’ U′'), 'L U');
assert.equal(inverseAlgorithm('R’ U′'), 'U R');
assert.equal(transformAlgorithm("  R   U2  R' ", 'original'), "R U2 R'");
console.log('PASS 18 move families and all 54 modifier tokens mirror/inverse exactly in the reference cube');

// ===== 2. 复合真实公式：已知结果 + 独立参考魔方 =====
const realCases = [
  ["R U R' U R U2 R'", "L' U' L U' L' U2 L", "R U2 R' U' R U' R'"],
  ["R U2 R' U' R U' R'", "L' U2 L U L' U L", "R U R' U R U2 R'"],
  ["R U R' U' R' F R2 U' R' U' R U R' F'", "L' U' L U L F' L2 U L U L' U' L F", "F R U' R' U R U R2 F' R U R U' R'"],
  ["F R U' R' U' R U R' F' R U R' U' R' F R F'", "F' L' U L U L' U' L F L' U' L U L F' L' F", "F R' F' R U R U' R' F R U' R' U R U R' F'"],
  ['M2 U M2 U2 M2 U M2', "M2 U' M2 U2 M2 U' M2", "M2 U' M2 U2 M2 U' M2"],
  ["y' R' U2 R U R' U2 R y", "y L U2 L' U' L U2 L' y'", "y' R' U2 R U' R' U2 R y"],
  ["R U R' F' R U2 R' U' R U' R' F R U' R'", "L' U' L F L' U2 L U L' U L F' L' U L", "R U R' F' R U R' U R U2 R' F R U' R'"]
];
for (const [algorithm, mirrored, inverted] of realCases) {
  assert.equal(mirrorAlgorithm(algorithm), mirrored);
  assert.equal(inverseAlgorithm(algorithm), inverted);
  assert.equal(mirrorAlgorithm(mirrored), normalize(algorithm));
  assert.equal(inverseAlgorithm(inverted), normalize(algorithm));
  assert.equal(mirrorAlgorithm(inverted), inverseAlgorithm(mirrored));
  checkReference(algorithm);
}
console.log('PASS compound OLL/PLL/F2L/ZBLL algorithms match known mirror/inverse strings and reference cubes');

// ===== 3. 全目录闭环：双重变换、镜面/逆序代数律与 setup 终点 =====
let total = 0;
for (const [series, expected] of Object.entries(counts)) {
  const entries = catalog[series];
  assert.equal(entries.length, expected);
  const target = targets[series] ? parseAlgorithm(targets[series]) : [];
  const targetState = run(solved, target);
  const mirroredTargetState = mirrorFacelets(targetState);
  for (const [, , algorithm] of entries) {
    const tokens = parseAlgorithm(algorithm);
    const canonical = tokens.join(' ');
    const mirrored = mirrorTokens(tokens);
    const inverted = inverseTokens(tokens);
    assert.equal(mirrored.length, tokens.length);
    assert.equal(inverted.length, tokens.length);
    assert.ok(mirrored.every(token => tokenPattern.test(token)));
    assert.equal(mirrorTokens(mirrored).join(' '), canonical);
    assert.equal(inverseTokens(inverted).join(' '), canonical);
    assert.equal(mirrorTokens(inverted).join(' '), inverseTokens(mirrored).join(' '));
    assert.equal(transformAlgorithm(algorithm, 'mirror'), mirrored.join(' '));
    assert.equal(transformAlgorithm(algorithm, 'inverse'), inverted.join(' '));
    for (const state of [solved, run(solved, parseAlgorithm("R U F' L2 D"))]) {
      assert.equal(mirrorFacelets(run(state, tokens)), run(mirrorFacelets(state), mirrored));
      assert.equal(reflectFacelets(run(state, tokens)), run(reflectFacelets(state), mirrored));
      assert.equal(run(run(state, tokens), inverted), state);
      assert.equal(run(run(state, inverted), tokens), state);
    }
    // The UI derives the mirror setup from the mirrored tokens; it must land exactly on the
    // mirrored target. Inverse keeps the series target and ends there after reversing the formula.
    const setup = target.concat(inverseTokens(tokens));
    assert.equal(run(run(solved, mirrorTokens(setup)), mirrored), mirroredTargetState);
    assert.equal(run(run(solved, mirrorTokens(setup)), mirrored), run(solved, mirrorTokens(target)));
    const inverseSetup = target.concat(inverseTokens(inverted));
    assert.equal(run(run(solved, inverseSetup), inverted), targetState);
    checkReference(algorithm, ['', "R U F' L2 D"]);
    total++;
  }
}
assert.equal(total, 631);
assert.equal(total, counts.F2L + counts.OLL + counts.PLL + counts.COLL + counts.ZBLL);
console.log('PASS all 631 catalog algorithms are closed, involutive, mirror/inverse commute and reach their targets');

// ===== 4. 贴纸镜面与非法输入拦截 =====
const wcaSolved = 'WWWWWWWWWRRRRRRRRRGGGGGGGGGYYYYYYYYYOOOOOOOOOBBBBBBBBB';
assert.equal(mirrorFacelets(solved), solved);
assert.equal(mirrorFacelets(wcaSolved, 'RO'), wcaSolved);
assert.equal(reflectFacelets(solved), 'UUUUUUUUULLLLLLLLLFFFFFFFFFDDDDDDDDDRRRRRRRRRBBBBBBBBB');
assert.equal(mirrorFacelets(solved), reflectFacelets(solved).replace(/[RL]/g, color => color === 'R' ? 'L' : 'R'));
for (const state of [solved, run(solved, parseAlgorithm("R U F' L2 D")), wcaSolved]) {
  assert.equal(mirrorFacelets(mirrorFacelets(state)), state);
  assert.equal(reflectFacelets(reflectFacelets(state)), state);
}
assert.throws(() => mirrorAlgorithm(''), /请输入公式步法/);
assert.throws(() => mirrorAlgorithm('   '), /请输入公式步法/);
assert.throws(() => mirrorAlgorithm(null), /请输入公式步法/);
assert.throws(() => mirrorAlgorithm(42), /请输入公式步法/);
assert.throws(() => mirrorAlgorithm('R Q'), /无法识别魔方记号 Q/);
assert.throws(() => mirrorAlgorithm('R3'), /无法识别魔方记号 R3/);
assert.throws(() => mirrorAlgorithm('R U2 R4'), /无法识别魔方记号 R4/);
assert.throws(() => mirrorAlgorithm(Array(257).fill('R').join(' ')), /最多支持 256 步/);
assert.equal(mirrorAlgorithm(Array(256).fill('R').join(' ')).split(' ').length, 256);
assert.throws(() => mirrorTokens('R U'), /请输入公式步法/);
assert.throws(() => mirrorTokens(null), /请输入公式步法/);
assert.throws(() => inverseTokens('R U'), /请输入公式步法/);
assert.throws(() => inverseAlgorithm('R Q'), /无法识别魔方记号 Q/);
assert.throws(() => transformAlgorithm('R', 'flip'), /未知的公式变换方式/);
assert.throws(() => mirrorFacelets(''), /54 张贴纸/);
assert.throws(() => mirrorFacelets(null), /54 张贴纸/);
assert.throws(() => reflectFacelets('U'.repeat(53)), /54 张贴纸/);
assert.throws(() => reflectFacelets('U'.repeat(55)), /54 张贴纸/);
assert.throws(() => mirrorFacelets(solved, 'R'), /两个互为对面/);
assert.throws(() => mirrorFacelets(solved, 'RR'), /两个互为对面/);
assert.throws(() => mirrorFacelets(solved, null), /两个互为对面/);
assert.equal(inverse("R'"), 'R');
assert.equal(inverse('R2'), 'R2');
console.log('PASS malformed algorithms, facelets, side pairs and unknown variants are rejected');
