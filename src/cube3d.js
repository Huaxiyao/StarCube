(function (root) {
  'use strict';

  const Moves = typeof module !== 'undefined' && module.exports
    ? require('./formula-moves.js')
    : root.StarCubeFormulaMoves;

  // Offline software renderer for the 3x cube on a 2D canvas. Nothing here relies on the
  // compositor's 3D layer sorting, so a turning layer can never flicker or punch through.
  // Coordinates follow formula-moves.js: x right, y down, z toward the viewer.

  const DEG = Math.PI / 180;
  const HOME = { pitch: -27, yaw: -34 };
  const LAYERS = [-1, 0, 1];
  const AXIS_INDEX = { X: 0, Y: 1, Z: 2 };
  const AXIS_VECTOR = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] };
  const NORMALS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  // Right and up as seen when looking straight at a face from outside.
  const BASIS = [
    [[0, 0, -1], [0, -1, 0]], [[0, 0, 1], [0, -1, 0]],
    [[1, 0, 0], [0, 0, 1]], [[1, 0, 0], [0, 0, -1]],
    [[1, 0, 0], [0, -1, 0]], [[-1, 0, 0], [0, -1, 0]]
  ];
  const FACE_LIST = Object.entries(Moves.faces).map(([letter, face]) => ({
    letter, axis: face.axis, side: face.side, normal: face.normal,
    index: NORMALS.findIndex(normal => normal.every((value, i) => value === face.normal[i]))
  }));
  const STICKER_VARS = {
    formulaColor: { U: 'y', R: 'o', F: 'g', D: 'w', L: 'r', B: 'b' },
    cubeColor: { W: 'w', Y: 'y', G: 'g', B: 'b', R: 'r', O: 'o' }
  };
  const SENSITIVITY = 0.5;      // degrees of orbit per CSS pixel
  const MAX_SPEED = 540;        // degrees per second carried into the glide
  const INERTIA = 5;            // exponential drag on the glide, per second
  const CAMERA_DISTANCE = 11.7; // in cube units
  const STAGE_Y = 0.51;         // cube centre as a fraction of the stage height
  const MAX_PENDING_TURNS = 8; // bound visual lag when a suspended WebView receives a burst

  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const smooth = (low, high, value) => {
    const x = clamp((value - low) / (high - low), 0, 1);
    return x * x * (3 - 2 * x);
  };
  const length = vector => Math.hypot(vector[0], vector[1], vector[2]);

  // The formula player supplies signed, already eased progress. Leave the first half
  // untouched, then catch the magnet and settle with zero velocity at both extrema.
  // Cap the overtravel in degrees so a half-turn has the same small click as a quarter.
  function magneticSnap(progress, degrees = 90) {
    const p = clamp(Math.abs(progress), 0, 1);
    if (p <= 0.5 || p === 1) return Math.sign(progress) * p;
    const extra = 2.7 / Math.max(90, Math.abs(degrees));
    const peak = 0.89;
    const snapped = p < peak
      ? p + (1 + extra - p) * smooth(0.5, peak, p)
      : 1 + extra * (1 - smooth(peak, 1, p));
    return Math.sign(progress) * snapped;
  }

  function unit(vector) {
    const size = length(vector) || 1;
    return [vector[0] / size, vector[1] / size, vector[2] / size];
  }

  function cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }

  // Key light from the upper left front, in camera space.
  const LIGHT = unit([-0.3, -0.8, 0.52]);
  const HALF_VECTOR = unit([LIGHT[0], LIGHT[1], LIGHT[2] + 1]);

  // Row-major 3x3 matrices.
  function multiply(a, b) {
    const out = new Array(9);
    for (let row = 0; row < 3; row++) {
      for (let column = 0; column < 3; column++) {
        out[row * 3 + column] = a[row * 3] * b[column] + a[row * 3 + 1] * b[3 + column] + a[row * 3 + 2] * b[6 + column];
      }
    }
    return out;
  }

  function apply(matrix, vector) {
    return [
      matrix[0] * vector[0] + matrix[1] * vector[1] + matrix[2] * vector[2],
      matrix[3] * vector[0] + matrix[4] * vector[1] + matrix[5] * vector[2],
      matrix[6] * vector[0] + matrix[7] * vector[1] + matrix[8] * vector[2]
    ];
  }

  // The former CSS orbit: rotateX(pitch) rotateY(yaw) around the cube centre.
  function viewMatrix(yaw, pitch) {
    const cy = Math.cos(yaw * DEG), sy = Math.sin(yaw * DEG);
    const cp = Math.cos(pitch * DEG), sp = Math.sin(pitch * DEG);
    return [cy, 0, sy, sp * sy, cp, -sp * cy, -cp * sy, sp, cp * cy];
  }

  // Same handedness as Moves.rotatePoint, so layers turn the way the facelets permute.
  function turnMatrix(axis, degrees) {
    const cos = Math.cos(degrees * DEG), sin = Math.sin(degrees * DEG);
    if (axis === 'X') return [1, 0, 0, 0, cos, -sin, 0, sin, cos];
    if (axis === 'Y') return [cos, 0, sin, 0, 1, 0, -sin, 0, cos];
    return [cos, -sin, 0, sin, cos, 0, 0, 0, 1];
  }

  function createModel() {
    const pieces = [];
    const byPosition = new Map();
    for (const x of LAYERS) {
      for (const y of LAYERS) {
        for (const z of LAYERS) {
          if (x === 0 && y === 0 && z === 0) continue;
          const piece = { position: [x, y, z], slots: [-1, -1, -1, -1, -1, -1] };
          byPosition.set(x + ',' + y + ',' + z, piece);
          pieces.push(piece);
        }
      }
    }
    // Facelet index -> outward face of its piece; the renderer draws exactly this mapping.
    const stickerFaces = Moves.stickers.map((sticker, index) => {
      const face = FACE_LIST.find(entry => entry.letter === sticker.letter).index;
      byPosition.get(sticker.position.join(',')).slots[face] = index;
      return face;
    });
    return { pieces, stickerFaces };
  }

  // Unit rounded square (half size 1) sampled with four points per corner.
  function roundedOutline(corner) {
    const points = [];
    const corners = [[1, 1, 0], [-1, 1, 90], [-1, -1, 180], [1, -1, 270]];
    for (const [sx, sy, start] of corners) {
      for (let step = 0; step <= 3; step++) {
        const angle = (start + step * 30) * DEG;
        points.push([sx * (1 - corner) + corner * Math.cos(angle), sy * (1 - corner) + corner * Math.sin(angle)]);
      }
    }
    return points;
  }

  const OUTLINES = new Map();
  function outlineFor(corner) {
    const key = Math.round(clamp(corner, 0, 1) * 100);
    if (!OUTLINES.has(key)) OUTLINES.set(key, roundedOutline(key / 100));
    return OUTLINES.get(key);
  }

  // Interior point shared by two convex screen polygons, or null when they do not overlap.
  function overlapSample(subject, clip) {
    let area = 0;
    for (let i = 0; i < clip.length; i++) {
      const p = clip[i], q = clip[(i + 1) % clip.length];
      area += p[0] * q[1] - q[0] * p[1];
    }
    const winding = area < 0 ? -1 : 1;
    let output = subject;
    for (let i = 0; i < clip.length && output.length; i++) {
      const p = clip[i], q = clip[(i + 1) % clip.length];
      const side = point => winding * ((q[0] - p[0]) * (point[1] - p[1]) - (q[1] - p[1]) * (point[0] - p[0]));
      const crossing = (a, b) => {
        const first = side(a), second = side(b);
        const t = first / (first - second);
        return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      };
      const input = output;
      output = [];
      let previous = input[input.length - 1], previousSide = side(previous);
      for (const current of input) {
        const currentSide = side(current);
        if (currentSide > 0) {
          if (previousSide <= 0) output.push(crossing(previous, current));
          output.push(current);
        } else if (previousSide > 0) {
          output.push(crossing(previous, current));
        }
        previous = current;
        previousSide = currentSide;
      }
    }
    if (output.length < 3) return null;
    let twice = 0, x = 0, y = 0;
    for (let i = 0; i < output.length; i++) {
      const p = output[i], q = output[(i + 1) % output.length];
      twice += p[0] * q[1] - q[0] * p[1];
      x += p[0];
      y += p[1];
    }
    return Math.abs(twice) > 0.2 ? [x / output.length, y / output.length] : null;
  }

  // Monotone chain over a handful of projected corners.
  function convexHull(points) {
    const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const half = list => {
      const out = [];
      for (const point of list) {
        while (out.length >= 2 && turn(out[out.length - 2], out[out.length - 1], point) <= 0) out.pop();
        out.push(point);
      }
      return out;
    };
    const sorted = points.slice().sort((p, q) => p[0] - q[0] || p[1] - q[1]);
    const lower = half(sorted), upper = half(sorted.slice().reverse());
    return lower.slice(0, -1).concat(upper.slice(0, -1));
  }

  // Projects every visible piece face for the current camera and turn. Groups are ordered far
  // to near along the turn axis; faces inside a group use an exact painter's order.
  function buildFrame(model, setup) {
    const size = setup.unit, width = setup.width, height = setup.height, turn = setup.turn;
    const gap = size * 0.045;
    const half = size / 2 - gap / 2;
    const distance = CAMERA_DISTANCE * size;
    const centerX = width / 2;
    const centerY = height * STAGE_Y;
    const view = viewMatrix(setup.yaw, setup.pitch);
    const movingFrame = turn ? multiply(view, turnMatrix(turn.axis, turn.angle)) : view;
    const moving = new Set(turn ? turn.layers : []);
    const axisIndex = turn ? AXIS_INDEX[turn.axis] : 0;

    const project = point => {
      const scale = distance / (distance - point[2]);
      return [centerX + point[0] * scale, centerY + point[1] * scale];
    };
    // Distance along the viewing ray to a face plane; larger means farther away.
    const depthAt = (face, x, y) => (face.normal[2] * distance - face.plane) /
      (face.normal[2] * distance - face.normal[0] * (x - centerX) - face.normal[1] * (y - centerY));
    // Two faces never intersect in 3D, so wherever they overlap on screen one is wholly in
    // front. Sampling that overlap gives an exact order instead of a centroid guess. The
    // sort places the farther face first so it is painted underneath.
    function compare(a, b) {
      if (a.maxX <= b.minX || b.maxX <= a.minX || a.maxY <= b.minY || b.maxY <= a.minY) return b.depth - a.depth;
      const sample = overlapSample(a.corners, b.corners);
      return sample ? depthAt(b, sample[0], sample[1]) - depthAt(a, sample[0], sample[1]) : b.depth - a.depth;
    }

    const groups = [];
    if (!turn) groups.push({ moving: false, layers: LAYERS.slice(), faces: [] });
    else for (const layer of LAYERS) {
      const last = groups[groups.length - 1];
      if (last && last.moving === moving.has(layer)) last.layers.push(layer);
      else groups.push({ moving: moving.has(layer), layers: [layer], faces: [] });
    }

    const stickers = new Array(Moves.stickers.length).fill(null);
    model.pieces.forEach((piece, pieceIndex) => {
      const group = turn ? groups.find(item => item.layers.includes(piece.position[axisIndex])) : groups[0];
      const frame = group.moving ? movingFrame : view;
      const origin = piece.position.map(value => value * size);
      for (let face = 0; face < 6; face++) {
        const normal = apply(frame, NORMALS[face]);
        const centre = apply(frame, origin.map((value, i) => value + NORMALS[face][i] * half));
        // Back-face culling against the camera at (0, 0, distance).
        if (normal[0] * centre[0] + normal[1] * centre[1] + normal[2] * (centre[2] - distance) >= 0) continue;
        const right = apply(frame, BASIS[face][0]);
        const up = apply(frame, BASIS[face][1]);
        const at = (a, b, extent) => project([
          centre[0] + (a * right[0] + b * up[0]) * extent,
          centre[1] + (a * right[1] + b * up[1]) * extent,
          centre[2] + (a * right[2] + b * up[2]) * extent
        ]);
        const corners = [at(-1, -1, half), at(1, -1, half), at(1, 1, half), at(-1, 1, half)];
        const slot = piece.slots[face];
        const light = Math.max(0, dot(normal, LIGHT));
        group.faces.push({
          piece: pieceIndex, face, corners,
          sticker: slot < 0 ? null : { slot, outline: outlineFor(setup.corner).map(([a, b]) => at(a, b, half * (1 - 2 * setup.inset))) },
          normal, plane: dot(normal, centre), depth: distance - centre[2],
          minX: Math.min(corners[0][0], corners[1][0], corners[2][0], corners[3][0]),
          maxX: Math.max(corners[0][0], corners[1][0], corners[2][0], corners[3][0]),
          minY: Math.min(corners[0][1], corners[1][1], corners[2][1], corners[3][1]),
          maxY: Math.max(corners[0][1], corners[1][1], corners[2][1], corners[3][1]),
          shade: Math.min(1, 0.83 + 0.18 * light), bodyShade: 0.68 + 0.32 * light
        });
        if (slot >= 0) stickers[slot] = project(centre);
      }
    });
    groups.forEach(group => group.faces.sort(compare));

    if (turn) {
      // Layers are slabs stacked along the turn axis, so the slab holding the camera is
      // always nearest and the others follow in order away from it. The camera sits at
      // view transposed times (0, 0, distance) in cube space.
      const camera = [view[6], view[7], view[8]].map(value => value * distance);
      const bounds = group => [
        (Math.min(...group.layers) - 0.5) * size + gap / 2,
        (Math.max(...group.layers) + 0.5) * size - gap / 2
      ];
      const span = group => {
        const [low, high] = bounds(group);
        const at = camera[axisIndex];
        return at < low ? low - at : at > high ? at - high : 0;
      };
      groups.sort((a, b) => span(b) - span(a));
      // Silhouette of the turning slab, lit up as one shape by the step guide.
      const slab = groups.find(group => group.moving);
      const [low, high] = bounds(slab);
      const across = 1.5 * size - gap / 2;
      const corners = [];
      for (const along of [low, high]) {
        for (const b of [-across, across]) {
          for (const c of [-across, across]) {
            const point = [0, 0, 0];
            point[axisIndex] = along;
            point[(axisIndex + 1) % 3] = b;
            point[(axisIndex + 2) % 3] = c;
            corners.push(project(apply(movingFrame, point)));
          }
        }
      }
      slab.hull = convexHull(corners);
    }

    return { groups, stickers, compare };
  }

  // Direction cue for a turn. A curved arrow rides on the turning face while that face looks
  // toward the viewer; otherwise a straight arrow follows the moving lane on the most frontal
  // side face, so every move stays readable from any camera angle.
  function buildGuide(setup) {
    const size = setup.unit, turn = setup.turn;
    const distance = CAMERA_DISTANCE * size;
    const centerX = setup.width / 2;
    const centerY = setup.height * STAGE_Y;
    const view = viewMatrix(setup.yaw, setup.pitch);
    const frame = turn.angle ? multiply(view, turnMatrix(turn.axis, turn.angle)) : view;
    const place = point => {
      const moved = apply(frame, point);
      const scale = distance / (distance - moved[2]);
      return [centerX + moved[0] * scale, centerY + moved[1] * scale];
    };
    const facing = entry => {
      const normal = apply(frame, entry.normal);
      const centre = apply(frame, entry.normal.map(value => value * 1.5 * size));
      const toCamera = [-centre[0], -centre[1], distance - centre[2]];
      return dot(normal, toCamera) / (length(normal) * length(toCamera));
    };
    const add = (a, b, scale) => a.map((value, i) => value + b[i] * scale);
    // Arrowhead: tip ahead of the line end, wide base just behind it.
    const head = (end, tangent, across) => [
      add(end, tangent, size * 0.24),
      add(add(end, tangent, -size * 0.1), across, size * 0.17),
      add(add(end, tangent, -size * 0.1), across, -size * 0.17)
    ].map(place);

    const arc = entry => {
      const centre = entry.normal.map(value => value * 1.5 * size);
      const right = BASIS[entry.index][0], up = BASIS[entry.index][1];
      // Seen from outside the face the turn is clockwise when its sign matches the face side.
      const clockwise = turn.direction * entry.side > 0;
      const at = degrees => {
        const angle = degrees * DEG;
        return centre.map((value, i) => value + (Math.cos(angle) * right[i] + Math.sin(angle) * up[i]) * size * 0.98);
      };
      const points = [];
      for (let step = 0; step <= 28; step++) {
        points.push(place(at(clockwise ? 150 - 150 * step / 28 : 30 + 150 * step / 28)));
      }
      // Either sweep ends at the side of the ring, still heading downward.
      const end = at(clockwise ? 0 : 180);
      return { kind: 'arc', face: entry.index, points, head: head(end, up.map(value => -value), unit(add(end, centre, -1))) };
    };

    const lane = entry => {
      const axis = AXIS_VECTOR[turn.axis];
      const offset = turn.layers.reduce((sum, value) => sum + value, 0) / turn.layers.length * size;
      const centre = entry.normal.map((value, i) => value * 1.5 * size + axis[i] * offset);
      // Stickers slide along this tangent, toward wherever the layer is being turned.
      const tangent = unit(derivative(centre, turn.axis)).map(value => value * turn.direction);
      const reach = size * (turn.layers.length === 3 ? 0.8 : 0.68);
      const end = add(centre, tangent, reach);
      return {
        kind: 'lane', face: entry.index,
        points: [place(add(centre, tangent, -reach)), place(end)],
        head: head(end, tangent, unit(cross(entry.normal, tangent)))
      };
    };

    const turning = FACE_LIST.find(entry => entry.axis === turn.axis && turn.layers.length < 3 && turn.layers.includes(entry.side));
    let shape = null;
    if (turning && facing(turning) > 0.2) shape = arc(turning);
    else {
      const best = FACE_LIST.filter(entry => entry.axis !== turn.axis)
        .map(entry => ({ entry, value: facing(entry) }))
        .sort((a, b) => b.value - a.value)[0];
      if (best && best.value > 0.2) shape = lane(best.entry);
    }
    return shape;
  }

  // Velocity of a point under a positive turn about the axis, following Moves.rotatePoint.
  function derivative(point, axis) {
    if (axis === 'X') return [0, -point[2], point[1]];
    if (axis === 'Y') return [point[2], 0, -point[0]];
    return [-point[1], point[0], 0];
  }

  // [r, g, b, a] from a hex or rgb()/rgba() colour in either syntax; alpha defaults to 1.
  function parseColor(value) {
    if (typeof value !== 'string') return null;
    const text = value.trim();
    const hex = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(text);
    if (hex) {
      let digits = hex[1];
      if (digits.length === 3) digits = digits.split('').map(char => char + char).join('');
      const channels = [0, 2, 4].map(offset => parseInt(digits.slice(offset, offset + 2), 16));
      return channels.concat(digits.length === 8 ? Math.round(parseInt(digits.slice(6, 8), 16) / 255 * 1000) / 1000 : 1);
    }
    const rgb = /^rgba?\(\s*([\d.]+)\s*[, ]\s*([\d.]+)\s*[, ]\s*([\d.]+)\s*(?:[,/]\s*([\d.]+)\s*)?\)$/i.exec(text);
    return rgb ? [Number(rgb[1]), Number(rgb[2]), Number(rgb[3]), rgb[4] === undefined ? 1 : Number(rgb[4])] : null;
  }

  // Flat stand-in for gradient bodies such as the carbon skin: the mean of every colour stop.
  function averageColor(value, fallback) {
    const colors = (String(value || '').match(/#[0-9a-f]{3,6}\b|rgba?\([^)]*\)/gi) || []).map(parseColor).filter(Boolean);
    if (!colors.length) return parseColor(value) || fallback;
    return [0, 1, 2].map(index => Math.round(colors.reduce((sum, color) => sum + color[index], 0) / colors.length));
  }

  // First inset ring of a CSS box-shadow: how every skin outlines its stickers.
  function parseRing(value) {
    const match = /inset 0 0 0 ([\d.]+)px\s+(#[0-9a-f]{3,8}|rgba?\([^)]*\))/i.exec(String(value || ''));
    const color = match ? parseColor(match[2]) : null;
    return color ? { width: Number(match[1]), color } : { width: 1, color: [0, 0, 0, 0.14] };
  }

  function parseBorder(value) {
    const match = /^([\d.]+)px\s+(?:solid\s+)?(#[0-9a-f]{3,8}|rgba?\([^)]*\))$/i.exec(String(value || '').trim());
    const color = match ? parseColor(match[2]) : null;
    return color ? { width: Number(match[1]), color } : null;
  }

  function percent(value, fallback) {
    const parsed = parseFloat(value);
    return Number.isFinite(parsed) ? parsed / 100 : fallback;
  }

  const rgba = (color, alpha) => 'rgba(' + color[0] + ',' + color[1] + ',' + color[2] + ',' + alpha + ')';

  function createScene(host) {
    const doc = host.ownerDocument;
    const win = doc.defaultView || root;
    const canvas = doc.createElement('canvas');
    canvas.className = 'formula-cube-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    host.append(canvas);
    const context = canvas.getContext ? canvas.getContext('2d') : null;
    const model = createModel();
    const media = typeof win.matchMedia === 'function' ? win.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
    const shown = { facelets: Moves.solved, colorAttr: 'formulaColor', hint: null, turn: null };
    const camera = { yaw: HOME.yaw, pitch: HOME.pitch };
    const velocity = { yaw: 0, pitch: 0 };
    const colourCache = new Map();
    const turns = [];
    let turnStart = 0;
    let pitchRaw = HOME.pitch, drag = null, motion = null, settle = null, observing = false;
    let frame = 0, lastTime = 0, dirty = true, width = 0, height = 0, ratio = 1, size = 40;
    let palette = null, hintStarted = 0, hintKey = '', stickerScreen = [];

    function fit() {
      const rect = host.getBoundingClientRect();
      const next = Math.min(win.devicePixelRatio || 1, 3);
      if (rect.width === width && rect.height === height && next === ratio) return;
      width = rect.width;
      height = rect.height;
      ratio = next;
      canvas.width = Math.max(1, Math.round(width * ratio));
      canvas.height = Math.max(1, Math.round(height * ratio));
      size = Math.max(18, Math.min(width, height) * 0.158);
    }

    // Skins and themes stay in CSS custom properties; the canvas only reads them.
    function readPalette() {
      const computed = win.getComputedStyle(host);
      const variable = name => computed.getPropertyValue(name).trim();
      const color = (name, fallback) => parseColor(variable(name)) || fallback;
      const theme = doc.documentElement.getAttribute('data-theme');
      const skin = doc.documentElement.getAttribute('data-cube-skin');
      palette = {
        stickers: {
          w: color('--cube-w', [244, 243, 237]), y: color('--cube-y', [248, 215, 70]),
          g: color('--cube-g', [51, 192, 131]), b: color('--cube-b', [64, 131, 237]),
          r: color('--cube-r', [237, 81, 73]), o: color('--cube-o', [246, 138, 50])
        },
        body: averageColor(variable('--cube-body-bg'), [29, 34, 43]),
        border: parseBorder(variable('--cube-body-border')),
        inset: percent(variable('--cube-sticker-inset'), 0.08),
        corner: percent(variable('--cube-sticker-radius'), 0.12) * 2,
        outline: parseRing(variable('--cube-sticker-shadow')),
        stage: color('--panel', [255, 255, 255]),
        ink: color('--accent-fill', [17, 24, 39]),
        accent: color('--accent', [29, 78, 216]),
        shadow: theme === 'dark' ? [0, 0, 0, 0.66] : theme === 'warm' ? [44, 36, 27, 0.27] : [15, 23, 42, 0.23],
        light: theme === 'warm' ? [255, 247, 224] : theme === 'dark' ? [224, 236, 255] : [255, 255, 255],
        gloss: ({ stickerless: 0.24, white: 0.18, carbon: 0.1, pastel: 0.14, contrast: 0.12 })[skin] || 0.2
      };
      colourCache.clear();
    }

    // Colours are shaded by face lighting and, during a guided turn, faded toward the stage.
    function styled(rgb, factor, fade) {
      const key = ((rgb[0] * 256 + rgb[1]) * 256 + rgb[2]) * 4096 + Math.round(factor * 63) * 64 + Math.round(fade * 63);
      let value = colourCache.get(key);
      if (!value) {
        // parseColor returns RGBA, whereas fallback colours can be plain RGB. Only
        // blend the three colour channels so a missing alpha never becomes NaN.
        value = 'rgb(' + rgb.slice(0, 3).map((channel, index) =>
          clamp(Math.round((channel + (palette.stage[index] - channel) * fade) * factor), 0, 255)).join(',') + ')';
        if (colourCache.size > 4096) colourCache.clear();
        colourCache.set(key, value);
      }
      return value;
    }

    function trace(points) {
      context.beginPath();
      points.forEach(([x, y], index) => index ? context.lineTo(x, y) : context.moveTo(x, y));
      context.closePath();
    }

    function drawShadow(groups) {
      if (typeof context.createRadialGradient !== 'function') return;
      // Track the projected footprint including the moving slab. The shadow follows the
      // lowest edge while its width responds to the silhouette as the camera orbits.
      let left = width, right = 0, bottom = 0;
      for (const group of groups) {
        for (const face of group.faces) {
          left = Math.min(left, face.minX);
          right = Math.max(right, face.maxX);
          bottom = Math.max(bottom, face.maxY);
        }
      }
      const rx = (right - left) * 0.51;
      const ry = size * (0.36 + 0.17 * Math.abs(Math.sin(camera.pitch * DEG)));
      const shadow = palette.shadow;
      const gradient = context.createRadialGradient(0, 0, 0, 0, 0, 1);
      gradient.addColorStop(0, rgba(shadow, shadow[3]));
      gradient.addColorStop(0.32, rgba(shadow, shadow[3] * 0.63));
      gradient.addColorStop(0.72, rgba(shadow, shadow[3] * 0.14));
      gradient.addColorStop(1, rgba(shadow, 0));
      context.save();
      context.translate((left + right) / 2 + size * 0.12, Math.min(bottom - size * 0.06, height - ry));
      context.scale(rx, ry);
      context.fillStyle = gradient;
      context.beginPath();
      context.arc(0, 0, 1, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }

    // Soft halo around the turning slab. Its fill only shows through the seams between
    // pieces, where the real cube shows plastic anyway, before the slab's faces cover it.
    function drawGlow(hull, strength) {
      if (!hull || hull.length < 3) return;
      context.save();
      trace(hull);
      context.shadowColor = rgba(palette.accent, 0.62 * strength);
      context.shadowBlur = (7 + 9 * strength) * ratio;
      context.fillStyle = styled(palette.body, 0.8, 0);
      context.fill();
      context.restore();
    }

    // Crisp rim around the slab to turn, drawn over nothing but its own faces.
    function drawOutline(hull, strength) {
      if (!hull || hull.length < 3) return;
      context.save();
      context.lineJoin = 'round';
      context.strokeStyle = rgba(palette.accent, 0.9 * strength);
      context.lineWidth = Math.max(2, size * 0.055);
      trace(hull);
      context.stroke();
      context.restore();
    }

    function drawFace(face, fade) {
      const body = styled(palette.body, face.bodyShade, fade);
      trace(face.corners);
      context.fillStyle = body;
      context.strokeStyle = body;
      // The half-pixel stroke grows each face a hair so shared edges never show cracks.
      context.lineWidth = 0.5;
      context.fill();
      context.stroke();
      if (palette.border) {
        context.lineWidth = palette.border.width;
        context.strokeStyle = rgba(palette.border.color, palette.border.color[3] * (1 - fade));
        context.stroke();
      }
      if (face.sticker) {
        const key = STICKER_VARS[shown.colorAttr][shown.facelets[face.sticker.slot]];
        context.fillStyle = styled(palette.stickers[key] || [0, 0, 0], face.shade, fade);
        trace(face.sticker.outline);
        context.fill();
        // Reuse the sticker path. The key light glances across the bevel and brightens
        // when the face normal bisects the light and view directions.
        if (typeof context.createLinearGradient === 'function') {
          const glint = Math.pow(Math.max(0, dot(face.normal, HALF_VECTOR)), 12);
          const strength = palette.gloss * (0.52 + glint) * (1 - fade);
          const dx = (face.maxX - face.minX) * 0.33;
          const sheen = context.createLinearGradient(face.minX + dx, face.minY, face.maxX - dx, face.maxY);
          sheen.addColorStop(0, rgba(palette.light, strength));
          // Keep the middle clear so the skin's own colour remains easy to read.
          sheen.addColorStop(0.2, rgba(palette.light, strength * 0.52));
          sheen.addColorStop(0.38, rgba(palette.light, 0));
          sheen.addColorStop(0.66, rgba(palette.shadow, 0));
          sheen.addColorStop(1, rgba(palette.shadow, 0.08 * (1 - fade)));
          context.fillStyle = sheen;
          context.fill();
        }
        // Clipping keeps the skin's inset ring on the inside of the sticker.
        context.save();
        context.clip();
        context.lineWidth = palette.outline.width * 2;
        context.strokeStyle = rgba(palette.outline.color, palette.outline.color[3] * (1 - fade));
        context.stroke();
        context.restore();
      }
    }

    function drawArrow(shape, alpha) {
      const weight = Math.max(2.4, size * 0.085);
      const halo = rgba(palette.stage, 0.92);
      const ink = styled(palette.ink, 1, 0);
      const line = () => {
        context.beginPath();
        shape.points.forEach(([x, y], index) => index ? context.lineTo(x, y) : context.moveTo(x, y));
      };
      context.save();
      context.globalAlpha = alpha;
      context.lineCap = 'round';
      context.lineJoin = 'round';
      context.strokeStyle = halo;
      context.lineWidth = weight + 3;
      line();
      context.stroke();
      trace(shape.head);
      context.stroke();
      context.strokeStyle = ink;
      context.lineWidth = weight;
      line();
      context.stroke();
      context.fillStyle = ink;
      trace(shape.head);
      context.fill();
      context.restore();
    }

    function piecesIn(turn) {
      return model.pieces.filter(piece => turn.layers.includes(piece.position[AXIS_INDEX[turn.axis]])).length;
    }

    function publish(guide) {
      const turn = shown.turn;
      canvas.dataset.yaw = camera.yaw.toFixed(2);
      canvas.dataset.pitch = camera.pitch.toFixed(2);
      canvas.dataset.turnAxis = turn ? turn.axis : '';
      canvas.dataset.turnAngle = turn ? turn.angle.toFixed(2) : '';
      canvas.dataset.turnPieces = turn ? String(piecesIn(turn)) : '';
      canvas.dataset.guide = guide && guide.shape ? [guide.axis, guide.layers.join(''), guide.direction].join(':') : '';
      canvas.dataset.motion = motion || '';
    }

    // A turn only guides when a hint was armed first, which keeps blind practice blind.
    function guidance(now, setup) {
      const turn = shown.turn;
      if (turn) {
        if (!turn.guided) return null;
        const progress = Math.abs(turn.progress);
        const direction = Math.sign(turn.degrees * turn.progress) || Math.sign(turn.degrees);
        return {
          axis: turn.axis, layers: turn.layers, direction,
          shape: buildGuide(Object.assign({}, setup, { turn: { axis: turn.axis, layers: turn.layers, direction, angle: turn.angle } })),
          alpha: 1 - smooth(0.12, 0.5, progress),
          focus: Math.max(0, Math.min(1, progress * 5, (1 - progress) * 5)),
          glow: 1 - smooth(0.5, 1, progress),
          outline: 1 - smooth(0.45, 0.9, progress)
        };
      }
      if (!shown.hint) return null;
      const direction = Math.sign(shown.hint.degrees);
      const alpha = media.matches ? 1 : clamp((now - hintStarted) / 220, 0, 1);
      return {
        axis: shown.hint.axis, layers: shown.hint.layers, direction,
        shape: buildGuide(Object.assign({}, setup, { turn: Object.assign({ direction, angle: 0 }, shown.hint) })),
        alpha, focus: 0, glow: 0.9 * alpha, outline: 0.85 * alpha
      };
    }

    function draw(now) {
      fit();
      if (!context || !width || !height) return;
      if (!palette) readPalette();
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);
      context.miterLimit = 2;
      const setup = { unit: size, width, height, yaw: camera.yaw, pitch: camera.pitch, inset: palette.inset, corner: palette.corner, turn: shown.turn };
      const guide = guidance(now, setup);
      // A hint at rest is laid out as a turn of zero degrees, so the slab to turn gets the
      // same grouping, silhouette and lighting as while it moves.
      const focus = guide && guide.shape && !shown.turn ? { axis: guide.axis, layers: guide.layers, angle: 0 } : null;
      const result = buildFrame(model, focus ? Object.assign({}, setup, { turn: focus }) : setup);
      const fade = guide ? 0.36 * guide.focus : 0;
      const nearest = result.groups.length - 1;
      drawShadow(result.groups);
      result.groups.forEach((group, index) => {
        if (group.moving && guide && guide.glow > 0) drawGlow(group.hull, guide.glow);
        group.faces.forEach(face => drawFace(face, group.moving ? 0 : fade));
        // Traced on top only when nothing can cover the slab, so the outline never lies.
        if (group.moving && guide && guide.outline > 0 && index === nearest) drawOutline(group.hull, guide.outline);
      });
      if (guide && guide.shape && guide.alpha > 0) drawArrow(guide.shape, guide.alpha);
      stickerScreen = result.stickers;
      publish(guide);
    }

    function requestFrame() {
      if (!frame) frame = win.requestAnimationFrame(tick);
    }

    function setTurn(rotation, progress, guided) {
      const { axis, layers, degrees } = rotation;
      // A system setting change can arrive during an externally driven formula step.
      // Land immediately and leave the logical permutation to the caller's show().
      if (media.matches) progress = Math.sign(progress);
      const angle = degrees * magneticSnap(progress, degrees);
      shown.turn = { axis, layers, degrees, angle, progress, guided };
    }

    function landTurns() {
      if (!turns.length) return;
      shown.facelets = turns[turns.length - 1].after;
      shown.turn = null;
      turns.length = 0;
    }

    // Use absolute packet times, carrying spare frame time into the next turn. This
    // avoids adding a frame of latency to every packet on a 10 turns/sec stream.
    function advanceTurns(now) {
      if (media.matches || doc.hidden) return landTurns();
      while (turns.length) {
        const next = turns[0];
        const start = Math.max(next.arrived, turnStart);
        if (now < start + next.duration) {
          setTurn(next.rotation, smooth(0, next.duration, now - start), false);
          return;
        }
        shown.facelets = next.after;
        shown.turn = null;
        turnStart = start + next.duration;
        turns.shift();
      }
    }

    // State changes paint at once, so the canvas never lags a frame behind the scene state.
    // Camera, queued turns and hint fades share a single animation frame.
    function paint() {
      dirty = false;
      draw(win.performance.now());
    }

    function refresh() {
      dirty = true;
      requestFrame();
    }

    function tick(now) {
      frame = 0;
      const dt = Math.min(0.05, lastTime ? (now - lastTime) / 1000 : 1 / 60);
      lastTime = now;
      let active = false;
      if (motion === 'inertia') {
        camera.yaw += velocity.yaw * dt;
        pitchRaw += velocity.pitch * dt;
        camera.pitch = softPitch(pitchRaw);
        if (Math.abs(camera.pitch) >= 77.5) velocity.pitch = 0;
        const decay = Math.exp(-dt * INERTIA);
        velocity.yaw *= decay;
        velocity.pitch *= decay;
        active = Math.hypot(velocity.yaw, velocity.pitch) >= 6;
        if (!active) motion = null;
        dirty = true;
      } else if (motion === 'settle' && settle) {
        const k = Math.min(1, (now - settle.started) / 340);
        const eased = 1 - Math.pow(1 - k, 3);
        camera.yaw = settle.yaw + settle.delta * eased;
        camera.pitch = settle.pitch + settle.pitchDelta * eased;
        pitchRaw = camera.pitch;
        if (k >= 1) {
          motion = null;
          camera.yaw = HOME.yaw;
          camera.pitch = HOME.pitch;
          pitchRaw = HOME.pitch;
        } else active = true;
        dirty = true;
      }
      if (turns.length) {
        advanceTurns(now);
        active = active || turns.length > 0;
        dirty = true;
      }
      // A hint fades in briefly; nothing keeps animating once the cube rests.
      if (shown.hint && !shown.turn && !media.matches && now - hintStarted < 240) {
        active = true;
        dirty = true;
      }
      if (dirty) {
        draw(now);
        dirty = false;
      }
      if (active) requestFrame();
    }

    // Resistance grows toward the poles instead of stopping dead at a clamp.
    function softPitch(value) {
      const over = Math.abs(value) - 70;
      return over <= 0 ? value : Math.sign(value) * (70 + 8 * (1 - Math.exp(-over / 10)));
    }

    function orbit(yaw, pitch) {
      camera.yaw = yaw;
      camera.pitch = pitch;
      paint();
    }

    host.addEventListener('pointerdown', event => {
      if (drag || (event.pointerType === 'mouse' && event.button !== 0) || event.isPrimary === false) return;
      motion = null;
      settle = null;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, yaw: camera.yaw, pitch: camera.pitch, samples: [{ t: event.timeStamp, x: event.clientX, y: event.clientY }] };
      try { host.setPointerCapture(event.pointerId); } catch (err) { /* capture is a nicety */ }
    });

    host.addEventListener('pointermove', event => {
      if (!drag || drag.id !== event.pointerId) return;
      const events = typeof event.getCoalescedEvents === 'function' ? event.getCoalescedEvents() : [];
      for (const sample of events.length ? events : [event]) {
        drag.samples.push({ t: sample.timeStamp, x: sample.clientX, y: sample.clientY });
      }
      if (drag.samples.length > 12) drag.samples.splice(0, drag.samples.length - 12);
      orbit(drag.yaw + (event.clientX - drag.x) * SENSITIVITY, softPitch(drag.pitch - (event.clientY - drag.y) * SENSITIVITY));
    });

    function endDrag(event, cancelled) {
      if (!drag || drag.id !== event.pointerId) return;
      const samples = drag.samples;
      drag = null;
      pitchRaw = camera.pitch;
      if (cancelled || media.matches) return;
      // Only the last 100 ms of the gesture counts, so a pause before lifting never drifts.
      const recent = samples.filter(sample => sample.t >= event.timeStamp - 100);
      const first = recent[0], last = recent[recent.length - 1];
      if (!first || first === last) return;
      const seconds = Math.max((last.t - first.t) / 1000, 0.001);
      const yawSpeed = (last.x - first.x) / seconds * SENSITIVITY;
      const pitchSpeed = -(last.y - first.y) / seconds * SENSITIVITY;
      const speed = Math.hypot(yawSpeed, pitchSpeed);
      // A tap or a finger that barely moved should settle where it is, not glide.
      if (speed < 25 || Math.hypot(last.x - first.x, last.y - first.y) < 6) return;
      const scale = Math.min(1, MAX_SPEED / speed);
      velocity.yaw = yawSpeed * scale;
      velocity.pitch = pitchSpeed * scale;
      motion = 'inertia';
      lastTime = 0;
      requestFrame();
    }

    host.addEventListener('pointerup', event => endDrag(event, false));
    host.addEventListener('pointercancel', event => endDrag(event, true));
    host.addEventListener('lostpointercapture', event => endDrag(event, true));
    // Belt and braces for WebViews that ignore touch-action: once an orbit owns the gesture
    // the browser's own pan is cancelled too, so the page never scrolls under the cube.
    host.addEventListener('touchmove', event => { if (drag) event.preventDefault(); }, { passive: false });
    host.addEventListener('contextmenu', event => event.preventDefault());

    host.addEventListener('keydown', event => {
      const turns = { ArrowLeft: [0, -12], ArrowRight: [0, 12], ArrowUp: [-12, 0], ArrowDown: [12, 0] };
      const turn = turns[event.key];
      if (!turn) return;
      event.preventDefault();
      motion = null;
      pitchRaw = clamp(pitchRaw + turn[0], -78, 78);
      orbit(camera.yaw + turn[1], pitchRaw);
    });

    win.addEventListener('resize', refresh);
    if (typeof win.ResizeObserver === 'function') new win.ResizeObserver(refresh).observe(host);
    if (typeof win.MutationObserver === 'function') {
      observing = true;
      new win.MutationObserver(() => { palette = null; refresh(); })
        .observe(doc.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-cube-skin'] });
    }

    const scene = {
      show(facelets, colorAttr) {
        turns.length = 0;
        if (typeof facelets === 'string' && facelets.length === Moves.stickers.length) shown.facelets = facelets;
        if (STICKER_VARS[colorAttr]) shown.colorAttr = colorAttr;
        shown.turn = null;
        if (palette && !observing) palette = null;
        paint();
      },
      rotate(rotation, progress) {
        turns.length = 0;
        const guided = shown.turn ? shown.turn.guided : !!shown.hint;
        setTurn(rotation, progress, guided);
        paint();
      },
      // One notation token per packet. Invalid input leaves the stream untouched.
      // show() and rotate() take over from the last landed state, discarding pending
      // animation. flushTurns() commits every accepted token, including the active one.
      enqueueTurn(token, duration = 100) {
        if (!Number.isFinite(duration) || duration < 0) return false;
        let parsed;
        try { parsed = Moves.parseAlgorithm(token); } catch (err) { return false; }
        if (parsed.length !== 1) return false;
        const arrived = win.performance.now();
        const before = turns.length ? turns[turns.length - 1].after : shown.facelets;
        const after = Moves.apply(before, parsed[0]);
        if (!turns.length) {
          shown.hint = shown.turn = null;
          hintKey = '';
          turnStart = arrived;
        }
        // Fast-forward excess backlog without losing a permutation or growing the
        // queue when frames are suspended. Each packet already knows its final state.
        if (turns.length === MAX_PENDING_TURNS) {
          shown.facelets = turns.shift().after;
          shown.turn = null;
          turnStart = arrived;
        }
        turns.push({ after, arrived, duration, rotation: Moves.describe(parsed[0]) });
        if (!duration || media.matches || doc.hidden || !context || typeof win.requestAnimationFrame !== 'function') {
          scene.flushTurns();
        } else requestFrame();
        return true;
      },
      flushTurns() {
        if (turns.length) {
          landTurns();
          paint();
        }
        return shown.facelets;
      },
      guide(rotation) {
        const hint = rotation ? { axis: rotation.axis, layers: rotation.layers, degrees: rotation.degrees } : null;
        const key = hint ? [hint.axis, hint.layers.join(','), hint.degrees].join(':') : '';
        if (key !== hintKey) hintStarted = win.performance.now();
        hintKey = key;
        shown.hint = hint;
        if (hint && !media.matches) refresh();
        else paint();
      },
      resetCamera() {
        motion = null;
        settle = null;
        velocity.yaw = 0;
        velocity.pitch = 0;
        if (!width || media.matches) {
          camera.yaw = HOME.yaw;
          camera.pitch = HOME.pitch;
          pitchRaw = HOME.pitch;
          paint();
          return;
        }
        let delta = (HOME.yaw - camera.yaw) % 360;
        if (delta > 180) delta -= 360;
        if (delta < -180) delta += 360;
        settle = { yaw: camera.yaw, pitch: camera.pitch, delta, pitchDelta: HOME.pitch - camera.pitch, started: win.performance.now() };
        motion = 'settle';
        refresh();
      },
      inspect() {
        const turn = shown.turn;
        const round = value => Math.round(value * 1000) / 1000;
        return {
          camera: [round(camera.pitch), round(camera.yaw)],
          facelets: shown.facelets,
          colorAttr: shown.colorAttr,
          pendingTurns: turns.length,
          motion,
          turn: turn ? { axis: turn.axis, layers: turn.layers.slice(), angle: round(turn.angle), pieces: piecesIn(turn), guided: turn.guided } : null,
          hint: shown.hint ? { axis: shown.hint.axis, layers: shown.hint.layers.slice(), degrees: shown.hint.degrees } : null,
          stickers: Moves.stickers.map((sticker, index) => ({
            position: sticker.position.slice(), normal: sticker.normal.slice(), color: shown.facelets[index],
            screen: stickerScreen[index] ? stickerScreen[index].map(round) : null
          }))
        };
      }
    };
    const onMotionChange = () => {
      if (!media.matches) return;
      landTurns();
      if (shown.turn) setTurn(shown.turn, shown.turn.progress, shown.turn.guided);
      if (motion === 'settle') scene.resetCamera();
      else {
        motion = null;
        paint();
      }
    };
    if (typeof media.addEventListener === 'function') media.addEventListener('change', onMotionChange);
    else if (typeof media.addListener === 'function') media.addListener(onMotionChange);
    host.starCubeScene = scene;
    return scene;
  }

  const api = { HOME, STAGE_Y, AXIS_INDEX, STICKER_VARS, magneticSnap, viewMatrix, turnMatrix, multiply, apply, createModel, buildFrame, buildGuide, overlapSample, parseColor, parseRing, parseBorder, createScene };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.StarCubeCube3D = api;
})(typeof window !== 'undefined' ? window : globalThis);
