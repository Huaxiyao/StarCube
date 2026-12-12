'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ReferenceCube = require('./fixtures/reference-cube.cjs');

const messages = [];
const self = { postMessage: data => messages.push(data) };
const bundle = fs.readFileSync(path.join(__dirname, '../src/solver.bundle.js'), 'utf8');
vm.runInNewContext(bundle, { self, crypto: globalThis.crypto });
const solver = self.StarCubeSolver;
solver.init();

const subsets = ['full', 'f2l', 'lsll', 'll', 'zbll', 'pll'];
const reference = new ReferenceCube();
const solved = reference.asString();
const trivial = new Set([solved]);
for (const face of 'URFDLB') {
  for (const suffix of ['', "'", '2']) trivial.add(new ReferenceCube().move(face + suffix).asString());
}
assert.equal(trivial.size, 19);

// 由参考模型的空间坐标判断锁定贴纸，不复用求解器的块编号或贴纸表。
// x 朝右，y 朝上，z 朝前。底十字锁住每条棱的两个面，前右槽位于 x=z=1。
function locked(subset, { p: [x, y, z], color }) {
  if (Math.abs(x) + Math.abs(y) + Math.abs(z) === 1) return true;
  if (subset === 'full') return false;
  if (subset === 'f2l') return y === -1 && Math.abs(x) + Math.abs(z) === 1;
  if (subset === 'lsll') return y < 1 && !(x === 1 && z === 1);
  if (y < 1) return true;
  if (subset === 'zbll') return color === 'U' && (x === 0 || z === 0);
  return subset === 'pll' && color === 'U';
}

function workerScramble(options, requestId) {
  self.onmessage({ data: { cmd: 'scramble', requestId, ...options } });
  const result = messages.pop();
  assert.equal(result.cmd, 'scramble', result.message);
  assert.equal(result.requestId, requestId);
  return result;
}

for (const subset of subsets) {
  const seen = new Set();
  const changed = new Set();
  const locks = reference.stickers.map(sticker => locked(subset, sticker));
  for (let i = 0; i < 30; i++) {
    const seed = 'subset/' + subset + '/' + i;
    const { algorithm, facelets } = solver.scramble({ seed, subset });
    assert.match(algorithm, /^[URFDLB][2']?(?: [URFDLB][2']?){1,21}$/, seed);
    const actual = new ReferenceCube().move(algorithm).asString();
    assert.equal(actual, facelets, seed);
    assert.ok(!trivial.has(actual), seed + ' must not be solved, AUF or one move away');
    seen.add(actual);
    for (let j = 0; j < 54; j++) {
      if (locks[j]) assert.equal(actual[j], solved[j], seed + ' locked sticker ' + j);
      if (actual[j] !== solved[j]) changed.add(j);
    }
    const replay = workerScramble({ seed, subset }, i);
    assert.equal(replay.subset, subset);
    assert.equal(replay.facelets, facelets);
    assert.equal(replay.algorithm, algorithm);
  }
  // 单条允许自由块碰巧归位；整组中每一张非锁定贴纸都应能变化。
  assert.equal(changed.size, locks.filter(value => !value).length, subset);
  assert.ok(seen.size > 20, subset + ' should sample diverse states');
  console.log('PASS ' + subset + ' 30 states, exact locks, independent replay and seeded Worker parity');
}

const seed = 'StarCube/full';
const baseline = solver.scramble({ seed });
assert.equal(baseline.facelets, 'DBLBUDURLDLUDRFRRRRUBFFFRDFURDUDFUDDLRFULLLBBBLFUBLBBF');
for (const subset of ['full', undefined, null, 'unknown', '__proto__', 'constructor', ['pll']]) {
  const options = subset === undefined ? { seed } : { seed, subset };
  assert.deepEqual(solver.scramble(options), baseline);
  const reply = workerScramble(options, 77);
  assert.equal(reply.subset, 'full');
  assert.equal(reply.algorithm, baseline.algorithm);
  assert.equal(reply.facelets, baseline.facelets);
}
console.log('PASS legacy full seed and safe fallback for absent or invalid subsets');

for (const subset of ['ll', 'zbll', 'pll']) {
  const queue = ['', 'U', "U'", 'U2'].map(alg => new ReferenceCube().move(alg).asString());
  const valid = solver.scramble({ subset, seed: 'retry' });
  solver._setRandomFacelets(() => queue.shift() || valid.facelets);
  try {
    assert.equal(solver.scramble({ subset }).facelets, valid.facelets);
    solver._setRandomFacelets(() => solved);
    assert.throws(() => solver.scramble({ subset }), /过于简单/);
  } finally {
    solver._setRandomFacelets(null);
  }
}
console.log('PASS solved and all three AUFs are skipped with bounded retries');

// 用 U、Ua 和 T 在参考魔方上遍历 PLL 群，独立覆盖 4! × 4! / 2 种排列。
const generators = ['U', "R U' R U R U R U' R' U' R2", "R U R' U' R' F R2 U' R' U' R U R' F'"];
const pllStates = new Map([[solved, '']]);
for (const algorithm of pllStates.values()) {
  for (const generator of generators) {
    const next = algorithm + ' ' + generator;
    const target = new ReferenceCube().move(next).asString();
    if (!pllStates.has(target)) pllStates.set(target, next);
    assert.ok(pllStates.size <= 288);
  }
}
for (const target of trivial) pllStates.delete(target);
assert.equal(pllStates.size, 284);
try {
  for (const target of pllStates.keys()) {
    solver._setRandomFacelets(() => target);
    const result = solver.scramble({ subset: 'pll' });
    assert.equal(new ReferenceCube().move(result.algorithm).asString(), target);
  }
} finally {
  solver._setRandomFacelets(null);
}
console.log('PASS all 284 nontrivial PLL targets solve and replay exactly');

const start = performance.now();
for (let i = 0; i < 60; i++) solver.scramble({ subset: subsets[i % subsets.length] });
const elapsed = performance.now() - start;
console.log('PERF 60 mixed scrambles (10 per subset, warm solver): ' + elapsed.toFixed(1) +
  ' ms total, ' + (elapsed / 60).toFixed(2) + ' ms/scramble');
