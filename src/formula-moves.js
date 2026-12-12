(function (root) {
  'use strict';

  // Screen coordinates: x right, y down, z toward the viewer. Sticker order is URFDLB.
  // `normal` is the outward unit vector of each face; the 3D renderer draws stickers with it.
  const faces = {
    U: { name: '上', axis: 'Y', side: -1, turn: -1, normal: [0, -1, 0], tilt: 'rotateX(90deg)', position: (r, c) => [c - 1, -1, r - 1] },
    R: { name: '右', axis: 'X', side: 1, turn: 1, normal: [1, 0, 0], tilt: 'rotateY(90deg)', position: (r, c) => [1, r - 1, 1 - c] },
    F: { name: '前', axis: 'Z', side: 1, turn: 1, normal: [0, 0, 1], tilt: 'rotateY(0deg)', position: (r, c) => [c - 1, r - 1, 1] },
    D: { name: '下', axis: 'Y', side: 1, turn: 1, normal: [0, 1, 0], tilt: 'rotateX(-90deg)', position: (r, c) => [c - 1, 1, 1 - r] },
    L: { name: '左', axis: 'X', side: -1, turn: -1, normal: [-1, 0, 0], tilt: 'rotateY(-90deg)', position: (r, c) => [-1, r - 1, c - 1] },
    B: { name: '后', axis: 'Z', side: -1, turn: -1, normal: [0, 0, -1], tilt: 'rotateY(180deg)', position: (r, c) => [1 - c, r - 1, -1] }
  };
  const axisIndex = { X: 0, Y: 1, Z: 2 };
  const notation = {};
  const stickers = [];
  for (const [letter, face] of Object.entries(faces)) {
    const { name, axis, side, turn } = face;
    notation[letter] = { axis, turn, layers: [side], name: name + '层' };
    notation[letter + 'w'] = { axis, turn, layers: [side, 0], name: name + '侧两层' };
    for (let i = 0; i < 9; i++) {
      const normal = [0, 0, 0];
      normal[axisIndex[axis]] = side;
      stickers.push({ letter, normal, position: face.position(Math.floor(i / 3), i % 3) });
    }
  }
  const special = [
    ['M', 'L', [0], '左右之间的中层（从左面看）'],
    ['E', 'D', [0], '上下之间的中层（从下面看）'],
    ['S', 'F', [0], '前后之间的中层（从前面看）'],
    ['x', 'R', [-1, 0, 1], '整颗魔方（从右面看）'],
    ['y', 'U', [-1, 0, 1], '整颗魔方（从上面看）'],
    ['z', 'F', [-1, 0, 1], '整颗魔方（从前面看）']
  ];
  for (const [letter, reference, layers, name] of special) {
    const { axis, turn } = faces[reference];
    notation[letter] = { axis, turn, layers, name };
  }

  const solved = stickers.map(sticker => sticker.letter).join('');
  const key = (position, normal) => position.join(',') + '/' + normal.join(',');
  const indexes = new Map(stickers.map(({ position, normal }, index) => [key(position, normal), index]));
  const permutations = new Map();
  // Left/right mirror reflects every sticker across the x = 0 plane. `reflectFacelets` keeps
  // colours attached to their stickers; `mirrorFacelets` additionally swaps the two side-face
  // colours (R/L by default) so the mirrored case stays in the standard colour scheme and can be
  // built from a normal solved cube with the displayed setup moves.
  const mirroredSticker = stickers.map(({ position, normal }) =>
    indexes.get(key([-position[0], position[1], position[2]], [-normal[0], normal[1], normal[2]])));

  function describe(token) {
    const parsed = /^([URFDLB]w?|[MESxyz])([2']?)$/.exec(token);
    if (!parsed) throw new Error('无法识别魔方记号 ' + token);
    const { axis, turn, layers, name } = notation[parsed[1]];
    const direction = parsed[2] === '2' ? '转 180°' : parsed[2] === "'" ? '逆时针转 90°' : '顺时针转 90°';
    const amount = parsed[2] === '2' ? 2 : parsed[2] === "'" ? -1 : 1;
    return { axis, layers, degrees: amount * turn * 90, description: name + direction };
  }

  function parseAlgorithm(value) {
    if (typeof value !== 'string' || !value.trim()) throw new Error('请输入公式步法。');
    const moves = value.trim().replace(/[’′]/g, "'").split(/\s+/);
    if (moves.length > 256) throw new Error('一条公式最多支持 256 步。');
    return moves.map(token => {
      const move = token.replace(/^[urfdlb](?=[2']?$)/, face => face.toUpperCase() + 'w');
      describe(move);
      return move;
    });
  }

  function quarterTurn([x, y, z], axis, direction) {
    if (axis === 'X') return [x, -direction * z, direction * y];
    if (axis === 'Y') return [direction * z, y, -direction * x];
    return [-direction * y, direction * x, z];
  }

  // Continuous rotation about the axis through the cube centre; 90° steps equal quarterTurn.
  function rotatePoint([x, y, z], axis, degrees) {
    const radians = degrees * Math.PI / 180;
    const cos = Math.cos(radians), sin = Math.sin(radians);
    if (axis === 'X') return [x, y * cos - z * sin, y * sin + z * cos];
    if (axis === 'Y') return [x * cos + z * sin, y, -x * sin + z * cos];
    return [x * cos - y * sin, x * sin + y * cos, z];
  }

  // Source index -> destination index for one token. Shared by apply and the mirror derivation.
  function permutation(token) {
    if (!permutations.has(token)) {
      const { axis, layers, degrees } = describe(token);
      const direction = Math.sign(degrees);
      const quarters = Math.abs(degrees) / 90;
      const mapping = stickers.map(({ position, normal }, index) => {
        if (!layers.includes(position[axisIndex[axis]])) return index;
        for (let i = 0; i < quarters; i++) {
          position = quarterTurn(position, axis, direction);
          normal = quarterTurn(normal, axis, direction);
        }
        return indexes.get(key(position, normal));
      });
      permutations.set(token, mapping);
    }
    return permutations.get(token);
  }

  function apply(facelets, token) {
    const next = [];
    permutation(token).forEach((destination, index) => { next[destination] = facelets[index]; });
    return next.join('');
  }

  function inverse(token) {
    if (token.endsWith('2')) return token;
    return token.endsWith("'") ? token.slice(0, -1) : token + "'";
  }

  function normalizeToken(value) {
    const moves = parseAlgorithm(value);
    if (moves.length !== 1) throw new Error('请一次只传入一个魔方记号。');
    return moves[0];
  }

  // Mirroring a move conjugates its permutation by the sticker reflection: q(i) = m(p(m(i))).
  // Deriving the table from geometry keeps wide turns, slices and whole-cube rotations honest.
  const tokenBases = ['U', 'R', 'F', 'D', 'L', 'B', 'Uw', 'Rw', 'Fw', 'Dw', 'Lw', 'Bw', 'M', 'E', 'S', 'x', 'y', 'z'];
  const suffixes = ['', "'", '2'];
  const tokenMirrors = new Map();
  const tokenSignatures = new Map();
  const allTokens = [];
  for (const base of tokenBases) {
    for (const suffix of suffixes) {
      const token = base + suffix;
      const signature = permutation(token).join(',');
      if (tokenSignatures.has(signature)) throw new Error('魔方记号 ' + token + ' 与 ' + tokenSignatures.get(signature) + ' 的转动等价，无法唯一镜像。');
      tokenSignatures.set(signature, token);
      allTokens.push(token);
    }
  }
  for (const token of allTokens) {
    const mapping = permutation(token);
    const reflected = mapping.map((_, index) => mirroredSticker[mapping[mirroredSticker[index]]]);
    const mirrored = tokenSignatures.get(reflected.join(','));
    if (!mirrored) throw new Error('无法推导魔方记号 ' + token + ' 的镜像。');
    tokenMirrors.set(token, mirrored);
  }

  function checkFacelets(facelets) {
    if (typeof facelets !== 'string' || facelets.length !== stickers.length) {
      throw new Error('请输入 54 张贴纸的魔方状态。');
    }
  }

  function reflectFacelets(facelets) {
    checkFacelets(facelets);
    const next = [];
    for (let i = 0; i < mirroredSticker.length; i++) next[mirroredSticker[i]] = facelets[i];
    return next.join('');
  }

  function mirrorFacelets(facelets, sides = 'RL') {
    checkFacelets(facelets);
    if (typeof sides !== 'string' || sides.length !== 2 || sides[0] === sides[1]) {
      throw new Error('请提供两个互为对面的贴纸颜色。');
    }
    const swap = new Map([[sides[0], sides[1]], [sides[1], sides[0]]]);
    const next = [];
    for (let i = 0; i < mirroredSticker.length; i++) {
      next[mirroredSticker[i]] = swap.get(facelets[i]) || facelets[i];
    }
    return next.join('');
  }

  function mirrorTokens(tokens) {
    if (!Array.isArray(tokens)) throw new Error('请输入公式步法。');
    return tokens.map(value => {
      const token = normalizeToken(value);
      const mirrored = tokenMirrors.get(token);
      if (!mirrored) throw new Error('无法识别魔方记号 ' + value);
      return mirrored;
    });
  }

  function inverseTokens(tokens) {
    if (!Array.isArray(tokens)) throw new Error('请输入公式步法。');
    return tokens.map(value => inverse(normalizeToken(value))).reverse();
  }

  function mirrorAlgorithm(value) {
    return mirrorTokens(parseAlgorithm(value)).join(' ');
  }

  function inverseAlgorithm(value) {
    return inverseTokens(parseAlgorithm(value)).join(' ');
  }

  function transformAlgorithm(value, variant) {
    const tokens = parseAlgorithm(value);
    if (variant === 'original') return tokens.join(' ');
    if (variant === 'mirror') return mirrorTokens(tokens).join(' ');
    if (variant === 'inverse') return inverseTokens(tokens).join(' ');
    throw new Error('未知的公式变换方式 ' + variant);
  }

  const api = {
    faces, stickers, solved, describe, parseAlgorithm, quarterTurn, rotatePoint, apply, inverse,
    mirrorFacelets, reflectFacelets, mirrorTokens, inverseTokens, mirrorAlgorithm, inverseAlgorithm,
    transformAlgorithm
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.StarCubeFormulaMoves = api;
})(typeof window !== 'undefined' ? window : globalThis);
