'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Cube3D = require('../src/cube3d.js');
const Moves = require('../src/formula-moves.js');

const model = Cube3D.createModel();
const HOME = Cube3D.HOME;
const stage = { unit: 40, width: 300, height: 280, inset: 0.08, corner: 0.24 };
const distance = 11.7 * stage.unit;
// Face index order is +x, -x, +y, -y, +z, -z.
const FACE_LETTERS = ['R', 'L', 'D', 'U', 'F', 'B'];
const NORMALS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const amounts = ['', "'", '2'];
const faceMoves = Object.keys(Moves.faces).flatMap(letter => amounts.map(amount => letter + amount));
const wideMoves = Object.keys(Moves.faces).flatMap(letter => amounts.map(amount => letter + 'w' + amount));
const sliceMoves = ['M', 'E', 'S'].flatMap(letter => amounts.map(amount => letter + amount));
const rotations = ['x', 'y', 'z'].flatMap(letter => amounts.map(amount => letter + amount));
const everyMove = [...faceMoves, ...wideMoves, ...sliceMoves, ...rotations];

const frameFor = (yaw, pitch, turn) => Cube3D.buildFrame(model, Object.assign({}, stage, { yaw, pitch, turn }));
const guideFor = (yaw, pitch, turn) => Cube3D.buildGuide(Object.assign({}, stage, { yaw, pitch, turn }));
const turnFor = (token, angle) => {
  const { axis, layers, degrees } = Moves.describe(token);
  return { axis, layers, degrees, angle: angle || 0, direction: Math.sign(degrees) };
};
const near = (a, b, tolerance = 1e-9) => a.every((value, index) => Math.abs(value - b[index]) <= tolerance);
const key = point => point.map(value => value.toFixed(6)).join(',');
const samePoints = (a, b) => {
  const keys = new Set(b.map(key));
  return a.length === b.length && a.every(point => keys.has(key(point)));
};
const centroid = points => [points.reduce((sum, point) => sum + point[0], 0) / points.length, points.reduce((sum, point) => sum + point[1], 0) / points.length];
const boxesOverlap = (a, b) => a.minX <= b.maxX && b.minX <= a.maxX && a.minY <= b.maxY && b.minY <= a.maxY;
// Signed sweep of a polyline around a given centre in radians; positive is clockwise on a y-down screen.
function sweep(points, [cx, cy]) {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    let delta = Math.atan2(points[i][1] - cy, points[i][0] - cx) - Math.atan2(points[i - 1][1] - cy, points[i - 1][0] - cx);
    while (delta > Math.PI) delta -= 2 * Math.PI;
    while (delta < -Math.PI) delta += 2 * Math.PI;
    total += delta;
  }
  return total;
}
// Where the renderer puts a cube-space point on the stage.
function projectAt(yaw, pitch, point) {
  const moved = Cube3D.apply(Cube3D.viewMatrix(yaw, pitch), point);
  const scale = distance / (distance - moved[2]);
  return [stage.width / 2 + moved[0] * scale, stage.height * Cube3D.STAGE_Y + moved[1] * scale];
}

{
  assert.equal(model.pieces.length, 26);
  assert.equal(model.stickerFaces.length, 54);
  const slots = [];
  model.pieces.forEach(piece => {
    const owned = piece.slots.filter(slot => slot >= 0);
    assert.equal(owned.length, piece.position.filter(value => value !== 0).length, 'one sticker per outward face');
    owned.forEach(slot => assert.equal(Moves.stickers[slot].position.join(','), piece.position.join(','), 'sticker sits on its own piece'));
    slots.push(...owned);
  });
  assert.deepEqual(slots.sort((a, b) => a - b), Array.from({ length: 54 }, (_, index) => index), 'every facelet has exactly one slot');
  Moves.stickers.forEach((sticker, index) =>
    assert.deepEqual(NORMALS[model.stickerFaces[index]], sticker.normal, 'facelet ' + index + ' is drawn on its own outward face'));
  console.log('PASS cube3d model maps all 54 facelets onto the outward faces of 26 pieces');
}

{
  let seed = 7;
  const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const points = Array.from({ length: 40 }, () => [random() * 4 - 2, random() * 4 - 2, random() * 4 - 2]);
  for (const axis of ['X', 'Y', 'Z']) {
    for (const point of points) {
      for (const direction of [1, -1]) {
        const quarter = Moves.quarterTurn(point, axis, direction);
        assert.ok(near(Moves.rotatePoint(point, axis, 90 * direction), quarter), 'rotatePoint matches quarterTurn at 90 degrees');
        assert.ok(near(Cube3D.apply(Cube3D.turnMatrix(axis, 90 * direction), point), quarter), 'the renderer matrix matches quarterTurn at 90 degrees');
      }
      for (const degrees of [-137.5, -45, -0.5, 0.5, 17, 45, 122, 180, 270.25]) {
        assert.ok(near(Cube3D.apply(Cube3D.turnMatrix(axis, degrees), point), Moves.rotatePoint(point, axis, degrees)),
          'the renderer matrix matches rotatePoint at ' + degrees + ' degrees');
      }
    }
  }
  console.log('PASS cube3d layer rotation shares the handedness of the facelet permutation');
}

{
  let animated = 0, landed = 0;
  const rest = frameFor(HOME.yaw, HOME.pitch, null);
  const restCorners = new Map();
  rest.groups[0].faces.forEach(face => { if (face.sticker) restCorners.set(face.sticker.slot, face.corners); });
  for (const token of everyMove) {
    const { axis, layers, degrees } = Moves.describe(token);
    const after = Moves.apply(Moves.solved, token);
    const turned = frameFor(HOME.yaw, HOME.pitch, { axis, layers, angle: degrees });
    assert.deepEqual(turned.groups.map(group => group.moving), turned.groups.map(group => group.layers.some(layer => layers.includes(layer))),
      token + ' groups the layers that move together');
    turned.groups.filter(group => group.moving).forEach(group => group.faces.forEach(face => {
      if (!face.sticker) return;
      const source = face.sticker.slot;
      const sticker = Moves.stickers[source];
      const position = Moves.rotatePoint(sticker.position, axis, degrees).map(Math.round);
      const normal = Moves.rotatePoint(sticker.normal, axis, degrees).map(Math.round);
      const target = Moves.stickers.findIndex(item => item.position.join(',') === position.join(',') && item.normal.join(',') === normal.join(','));
      assert.ok(target >= 0, token + ' moves facelet ' + source + ' onto a facelet position');
      assert.equal(after[target], Moves.solved[source], token + ' turns the way the facelets permute');
      if (restCorners.has(target)) {
        assert.ok(samePoints(face.corners, restCorners.get(target)), token + ' ends exactly where the next state is drawn');
        landed++;
      }
      animated++;
    }));
  }
  assert.ok(animated > 300 && landed > 100, 'the check covered every move family');
  console.log('PASS cube3d last frame of all ' + everyMove.length + ' moves lands exactly on the next state (' + animated + ' stickers, ' + landed + ' compared)');
}

{
  const turns = [null];
  for (const token of ['R', 'U', 'F', 'L', 'D', 'B', 'M', 'E', 'S', 'x', 'y', 'z', 'Rw', 'Uw', "Fw'", 'Bw']) {
    for (const angle of [0.01, 17, 45, 89.99]) turns.push(turnFor(token, angle));
  }
  let frames = 0, faces = 0, compared = 0, crossSlab = 0;
  for (let yaw = -180; yaw < 180; yaw += 30) {
    for (let pitch = -85; pitch <= 85; pitch += 20) {
      for (const turn of turns) {
        const frame = frameFor(yaw, pitch, turn);
        frame.groups.forEach((group, index) => {
          if (turn) assert.equal(group.moving, turn.layers.includes(group.layers[0]), 'slabs that move together share a group');
          group.faces.forEach((face, position) => {
            assert.ok(face.corners.every(point => point.every(Number.isFinite)), 'finite projection');
            const [x, y] = centroid(face.corners);
            const depth = (face.normal[2] * distance - face.plane) /
              (face.normal[2] * distance - face.normal[0] * (x - stage.width / 2) - face.normal[1] * (y - stage.height * Cube3D.STAGE_Y));
            assert.ok(depth > 0, 'only front-facing faces are drawn');
            for (let later = position + 1; later < group.faces.length; later++) {
              assert.ok(frame.compare(face, group.faces[later]) <= 0, 'painter order inside a slab is acyclic');
              compared++;
            }
            for (let slab = index + 1; slab < frame.groups.length; slab++) {
              for (const other of frame.groups[slab].faces) {
                if (boxesOverlap(face, other) && Cube3D.overlapSample(face.corners, other.corners)) {
                  assert.ok(frame.compare(face, other) <= 0, 'a farther slab is always painted before a nearer one');
                  crossSlab++;
                }
              }
            }
            faces++;
          });
        });
        if (turn) assert.ok(frame.groups.find(group => group.moving).hull.length >= 3, 'the turning slab has a silhouette');
        frames++;
      }
    }
  }
  console.log('PASS cube3d painter order stays acyclic and slab order exact across ' + frames + ' views (' + faces + ' faces, ' + compared + ' pairs, ' + crossSlab + ' across slabs)');
}

{
  const frame = frameFor(HOME.yaw, HOME.pitch, null);
  const visible = frame.groups[0].faces.filter(face => face.sticker);
  assert.equal(visible.length, 27, 'three faces of nine stickers are visible from the home view');
  for (const letter of ['U', 'F', 'R']) assert.equal(visible.filter(face => FACE_LETTERS[face.face] === letter).length, 9, letter + ' faces the home view');
  assert.equal(frame.stickers.filter(Boolean).length, 27, 'screen positions exist for visible stickers only');
  // The nearest corner piece (y points down) is painted last, on top of everything it covers.
  const last = frame.groups[0].faces[frame.groups[0].faces.length - 1];
  assert.deepEqual(model.pieces[last.piece].position, [1, -1, 1], 'the front-right-top corner is drawn last');
  const wide = frameFor(HOME.yaw, HOME.pitch, turnFor('Rw', 45));
  assert.deepEqual(wide.groups.map(group => group.layers.join('')), ['-1', '01'], 'the two-layer block on the camera side is painted after the rest');
  const slice = frameFor(HOME.yaw, HOME.pitch, turnFor('M', 45));
  // Seen from the right: the far left layer first, the slice, then the near right layer.
  assert.deepEqual(slice.groups.map(group => group.layers.join('')), ['-1', '0', '1'], 'slice slabs are ordered away from the camera side');
  console.log('PASS cube3d home view shows U, F and R and slabs are ordered from the camera side');
}

{
  const faceOn = { F: [0, 0], B: [180, 0], R: [-90, 0], L: [90, 0], U: [0, -90], D: [0, 90] };
  let arrows = 0;
  for (const [letter, [yaw, pitch]] of Object.entries(faceOn)) {
    for (const prefix of ['', 'w']) {
      for (const amount of amounts) {
        const token = letter + prefix + amount;
        const shape = guideFor(yaw, pitch, turnFor(token));
        assert.equal(shape.kind, 'arc', token + ' shows a curved arrow on the turning face');
        assert.equal(FACE_LETTERS[shape.face], letter, token + ' arrow sits on the turning face');
        const centre = projectAt(yaw, pitch, Moves.faces[letter].normal.map(value => value * 1.5 * stage.unit));
        const turn = sweep(shape.points, centre) * 180 / Math.PI;
        if (amount !== "'") assert.ok(turn > 140 && turn < 160, token + ' sweeps clockwise (' + turn.toFixed(1) + ' degrees)');
        else assert.ok(turn > -160 && turn < -140, token + ' sweeps counter-clockwise (' + turn.toFixed(1) + ' degrees)');
        assert.equal(shape.points.length, 29);
        assert.equal(shape.head.length, 3);
        arrows++;
      }
    }
  }
  console.log('PASS cube3d curved arrows follow the notation on every face and wide move (' + arrows + ' arrows)');
}

{
  // token, side face carrying the lane arrow, face-on camera for it, expected screen direction, lane offset axis.
  const lanes = [
    ['M', 'F', [0, 0], [0, 1], 'x', 0], ["M'", 'F', [0, 0], [0, -1], 'x', 0],
    ['E', 'F', [0, 0], [1, 0], 'y', 0], ["E'", 'F', [0, 0], [-1, 0], 'y', 0],
    ['S', 'U', [0, -90], [1, 0], 'y', 0], ["S'", 'U', [0, -90], [-1, 0], 'y', 0],
    ['x', 'F', [0, 0], [0, -1], 'x', 0], ["x'", 'F', [0, 0], [0, 1], 'x', 0],
    ['y', 'F', [0, 0], [-1, 0], 'y', 0], ["y'", 'F', [0, 0], [1, 0], 'y', 0],
    ['z', 'R', [-90, 0], [0, 1], 'x', 0], ["z'", 'R', [-90, 0], [0, -1], 'x', 0],
    ['L', 'F', [0, 0], [0, 1], 'x', -1], ["L'", 'F', [0, 0], [0, -1], 'x', -1],
    ['B', 'R', [-90, 0], [0, -1], 'x', 1], ["B'", 'R', [-90, 0], [0, 1], 'x', 1],
    ['R', 'F', [0, 0], [0, -1], 'x', 1], ['U', 'F', [0, 0], [-1, 0], 'y', -1],
    ['D', 'F', [0, 0], [1, 0], 'y', 1], ["D'", 'F', [0, 0], [-1, 0], 'y', 1]
  ];
  for (const [token, letter, [yaw, pitch], expected, axis, offset] of lanes) {
    const shape = guideFor(yaw, pitch, turnFor(token));
    assert.equal(shape.kind, 'lane', token + ' falls back to a lane arrow');
    assert.equal(FACE_LETTERS[shape.face], letter, token + ' lane arrow sits on ' + letter);
    const [start, end] = shape.points;
    const direction = [end[0] - start[0], end[1] - start[1]];
    const length = Math.hypot(direction[0], direction[1]);
    assert.ok(length > stage.unit, token + ' lane arrow spans its lane');
    const dotProduct = (direction[0] * expected[0] + direction[1] * expected[1]) / length;
    assert.ok(dotProduct > 0.999, token + ' points ' + expected + ' but points ' + direction.map(value => value.toFixed(1)));
    const [mx, my] = centroid(shape.points);
    const along = axis === 'x' ? mx - stage.width / 2 : my - stage.height * Cube3D.STAGE_Y;
    if (offset) assert.ok(Math.sign(along) === Math.sign(offset) && Math.abs(along) > stage.unit * 0.6, token + ' arrow follows its own lane');
    else assert.ok(Math.abs(along) < stage.unit * 0.45, token + ' arrow follows the middle lane');
    // The head sits beyond the line end, in the direction of travel.
    const tip = shape.head[0];
    const beyond = ((tip[0] - end[0]) * direction[0] + (tip[1] - end[1]) * direction[1]) / length;
    assert.ok(beyond > stage.unit * 0.15, token + ' arrowhead leads the motion');
  }
  // A lane arrow is readable from the home view for every move without a visible turning face.
  for (const token of everyMove) assert.ok(guideFor(HOME.yaw, HOME.pitch, turnFor(token)), token + ' has a direction cue from the home view');
  console.log('PASS cube3d lane arrows follow the motion for slices, rotations and hidden faces');
}

{
  assert.deepEqual(Cube3D.parseColor('#1d222b'), [29, 34, 43, 1]);
  assert.deepEqual(Cube3D.parseColor('#fff'), [255, 255, 255, 1]);
  assert.deepEqual(Cube3D.parseColor('rgb(29 34 43 / .16)'), [29, 34, 43, 0.16], 'modern space syntax used by the skin shadows');
  assert.deepEqual(Cube3D.parseColor(' rgba(15, 23, 42, 0.5)'), [15, 23, 42, 0.5]);
  assert.equal(Cube3D.parseColor('repeating-linear-gradient(45deg,#181c24 0 3px,#262d3a 3px 6px)'), null);
  assert.deepEqual(Cube3D.parseRing('inset 0 0 0 1.5px rgb(0 0 0 / .35),inset 0 2px 0 rgb(255 255 255 / .24)'), { width: 1.5, color: [0, 0, 0, 0.35] });
  assert.deepEqual(Cube3D.parseRing('inset 0 0 0 1px rgb(255 255 255 / .22),0 0 0 1px rgb(0 0 0 / .45)'), { width: 1, color: [255, 255, 255, 0.22] });
  assert.deepEqual(Cube3D.parseRing(''), { width: 1, color: [0, 0, 0, 0.14] }, 'a missing ring falls back to a faint outline');
  assert.deepEqual(Cube3D.parseBorder('1px solid rgb(15 23 42 / .12)'), { width: 1, color: [15, 23, 42, 0.12] });
  assert.equal(Cube3D.parseBorder('none'), null);
  const skins = fs.readFileSync(path.join(__dirname, '..', 'src', 'template.html'), 'utf8');
  const declared = [...skins.matchAll(/--cube-sticker-shadow:([^;]+);/g)].map(match => match[1]);
  assert.equal(declared.length, 6, 'every skin declares a sticker shadow');
  declared.forEach(shadow => assert.ok(Cube3D.parseRing(shadow).width > 0, 'the canvas can read the sticker ring of ' + shadow));
  const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'cube3d.js'), 'utf8');
  assert.doesNotMatch(source, /https?:\/\//i, 'no network references');
  assert.doesNotMatch(source, /\b(?:fetch|XMLHttpRequest|importScripts|WebSocket|import)\s*\(/, 'no network or module loading');
  assert.doesNotMatch(source, /<\/script/i, 'safe for the inline single-file build');
  console.log('PASS cube3d stays fully offline and parses skin colours and sticker rings');
}

// A deterministic WebView clock. Each advance delivers one display frame, including
// when a long stall spans several turns. Canvas records only lighting and draw calls.
function sceneHarness({ reduced = false, canvas = true, frames = true, gradients = true, theme = 'light', skin = 'classic', yellow = '' } = {}) {
  let now = 0, serial = 0, change;
  const callbacks = new Map(), handlers = {};
  const media = { matches: reduced, addEventListener(name, fn) { if (name === 'change') change = fn; } };
  const draws = { count: 0, gradients: [], strokes: [] };
  function gradient(type, line) {
    const stops = [];
    draws.gradients.push({ type, stops, line, base: context.fillStyle });
    return { addColorStop(position, color) { stops.push([position, color]); } };
  }
  const context = {
    save() {}, restore() {}, beginPath() {}, closePath() {}, setTransform() {}, clip() {},
    moveTo() {}, lineTo() {}, arc() {}, fill() {}, stroke() { draws.strokes.push(this.strokeStyle); },
    translate(x, y) { draws.offset = [x, y]; }, scale(x, y) { draws.scale = [x, y]; },
    clearRect() { draws.count++; draws.gradients = []; draws.strokes = []; }
  };
  if (gradients) {
    context.createLinearGradient = (...line) => gradient('sticker', line);
    context.createRadialGradient = () => gradient('shadow');
  }
  const win = {
    performance: { now: () => now },
    matchMedia(query) { assert.match(query, /prefers-reduced-motion/); return media; },
    getComputedStyle: () => ({ getPropertyValue: key => key === '--cube-y' ? yellow : key === '--cube-body-border' ? '1px solid rgb(15 23 42 / .12)' : '' }),
    addEventListener() {}
  };
  if (frames) win.requestAnimationFrame = fn => { callbacks.set(++serial, fn); return serial; };
  const doc = {
    defaultView: win, hidden: false,
    createElement: () => ({ dataset: {}, setAttribute() {}, getContext: () => canvas ? context : null }),
    documentElement: { getAttribute: key => key === 'data-theme' ? theme : skin }
  };
  const host = {
    ownerDocument: doc, append() {}, getBoundingClientRect: () => stage,
    addEventListener(name, fn) { handlers[name] = fn; }
  };
  const scene = Cube3D.createScene(host);
  scene.show(Moves.solved);
  return {
    scene, draws, doc, handlers, callbacks,
    reduce() { media.matches = true; change(); },
    advance(time) {
      now = time;
      const next = [...callbacks.values()];
      callbacks.clear();
      next.forEach(fn => fn(now));
    }
  };
}

{
  for (const degrees of [90, -90, 180, -180]) {
    const curve = Array.from({ length: 101 }, (_, i) => Cube3D.magneticSnap(i / 100, degrees));
    assert.equal(curve[0], 0);
    assert.equal(curve[50], 0.5);
    assert.equal(curve[100], 1);
    const peak = Math.max(...curve);
    const travel = (peak - 1) * Math.abs(degrees);
    assert.ok(travel > 2 && travel < 3, 'same small overtravel for single and double moves');
    const crest = curve.indexOf(peak);
    for (let i = 1; i <= 100; i++) {
      assert.ok(i <= crest ? curve[i] > curve[i - 1] : curve[i] < curve[i - 1], 'one smooth magnetic catch');
      assert.equal(Cube3D.magneticSnap(-i / 100, degrees), -curve[i], 'reverse motion mirrors forward');
    }
  }
  const { scene } = sceneHarness();
  scene.guide(Moves.describe('R'));
  scene.rotate(Moves.describe('R'), -0.89);
  assert.equal(scene.inspect().turn.angle, -92.7);
  assert.equal(scene.inspect().turn.guided, true);
  scene.rotate(Moves.describe('R'), -1);
  assert.equal(scene.inspect().turn.angle, -90);
  assert.equal(scene.inspect().facelets, Moves.solved, 'manual animation leaves permutation to the formula player');
  console.log('PASS cube3d magnetic snap catches once in both directions and lands at the exact angle');
}

{
  const { scene, callbacks, draws, advance } = sceneHarness();
  let state = Moves.solved;
  for (const [index, token] of everyMove.entries()) {
    const start = index * 100;
    assert.equal(scene.enqueueTurn(token), true);
    for (const elapsed of [17, 50, 80, 100]) {
      assert.equal(callbacks.size, 1, 'all turns share one frame clock');
      const count = draws.count;
      advance(start + elapsed);
      assert.equal(draws.count, count + 1);
      const view = scene.inspect();
      if (elapsed === 100) {
        state = Moves.apply(state, token);
        assert.equal(view.turn, null);
        assert.equal(view.pendingTurns, 0);
      } else {
        const { degrees, layers, axis } = Moves.describe(token);
        assert.deepEqual(view.turn.layers, layers);
        assert.equal(view.turn.axis, axis);
        assert.equal(view.turn.guided, false);
        if (elapsed === 50) assert.equal(view.turn.angle, degrees / 2);
        if (elapsed === 80) assert.ok(view.turn.angle / degrees > 1);
      }
      assert.equal(view.facelets, state);
    }
  }
  assert.equal(callbacks.size, 0, 'a resting stream costs no frames');
  console.log('PASS cube3d sustained 10 TPS stream lands all 54 moves on schedule without drift');
}

{
  const { scene, advance, callbacks, draws } = sceneHarness();
  scene.guide(Moves.describe('L'));
  const tokens = ['R', 'F2', "U'", 'M'];
  tokens.forEach(token => scene.enqueueTurn(token, 125));
  assert.equal(callbacks.size, 1);
  assert.equal(scene.inspect().hint, null, 'stale formula guide is cleared');
  const count = draws.count;
  advance(312.5);
  assert.equal(draws.count, count + 1, 'one paint even after a stall');
  assert.equal(scene.inspect().facelets, tokens.slice(0, 2).reduce(Moves.apply, Moves.solved));
  assert.equal(scene.inspect().turn.angle, 45, 'spare time advances the next step at 8 TPS');
  assert.equal(scene.inspect().pendingTurns, 2);
  for (const invalid of [null, '', 'R U', 'J']) assert.equal(scene.enqueueTurn(invalid), false);
  for (const duration of [-1, NaN, Infinity]) assert.equal(scene.enqueueTurn('B', duration), false);
  assert.equal(scene.inspect().pendingTurns, 2);
  const end = tokens.reduce(Moves.apply, Moves.solved);
  assert.equal(scene.flushTurns(), end);
  assert.equal(scene.flushTurns(), end, 'flush is idempotent');
  advance(1000);
  assert.equal(scene.inspect().facelets, end);
  assert.equal(scene.inspect().turn, null);
  assert.equal(callbacks.size, 0);
  everyMove.forEach(token => scene.enqueueTurn(token));
  assert.ok(scene.inspect().pendingTurns <= 8);
  advance(2000);
  assert.equal(scene.inspect().facelets, everyMove.reduce(Moves.apply, end), 'backlog never drops a permutation');
  assert.equal(callbacks.size, 0);
  console.log('PASS cube3d uses elapsed time at 8 TPS, bounds bursts and flushes in order across missed frames');
}

{
  const { scene, advance, reduce, callbacks } = sceneHarness();
  const colors = 'W'.repeat(9) + 'R'.repeat(9) + 'G'.repeat(9) + 'Y'.repeat(9) + 'O'.repeat(9) + 'B'.repeat(9);
  scene.enqueueTurn('F');
  advance(40);
  scene.show(colors, 'cubeColor');
  advance(500);
  assert.equal(scene.inspect().facelets, colors, 'an old packet cannot overwrite an external resync');
  scene.enqueueTurn('U');
  scene.rotate(Moves.describe('D'), 0.25);
  advance(600);
  assert.equal(scene.inspect().turn.angle, 22.5);
  assert.equal(scene.inspect().pendingTurns, 0, 'manual playback takes control');
  scene.enqueueTurn('R');
  scene.enqueueTurn("r'");
  advance(680);
  assert.ok(scene.inspect().turn.angle > 90);
  reduce();
  const after = Moves.apply(Moves.apply(colors, 'R'), "Rw'");
  assert.equal(scene.inspect().facelets, after, 'live reduced-motion change commits the whole queue');
  assert.equal(scene.inspect().colorAttr, 'cubeColor');
  assert.equal(scene.inspect().turn, null);
  advance(700);
  scene.rotate(Moves.describe("U'"), -0.89);
  assert.equal(scene.inspect().turn.angle, -90, 'no overtravel under reduced motion');
  scene.enqueueTurn('B');
  assert.equal(scene.inspect().facelets, Moves.apply(after, 'B'));
  assert.equal(callbacks.size, 0);
  console.log('PASS cube3d explicit state changes supersede packets and reduced motion stops in-flight snap immediately');
}

{
  for (const options of [{ canvas: false }, { frames: false }, { reduced: true }, { hidden: true }, { instant: true }]) {
    const { scene, doc, callbacks } = sceneHarness(options);
    doc.hidden = !!options.hidden;
    scene.enqueueTurn('M2', options.instant ? 0 : 100);
    assert.equal(scene.inspect().facelets, Moves.apply(Moves.solved, 'M2'));
    assert.equal(scene.inspect().pendingTurns, 0);
    assert.equal(callbacks.size, 0);
  }
  const simple = sceneHarness({ gradients: false });
  simple.scene.enqueueTurn('U');
  simple.advance(100);
  assert.equal(simple.scene.inspect().facelets, Moves.apply(Moves.solved, 'U'));
  console.log('PASS cube3d degrades to immediate turns without a display clock or canvas and tolerates flat shading');
}

{
  const shadows = new Set(), highlights = new Set();
  const css = fs.readFileSync(path.join(__dirname, '..', 'src', 'template.html'), 'utf8');
  const yellows = new Map([...css.matchAll(/html\[data-cube-skin="(\w+)"\]\s*\{[^}]*--cube-y:(#[0-9a-f]+);/gi)].map(([, skin, color]) => [skin, color]));
  assert.equal(yellows.size, 6);
  for (const theme of ['light', 'warm', 'dark']) {
    for (const [skin, yellow] of yellows) {
      const { draws, handlers, scene } = sceneHarness({ theme, skin, yellow });
      const shadow = draws.gradients.find(g => g.type === 'shadow');
      const stickers = draws.gradients.filter(g => g.type === 'sticker');
      assert.ok(shadow && stickers.length);
      assert.match(shadow.stops.at(-1)[1], /,0\)$/);
      shadows.add(shadow.stops[0][1]);
      highlights.add(stickers[0].stops[0][1]);
      const [x, y] = scene.inspect().stickers[4].screen;
      const top = stickers.find(({ line: [x0, y0, x1, y1] }) =>
        Math.hypot((x0 + x1) / 2 - x, (y0 + y1) / 2 - y) < 2);
      assert.equal(top.base, 'rgb(' + Cube3D.parseColor(yellow).slice(0, 3).join(',') + ')', skin + ' retains its configured yellow');
      const [x0, y0, x1, y1] = top.line;
      const dx = x1 - x0, dy = y1 - y0;
      const centre = ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy);
      const next = top.stops.findIndex(([at]) => at > centre);
      assert.match(top.stops[next - 1][1], /,0\)$/, 'glint fades to transparent before sticker centre');
      assert.match(top.stops[next][1], /,0\)$/, 'shading starts beyond sticker centre');
      assert.ok(draws.strokes.includes('rgba(15,23,42,0.12)'), 'translucent skin borders stay translucent');
      const { offset, scale } = draws;
      handlers.keydown({ key: 'ArrowLeft', preventDefault() {} });
      assert.notDeepEqual(draws.offset, offset);
      assert.notDeepEqual(draws.scale, scale);
      assert.ok([...draws.scale, ...draws.offset].every(Number.isFinite));
    }
  }
  assert.equal(shadows.size, 3);
  assert.ok(highlights.size >= 6);
  console.log('PASS cube3d contact shadows track orbit and sticker lighting adapts to all themes and skins');
}
