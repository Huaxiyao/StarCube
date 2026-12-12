(function (root) {
  'use strict';

  var MAX_BYTES = 10 * 1024 * 1024;
  var MAX_RECORDS = 100000;
  var EPOCH = '1970-01-01T00:00:00.000Z';
  var PUZZLES = ['333', '222', '444', '555', '333oh', 'pyram', 'skewb'];

  function fail(message) {
    var err = new Error(message);
    err.code = 'INVALID_IMPORT';
    return err;
  }

  function hash(text) {
    var seeds = [2166136261, 2246822507, 3266489909, 668265263];
    for (var p = 0; p < text.length; p++) {
      var c = text.charCodeAt(p);
      for (var i = 0; i < seeds.length; i++) seeds[i] = Math.imul(seeds[i] ^ (c + i * 257), 16777619) >>> 0;
    }
    return seeds.map(function (v) { return ('00000000' + v.toString(16)).slice(-8); }).join('');
  }

  function cleanText(value, limit) {
    return typeof value === 'string' && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value) &&
      value.length <= limit ? value.trim() : null;
  }

  function isoTime(value) {
    if (value === undefined || value === null || value === '') return EPOCH;
    var number = typeof value === 'number' ? value : Number(value);
    if (!isFinite(number) || number < 0) return null;
    // csTimer timestamps are Unix seconds; accept legacy millisecond exports too.
    if (number > 100000000000) number = number / 1000;
    var date = new Date(number * 1000);
    return isFinite(date.getTime()) ? date.toISOString() : null;
  }

  function puzzle(value) {
    var key = String(value || '').toLowerCase().replace(/[\s_-]/g, '');
    var aliases = {
      '3x3': '333', '3x3x3': '333', '333ni': '333', '333fm': '333',
      '2x2': '222', '2x2x2': '222', '222so': '222', '222o': '222',
      '4x4': '444', '4x4x4': '444', '444wca': '444', '444m': '444',
      '5x5': '555', '5x5x5': '555', '555wca': '555',
      '333oh': '333oh', 'oh': '333oh',
      'pyraminx': 'pyram', 'pyram': 'pyram', 'pyrso': 'pyram', 'pyro': 'pyram',
      'skewb': 'skewb', 'skbso': 'skewb', 'skbo': 'skewb'
    };
    if (PUZZLES.indexOf(key) !== -1) return key;
    if (aliases[key]) return aliases[key];
    var numeric = /^(\d)(?:\1){2}$/.exec(key);
    return numeric && PUZZLES.indexOf(key) !== -1 ? key : '333';
  }

  function groupName(value, fallback) {
    var name = cleanText(value, 40);
    return name || fallback;
  }

  function group(id, name, type) {
    var out = { id: 'external-' + hash(id), origin: 'external-' + hash(id), name: name };
    if (type !== '333') out.puzzle = type;
    return out;
  }

  function addRecord(target, records, value) {
    var ms = value.ms, scramble = value.scramble, at = value.at;
    var note = value.note === undefined ? '' : cleanText(value.note, 200);
    if (!Number.isSafeInteger(ms) || ms < 0 || ms > 9007199254740991 - 2000 || scramble === null || !at || note === null) return false;
    records.push({ id: 1, ms: ms, penalty: value.penalty, scramble: scramble, at: at,
      groupId: target.id, uid: 'import-' + hash(JSON.stringify([ms, value.penalty, scramble, at, target.id, note || ''])) });
    if (note) records[records.length - 1].note = note;
    return records.length <= MAX_RECORDS;
  }

  function parseSessionMeta(rawMeta) {
    var meta = rawMeta;
    // 真实 csTimer 导出的 properties.sessionData 往往是 JSON 字符串，键为 "1"/"2"...
    if (typeof meta === 'string') {
      try { meta = JSON.parse(meta); } catch (err) { return null; }
    }
    return meta && typeof meta === 'object' ? meta : null;
  }

  function resolveCsMeta(metadata, key) {
    if (!metadata) return null;
    var num = key.replace(/\D/g, '');
    var entry = Array.isArray(metadata) ? metadata[Number(num) - 1] : (metadata[key] || (num ? metadata[num] : null));
    if (!entry) return null;
    if (Array.isArray(entry)) return { name: entry[0], scrType: entry[1] };
    if (typeof entry === 'object') {
      return { name: entry.name, scrType: (entry.opt && entry.opt.scrType) || entry.scrType || entry.puzzle };
    }
    return null;
  }

  function parseCsTimer(input, stats) {
    var sessions = new Map();
    var metadata = parseSessionMeta(input.properties && input.properties.sessionData);
    Object.keys(input).forEach(function (key) {
      if (/^session\d+$/i.test(key)) sessions.set(key, input[key]);
    });
    if (!sessions.size) return null;
    if (sessions.size > 1000) throw fail('csTimer 训练组过多，请拆分后导入。');
    var groups = [], records = [];
    sessions.forEach(function (rows, key) {
      var meta = resolveCsMeta(metadata, key);
      var name = groupName(meta && meta.name, 'csTimer · ' + key);
      var type = puzzle(meta && meta.scrType);
      if (!Array.isArray(rows) || !rows.length) { stats.skipped++; return; }
      var target = group('cstimer:' + key + ':' + name + ':' + type, name, type);
      var before = records.length;
      rows.forEach(function (row) {
        if (!Array.isArray(row) || row.length < 2 || !Array.isArray(row[0]) || row[0].length < 2) { stats.skipped++; return; }
        var pair = row[0];
        var penalty = pair[0] === 2000 ? '+2' : pair[0] === -1 ? 'dnf' : pair[0] === 0 ? 'ok' : null;
        var scramble = cleanText(row[1], 10000), at = isoTime(row[3]);
        if (!penalty || scramble === null || !at || !Number.isSafeInteger(pair[1]) || pair[1] < 0) { stats.skipped++; return; }
        if (!addRecord(target, records, { ms: pair[1], penalty: penalty, scramble: scramble, at: at, note: row[2] })) stats.skipped++;
      });
      if (records.length > before) groups.push(target);
      if (records.length > MAX_RECORDS) throw fail('成绩超过 10 万条，请拆分后导入。');
    });
    return { format: 'starcube', version: 3, groups: groups, records: records };
  }

  function splitRows(text) {
    var rows = [], row = [], field = '', quoted = false, closed = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (quoted) {
        if (c === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; }
          else { quoted = false; closed = true; }
        } else field += c;
      } else if (c === '"' && !field.trim() && !closed) quoted = true;
      else if (c === ',' || c === ';' || c === '\t') { row.push(field.trim()); field = ''; closed = false; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(field.trim());
        if (row.some(function (v) { return v !== ''; })) rows.push(row);
        row = []; field = ''; closed = false;
      } else if (!closed || c === ' ' || c === '\t') field += c;
    }
    if (quoted) throw fail('Twisty Timer 文本存在未闭合的引号。');
    row.push(field.trim());
    if (row.some(function (v) { return v !== ''; })) rows.push(row);
    return rows;
  }

  function parseTime(value) {
    var text = String(value || '').trim();
    var penalty = 'ok';
    var dnfParen = /^dnf\s*\(([^)]+)\)$/i.exec(text);
    if (dnfParen) {
      penalty = 'dnf';
      text = dnfParen[1].trim();
    } else if (/\bdnf\b|^dnf$/i.test(text)) {
      penalty = 'dnf';
      text = text.replace(/\bDNF\b/gi, '').trim();
    } else if (/\+2\b/.test(text)) {
      penalty = '+2';
      text = text.replace(/\+2\b/g, '').trim();
    } else if (/\+$/.test(text)) {
      // Twisty Timer 导出常以末尾 "+" 表示 +2（例如 "14.34+"）
      penalty = '+2';
      text = text.slice(0, -1).trim();
    }
    if (!text && penalty === 'dnf') return { ms: 0, penalty: penalty };
    var parts = /^(\d+):([0-5]\d(?:\.\d{1,3})?)$/.exec(text);
    if (parts) text = String(Number(parts[1]) * 60 + Number(parts[2]));
    if (!/^\d+(?:\.\d{1,3})?$/.test(text)) return null;
    var ms = Math.round(Number(text) * 1000);
    if (!Number.isSafeInteger(ms) || ms < 0 || ms > 9007199254740991 - 2000) return null;
    return { ms: ms, penalty: penalty };
  }

  function textTime(value) {
    if (!value) return EPOCH;
    if (/^\d{4}-\d{2}-\d{2}T/.test(value)) {
      var parts = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2}(?:\.\d{1,3})?)(?:Z|[+-]\d{2}:\d{2})$/.exec(value);
      if (!parts || Number(parts[4]) > 23 || Number(parts[5]) > 59 || Number(parts[6]) > 59) return null;
      var days = new Date(Date.UTC(Number(parts[1]), Number(parts[2]), 0)).getUTCDate();
      if (Number(parts[2]) < 1 || Number(parts[2]) > 12 || Number(parts[3]) < 1 || Number(parts[3]) > days) return null;
      var date = new Date(value);
      return isFinite(date.getTime()) ? date.toISOString() : null;
    }
    var match = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(value);
    if (!match) return null;
    var iso = match[1] + '-' + match[2].padStart(2, '0') + '-' + match[3].padStart(2, '0') +
      'T' + String(match[4] || 0).padStart(2, '0') + ':' + (match[5] || '00') + ':' + (match[6] || '00') + 'Z';
    var parsed = new Date(iso);
    if (!isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 19) !== iso.slice(0, 19)) return null;
    return parsed.toISOString();
  }

  function parseTwisty(text, filename, stats) {
    var rows = splitRows(text);
    if (!rows.length) throw fail('Twisty Timer 文件为空。');
    var header = rows[0].map(function (v) { return v.toLowerCase(); });
    var hasHeader = header.some(function (v) { return /^(time|duration|scramble|date|用时|打乱|时间|成绩)$/.test(v); });
    var columns = { time: hasHeader ? header.findIndex(function (v) { return /^(time|duration|用时|成绩)$/.test(v); }) : -1,
      scramble: hasHeader ? header.findIndex(function (v) { return /^(scramble|打乱)$/.test(v); }) : -1,
      date: hasHeader ? header.findIndex(function (v) { return /^(date|datetime|timestamp|时间|日期)$/.test(v); }) : -1,
      penalty: hasHeader ? header.findIndex(function (v) { return /^(penalty|罚时)$/.test(v); }) : -1,
      note: hasHeader ? header.findIndex(function (v) { return /^(comment|note|备注)$/.test(v); }) : -1 };
    if (hasHeader && columns.time < 0) throw fail('Twisty Timer 表头缺少用时列。');
    var start = hasHeader ? 1 : 0;
    var fallback = groupName(String(filename || '').replace(/\.[^.]+$/, ''), 'Twisty Timer 导入');
    var name = fallback === 'Twisty Timer 导入' ? fallback : ('Twisty Timer · ' + fallback).slice(0, 40);
    var target = group('twisty:' + fallback, name, '333');
    var records = [];
    for (var i = start; i < rows.length; i++) {
      var row = rows[i];
      if (/^#/.test(row[0])) continue;
      var timeIndex = columns.time, scrambleIndex = columns.scramble, dateIndex = columns.date;
      if (!hasHeader) {
        timeIndex = row.findIndex(function (v) { return v !== '' && parseTime(v); });
        if (timeIndex < 0) { stats.skipped++; continue; }
        dateIndex = row.findIndex(function (v, index) { return index !== timeIndex && textTime(v) !== EPOCH && textTime(v); });
        scrambleIndex = row.findIndex(function (v, index) { return index !== timeIndex && index !== dateIndex && v !== '' && !/^(\+2|DNF)$/i.test(v); });
      }
      var penaltyIndex = columns.penalty;
      if (!hasHeader && penaltyIndex < 0) penaltyIndex = row.findIndex(function (v) { return /^(\+2|DNF)$/i.test(v); });
      var invalidDate = dateIndex < 0 && row.some(function (v, index) { return index !== timeIndex && /^\d{4}[-/]/.test(v); });
      var time = parseTime(row[timeIndex]), at = invalidDate ? null : textTime(row[dateIndex]);
      if (time && penaltyIndex >= 0 && /^\+2$/.test(row[penaltyIndex])) time.penalty = '+2';
      if (time && penaltyIndex >= 0 && /^DNF$/i.test(row[penaltyIndex])) time.penalty = 'dnf';
      var scramble = row[scrambleIndex] === undefined ? '' : cleanText(row[scrambleIndex], 10000);
      var note = row[columns.note];
      if (!time || !at || scramble === null) { stats.skipped++; continue; }
      if (!addRecord(target, records, { ms: time.ms, penalty: time.penalty, scramble: scramble, at: at, note: note })) stats.skipped++;
      if (records.length > MAX_RECORDS) throw fail('成绩超过 10 万条，请拆分后导入。');
    }
    if (!records.length) throw fail('Twisty Timer 文件中没有可导入的有效成绩。');
    return { format: 'starcube', version: 3, groups: [target], records: records };
  }

  function parse(raw, filename) {
    if (typeof raw !== 'string' || !raw.trim()) throw fail('文件为空，请选择有效的备份文件。');
    var byteLength = typeof Buffer !== 'undefined' && typeof Buffer.byteLength === 'function'
      ? Buffer.byteLength(raw, 'utf8')
      : (typeof Blob !== 'undefined' ? new Blob([raw]).size : raw.length);
    if (byteLength > MAX_BYTES) throw fail('文件超过 10 MB，请拆分后导入。');
    var text = raw.replace(/^\uFEFF/, ''), input = null;
    if (/^\s*[\[{]/.test(text)) {
      try { input = JSON.parse(text); } catch (err) { throw fail('JSON 格式损坏，请重新导出备份文件。'); }
      if (Array.isArray(input) || (input && input.format === 'starcube')) return { backup: input, stats: { source: 'starcube' } };
      if (input && !Array.isArray(input)) {
        var stats = { source: 'cstimer', skipped: 0 };
        var backup = parseCsTimer(input, stats);
        if (backup) {
          if (!backup.records.length) throw fail('csTimer 文件中没有可导入的有效成绩。');
          return { backup: backup, stats: stats };
        }
      }
      throw fail('无法识别 JSON 备份，请选择 StarCube 或 csTimer 导出的文件。');
    }
    var twistyStats = { source: 'twisty', skipped: 0 };
    return { backup: parseTwisty(text, filename, twistyStats), stats: twistyStats };
  }

  var api = { parse: parse, parseCsTimer: parseCsTimer, parseTwisty: parseTwisty, maxBytes: MAX_BYTES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.StarCubeImporters = api;
})(typeof self !== 'undefined' ? self : globalThis);
