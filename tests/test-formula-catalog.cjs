'use strict';

const assert = require('node:assert/strict');
const catalog = require('../src/formula-catalog.js');
const { apply, inverse, solved } = require('../src/formula-moves.js');
const Cube = require('./fixtures/reference-cube.cjs');
const referenceToken = token => token.replace(/([URFDLB])w/g, (_, face) => face.toLowerCase());

const counts = { F2L: 41, OLL: 57, PLL: 21, COLL: 40, ZBLL: 472 };
const ua = "R U' R U R U R U' R' U' R2";
const targets = { F2L: "R U R' U R U2 R'", OLL: ua, COLL: ua };
const lower = Array.from({ length: 54 }, (_, i) => i)
  .filter(i => i >= 9 && ((i >= 27 && i < 36) || i % 9 >= 3));
const rightFrontSlot = [12, 15, 23, 26, 29];
const centers = [4, 13, 22, 31, 40, 49];
const cross = [1, 3, 5, 7];
const topCorners = [0, 2, 6, 8, 9, 11, 18, 20, 36, 38, 45, 47];
const has = (state, indexes) => indexes.every(i => state[i] === solved[i]);

for (const [series, total] of Object.entries(counts)) {
  const entries = catalog[series];
  assert.equal(entries.length, total);
  assert.equal(new Set(entries.map(([name]) => name)).size, total);
  const target = targets[series]?.split(' ') || [];
  const targetState = target.reduce(apply, solved);
  for (const [name, subset, algorithm] of entries) {
    assert.ok(subset, name + ' must have a group');
    const moves = algorithm.split(' ');
    const setup = target.concat(moves.slice().reverse().map(inverse));
    const reference = new Cube();
    let state = solved;
    function checkMove(move) {
      state = apply(state, move);
      reference.move(referenceToken(move));
      assert.equal(state, reference.asString(), name + ' disagrees with cubejs after ' + move);
    }
    setup.forEach(checkMove);
    assert.ok(has(state, centers), name + ' starts in the fixed reference orientation');
    assert.notEqual(state, targetState, name + ' needs a solution');
    if (series === 'F2L') {
      assert.ok(has(state, lower.filter(i => !rightFrontSlot.includes(i))), name + ' preserves the other three slots and cross');
      assert.ok(!has(state, rightFrontSlot), name + ' leaves the right-front pair to solve');
    } else {
      assert.ok(has(state, lower), name + ' starts with two completed layers');
      if (series === 'PLL') assert.match(state, /^U{9}/);
      else assert.doesNotMatch(state, /^U{9}/);
      if (series === 'COLL' || series === 'ZBLL') assert.ok(has(state, cross), name + ' starts with oriented edges');
    }
    moves.forEach(checkMove);
    assert.equal(state, targetState);
    assert.ok(has(state, lower));
    if (series !== 'F2L') assert.match(state, /^U{9}/);
    if (series === 'COLL') assert.ok(has(state, topCorners));
    if (series === 'PLL' || series === 'ZBLL') assert.equal(state, solved);
    else assert.notEqual(state, solved, series + ' demonstration leaves the next stage to practice');
  }
  console.log('PASS ' + series + ' ' + total + ' cases match cubejs at every step and meet their practice goal');
}
