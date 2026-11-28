'use strict';

// 独立 3D 向量物理贴纸 3×3 参考模型，仅基于正交坐标叉积，不共享任何被测表驱动代码。
const FACES = ['U', 'R', 'F', 'D', 'L', 'B'];
const BASIS = {
  U: { n: [0, 1, 0], right: [1, 0, 0], down: [0, 0, 1] },
  R: { n: [1, 0, 0], right: [0, 0, -1], down: [0, -1, 0] },
  F: { n: [0, 0, 1], right: [1, 0, 0], down: [0, -1, 0] },
  D: { n: [0, -1, 0], right: [1, 0, 0], down: [0, 0, -1] },
  L: { n: [-1, 0, 0], right: [0, 0, 1], down: [0, -1, 0] },
  B: { n: [0, 0, -1], right: [-1, 0, 0], down: [0, -1, 0] }
};

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  ];
}

function rotateCW90(v, axis) {
  const c = cross(axis, v);
  const d = dot(axis, v);
  return [
    -c[0] + axis[0] * d,
    -c[1] + axis[1] * d,
    -c[2] + axis[2] * d
  ];
}

function stickerKey(p, n) {
  return p[0] + ',' + p[1] + ',' + p[2] + '|' + n[0] + ',' + n[1] + ',' + n[2];
}

function createStickers() {
  const list = [];
  for (const face of FACES) {
    const { n, right, down } = BASIS[face];
    for (let i = 0; i < 9; i++) {
      const col = (i % 3) - 1;
      const row = Math.floor(i / 3) - 1;
      list.push({
        color: face,
        n: [n[0], n[1], n[2]],
        p: [
          n[0] + col * right[0] + row * down[0],
          n[1] + col * right[1] + row * down[1],
          n[2] + col * right[2] + row * down[2]
        ]
      });
    }
  }
  return list;
}

const SOLVED_KEYS = createStickers().map(s => stickerKey(s.p, s.n));

function resolveMoveSpec(base) {
  if (BASIS[base]) return { axis: BASIS[base].n, match: d => d === 1 };
  if (/^[urfdlb]$/.test(base)) return { axis: BASIS[base.toUpperCase()].n, match: d => d >= 0 };
  if (/^[URFDLB]w$/.test(base)) return { axis: BASIS[base[0]].n, match: d => d >= 0 };
  if (base === 'M') return { axis: BASIS.L.n, match: d => d === 0 };
  if (base === 'E') return { axis: BASIS.D.n, match: d => d === 0 };
  if (base === 'S') return { axis: BASIS.F.n, match: d => d === 0 };
  if (base === 'x') return { axis: BASIS.R.n, match: () => true };
  if (base === 'y') return { axis: BASIS.U.n, match: () => true };
  if (base === 'z') return { axis: BASIS.F.n, match: () => true };
  throw new Error('Unsupported move token: ' + base);
}

class ReferenceCube {
  constructor() {
    this.stickers = createStickers();
  }

  move(algorithm) {
    const tokens = String(algorithm || '').trim().split(/\s+/).filter(Boolean);
    for (const token of tokens) {
      const m = /^([URFDLB]w?|[urfdlbMESxyz])([2'])?$/.exec(token);
      if (!m) throw new Error('Invalid move token: ' + token);
      const spec = resolveMoveSpec(m[1]);
      const turns = m[2] === '2' ? 2 : m[2] === "'" ? 3 : 1;
      for (let t = 0; t < turns; t++) {
        for (const sticker of this.stickers) {
          if (spec.match(dot(sticker.p, spec.axis))) {
            sticker.p = rotateCW90(sticker.p, spec.axis);
            sticker.n = rotateCW90(sticker.n, spec.axis);
          }
        }
      }
    }
    return this;
  }

  asString() {
    const map = new Map();
    for (const sticker of this.stickers) {
      map.set(stickerKey(sticker.p, sticker.n), sticker.color);
    }
    return SOLVED_KEYS.map(k => map.get(k)).join('');
  }
}

module.exports = ReferenceCube;
