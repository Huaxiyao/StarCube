(function (root) {
  'use strict';

  const node = typeof module !== 'undefined' && module.exports;
  const Stats = node ? require('./stats.js') : root.StarCubeStats;
  const Review = node ? require('./review.js') : root.StarCubeReview;
  const Puzzles = node ? require('./puzzles.js') : root.StarCubePuzzles;
  const Scopes = node ? require('./stat-scopes.js') : root.StarCubeStatScopes;
  const WIDTH = 1080, HEIGHT = 1440;
  const palettes = {
    light: { paper: '#f9fafc', ink: '#141e31', muted: '#505f75', rule: '#cbd3df', accent: '#2055bb', tint: '#d5e4fc', alert: '#b33736' },
    warm:  { paper: '#f7eedc', ink: '#32281f', muted: '#705b47', rule: '#d5c3a6', accent: '#9d411d', tint: '#efd4b4', alert: '#9a3024' },
    dark:  { paper: '#111720', ink: '#f1f5fa', muted: '#b3bfd0', rule: '#394559', accent: '#92bdfa', tint: '#293f5c', alert: '#ffa192' }
  };
  const pad = n => String(n).padStart(2, '0');
  function dateLabel(at) {
    const d = new Date(at);
    return d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate()) + '   ' +
      pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  const time = ms => ms === 'DNF' ? 'DNF' : Number.isFinite(ms) ? Stats.formatMs(ms) : '—';

  // 预览只保留绘制所需的快照。换色和导出都不再读取训练记录。
  function single(records, uid, group) {
    const index = records.findIndex(r => r.uid === uid);
    if (index < 0) return null;
    const r = records[index];
    const puzzle = Puzzles.get(group.puzzle);
    const type = Scopes.typeOf(r);
    const comparable = Scopes.ofType(records.slice(0, index + 1), type);
    const best = Stats.personalBest(comparable);
    const scramble = (r.scramble || '').trim().replace(/\s+/g, ' ');
    const facelets = Puzzles.replayScramble(puzzle.id, scramble);
    const splits = Array.isArray(r.splits) && r.splits.length === 4 &&
      r.splits.every(v => Number.isInteger(v) && v >= 0) &&
      r.splits.reduce((a, b) => a + b, 0) === r.ms ? r.splits : null;
    return {
      kind: 'single', puzzle: puzzle.name + (type === 'full' ? '' : ' · ' + Scopes.label(type)), group: group.name, date: dateLabel(r.at), number: index + 1,
      result: time(r.penalty === 'dnf' ? 'DNF' : Stats.effectiveMs(r)), penalty: r.penalty,
      pb: !!best && best.record === r, raw: time(r.ms),
      ao5: time(Stats.aoN(comparable, 5)),
      scramble: scramble === '—' ? '' : scramble, net: facelets ? Puzzles.netLayout(facelets, puzzle.id) : null,
      phases: splits && splits.map((ms, i) => ({
        label: Review.CFOP_PHASES[i].label, share: r.ms ? ms / r.ms : 0, value: time(ms)
      }))
    };
  }

  function review(records, limit, now, group, type = 'full') {
    const selected = Scopes.ofType(records, type);
    const data = Review.build(selected, limit, now);
    if (!data.shown) return null;
    if (selected.length !== records.length) {
      const numbers = new Map(records.map((r, i) => [r.uid, i + 1]));
      for (const point of data.points) point.number = numbers.get(point.uid);
    }
    const cfop = Review.cfopPhases(selected, limit, now);
    const name = Puzzles.get(group.puzzle).name;
    return {
      kind: 'review', puzzle: name + (type === 'full' && records.length === selected.length ? '' : ' · ' + Scopes.label(type)), group: group.name, date: dateLabel(now),
      scope: data.dateRange ? data.dateRange.currentLabel : limit === 'all' ? '全部成绩' : '最近 ' + limit + ' 次',
      result: time(data.average), best: time(data.best), count: data.shown, valid: data.validCount,
      dnf: data.dnfCount, plus: data.plus2Count, points: data.points, sample: cfop.count,
      phases: cfop.avgTotalMs > 0 ? cfop.phases.map(p => ({
        label: p.label, share: p.share, value: (p.share * 100).toFixed(1) + '%'
      })) : null
    };
  }

  function draw(canvas, data, theme) {
    if (!data) throw new Error('没有可生成海报的成绩');
    const p = Object.prototype.hasOwnProperty.call(palettes, theme) ? palettes[theme] : palettes.light;
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('无法创建海报画布');
    const sans = 'Arial, "Noto Sans CJK SC", "Microsoft YaHei", sans-serif';
    const mono = 'Consolas, "Roboto Mono", monospace';
    const isSingle = data.kind === 'single';
    const L = 72, R = WIDTH - L, span = R - L;
    function rect(x, y, w, h, color) {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    }
    function label(value, x, y, size, color, width, weight = 500, align = 'left', font = sans) {
      const text = String(value);
      ctx.font = weight + ' ' + size + 'px ' + font;
      const measured = ctx.measureText(text).width;
      if (measured > width) ctx.font = weight + ' ' + Math.max(22, Math.floor(size * width / measured)) + 'px ' + font;
      ctx.fillStyle = color;
      ctx.textAlign = align;
      ctx.fillText(text, x, y, width);
    }
    function polygon(points, fill, stroke, lineWidth) {
      ctx.beginPath();
      points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }

    // 三个可见面逐格投影。留白的网格与印刷强调色呼应。
    function cube(x, y, a) {
      const b = a * 0.52;
      function face(dx, dy, ex, ey, color) {
        const point = (i, j) => [x + (i * dx + j * ex) / 3, y + (i * dy + j * ey) / 3];
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
          polygon([point(i, j), point(i + 1, j), point(i + 1, j + 1), point(i, j + 1)], color, p.paper, 4);
        }
      }
      face(-a, -b, a, -b, p.tint);
      face(-a, -b, 0, a * 1.14, p.accent);
      face(a, -b, 0, a * 1.14, p.ink);
    }

    function metrics(entries) {
      entries.forEach(([title, value], i) => {
        const x = L + i * 320;
        label(title, x, 550, 32, p.muted, 294);
        label(value, x, 625, 58, p.ink, 294, 700);
      });
    }
    function phases(y) {
      const colors = [p.muted, p.accent, p.ink, p.rule];
      label(isSingle ? 'CFOP 分段' : 'CFOP 占比', L, y, 36, p.ink, 460, 700);
      label(isSingle ? '原始用时' : data.sample + ' 次有效分段', R, y, 29, p.muted, 448, 500, 'right');
      let offset = L;
      data.phases.forEach((item, i) => {
        const width = item.share * span;
        if (width > 0) rect(offset, y + 30, Math.max(1, width - 4), 24, colors[i]);
        offset += width;
        const x = L + i * 239;
        rect(x, y + 87, 18, 18, colors[i]);
        label(item.label, x + 30, y + 107, 30, p.muted, 180, 600);
        label(item.value, x, y + 169, 45, p.ink, 214, 700);
      });
    }
    function net(layout, x, y, w, h) {
      const scale = Math.min(w / layout.width, h / layout.height);
      ctx.save();
      ctx.translate(x + (w - layout.width * scale) / 2, y + (h - layout.height * scale) / 2);
      ctx.scale(scale, scale);
      for (const s of layout.shapes) {
        if (s.points) polygon(s.points, s.fill, p.muted, 0.85);
        else {
          rect(s.x, s.y, s.size, s.size, s.fill);
          ctx.strokeStyle = '#667384';
          ctx.lineWidth = 0.44;
          ctx.strokeRect(s.x, s.y, s.size, s.size);
        }
      }
      ctx.restore();
    }

    function scramble() {
      const top = data.phases ? 965 : 684;
      const bottom = 1286;
      const compact = !!data.phases;
      if (compact) rect(L, top, span, 2, p.rule);
      label('打乱', L, top + 64, 36, p.ink, 300, 700);
      if (!data.scramble) {
        label('本次未记录打乱', L, top + 152, 36, p.muted, span);
        return;
      }
      const moves = data.scramble.split(' ');
      const wide = !compact && moves.length > 30;
      const box = data.net ? (compact ? 336 : wide ? 354 : 430) : 0;
      const width = box ? span - box - 40 : span;
      if (data.net) {
        net(data.net, R - box, top + 28, box, bottom - top - 28);
        label(moves.length + ' 步', L + 110, top + 63, 29, p.muted, 215);
      }
      let lines, size;
      for (size = compact ? 37 : 43; size >= 24; size--) {
        ctx.font = '600 ' + size + 'px ' + mono;
        lines = [];
        let line = '';
        for (const token of moves) {
          const next = line ? line + ' ' + token : token;
          if (line && ctx.measureText(next).width > width) {
            lines.push(line);
            line = token;
          } else line = next;
        }
        lines.push(line);
        const maxLines = Math.floor((bottom - top - 82) / (size * 1.42));
        if (lines.length <= maxLines || size === 24) {
          if (lines.length > maxLines) {
            lines.length = maxLines;
            lines[maxLines - 1] += ' …';
          }
          break;
        }
      }
      lines.forEach((line, i) => label(line.length > 70 ? line.slice(0, 69) + '…' : line,
        L, top + 89 + size * (1 + i * 1.42), size, p.ink, width, 600, 'left', mono));
    }

    function trend() {
      const pts = data.points;
      const values = pts.map(pt => pt.value).filter(Number.isFinite);
      const top = 815, bottom = data.phases ? 966 : 1174;
      const left = 226, right = R - 10;
      label('单次趋势', L, 757, 36, p.ink, 300, 700);
      const range = data.count > pts.length ? '最近 ' + pts.length + ' 次' : '共 ' + pts.length + ' 次';
      label(range + (values.length < pts.length ? '    × DNF' : ''), R, 757, 30, p.muted, 600, 500, 'right');
      if (!values.length) {
        label('本段没有有效成绩', L, (top + bottom) / 2 + 14, 40, p.muted, span);
        return;
      }
      const max = Math.max(...values), min = Math.min(...values);
      const x = i => pts.length === 1 ? (left + right) / 2 : left + (right - left) * i / (pts.length - 1);
      const y = ms => max === min ? (top + bottom) / 2 : top + (max - ms) / (max - min) * (bottom - top);
      const ticks = max === min ? [min] : [min, max];
      if (max - min >= 2) ticks.push((max + min) / 2);
      ticks.forEach(ms => {
        rect(left, y(ms), right - left, 2, p.rule);
        label(time(ms), L, y(ms) + 10, 29, p.muted, 138, 500, 'left', mono);
      });
      ctx.beginPath();
      let connected = false;
      pts.forEach((pt, i) => {
        if (pt.value === null) { connected = false; return; }
        if (connected) ctx.lineTo(x(i), y(pt.value));
        else ctx.moveTo(x(i), y(pt.value));
        connected = true;
      });
      ctx.lineWidth = pts.length > 50 ? 4 : 6;
      ctx.strokeStyle = p.accent;
      ctx.lineJoin = 'round';
      ctx.stroke();
      pts.forEach((pt, i) => {
        if (pt.value === null) {
          const d = pts.length > 50 ? 4 : 7;
          ctx.beginPath();
          ctx.moveTo(x(i) - d, bottom - d); ctx.lineTo(x(i) + d, bottom + d);
          ctx.moveTo(x(i) + d, bottom - d); ctx.lineTo(x(i) - d, bottom + d);
          ctx.lineWidth = 3;
          ctx.strokeStyle = p.alert;
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(x(i), y(pt.value), pts.length > 40 ? 4 : 8, 0, 2 * Math.PI);
          ctx.fillStyle = p.accent;
          ctx.fill();
        }
      });
      label('#' + pts[0].number, x(0), bottom + 56, 28, p.muted, 320, 500, pts.length === 1 ? 'center' : 'left', mono);
      if (pts.length > 1) label('#' + pts[pts.length - 1].number, right, bottom + 56, 28, p.muted, 320, 500, 'right', mono);
    }

    rect(0, 0, WIDTH, HEIGHT, p.paper);
    rect(L, 69, 14, 47, p.accent);
    label('StarCube', L + 32, 111, 54, p.ink, 410, 700);
    label(data.date, R, 106, 33, p.muted, 484, 500, 'right', mono);
    rect(L, 148, span, 4, p.ink);
    const heading = isSingle ? '单次成绩' : '阶段复盘  /  有效均时';
    label(data.puzzle + '    /    ' + heading, L, 235, 40, p.ink, 705, 700);
    if (data.pb) label('PB', R, 235, 54, p.accent, 180, 700, 'right');
    cube(900, 364, 102);
    label(data.result, L - 8, 451, 211, data.penalty === 'dnf' ? p.alert : p.ink, 703, 700);
    if (isSingle) {
      const status = { ok: '有效', '+2': '+2', dnf: 'DNF' }[data.penalty];
      metrics([['原始用时', data.raw], ['判定', status], ['截至本次 Ao5', data.ao5]]);
    } else {
      metrics([['最快单次', data.best], ['有效 / 总数', data.valid + ' / ' + data.count], ['DNF / +2', data.dnf + ' / ' + data.plus]]);
    }
    rect(L, 680, span, 2, p.rule);
    if (isSingle) {
      if (data.phases) phases(748);
      scramble();
    } else {
      trend();
      if (data.phases) {
        rect(L, 1060, span, 2, p.rule);
        phases(1122);
      }
    }
    rect(L, 1326, span, 3, p.ink);
    const group = Array.from(data.group || '默认训练');
    label(group.length > 16 ? group.slice(0, 15).join('') + '…' : group.join(''), L, 1394, 34, p.ink, 612, 600);
    label(isSingle ? '第 ' + data.number + ' 次' : data.scope, R, 1394, 34, p.accent, 296, 700, 'right');
  }

  function png(canvas) {
    const url = canvas.toDataURL('image/png');
    const prefix = 'data:image/png;base64,';
    if (!url.startsWith(prefix + 'iVBORw0KGgo')) throw new Error('PNG 编码失败');
    return url.slice(prefix.length);
  }

  root.StarCubePoster = { single, review, draw, png };
  if (node) module.exports = root.StarCubePoster;
})(typeof window !== 'undefined' ? window : globalThis);
