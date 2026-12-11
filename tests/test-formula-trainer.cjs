'use strict';

const assert = require('node:assert/strict');
const Trainer = require('../src/formula-trainer.js');
const Moves = require('../src/formula-moves.js');
const Store = require('../src/store.js');
const Backup = require('../src/backup.js');

const tPerm = 'PLL:T Perm';
const jbPerm = 'PLL:Jb Perm';
const oll = 'OLL:OLL 27';
const dayMs = 86400000;
const now = Date.UTC(2026, 11, 11);
const trainerKey = Store.keys.formulaTrainer;
const backupKey = 'starcube.backup.v1';
const attempt = (ms = 3200, rating = 'good', at = now) => ({ ms, rating, at });
const only = id => ({ [id]: { favorite: true } });
const apply = moves => moves.reduce(Moves.apply, Moves.solved);
const isInvalid = err => err.code === 'INVALID_FORMULA_TRAINER';

function test(name, check) {
  check();
  console.log('PASS ' + name);
}

function storage() {
  const values = new Map();
  const writes = [];
  return {
    values, writes,
    get length() { return values.size; },
    key(index) { return [...values.keys()][index] ?? null; },
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) { writes.push(key); values.set(key, value); },
    removeItem(key) { values.delete(key); }
  };
}

test('组合筛选所有系列、子分组、收藏和学习状态', () => {
  const counts = { F2L: 41, OLL: 57, PLL: 21, COLL: 40, ZBLL: 472 };
  assert.equal(Trainer.filterPool().length, 631);
  for (const [series, count] of Object.entries(counts)) {
    assert.equal(Trainer.filterPool({ series }).length, count);
  }
  const study = {
    [tPerm]: { favorite: true, status: 'practicing' },
    [jbPerm]: { favorite: true, status: 'mastered' },
    [oll]: { favorite: true, status: 'practicing' },
    'PLL:Ua Perm': { favorite: false, status: 'practicing' },
    'PLL:Y Perm': { favorite: true },
    'COLL:H 1': { favorite: true, status: 'unlearned' }
  };
  const filters = { series: 'PLL', subgroup: 'Adj corners', favoritesOnly: true, status: 'practicing' };
  assert.deepEqual(Trainer.filterPool(filters, study).map(item => item.id), [tPerm]);
  assert.deepEqual(new Set(Trainer.filterPool({ series: ['PLL', 'OLL'], favoritesOnly: true,
    status: ['practicing', 'mastered'] }, study).map(item => item.id)), new Set([tPerm, jbPerm, oll]));
  assert.deepEqual(new Set(Trainer.filterPool({ favoritesOnly: true, status: 'unlearned' }, study).map(item => item.id)),
    new Set(['PLL:Y Perm', 'COLL:H 1']));
  const parent = Trainer.filterPool({ series: 'ZBLL', subgroup: 'T' });
  const child = Trainer.filterPool({ series: 'ZBLL', subgroup: 'T1' });
  assert.ok(child.length && parent.length > child.length);
  assert.ok(child.every(item => item.subgroup === 'T' && item.subset === 'T1'));
  assert.equal(Trainer.filterPool({ series: 'Cross' }).length, 0);
});

test('每条目录公式的逆序打乱都能由原公式准确还原', () => {
  const filters = { favoritesOnly: true };
  const session = Trainer.createSession({ random: () => 0, now: () => now });
  for (const item of Trainer.filterPool()) {
    const question = session.draw({ filters, study: only(item.id) });
    assert.equal(question.id, item.id);
    assert.equal(question.auf, null);
    const moves = Moves.parseAlgorithm(question.algorithm);
    assert.deepEqual(question.setupMoves, moves.slice().reverse().map(Moves.inverse), item.id);
    assert.equal(apply([...question.setupMoves, ...moves]), Moves.solved, item.id);
  }
});

test('随机 AUF 覆盖 U、U′、U2，启用时使用当前自定义公式', () => {
  const filters = { favoritesOnly: true };
  const local = Store.create({ storage: storage() });
  local.formulaStudy.update(tPerm, { favorite: true, custom: { active: true, algorithm: 'r’ M2 x U' } });
  const study = local.formulaStudy.load();
  const inverse = ["U'", "x'", 'M2', 'Rw'];
  for (const [random, auf] of [[0, 'U'], [0.5, "U'"], [0.99999, 'U2']]) {
    const session = Trainer.createSession({ random: () => random });
    const question = session.draw({ filters, study, randomAuf: true });
    assert.equal(question.algorithm, "Rw' M2 x U");
    assert.equal(question.auf, auf);
    assert.deepEqual(question.setupMoves, [...inverse, auf]);
    assert.equal(apply([...question.setupMoves, Moves.inverse(auf), ...Moves.parseAlgorithm(question.algorithm)]), Moves.solved);
  }
  local.formulaStudy.update(tPerm, { custom: { active: false, algorithm: 'R' } });
  const session = Trainer.createSession({ random: () => 0 });
  assert.equal(session.draw({ filters, study: local.formulaStudy.load() }).algorithm,
    Trainer.filterPool(filters, study)[0].algorithm);
});

test('多题池排除上次 Case，单题池有 AUF 时排除上次预转', () => {
  const study = { ...only(tPerm), ...only(jbPerm) };
  const session = Trainer.createSession({ random: () => 0 });
  const filters = { favoritesOnly: true };
  const first = session.draw({ filters, study });
  assert.equal(session.draw({ filters }), null);
  const second = session.draw({ filters, study, randomAuf: true });
  assert.notEqual(second.id, first.id);
  assert.equal(session.draw({ filters, study }).id, first.id);

  const choices = { filters, study: only(tPerm), randomAuf: true };
  const one = session.draw(choices);
  const two = session.draw(choices);
  assert.equal(one.id, two.id);
  assert.notEqual(one.auf, two.auf);
  assert.equal(session.draw({ ...choices, randomAuf: false }).id, tPerm);
});

test('不同目录 Case 使用同一公式时也优先跳过重复打乱', () => {
  const coll = 'COLL:S 1';
  const study = { ...only(oll), ...only(coll), ...only(tPerm) };
  const filters = { favoritesOnly: true };
  const session = Trainer.createSession({ random: () => 0 });
  assert.equal(session.draw({ filters, study: only(oll) }).id, oll);
  assert.equal(session.draw({ filters, study }).id, tPerm);
  const first = session.draw({ filters, study: only(oll), randomAuf: true });
  const second = session.draw({ filters, study: only(coll), randomAuf: true });
  assert.equal(first.algorithm, second.algorithm);
  assert.notDeepEqual(first.setupMoves, second.setupMoves);
});

test('间隔复习权重同时考虑次数、速度、自评和距离上次练习的时长', () => {
  function entry(num, ms, rating, at = now) {
    let result;
    for (let i = 0; i < num; i++) result = Trainer.recordAttempt(tPerm, result, attempt(ms, rating, at));
    return result;
  }
  const weight = sample => Trainer.summarize(sample, now).reviewWeight;
  const strong = entry(10, 2500, 'good');
  const hard = entry(10, 2500, 'hard');
  const weak = entry(10, 2500, 'forgot');
  assert.ok(weight(weak) > weight(hard) && weight(hard) > weight(strong));
  assert.ok(weight(entry(10, 8500, 'good')) > weight(strong));
  assert.ok(weight(entry(1, 2500, 'good')) > weight(strong));
  assert.ok(weight(entry(10, 2500, 'good', now - 60 * dayMs)) > weight(strong));
  assert.equal(weight(entry(10, 2500, 'good', now + dayMs)), weight(strong));
  assert.ok(weight(undefined) > 0);

  const drawOptions = { filters: { favoritesOnly: true }, study: { ...only(tPerm), ...only(jbPerm) },
    stats: { [tPerm]: weak, [jbPerm]: strong } };
  let weakDraws = 0;
  for (let i = 0; i < 100; i++) {
    const draw = Trainer.createSession({ random: () => i / 100, now: () => now }).draw(drawOptions);
    if (draw.id === tPerm) weakDraws++;
  }
  assert.ok(weakDraws > 50 && weakDraws < 100, `弱项应更常出现，实际抽中 ${weakDraws} 次`);
});

test('统计保留最近五次和历史累计，连续熟练可跨过窗口', () => {
  let entry;
  for (let i = 1; i <= 7; i++) entry = Trainer.recordAttempt(tPerm, entry, attempt(i * 1000, 'good', now + i));
  const report = Trainer.summarize(entry, now + 7);
  assert.deepEqual(entry.recentAttempts.map(item => item.ms), [3000, 4000, 5000, 6000, 7000]);
  assert.deepEqual([report.count, report.recentAverageMs, report.bestMs, report.consecutiveGood], [7, 5000, 1000, 7]);
  entry = Trainer.recordAttempt(tPerm, entry, attempt(9000, 'forgot', now));
  assert.equal(entry.consecutiveGood, 0);
  assert.deepEqual(entry.recentAttempts.at(-1), attempt(9000, 'forgot', now));
  assert.equal(Trainer.summarize(entry).recentAverageMs, 6200);
  assert.deepEqual(Trainer.validateStats({ [tPerm]: entry })[tPerm], entry);
});

test('独立存储在多个实例间读取最新统计，并在重启后恢复', () => {
  const local = storage();
  const first = Store.create({ storage: local }).formulaTrainer;
  const second = Store.create({ storage: local }).formulaTrainer;
  assert.equal(Object.keys(first.load()).length, 0);
  assert.equal(local.getItem(trainerKey), null);
  first.record(tPerm, attempt());
  second.record(tPerm, attempt(5000, 'hard', now + 1000));
  first.record(oll, attempt(2400));
  const reloaded = Store.create({ storage: local }).formulaTrainer.load();
  assert.deepEqual(reloaded, first.load());
  assert.deepEqual(reloaded[tPerm].recentAttempts, [attempt(), attempt(5000, 'hard', now + 1000)]);
  assert.equal(reloaded[oll].count, 1);
  assert.deepEqual([...local.values.keys()], [trainerKey]);
  assert.throws(() => { reloaded[tPerm].recentAttempts[0].ms = 1; }, TypeError);
  assert.throws(() => first.record(tPerm, attempt(-1)), isInvalid);
  assert.equal(local.writes.length, 3);
});

const defaultGroup = Store.defaultGroup();
const group = { id: 'two', origin: 'legacy-2x2', name: '二阶训练', puzzle: '222' };
const legacyRecord = { uid: 'legacy-1', id: 1, ms: 1234, penalty: 'ok', scramble: 'R U',
  at: '2026-12-10T10:00:00.000Z', groupId: 'default', tags: ['练习'], note: '旧笔记' };
const legacyStudy = { [tPerm]: { favorite: true, status: 'practicing' } };
const oldBackup = { format: 'starcube', version: 3, groups: [defaultGroup, group],
  records: [legacyRecord, { ...legacyRecord, uid: '2x2-1', id: 2, groupId: group.id }], formulaStudy: legacyStudy };

test('旧数组、v2 与 v3 备份导入不创建或清空抽测键，并保留成绩与魔方类型', () => {
  for (const backup of [[legacyRecord], { format: 'starcube', version: 2, records: [legacyRecord] }, oldBackup]) {
    const local = storage();
    const store = Store.create({ storage: local });
    store.importRecords(JSON.stringify(backup));
    const exported = store.exportData();
    assert.deepEqual(exported.records, backup.records || backup);
    assert.deepEqual(exported.groups, backup.groups || [defaultGroup]);
    if (backup.formulaStudy) assert.deepEqual({ ...exported.formulaStudy }, legacyStudy);
    assert.equal(Object.hasOwn(exported, 'formulaTrainer'), false);
    assert.equal(local.getItem(trainerKey), null);
    store.formulaTrainer.record(tPerm, attempt());
    const raw = local.getItem(trainerKey);
    store.importRecords(JSON.stringify(backup));
    store.importRecords(JSON.stringify({ ...oldBackup, formulaTrainer: {} }));
    assert.equal(local.getItem(trainerKey), raw);
  }
});

test('抽测统计可备份还原，重复导入及同题的冲突遵循本地记录优先', () => {
  const source = Store.create({ storage: storage() });
  source.importRecords(JSON.stringify(oldBackup));
  source.formulaTrainer.record(tPerm, attempt());
  source.formulaTrainer.record(oll, attempt(2000, 'hard'));
  const raw = JSON.stringify(source.exportData());
  const fresh = Store.create({ storage: storage() });
  assert.equal(fresh.importRecords(raw).formulaTrainerAdded, 2);
  assert.deepEqual(fresh.exportData(), source.exportData());
  assert.equal(fresh.importRecords(raw).formulaTrainerAdded, 0);

  const local = Store.create({ storage: storage() });
  const kept = local.formulaTrainer.record(tPerm, attempt(7000, 'forgot'));
  assert.equal(local.importRecords(raw).formulaTrainerAdded, 1);
  assert.deepEqual(local.formulaTrainer.load()[tPerm], kept);
  assert.deepEqual(local.formulaTrainer.load()[oll], source.formulaTrainer.load()[oll]);
});

test('无抽测数据的旧备份指纹逐字相同，抽测字段有变化时指纹更新', () => {
  const local = storage();
  const model = Backup.create({ storage: local });
  const rows = [legacyRecord];
  model.observe(rows, [defaultGroup], legacyStudy);
  model.markExportRequested(1000);
  assert.equal(JSON.parse(local.getItem(backupKey)).exportedFingerprint, '4b763266cfe0bba50143d5fc75c9c11b');
  assert.equal(model.observe(rows, [defaultGroup], legacyStudy, {}).changed, false);

  const first = Trainer.recordAttempt(tPerm, undefined, attempt());
  const second = Trainer.recordAttempt(oll, undefined, attempt(2000));
  assert.equal(model.observe(rows, [defaultGroup], legacyStudy, { [tPerm]: first, [oll]: second }).changed, true);
  model.markExportRequested(2000);
  assert.equal(model.observe(rows, [defaultGroup], legacyStudy, { [oll]: { ...second }, [tPerm]: first }).changed, false);
  const changed = Trainer.recordAttempt(oll, second, attempt(1000, 'hard'));
  assert.equal(model.observe(rows, [defaultGroup], legacyStudy, { [oll]: changed, [tPerm]: first }).changed, true);
});

test('非法字段、伪造统计和原型链注入在任何导入写入前被拒绝', () => {
  const local = storage();
  const store = Store.create({ storage: local });
  const entry = Trainer.recordAttempt(tPerm, undefined, attempt());
  const invalidEntries = [
    { ...entry, extra: 1 }, { ...entry, count: 0 }, { ...entry, count: 2 }, { ...entry, bestMs: 1 },
    { ...entry, consecutiveGood: 0 }, { ...entry, recentAttempts: Array(1) },
    ...[attempt(-1), attempt(1, 'constructor'), attempt(1, 'good', 1.5), attempt('1000'), { ...attempt(), extra: 1 }]
      .map(row => ({ ...entry, recentAttempts: [row] })),
    Object.assign(Object.create({ count: 1 }), entry),
    { ...entry, recentAttempts: [JSON.parse('{"ms":3200,"rating":"good","at":0,"__proto__":{"polluted":true}}')] }
  ];
  for (const value of [null, [], Object.create({ [tPerm]: entry }), { 'PLL:unknown': entry },
    JSON.parse('{"__proto__":{"polluted":true}}'), { constructor: entry },
    ...invalidEntries.map(item => ({ [tPerm]: item }))]) {
    assert.throws(() => store.importRecords({ ...oldBackup, formulaTrainer: value }), isInvalid);
  }
  const getter = { ...oldBackup, get formulaTrainer() { throw new Error('getter was called'); } };
  assert.throws(() => store.importRecords(getter), isInvalid);
  assert.deepEqual(local.writes, []);
  assert.equal({}.polluted, undefined);
});

test('损坏数据原文保留，配额失败可重试且不会重复导入成绩', () => {
  const local = storage();
  const store = Store.create({ storage: local });
  const entry = Trainer.recordAttempt(tPerm, undefined, attempt());
  const backup = JSON.stringify({ ...oldBackup, formulaTrainer: { [tPerm]: entry } });
  const save = local.setItem;
  local.setItem = function (key, value) {
    if (key === trainerKey) throw new Error('QuotaExceededError');
    save.call(this, key, value);
  };
  assert.throws(() => store.importRecords(backup), err => err.partial?.added === 2 && /QuotaExceededError/.test(err.message));
  assert.equal(local.getItem(trainerKey), null);
  assert.equal(Object.keys(store.formulaTrainer.load()).length, 0);
  local.setItem = save;
  const retried = store.importRecords(backup);
  assert.equal(retried.added, 0);
  assert.equal(retried.formulaTrainerAdded, 1);
  local.values.set(trainerKey, '{"__proto__":{}}');
  assert.deepEqual(store.formulaTrainer.load()[tPerm], entry);
  assert.throws(() => store.formulaTrainer.record(tPerm, attempt()), isInvalid);
  assert.equal(local.getItem(trainerKey), '{"__proto__":{}}');
});
