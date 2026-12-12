'use strict';

const assert = require('assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Importers = require('../src/importers.js');
const Store = require('../src/store.js');
let passed = 0;
function test(name, fn) { fn(); passed++; console.log('PASS ' + name); }
function storage() {
  const values = new Map();
  return { values,
    get length() { return values.size; }, key(i) { return [...values.keys()][i] ?? null; },
    getItem(k) { return values.has(k) ? values.get(k) : null; },
    setItem(k, v) { values.set(k, String(v)); }, removeItem(k) { values.delete(k); } };
}
const parse = value => Importers.parse(typeof value === 'string' ? value : JSON.stringify(value), 'backup.json');

test('csTimer real sessionData maps all supported puzzles and preserves rows', () => {
  const puzzles = ['333', '222', '444', '555', '333oh', 'pyram', 'skewb', 'minx'];
  const value = { properties: { sessionData: puzzles.map((p, i) => ['训练 ' + i, p]) } };
  puzzles.forEach((_, i) => { value['session' + (i + 1)] = [[[0, 12340 + i], 'R U \' F2', 'note ' + i, 1777627200 + i]]; });
  value.session3.push([[2000, 30000], 'R U', '', 1777627300], [[-1, 0], 'DNF scramble', '', 1777627400]);
  const result = parse(value);
  assert.equal(result.stats.source, 'cstimer');
  assert.equal(result.backup.records.length, 10);
  assert.deepEqual(result.backup.groups.map(g => g.puzzle || '333'), [...puzzles.slice(0, 7), '333']);
  assert.equal(result.backup.records[0].ms, 12340);
  assert.equal(result.backup.records[0].at, '2026-05-01T09:20:00.000Z');
  assert.equal(result.backup.records[0].note, 'note 0');
  assert.equal(result.backup.records.find(r => r.ms === 30000).penalty, '+2');
  assert.equal(result.backup.records.find(r => r.scramble === 'DNF scramble').penalty, 'dnf');
  const api = Store.create({ storage: storage() });
  assert.equal(api.importRecords(result.backup).added, 10);
});

test('csTimer skips empty sessions and dirty rows without losing good rows', () => {
  const stats = { source: 'cstimer', skipped: 0 };
  const result = Importers.parseCsTimer({ properties: { sessionData: [['Good', '333'], ['Empty', '333']] },
    session1: [[[0, 1000], 'R U', '', 1777627200], null, [[2000, -1], 'R', '', 0]],
    session2: [] }, stats);
  assert.equal(result.records.length, 1);
  assert.equal(stats.skipped, 3);
  assert.throws(() => parse({ session1: [] }), /没有可导入/);
});

test('csTimer preserves undated solves at a deterministic epoch and validates notes', () => {
  const result = parse({ session1: [[[0, 1000], 'R U'], [[0, 1100], 'R U', 'x'.repeat(201)]] });
  assert.equal(result.backup.records.length, 1);
  assert.equal(result.backup.records[0].at, '1970-01-01T00:00:00.000Z');
  assert.equal(result.stats.skipped, 1);
});

test('Twisty quoted semicolon export accepts headers, minute times and penalties', () => {
  const result = Importers.parse('Time;Scramble;Date;Comment\r\n"12.34";"R U;\' F2";"2026-05-01T12:00:00Z";"first"\r\n"1:05.23";"R U";"2026-05-02T12:00:00Z";""\r\n"DNF";"R U";"2026-05-03T12:00:00Z";"failed"', 'history.csv');
  assert.equal(result.backup.records.length, 3);
  assert.deepEqual(result.backup.records.map(r => [r.ms, r.penalty]), [[12340, 'ok'], [65230, 'ok'], [0, 'dnf']]);
  assert.equal(result.backup.records[0].scramble, "R U;' F2");
  assert.equal(result.backup.records[0].note, 'first');
  assert.equal(result.backup.groups[0].name, 'Twisty Timer · history');
});

test('Twisty unquoted comma, separate penalties, optional dates and escaped quotes work', () => {
  const result = Importers.parse('12.34,R U R\' U\',2026-05-01T12:00:00Z\n65.23,+2,F2,2026-05-02\nDNF,,2026-05-03\n"12.35","R U ""quoted""",', 'twisty.txt');
  assert.equal(result.backup.records.length, 4);
  assert.deepEqual(result.backup.records.map(r => r.penalty), ['ok', '+2', 'dnf', 'ok']);
  assert.equal(result.backup.records[1].ms, 65230);
  assert.equal(result.backup.records[1].scramble, 'F2');
  assert.equal(result.backup.records[3].scramble, 'R U "quoted"');
  assert.equal(result.backup.records[3].at, '1970-01-01T00:00:00.000Z');
});

test('Twisty explicit columns support reordered headers and notes', () => {
  const result = Importers.parse('Date;Penalty;Scramble;Time;Note\n2026-05-01;+2;R U;12.34;good\n2026-05-02;DNF;F2;DNF;bad', 'a.csv');
  assert.equal(result.backup.records.length, 2);
  assert.equal(result.backup.records[0].note, 'good');
  assert.equal(result.backup.records[0].penalty, '+2');
});

test('external imports create independent groups and deduplicate repeated files', () => {
  const st = storage(), api = Store.create({ storage: st });
  api.put({ id: 1, ms: 1234, penalty: 'ok', scramble: 'R', at: '2026-01-01T00:00:00.000Z' });
  const cs = parse({ session1: [[[0, 1234], 'R', '', 1767225600]] }).backup;
  const first = api.importRecords(cs), second = api.importRecords(cs);
  assert.equal(first.added, 1); assert.equal(second.added, 0); assert.equal(second.skipped, 1);
  assert.equal(api.load().records.length, 2);
  assert.equal(api.load().records.find(r => r.ms === 1234).groupId, 'default');
  const twisty = Importers.parse('1.23;R U;2026-05-01T00:00:00Z', 'twisty.txt').backup;
  assert.equal(api.importRecords(twisty).added, 1);
  assert.equal(api.importRecords(twisty).added, 0);
  assert.equal(api.load().groups.length, 3);
});

test('empty, malformed, unknown and unsupported files fail clearly', () => {
  for (const value of ['', '  ', 'null', '{}', '{"format":"other"}', '{broken', 'Time;Scramble\n', '"12.34;R U', 'nonsense\nnonsense', 'Time\nbad']) {
    assert.throws(() => parse(value), err => err.code === 'INVALID_IMPORT' && /文件|格式|引号|有效|表头/.test(err.message), value);
  }
});

test('StarCube JSON is passed through unchanged to the strict legacy importer', () => {
  const payload = { format: 'starcube', version: 3, groups: [{ id: 'a', origin: 'a', name: 'A' }], records: [] };
  assert.deepEqual(parse(payload).backup, payload);
  assert.equal(parse(payload).stats.source, 'starcube');
  assert.throws(() => Store.create({ storage: storage() }).importRecords(parse({ format: 'starcube', version: 99, records: [] }).backup), /格式或版本/);
});

test('oversized files, malformed quotes and excessive records are rejected before storage writes', () => {
  assert.throws(() => Importers.parse('x'.repeat(Importers.maxBytes + 1), 'a.txt'), /10 MB/);
  const st = storage(), api = Store.create({ storage: st });
  assert.throws(() => Importers.parse('"12.34;R U', 'a.csv'), /引号/);
  assert.equal(st.values.size, 0);
  const excessive = Array.from({ length: 100001 }, (_, i) => (i + 1) + '.00;R U;2026-05-01').join('\n');
  assert.throws(() => Importers.parse(excessive, 'a.csv'), /10 万条/);
});

test('invalid dates, damaged csTimer pairs and control characters are skipped safely', () => {
  const result = parse({ session1: [null, [null, 'R U'], [[0, 1000], 'R U', '', 1777627200],
    [[0, 1100], 'R U', '', 'not-a-date'], [[0, 1200], 'R\u0000U', '', 1777627200]] });
  assert.equal(result.backup.records.length, 1);
  assert.equal(result.stats.skipped, 4);
  const twisty = Importers.parse('12.34;R U;2026-02-30T00:00:00Z\n13.34;R U;2026-05-01T00:00:00Z', 'a.csv');
  assert.equal(twisty.backup.records.length, 1);
  assert.equal(twisty.stats.skipped, 1);
});

test('csTimer stringified sessionData with opt.scrType codes maps real cstimer.net exports', () => {
  const realExport = {
    session1: [[[0, 11230], "R U R' U'", 'clean', 1777627200]],
    session2: [[[2000, 3210], "R2 F' U", '', 1777627210]],
    session3: [[[0, 4500], "U L' R B u", '', 1777627220]],
    session4: [[[0, 52000], "Rw2 Fw U", '', 1777627230]],
    properties: {
      sessionData: JSON.stringify({
        '1': { name: '三阶主练', opt: { scrType: '333' }, rank: 1 },
        '2': { name: '二阶冲刺', opt: { scrType: '222so' }, rank: 2 },
        '3': { name: '金字塔', opt: { scrType: 'pyrso' }, rank: 3 },
        '4': { name: '四阶', opt: { scrType: '444wca' }, rank: 4 }
      })
    }
  };
  const result = parse(realExport);
  assert.equal(result.stats.skipped, 0);
  assert.deepEqual(result.backup.groups.map(g => [g.name, g.puzzle || '333']), [
    ['三阶主练', '333'],
    ['二阶冲刺', '222'],
    ['金字塔', 'pyram'],
    ['四阶', '444']
  ]);
  assert.equal(result.backup.records.length, 4);
});

test('Twisty trailing plus (+2) and DNF(time) variants are parsed instead of dropped', () => {
  const result = Importers.parse('"14.34+";"R U R\'";"2026-05-01T12:00:00Z"\n"DNF(11.20)";"F2 D";"2026-05-02T12:00:00Z"', 'real-twisty.txt');
  assert.equal(result.stats.skipped, 0);
  assert.equal(result.backup.records.length, 2);
  assert.deepEqual(result.backup.records.map(r => [r.ms, r.penalty]), [[14340, '+2'], [11200, 'dnf']]);
});

test('parser is bundled as an offline browser module', () => {
  const html = fs.readFileSync(path.join(__dirname, '../starcube.html'), 'utf8');
  assert.match(html, /root\.StarCubeImporters = api/);
});

Promise.resolve().then(() => console.log(passed + ' importer checks passed'));
