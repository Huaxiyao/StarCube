(function (root) {
  'use strict';

  var Moves = typeof module !== 'undefined' && module.exports
    ? require('./formula-moves.js')
    : root.StarCubeFormulaMoves;

  // WCA 标准打乱朝向（白顶绿前）：U=白(W), R=红(R), F=绿(G), D=黄(Y), L=橙(O), B=蓝(B)
  var WCA_SOLVED = 'WWWWWWWWWRRRRRRRRRGGGGGGGGGYYYYYYYYYOOOOOOOOOBBBBBBBBB';
  var FACE_NAMES = ['U', 'R', 'F', 'D', 'L', 'B'];
  var SUFFIXES = ['', "'", '2'];
  var BASE_MOVES = [];
  for (var fi = 0; fi < FACE_NAMES.length; fi++) {
    for (var si = 0; si < SUFFIXES.length; si++) {
      BASE_MOVES.push(FACE_NAMES[fi] + SUFFIXES[si]);
    }
  }
  // 面索引：0=U, 1=R, 2=F, 3=D, 4=L, 5=B；对面：U(0)<->D(3), R(1)<->L(4), F(2)<->B(5)
  var OPPOSITE_FACE = [3, 4, 5, 0, 1, 2];

  // 12 条棱块贴纸索引对（[主贴纸, 副贴纸]），顺序与 StarCubeFormulaMoves (URFDLB) 严格对齐
  var EDGES = [
    [28, 25], // 0: DF
    [32, 16], // 1: DR
    [34, 52], // 2: DB
    [30, 43], // 3: DL
    [23, 12], // 4: FR
    [21, 41], // 5: FL
    [48, 14], // 6: BR
    [50, 39], // 7: BL
    [7, 19],  // 8: UF
    [5, 10],  // 9: UR
    [1, 46],  // 10: UB
    [3, 37]   // 11: UL
  ];

  // 6 种 Cross 目标底色配置（相对于 WCA 白顶绿前打乱后的整体翻面动作）
  var COLOR_ORDER = ['W', 'Y', 'G', 'B', 'R', 'O'];
  var CROSS_COLORS = {
    W: { key: 'W', label: '白底', shortLabel: '白', setup: 'z2', setupMoves: ['z2'], orientation: '黄顶 / 绿前', hex: '#f4f3ed' },
    Y: { key: 'Y', label: '黄底', shortLabel: '黄', setup: '', setupMoves: [], orientation: '白顶 / 绿前', hex: '#f8d746' },
    G: { key: 'G', label: '绿底', shortLabel: '绿', setup: "x'", setupMoves: ["x'"], orientation: '蓝顶 / 白前', hex: '#33c083' },
    B: { key: 'B', label: '蓝底', shortLabel: '蓝', setup: 'x', setupMoves: ['x'], orientation: '绿顶 / 黄前', hex: '#4083ed' },
    R: { key: 'R', label: '红底', shortLabel: '红', setup: 'z', setupMoves: ['z'], orientation: '橙顶 / 绿前', hex: '#ed5149' },
    O: { key: 'O', label: '橙底', shortLabel: '橙', setup: "z'", setupMoves: ["z'"], orientation: '红顶 / 绿前', hex: '#f68a32' }
  };

  var TOTAL_STATES = 11880 * 16; // 12*11*10*9 * 2^4 = 190,080
  var edgeMoveTable = null;
  var distTable = null;

  function buildEdgeMoveTable() {
    var baseChars = [];
    for (var i = 0; i < 54; i++) baseChars.push(String.fromCharCode(65 + i));
    var baseState = baseChars.join('');
    var table = new Array(18);
    for (var m = 0; m < 18; m++) {
      var moved = Moves.apply(baseState, BASE_MOVES[m]);
      var row = new Uint8Array(24);
      for (var s = 0; s < 12; s++) {
        var chA = baseState.charAt(EDGES[s][0]);
        var chB = baseState.charAt(EDGES[s][1]);
        var found = false;
        for (var t = 0; t < 12; t++) {
          var tA = moved.charAt(EDGES[t][0]);
          var tB = moved.charAt(EDGES[t][1]);
          if (tA === chA && tB === chB) {
            row[s * 2] = t * 2;
            row[s * 2 + 1] = t * 2 + 1;
            found = true;
            break;
          }
          if (tA === chB && tB === chA) {
            row[s * 2] = t * 2 + 1;
            row[s * 2 + 1] = t * 2;
            found = true;
            break;
          }
        }
        if (!found) throw new Error('棱块转移表构建失败：' + BASE_MOVES[m]);
      }
      table[m] = row;
    }
    return table;
  }

  function encodeState(p0, p1, p2, p3, o0, o1, o2, o3) {
    var r1 = p1 - (p1 > p0 ? 1 : 0);
    var r2 = p2 - (p2 > p0 ? 1 : 0) - (p2 > p1 ? 1 : 0);
    var r3 = p3 - (p3 > p0 ? 1 : 0) - (p3 > p1 ? 1 : 0) - (p3 > p2 ? 1 : 0);
    var permIdx = ((p0 * 11 + r1) * 10 + r2) * 9 + r3;
    var oriIdx = o0 | (o1 << 1) | (o2 << 2) | (o3 << 3);
    return (permIdx << 4) | oriIdx;
  }

  function ensureTables() {
    if (distTable) return;
    edgeMoveTable = buildEdgeMoveTable();
    var dist = new Uint8Array(TOTAL_STATES);
    dist.fill(255);
    var queue = new Int32Array(TOTAL_STATES);
    var head = 0;
    var tail = 0;
    var solved = encodeState(0, 1, 2, 3, 0, 0, 0, 0);
    dist[solved] = 0;
    queue[tail++] = solved;

    while (head < tail) {
      var idx = queue[head++];
      var d = dist[idx];
      var oriIdx = idx & 15;
      var perm = idx >>> 4;

      var r3 = perm % 9; perm = (perm - r3) / 9;
      var r2 = perm % 10; perm = (perm - r2) / 10;
      var r1 = perm % 11;
      var p0 = (perm - r1) / 11;

      var p1 = r1 + (r1 >= p0 ? 1 : 0);
      var p2 = r2;
      if (p2 >= Math.min(p0, p1)) p2++;
      if (p2 >= Math.max(p0, p1)) p2++;
      var p3 = r3;
      for (var slot = 0; slot < 12; slot++) {
        if (slot !== p0 && slot !== p1 && slot !== p2) {
          if (p3 === 0) { p3 = slot; break; }
          p3--;
        }
      }

      var e0 = p0 * 2 + (oriIdx & 1);
      var e1 = p1 * 2 + ((oriIdx >>> 1) & 1);
      var e2 = p2 * 2 + ((oriIdx >>> 2) & 1);
      var e3 = p3 * 2 + ((oriIdx >>> 3) & 1);

      var nextDist = d + 1;
      for (var m = 0; m < 18; m++) {
        var row = edgeMoveTable[m];
        var ne0 = row[e0];
        var ne1 = row[e1];
        var ne2 = row[e2];
        var ne3 = row[e3];
        var np0 = ne0 >>> 1;
        var np1 = ne1 >>> 1;
        var np2 = ne2 >>> 1;
        var np3 = ne3 >>> 1;
        var nextIdx = encodeState(np0, np1, np2, np3, ne0 & 1, ne1 & 1, ne2 & 1, ne3 & 1);
        if (dist[nextIdx] === 255) {
          dist[nextIdx] = nextDist;
          queue[tail++] = nextIdx;
        }
      }
    }
    distTable = dist;
  }

  function parseScramble(text) {
    var raw = String(text || '')
      .replace(/[’‘`´]/g, "'")
      .replace(/[＂“”]/g, '"')
      .replace(/\s+/g, ' ')
      .trim();
    if (!raw || raw === '—') {
      return { ok: false, error: '请输入三阶打乱公式', moves: [], text: '' };
    }
    var tokens = raw.split(' ');
    for (var i = 0; i < tokens.length; i++) {
      var token = tokens[i];
      if (!/^([URFDLB]w?|[MESxyz])([2']?)$/.test(token)) {
        return { ok: false, error: '无法识别转动记号：' + token, moves: [], text: raw };
      }
    }
    return { ok: true, moves: tokens, text: tokens.join(' ') };
  }

  function applyTokens(state, tokens) {
    var current = state;
    for (var i = 0; i < tokens.length; i++) {
      current = Moves.apply(current, tokens[i]);
    }
    return current;
  }

  function extractTargetEdgeCodes(orientedColors) {
    var dCenter = orientedColors.charAt(31);
    var sideCenters = [
      orientedColors.charAt(22), // F center -> DF target (0)
      orientedColors.charAt(13), // R center -> DR target (1)
      orientedColors.charAt(49), // B center -> DB target (2)
      orientedColors.charAt(40)  // L center -> DL target (3)
    ];
    var codes = [0, 0, 0, 0];
    var matched = 0;
    for (var s = 0; s < 12; s++) {
      var cA = orientedColors.charAt(EDGES[s][0]);
      var cB = orientedColors.charAt(EDGES[s][1]);
      for (var t = 0; t < 4; t++) {
        if (cA === dCenter && cB === sideCenters[t]) {
          codes[t] = s * 2;
          matched++;
          break;
        }
        if (cB === dCenter && cA === sideCenters[t]) {
          codes[t] = s * 2 + 1;
          matched++;
          break;
        }
      }
    }
    if (matched !== 4) {
      throw new Error('魔方状态异常：未能完整定位 4 条十字棱块');
    }
    return codes;
  }

  function scoreErgonomics(moves) {
    // 分数越小越顺手：优先 R / U / F / D，少用 B / L；轻微偏好顺/逆 90° 而非连续大量 180°
    var weights = { R: 1, U: 1, F: 2, D: 2, L: 3.5, B: 5 };
    var score = moves.length * 10;
    var prevFace = '';
    for (var i = 0; i < moves.length; i++) {
      var m = moves[i];
      var f = m.charAt(0);
      var suf = m.charAt(1);
      score += weights[f] || 4;
      if (suf === '2') score += 0.4;
      if (prevFace && ((prevFace === 'R' && f === 'L') || (prevFace === 'L' && f === 'R') ||
          (prevFace === 'U' && f === 'D') || (prevFace === 'D' && f === 'U') ||
          (prevFace === 'F' && f === 'B') || (prevFace === 'B' && f === 'F'))) {
        score += 0.6;
      }
      prevFace = f;
    }
    return Number(score.toFixed(2));
  }

  function verifyCrossSolved(orientedColors, moves) {
    var finalColors = applyTokens(orientedColors, moves);
    var dCenter = finalColors.charAt(31);
    var expected = [
      [28, 25, 22],
      [32, 16, 13],
      [34, 52, 49],
      [30, 43, 40]
    ];
    for (var i = 0; i < expected.length; i++) {
      if (finalColors.charAt(expected[i][0]) !== dCenter ||
          finalColors.charAt(expected[i][1]) !== finalColors.charAt(expected[i][2])) {
        return false;
      }
    }
    return true;
  }

  function encodeCodes(codes) {
    return encodeState(
      codes[0] >>> 1, codes[1] >>> 1, codes[2] >>> 1, codes[3] >>> 1,
      codes[0] & 1, codes[1] & 1, codes[2] & 1, codes[3] & 1
    );
  }

  function findOptimalSolutions(startCodes, maxCandidates) {
    var startIdx = encodeCodes(startCodes);
    var optimalMoves = distTable[startIdx];
    if (optimalMoves === 0) return [{ moves: [], text: '', length: 0, score: 0 }];
    var results = [];
    var path = [];

    function dfs(e0, e1, e2, e3, remaining, lastFace) {
      if (results.length >= maxCandidates) return;
      if (remaining === 0) {
        results.push({
          moves: path.slice(),
          text: path.join(' '),
          length: path.length,
          score: scoreErgonomics(path)
        });
        return;
      }
      var targetDist = remaining - 1;
      for (var m = 0; m < 18; m++) {
        var face = (m / 3) | 0;
        if (face === lastFace) continue;
        // 规范化对面连续转动的顺序，消除 U D / D U 等价重复
        if (lastFace >= 0 && OPPOSITE_FACE[face] === lastFace && face < lastFace) continue;
        var row = edgeMoveTable[m];
        var ne0 = row[e0], ne1 = row[e1], ne2 = row[e2], ne3 = row[e3];
        var nIdx = encodeState(
          ne0 >>> 1, ne1 >>> 1, ne2 >>> 1, ne3 >>> 1,
          ne0 & 1, ne1 & 1, ne2 & 1, ne3 & 1
        );
        if (distTable[nIdx] === targetDist) {
          path.push(BASE_MOVES[m]);
          dfs(ne0, ne1, ne2, ne3, targetDist, face);
          path.pop();
          if (results.length >= maxCandidates) return;
        }
      }
    }

    dfs(startCodes[0], startCodes[1], startCodes[2], startCodes[3], optimalMoves, -1);
    return results;
  }

  function solveColorFromScrambled(scrambledColors, colorKey, options) {
    options = options || {};
    var cfg = CROSS_COLORS[colorKey];
    if (!cfg) throw new Error('未知 Cross 底色：' + colorKey);
    ensureTables();
    var maxSolutions = Math.max(1, Math.min(8, Number(options.maxSolutions) || 4));
    var orientedColors = cfg.setupMoves.length ? applyTokens(scrambledColors, cfg.setupMoves) : scrambledColors;
    var codes = extractTargetEdgeCodes(orientedColors);
    var optimalMoves = distTable[encodeCodes(codes)];
    var candidates = findOptimalSolutions(codes, 24);
    candidates.sort(function (a, b) {
      return a.score - b.score || a.text.localeCompare(b.text);
    });
    var solutions = candidates.slice(0, maxSolutions);
    for (var i = 0; i < solutions.length; i++) {
      if (!verifyCrossSolved(orientedColors, solutions[i].moves)) {
        throw new Error('Cross 解法自检失败：' + cfg.label + ' ' + solutions[i].text);
      }
    }
    return {
      color: cfg.key,
      label: cfg.label,
      shortLabel: cfg.shortLabel,
      hex: cfg.hex,
      setup: cfg.setup,
      setupMoves: cfg.setupMoves.slice(),
      orientation: cfg.orientation,
      optimalMoves: optimalMoves,
      solutions: solutions,
      scrambledColors: scrambledColors,
      orientedColors: orientedColors
    };
  }

  function solveColor(scrambleText, colorKey, options) {
    var parsed = parseScramble(scrambleText);
    if (!parsed.ok) return { ok: false, error: parsed.error, scramble: parsed.text };
    var scrambledColors = applyTokens(WCA_SOLVED, parsed.moves);
    var res = solveColorFromScrambled(scrambledColors, colorKey, options);
    return Object.assign({ ok: true, scramble: parsed.text, scrambleMoves: parsed.moves }, res);
  }

  function solveAll(scrambleText, options) {
    var parsed = parseScramble(scrambleText);
    if (!parsed.ok) return { ok: false, error: parsed.error, scramble: parsed.text };
    ensureTables();
    var scrambledColors = applyTokens(WCA_SOLVED, parsed.moves);
    var resultsByColor = {};
    var ranked = [];
    for (var i = 0; i < COLOR_ORDER.length; i++) {
      var key = COLOR_ORDER[i];
      var item = solveColorFromScrambled(scrambledColors, key, options);
      resultsByColor[key] = item;
      ranked.push(item);
    }
    ranked.sort(function (a, b) {
      if (a.optimalMoves !== b.optimalMoves) return a.optimalMoves - b.optimalMoves;
      // 同最优步数时优先推荐白底、黄底，其次按 COLOR_ORDER
      var pA = a.color === 'W' ? 0 : a.color === 'Y' ? 1 : 2 + COLOR_ORDER.indexOf(a.color);
      var pB = b.color === 'W' ? 0 : b.color === 'Y' ? 1 : 2 + COLOR_ORDER.indexOf(b.color);
      if (pA !== pB) return pA - pB;
      var sA = a.solutions[0] ? a.solutions[0].score : 0;
      var sB = b.solutions[0] ? b.solutions[0].score : 0;
      return sA - sB;
    });
    return {
      ok: true,
      scramble: parsed.text,
      scrambleMoves: parsed.moves,
      bestColor: ranked[0].color,
      resultsByColor: resultsByColor,
      ranked: ranked
    };
  }

  function randomInt(max) {
    if (typeof crypto !== 'undefined' && crypto && typeof crypto.getRandomValues === 'function') {
      var buf = new Uint32Array(1);
      var limit = Math.floor(0x100000000 / max) * max;
      var val;
      do {
        crypto.getRandomValues(buf);
        val = buf[0];
      } while (val >= limit);
      return val % max;
    }
    return Math.floor(Math.random() * max);
  }

  function randomScramble(length) {
    var len = Math.max(1, Math.min(40, Number(length) || 20));
    var out = [];
    var prevFace = -1;
    var prev2Face = -1;
    for (var i = 0; i < len; i++) {
      var face;
      do {
        face = randomInt(6);
      } while (face === prevFace || (prev2Face >= 0 && OPPOSITE_FACE[prevFace] === face && face === prev2Face));
      var suf = SUFFIXES[randomInt(3)];
      out.push(FACE_NAMES[face] + suf);
      prev2Face = prevFace;
      prevFace = face;
    }
    return out.join(' ');
  }

  var api = {
    WCA_SOLVED: WCA_SOLVED,
    COLOR_ORDER: COLOR_ORDER.slice(),
    CROSS_COLORS: CROSS_COLORS,
    parseScramble: parseScramble,
    applyTokens: applyTokens,
    solveColor: solveColor,
    solveAll: solveAll,
    randomScramble: randomScramble
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.StarCubeCrossSolver = api;
})(typeof window !== 'undefined' ? window : globalThis);
