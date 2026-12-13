'use strict';

const assert = require('assert');
const Store = require('../src/store.js');
const K = Store.keys;
let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log('PASS ' + name);
}
function record(id = 1, changes = {}) {
  return Object.assign({ id, ms: 10000 + id, penalty: 'ok', scramble: 'R U', at: '2026-10-25T00:00:00.000Z' }, changes);
}
function storage(initial = {}, options = {}) {
  const values = new Map(Object.entries(initial));
  let writes = 0;
  return {
    options, values,
    get length() { if (options.unreadable) throw new Error('SecurityError'); return values.size; },
    key(index) { return [...values.keys()][index] ?? null; },
    getItem(key) { if (options.unreadable) throw new Error('SecurityError'); return values.has(key) ? values.get(key) : null; },
    setItem(key, value) {
      if (options.readOnly || (options.failAfter !== undefined && writes >= options.failAfter)) throw new Error('QuotaExceededError');
      writes++;
      values.set(key, String(value));
    },
    removeItem(key) { if (options.readOnly) throw new Error('ReadOnlyError'); values.delete(key); },
    get writes() { return writes; }
  };
}

test('missing and unreadable storage are explicit and preserve source', () => {
  const absent = Store.create({ storage: null });
  assert.deepStrictEqual(absent.load().records, []);
  assert.strictEqual(absent.load().writable, false);
  assert.match(absent.load().notice, /不可用/);
  assert.throws(() => absent.put(record()), /不可用/);
  assert.throws(() => absent.remove('anything'), /不可用/);
  const raw = '[broken';
  const st = storage({ [K.legacy]: raw }, { unreadable: true });
  assert.strictEqual(Store.create({ storage: st }).load().writable, false);
  assert.strictEqual(st.values.get(K.legacy), raw);
});

test('mixed legacy data retains valid rows, original bytes and recoverable backup', () => {
  const raw = JSON.stringify([record(), { ...record(2), ms: 'damaged' }, record(3)]);
  const st = storage({ [K.legacy]: raw });
  const api = Store.create({ storage: st });
  const result = api.load();
  assert.strictEqual(result.records.length, 2);
  assert.strictEqual(result.writable, true);
  assert.match(result.notice, /隔离 1/);
  assert.strictEqual(st.getItem(K.legacy), raw);
  assert(api.backups().some(b => b.sourceKey === K.legacy && b.raw === raw));
  assert.match(api.load().notice, /隔离 1/); // Notice must survive successful migration.
});

test('malformed JSON and non-array legacy data are retained verbatim', () => {
  for (const raw of ['[not-json', '{"records":[]}']) {
    const st = storage({ [K.legacy]: raw });
    const api = Store.create({ storage: st });
    const result = api.load();
    assert.strictEqual(result.records.length, 0);
    assert.match(result.notice, /无法解析/);
    assert.strictEqual(st.getItem(K.legacy), raw);
    assert(api.backups().some(b => b.raw === raw));
  }
});

test('read-only storage displays valid legacy and v2 history and exports raw backup', () => {
  const raw = JSON.stringify([record(), { ...record(2), penalty: 'invalid' }]);
  const v2 = record(3, { uid: 'existing' });
  const st = storage({ [K.legacy]: raw, [K.itemPrefix + 'existing']: JSON.stringify(v2) }, { readOnly: true });
  const before = new Map(st.values);
  const api = Store.create({ storage: st });
  const result = api.load();
  assert.strictEqual(result.records.length, 2);
  assert.strictEqual(result.writable, false);
  assert.match(result.notice, /只保留在本次页面/);
  assert.match(result.notice, /隔离 1/);
  assert.deepStrictEqual(st.values, before);
  assert(api.exportData().backups.some(b => b.raw === raw));
});

test('two tabs migrate deterministically and do not duplicate legacy rows', () => {
  const raw = JSON.stringify([record(), record(2), record(2)]);
  const st = storage({ [K.legacy]: raw });
  const a = Store.create({ storage: st });
  const b = Store.create({ storage: st });
  const first = a.load();
  const second = b.load();
  assert.deepStrictEqual(first.records, second.records);
  assert.strictEqual(second.records.length, 3); // Actual duplicate rows in v1 retain occurrence identity.
  assert.strictEqual(new Set(second.records.map(r => r.uid)).size, 3);
  assert.strictEqual([...st.values.keys()].filter(k => k.startsWith(K.itemPrefix)).length, 3);
  assert.strictEqual(a.backups().length, 1);
  assert.strictEqual(st.getItem(K.legacy), raw);
});

test('independent first migrations against identical snapshots produce identical identities', () => {
  const raw = JSON.stringify([record(), record(2)]);
  const a = Store.create({ storage: storage({ [K.legacy]: raw }) });
  const b = Store.create({ storage: storage({ [K.legacy]: raw }) });
  assert.deepStrictEqual(a.load().records.map(r => r.uid), b.load().records.map(r => r.uid));
});

test('two tabs preserve both new records even when display IDs collide', () => {
  const st = storage();
  const a = Store.create({ storage: st });
  const b = Store.create({ storage: st });
  a.load(); b.load();
  const x = a.put(record(1, { ms: 11000 }));
  const y = b.put(record(1, { ms: 12000 }));
  assert.notStrictEqual(x.uid, y.uid);
  assert.deepStrictEqual(a.load().records.map(r => r.ms).sort(), [11000, 12000]);
  assert.deepStrictEqual(a.load().records, b.load().records);
});

test('tombstones prevent stale-tab writes and legacy migration from resurrecting records', () => {
  const raw = JSON.stringify([record()]);
  const st = storage({ [K.legacy]: raw });
  const a = Store.create({ storage: st });
  const b = Store.create({ storage: st });
  const old = a.load().records[0];
  b.load();
  b.remove(old.uid);
  assert.strictEqual(a.load().records.length, 0);
  assert.throws(() => a.put({ ...old, penalty: '+2' }), err => err.code === 'RECORD_DELETED');
  assert.strictEqual(b.load().records.length, 0);
  assert.strictEqual(st.getItem(K.legacy), raw);
  assert.notStrictEqual(st.getItem(K.itemPrefix + old.uid), null); // Raw record remains recoverable.
});

test('normal edits persist without a second copy and survive legacy reload', () => {
  const st = storage({ [K.legacy]: JSON.stringify([record()]) });
  const api = Store.create({ storage: st });
  const old = api.load().records[0];
  api.put({ ...old, penalty: '+2' });
  assert.strictEqual(api.load().records.length, 1);
  assert.strictEqual(api.load().records[0].penalty, '+2');
});

test('one damaged v2 item is isolated and never overwrites unaffected records', () => {
  const good = record(1, { uid: 'good' });
  const badRaw = '{invalid-json';
  const wrongUid = JSON.stringify(record(2, { uid: 'not-the-key' }));
  const st = storage({ [K.itemPrefix + 'good']: JSON.stringify(good), [K.itemPrefix + 'bad']: badRaw, [K.itemPrefix + 'other']: wrongUid });
  const api = Store.create({ storage: st });
  const loaded = api.load();
  assert.strictEqual(loaded.records.length, 1);
  assert.strictEqual(loaded.records[0].uid, 'good');
  assert.match(loaded.notice, /隔离 2/);
  assert(api.backups().some(b => b.raw === badRaw));
  assert.strictEqual(st.getItem(K.itemPrefix + 'bad'), badRaw);
  assert.match(api.load().notice, /隔离 2/);
});

test('strict invalid imports are rejected completely before writes', () => {
  const st = storage();
  const api = Store.create({ storage: st });
  for (const invalid of [record(0), record(1, { ms: -1 }), record(1, { ms: 1.5 }), record(1, { id: 1.2 }),
    record(1, { penalty: 'DNF' }), record(1, { at: 'yesterday' }), record(1, { at: '2026-02-30T00:00:00.000Z' }),
    record(1, { at: '2026-10-25T24:00:00.000Z' }),
    record(1, { uid: 'bad uid' }), record(1, { ms: Number.MAX_SAFE_INTEGER }), record(1, { scramble: null })]) {
    const before = new Map(st.values);
    assert.throws(() => api.importRecords([record(2), invalid]), err => err.code === 'INVALID_IMPORT');
    assert.deepStrictEqual(st.values, before);
  }
  assert.throws(() => api.importRecords({ format: 'other', version: 2, records: [] }), /格式或版本/);
  assert.throws(() => api.importRecords('{invalid'), /有效 JSON/);
});

test('import deduplicates repeat files and merges new rows', () => {
  const api = Store.create({ storage: storage() });
  const first = api.importRecords([record(), record(2), record(1)]);
  assert.strictEqual(first.added, 2);
  assert.strictEqual(first.skipped, 1);
  const second = api.importRecords([record(), record(3)]);
  assert.strictEqual(second.added, 1);
  assert.strictEqual(second.skipped, 1);
  assert.strictEqual(api.load().records.length, 3);
});

test('UID conflicts preserve both different scores and retry deterministically', () => {
  const api = Store.create({ storage: storage() });
  api.put(record(1, { uid: 'shared', ms: 10000 }));
  const result = api.importRecords([record(2, { uid: 'shared', ms: 11000 })]);
  assert.strictEqual(result.added, 1);
  assert.strictEqual(result.conflicts, 1);
  assert.strictEqual(api.load().records.length, 2);
  assert.strictEqual(api.load().records.find(r => r.uid === 'shared').ms, 10000);
  assert.strictEqual(api.importRecords([record(2, { uid: 'shared', ms: 11000 })]).added, 0);
});

test('import respects tombstones instead of reviving known deleted UIDs', () => {
  const api = Store.create({ storage: storage() });
  const saved = api.put(record());
  api.remove(saved.uid);
  const result = api.importRecords([saved]);
  assert.strictEqual(result.added, 0);
  assert.strictEqual(result.skipped, 1);
  assert.strictEqual(api.load().records.length, 0);
});

test('explicit undo restores retained identity, group and penalty without duplicating imports', () => {
  const st = storage(), a = Store.create({ storage: st }), b = Store.create({ storage: st });
  a.putGroup({ id: 'practice', origin: 'origin-practice', name: '专项练习' });
  const saved = a.put(record(7, { uid: 'restore-me', penalty: '+2', groupId: 'practice' }));
  const exported = a.exportData();
  const originalRaw = st.getItem(K.itemPrefix + saved.uid);
  const deletion = a.remove(saved.uid);
  assert.strictEqual(b.load().records.length, 0);
  assert.strictEqual(b.importRecords(exported).added, 0);
  assert.deepStrictEqual(a.restore(saved.uid, deletion.token), saved);
  assert.deepStrictEqual(b.load().records, [saved]);
  assert.strictEqual(st.getItem(K.itemPrefix + saved.uid), originalRaw, 'Undo must not rewrite the retained original');
  assert.strictEqual(b.importRecords(exported).added, 0, 'A restored UID remains a single record');
  assert.deepStrictEqual(a.exportData().records, [saved]);
  const writes = st.writes;
  assert.deepStrictEqual(a.restore(saved.uid, deletion.token), saved);
  assert.strictEqual(st.writes, writes, 'Repeat undo of the same deletion is read-only');
  b.put({ ...saved, penalty: 'dnf' });
  assert.strictEqual(a.restore(saved.uid, deletion.token).penalty, 'dnf', 'Repeat undo cannot replace a subsequent edit');
});

test('undo keeps legacy migration identity and subsequent edits persist', () => {
  const source = JSON.stringify([record()]);
  const st = storage({ [K.legacy]: source }), api = Store.create({ storage: st });
  const migrated = api.load().records[0];
  const deletion = api.remove(migrated.uid);
  assert.deepStrictEqual(api.restore(migrated.uid, deletion.token), migrated);
  api.put({ ...migrated, penalty: '+2' });
  assert.deepStrictEqual(api.load().records, [{ ...migrated, penalty: '+2' }]);
  assert.strictEqual(st.getItem(K.legacy), source);
});

test('different deletions in the same millisecond have separate undo tokens', () => {
  const st = storage(), a = Store.create({ storage: st }), b = Store.create({ storage: st });
  const saved = a.put(record(1, { uid: 'same-clock' }));
  const OriginalDate = global.Date;
  global.Date = class extends OriginalDate {
    constructor(...args) { super(...(args.length ? args : ['2026-11-14T12:00:00.000Z'])); }
    static now() { return new OriginalDate('2026-11-14T12:00:00.000Z').getTime(); }
  };
  let first, second;
  try { first = a.remove(saved.uid); second = b.remove(saved.uid); }
  finally { global.Date = OriginalDate; }
  assert.strictEqual(first.deletedAt, second.deletedAt);
  assert.notStrictEqual(first.token, second.token);
  const before = new Map(st.values);
  assert.throws(() => a.restore(saved.uid, first.token), err => err.code === 'RESTORE_CONFLICT');
  assert.deepStrictEqual(st.values, before);
  assert.strictEqual(a.load().records.length, 0);
  assert.deepStrictEqual(b.restore(saved.uid, second.token), saved);
  const third = a.remove(saved.uid);
  assert.throws(() => b.restore(saved.uid, second.token), err => err.code === 'RESTORE_CONFLICT');
  assert.strictEqual(a.load().records.length, 0);
  a.restore(saved.uid, third.token);
  assert.deepStrictEqual(b.load().records, [saved]);
});

test('a newer deletion during undo is never removed by the older undo', () => {
  const st = storage(), a = Store.create({ storage: st }), b = Store.create({ storage: st });
  const saved = a.put(record(1, { uid: 'racing-delete' }));
  const first = a.remove(saved.uid), setItem = st.setItem;
  let newest;
  st.setItem = function (key, value) {
    if (key.startsWith(K.restoredPrefix)) {
      st.setItem = setItem;
      newest = b.remove(saved.uid);
    }
    return setItem.call(this, key, value);
  };
  assert.throws(() => a.restore(saved.uid, first.token), err => err.code === 'RESTORE_CONFLICT');
  assert.strictEqual(a.load().records.length, 0);
  assert.strictEqual(JSON.parse(st.getItem(K.deletedPrefix + saved.uid)).token, newest.token);
  b.restore(saved.uid, newest.token);
  assert.deepStrictEqual(a.load().records, [saved]);
});

test('an overlapping old undo cannot overwrite the acknowledgement of a newer undo', () => {
  const st = storage(), a = Store.create({ storage: st }), b = Store.create({ storage: st });
  const saved = a.put(record(1, { uid: 'racing-undo' }));
  const first = a.remove(saved.uid), setItem = st.setItem;
  st.setItem = function (key, value) {
    if (key.startsWith(K.restoredPrefix)) {
      st.setItem = setItem;
      const next = b.remove(saved.uid);
      b.restore(saved.uid, next.token);
    }
    return setItem.call(this, key, value);
  };
  a.restore(saved.uid, first.token);
  assert.deepStrictEqual(b.load().records, [saved]);
  const finalDelete = b.remove(saved.uid);
  assert.strictEqual(a.load().records.length, 0);
  assert.throws(() => a.restore(saved.uid, first.token), err => err.code === 'RESTORE_CONFLICT');
  b.restore(saved.uid, finalDelete.token);
});

test('invalid, obsolete or unavailable undo records preserve all stored bytes', () => {
  const st = storage(), api = Store.create({ storage: st });
  const saved = api.put(record(1, { uid: 'undo-inputs' })), deletion = api.remove(saved.uid);
  for (const [uid, token] of [['bad uid', deletion.token], [saved.uid, null], [saved.uid, 'different-token']]) {
    const before = new Map(st.values);
    assert.throws(() => api.restore(uid, token), err => ['INVALID_RESTORE', 'RESTORE_CONFLICT'].includes(err.code));
    assert.deepStrictEqual(st.values, before);
  }
  for (const raw of [null, '{broken', JSON.stringify(record(1, { uid: 'other' }))]) {
    if (raw === null) st.values.delete(K.itemPrefix + saved.uid); else st.values.set(K.itemPrefix + saved.uid, raw);
    const before = new Map(st.values);
    assert.throws(() => api.restore(saved.uid, deletion.token), err => err.code === 'RECORD_UNAVAILABLE');
    assert.deepStrictEqual(st.values, before);
  }
});

test('failed undo writes and unavailable storage leave deletion and raw record intact', () => {
  const st = storage(), api = Store.create({ storage: st });
  const saved = api.put(record(1, { uid: 'undo-failure' })), deletion = api.remove(saved.uid);
  const before = new Map(st.values);
  st.options.readOnly = true;
  assert.throws(() => api.restore(saved.uid, deletion.token), /QuotaExceededError/);
  assert.deepStrictEqual(st.values, before);
  assert.strictEqual(api.load().records.length, 0);
  st.options.readOnly = false;
  st.options.failAfter = st.writes;
  assert.throws(() => api.restore(saved.uid, deletion.token), /QuotaExceededError/);
  assert.deepStrictEqual(st.values, before);
  delete st.options.failAfter;
  assert.deepStrictEqual(api.restore(saved.uid, deletion.token), saved);
  assert.throws(() => Store.create({ storage: null }).restore(saved.uid, deletion.token), err => err.code === 'STORAGE_UNAVAILABLE');
});

test('legacy or malformed deletion markers cannot be revived by guessed undo markers', () => {
  const saved = record(1, { uid: 'legacy-delete', groupId: 'default' });
  for (const raw of ['{broken', '{}', JSON.stringify({ uid: saved.uid, deletedAt: '2026-10-25T00:00:00.000Z' })]) {
    const st = storage({ [K.itemPrefix + saved.uid]: JSON.stringify(saved), [K.deletedPrefix + saved.uid]: raw });
    const api = Store.create({ storage: st });
    assert.strictEqual(api.load().records.length, 0);
    assert.throws(() => api.restore(saved.uid, 'guess'), err => err.code === 'RESTORE_CONFLICT');
    assert.throws(() => api.put(saved), err => err.code === 'RECORD_DELETED');
    assert.strictEqual(api.importRecords([saved]).added, 0);
  }
});

test('export and import round-trip live records and original raw backups', () => {
  const original = '[bad-json';
  const a = Store.create({ storage: storage({ [K.legacy]: original }) });
  a.load();
  a.put(record(1));
  a.put(record(2, { penalty: '+2' }));
  const exported = a.exportData();
  assert.strictEqual(exported.format, 'starcube');
  assert.strictEqual(exported.version, 3);
  const b = Store.create({ storage: storage() });
  b.importRecords(JSON.stringify(exported));
  assert.deepStrictEqual(b.exportData().records, exported.records);
  assert(b.backups().some(value => value.sourceKey === K.legacy && value.raw === original));
});

test('readonly import refuses writes while history stays visible', () => {
  const st = storage({ [K.legacy]: JSON.stringify([record()]) }, { readOnly: true });
  const api = Store.create({ storage: st });
  assert.throws(() => api.importRecords([record(2)]), /无法写入/);
  assert.strictEqual(api.load().records.length, 1);
});

test('partial quota failure is explicit and retry deduplicates already-saved records', () => {
  const st = storage();
  const api = Store.create({ storage: st });
  // import load writes one probe; then allow only one real record.
  st.options.failAfter = 2;
  assert.throws(() => api.importRecords([record(), record(2)]), err => err.partial && err.partial.added === 1 && /已写入 1/.test(err.message));
  delete st.options.failAfter;
  const retry = api.importRecords([record(), record(2)]);
  assert.strictEqual(retry.added, 1);
  assert.strictEqual(retry.skipped, 1);
  assert.strictEqual(api.load().records.length, 2);
});

test('stable order is ISO time, then display ID, then UID', () => {
  const api = Store.create({ storage: storage() });
  const t = '2026-10-25T01:00:00.000Z';
  api.put(record(2, { uid: 'z', at: t }));
  api.put(record(1, { uid: 'b', at: t }));
  api.put(record(1, { uid: 'a', at: t, ms: 12000 }));
  api.put(record(3, { uid: 'early', at: '2026-10-25T08:00:00+08:00' }));
  assert.deepStrictEqual(api.load().records.map(r => r.uid), ['early', 'a', 'b', 'z']);
});

test('old v1/v2 records resolve to default without changing migration IDs or raw source', () => {
  const oldStore = require('./fixtures/legacy-store-v2.js');
  const raw = JSON.stringify([record(1), record(2)]);
  const st = storage({ [K.legacy]: raw });
  const before = oldStore.create({ storage: st }).load().records;
  const api = Store.create({ storage: st });
  for (let i = 0; i < 3; i++) {
    const loaded = api.load();
    assert.deepStrictEqual(loaded.records.map(r => r.uid), before.map(r => r.uid));
    assert(loaded.records.every(r => r.groupId === 'default'));
    assert.strictEqual(loaded.groups.length, 1);
  }
  assert.strictEqual(st.getItem(K.legacy), raw);
  api.put({ ...api.load().records[0], penalty: '+2' });
  assert(api.backups().some(b => b.raw === JSON.stringify(before[0])));
});

const group = (id, name = '今晚练习', origin = 'origin-' + id) => ({ id, name, origin });
const backup = (groups, records = []) => ({ format: 'starcube', version: 3, groups, records });

test('group validation trims names, rejects empty, too long and malformed identity', () => {
  assert.strictEqual(Store.validateGroup(group('a', '  今晚练习  ')).name, '今晚练习');
  for (const name of ['', '  ', 'x'.repeat(41), 'a\nb']) assert.throws(() => Store.validateGroup(group('a', name)));
  assert.throws(() => Store.validateRecord(record(1, { groupId: '' })));
  assert.throws(() => Store.validateGroup(group('default', 'x', 'other')));
  assert.throws(() => Store.validateGroup(group('other', 'x', 'builtin-default')));
});

test('v3 roundtrip keeps empty groups, same-name groups and identical solves in different groups', () => {
  const a = Store.create({ storage: storage() });
  a.importRecords(backup([group('a'), group('b'), group('empty')], [record(1, { uid: 'a1', groupId: 'a' }), record(1, { uid: 'b1', groupId: 'b' })]));
  const exported = a.exportData();
  const b = Store.create({ storage: storage() });
  assert.strictEqual(b.importRecords(exported).added, 2);
  assert.strictEqual(b.importRecords(exported).added, 0);
  assert.deepStrictEqual(b.exportData().records, exported.records);
  assert.deepStrictEqual(b.exportData().groups, exported.groups);
});

test('group ID collision remaps records deterministically and preserves both trainings on retry', () => {
  const api = Store.create({ storage: storage() });
  api.putGroup(group('a', '本地'));
  api.put(record(1, { uid: 'r', groupId: 'a' }));
  const input = backup([group('a', '外部', 'foreign-a')], [record(1, { uid: 'r', groupId: 'a' })]);
  const result = api.importRecords(input);
  assert.strictEqual(result.groupConflicts, 1); assert.strictEqual(result.added, 1);
  const target = result.records.find(r => r.uid !== 'r').groupId;
  assert.notStrictEqual(target, 'a');
  assert.strictEqual(result.groups.find(g => g.id === target).name, '外部');
  assert.strictEqual(api.importRecords(input).added, 0);
  assert.strictEqual(api.load().groups.length, 3);
  const b = Store.create({ storage: storage() }); b.importRecords(api.exportData());
  assert.deepStrictEqual(b.load().records, api.load().records);
  api.putGroup({ ...api.load().groups.find(g => g.id === target), name: '本地新名' });
  api.importRecords(input);
  assert.strictEqual(api.load().groups.find(g => g.id === target).name, '本地新名');
});

test('missing and damaged groups recover without loss and export their original raw text', () => {
  const st = storage({ [K.groupPrefix + 'lost']: '{broken' });
  const api = Store.create({ storage: st });
  api.put(record(1, { uid: 'r', groupId: 'lost' }));
  const loaded = api.load();
  assert.strictEqual(loaded.records.length, 1); assert.match(loaded.notice, /恢复/);
  assert.match(loaded.groups.find(g => g.id === 'lost').name, /恢复的训练/);
  assert(api.exportData().backups.some(b => b.raw === '{broken'));
  const b = Store.create({ storage: storage() });
  const result = b.importRecords(backup([], [record(1, { uid: 'm', groupId: 'missing' })]));
  assert.strictEqual(result.recoveredGroups, 1); assert.strictEqual(result.added, 1);
  assert.strictEqual(b.importRecords(backup([], [record(1, { uid: 'm', groupId: 'missing' })])).added, 0);
});

test('complete validation rejects ambiguous group IDs before writing any import data', () => {
  const st = storage(); const api = Store.create({ storage: st });
  assert.throws(() => api.importRecords(backup([group('a'), group('a', 'other', 'other')], [record()])), /重复分组/);
  assert.strictEqual(st.writes, 0);
  assert.throws(() => api.importRecords(backup([group('a')], [record(1, { groupId: '*' })])), /分组/);
  assert.strictEqual(st.writes, 0);
  assert.throws(() => api.importRecords(backup([group('a'), group('b', 'different', 'origin-a')])), /来源身份/);
  assert.strictEqual(st.writes, 0);
});

test('renamed default group restores into fresh storage', () => {
  const api = Store.create({ storage: storage() });
  api.importRecords(backup([{ ...Store.defaultGroup(), name: '日常练习' }]));
  assert.strictEqual(api.load().groups[0].name, '日常练习');
});

test('two stores preserve concurrent group records and tombstones beat stale edits', () => {
  const st = storage(), a = Store.create({ storage: st }), b = Store.create({ storage: st });
  a.putGroup(group('a')); b.putGroup(group('b'));
  a.put(record(1, { uid: 'a1', groupId: 'a' })); b.put(record(1, { uid: 'b1', groupId: 'b' }));
  const stale = b.load().records.find(r => r.uid === 'a1'); a.remove('a1');
  assert.throws(() => b.put({ ...stale, penalty: '+2' }), /删除/);
  assert.deepStrictEqual(a.load().records.map(r => r.groupId), ['b']);
});

test('quota failure between group and record writes retries without orphan duplication', () => {
  const st = storage(); const api = Store.create({ storage: st });
  const data = backup([group('a')], [record(1, { uid: 'a1', groupId: 'a' })]);
  st.options.failAfter = 2;
  assert.throws(() => api.importRecords(data), err => err.partial?.groupsAdded === 1 && err.partial.added === 0);
  delete st.options.failAfter;
  assert.strictEqual(api.importRecords(data).added, 1);
  assert.strictEqual(api.importRecords(data).added, 0);
  assert.strictEqual(api.load().groups.length, 2);
  st.options.readOnly = true;
  assert.strictEqual(api.exportData().records[0].groupId, 'a');
});

test('removeGroup rejects default group and invalid group ids without any storage writes', () => {
  const st = storage();
  const api = Store.create({ storage: st });
  api.put(record(1, { uid: 'd1', groupId: 'default' }));
  const before = new Map(st.values);
  const writesBefore = st.writes;
  for (const badId of ['default', '', '  ', 'bad id', '*', null, undefined, 123]) {
    assert.throws(() => api.removeGroup(badId), err => err.code === 'INVALID_GROUP');
  }
  assert.strictEqual(st.writes, writesBefore);
  assert.deepStrictEqual(st.values, before);
  assert.strictEqual(api.load().records.length, 1);
  assert.strictEqual(api.load().groups[0].id, 'default');
});

test('removeGroup deletes empty and non-empty groups cleanly without leaving orphan records or stale group keys', () => {
  const st = storage();
  const a = Store.create({ storage: st });
  const b = Store.create({ storage: st });
  a.putGroup(group('empty', '空训练'));
  a.putGroup(group('target', '待删除'));
  a.putGroup(group('keep', '保留训练'));
  a.put(record(1, { uid: 'd1', groupId: 'default' }));
  const t1 = a.put(record(2, { uid: 't1', groupId: 'target', ms: 9000 }));
  a.put(record(3, { uid: 't2', groupId: 'target', ms: 9500 }));
  a.put(record(4, { uid: 'k1', groupId: 'keep', ms: 11000 }));

  const emptyResult = a.removeGroup('empty');
  assert.strictEqual(emptyResult.removedRecords, 0);
  assert.strictEqual(st.getItem(K.groupPrefix + 'empty'), null);
  assert.strictEqual(a.load().groups.some(g => g.id === 'empty'), false);

  const staleRecord = b.load().records.find(r => r.uid === t1.uid);
  const removed = a.removeGroup('target');
  assert.strictEqual(removed.removedRecords, 2);
  assert.strictEqual(st.getItem(K.groupPrefix + 'target'), null);

  const loaded = b.load();
  assert.strictEqual(loaded.groups.some(g => g.id === 'target'), false);
  assert.strictEqual(loaded.records.some(r => r.groupId === 'target'), false);
  assert.doesNotMatch(loaded.notice, /恢复/);
  assert.deepStrictEqual(loaded.records.map(r => r.uid).sort(), ['d1', 'k1']);
  assert.throws(() => b.put({ ...staleRecord, penalty: '+2' }), err => err.code === 'RECORD_DELETED');

  const exported = a.exportData();
  assert.strictEqual(exported.groups.some(g => g.id === 'target'), false);
  assert.strictEqual(exported.records.some(r => r.groupId === 'target'), false);
});

test('removeGroup enforces storage availability, read-only protection, partial quota retry and damaged backup retention', () => {
  assert.throws(() => Store.create({ storage: null }).removeGroup('a'), err => err.code === 'STORAGE_UNAVAILABLE');

  const ro = storage({ [K.groupPrefix + 'a']: JSON.stringify(group('a')) }, { readOnly: true });
  const roBefore = new Map(ro.values);
  assert.throws(() => Store.create({ storage: ro }).removeGroup('a'), err => err.code === 'STORAGE_UNAVAILABLE');
  assert.deepStrictEqual(ro.values, roBefore);

  const unreadable = storage({ [K.groupPrefix + 'a']: JSON.stringify(group('a')) }, { unreadable: true });
  const unBefore = new Map(unreadable.values);
  assert.throws(() => Store.create({ storage: unreadable }).removeGroup('a'), err => err.code === 'STORAGE_UNAVAILABLE');
  assert.deepStrictEqual(unreadable.values, unBefore);

  const st = storage();
  const api = Store.create({ storage: st });
  api.putGroup(group('partial', '部分写入'));
  api.put(record(1, { uid: 'p1', groupId: 'partial' }));
  api.put(record(2, { uid: 'p2', groupId: 'partial' }));
  // 允许 probe 写入 1 次 + 第 1 条 tombstone 写入 1 次，然后第 2 条失败
  st.options.failAfter = st.writes + 2;
  assert.throws(() => api.removeGroup('partial'), err => err.partial && err.partial.removedRecords === 1 && err.partial.totalRecords === 2);
  assert.notStrictEqual(st.getItem(K.groupPrefix + 'partial'), null, 'Group key stays intact until all group records are deleted');
  delete st.options.failAfter;
  const retry = api.removeGroup('partial');
  assert.strictEqual(retry.removedRecords, 1);
  assert.strictEqual(st.getItem(K.groupPrefix + 'partial'), null);
  assert.strictEqual(api.load().groups.some(g => g.id === 'partial'), false);
  assert.strictEqual(api.load().records.length, 0);

  const damagedStorage = storage({ [K.groupPrefix + 'broken']: '{broken' });
  const damagedApi = Store.create({ storage: damagedStorage });
  damagedApi.put(record(1, { uid: 'b1', groupId: 'broken' }));
  damagedApi.removeGroup('broken');
  assert.strictEqual(damagedStorage.getItem(K.groupPrefix + 'broken'), null);
  assert.strictEqual(damagedApi.load().records.length, 0);
  assert(damagedApi.backups().some(b => b.raw === '{broken'));
});

test('review tags and note validate cleanly, round-trip in v3 backup and preserve legacy content fingerprints', () => {
  const st = storage();
  const api = Store.create({ storage: st });
  const saved = api.put(record(1, {
    uid: 'tagged-1',
    tags: [' Cross 卡顿 ', 'F2L 流畅', 'Cross 卡顿'],
    note: '  这把绿十字没看清后方棱块 \r\n 需要放慢观察  '
  }));
  assert.deepStrictEqual(saved.tags, ['Cross 卡顿', 'F2L 流畅']);
  assert.strictEqual(saved.note, '这把绿十字没看清后方棱块 \n 需要放慢观察');

  const emptyMeta = api.put(record(2, { uid: 'empty-meta', tags: ['  '], note: '   ' }));
  assert.strictEqual('tags' in emptyMeta, false);
  assert.strictEqual('note' in emptyMeta, false);

  assert.throws(() => Store.validateRecord(record(3, { tags: 'not-array' })));
  assert.throws(() => Store.validateRecord(record(3, { tags: ['123456789012345678901'] })));
  assert.throws(() => Store.validateRecord(record(3, { tags: Array.from({ length: 9 }, (_, i) => 't' + i) })));
  assert.throws(() => Store.validateRecord(record(3, { note: 'x'.repeat(201) })));
  assert.throws(() => Store.validateRecord(record(3, { note: 'bad\x00note' })));

  const exported = api.exportData();
  const target = Store.create({ storage: storage() });
  const imported = target.importRecords(exported);
  assert.strictEqual(imported.added, 2);
  const reloaded = target.load().records.find(r => r.uid === 'tagged-1');
  assert.deepStrictEqual(reloaded.tags, ['Cross 卡顿', 'F2L 流畅']);
  assert.strictEqual(reloaded.note, '这把绿十字没看清后方棱块 \n 需要放慢观察');
});

test('formula study status and favorites persist independently of solve storage', () => {
  const st = storage({ 'starcube.settings.v1': '{"theme":"dark"}' });
  const a = Store.create({ storage: st }).formulaStudy;
  const b = Store.create({ storage: st }).formulaStudy;
  const id = 'OLL:OLL 27';
  assert.strictEqual(a.load()[id], undefined);
  assert.strictEqual(st.getItem(K.formulaStudy), null);
  a.update(id, { favorite: true, status: 'practicing' });
  b.update(id, { status: 'mastered' });
  assert.deepStrictEqual(a.load()[id], { favorite: true, status: 'mastered' });
  a.update('COLL:H 1', { status: 'unlearned' });
  const reloaded = Store.create({ storage: st }).formulaStudy;
  assert.strictEqual(reloaded.load()['COLL:H 1'].status, 'unlearned');
  assert.deepStrictEqual(reloaded.load()[id], { favorite: true, status: 'mastered' });
  assert.deepStrictEqual([...st.values.keys()], ['starcube.settings.v1', K.formulaStudy]);
});

test('custom moves are normalized and validated, switchable, and reset without losing study state', () => {
  const st = storage();
  const study = Store.create({ storage: st }).formulaStudy;
  const id = 'PLL:T Perm';
  study.update(id, { favorite: true, status: 'practicing' });
  study.update(id, { custom: { algorithm: '  r′\nU2  M x’', active: true } });
  const custom = { algorithm: "Rw' U2 M x'", active: true };
  assert.deepStrictEqual(study.load()[id].custom, custom);
  const raw = st.getItem(K.formulaStudy);
  for (const invalid of ['', 'R2\' U', 'R3', '3Rw', '(R U)2', 'R,U', 'x2y', 'R '.repeat(257)]) {
    assert.throws(() => study.update(id, { custom: { algorithm: invalid, active: true } }), err => err.code === 'INVALID_FORMULA_STUDY');
    assert.strictEqual(st.getItem(K.formulaStudy), raw);
  }
  study.update(id, { custom: { ...custom, active: false } });
  const reloaded = Store.create({ storage: st }).formulaStudy;
  assert.deepStrictEqual(reloaded.load()[id].custom, { ...custom, active: false });
  reloaded.update(id, { custom: null });
  assert.deepStrictEqual(study.load()[id], { favorite: true, status: 'practicing', custom: null });
});

test('legacy arrays and v2/v3 JSON import preserve records, groups, backups and local study bytes', () => {
  const original = { sourceKey: K.legacy, raw: '[old bytes]', reason: 'legacy' };
  const rows = [record(1), record(2, { groupId: 'practice' })];
  const practice = group('practice', '练习');
  const fixtures = [rows,
    { format: 'starcube', version: 2, records: rows, backups: [original] },
    { format: 'starcube', version: 3, records: rows, groups: [practice], backups: [original] }];
  for (const fixture of fixtures) {
    const st = storage();
    const api = Store.create({ storage: st });
    api.formulaStudy.update('F2L:F2L 1', { favorite: true, status: 'mastered', custom: { algorithm: 'R U', active: true } });
    const localStudy = st.getItem(K.formulaStudy);
    const json = JSON.stringify(fixture);
    assert.strictEqual(api.importRecords(json).added, 2);
    assert.strictEqual(api.importRecords(json).added, 0);
    assert.deepStrictEqual(api.load().records.map(({ uid, ...data }) => data), [{ ...rows[0], groupId: 'default' }, rows[1]]);
    assert.strictEqual(st.getItem(K.formulaStudy), localStudy);
    if (fixture.version === 3) assert.deepStrictEqual(api.load().groups.find(item => item.id === practice.id), practice);
    if (fixture.backups) assert(api.backups().some(item => item.raw === original.raw));
  }
  const fresh = storage();
  Store.create({ storage: fresh }).importRecords(JSON.stringify(fixtures[2]));
  assert.strictEqual(fresh.getItem(K.formulaStudy), null);
});

test('formula study JSON round-trips and fills only fields not set locally', () => {
  const source = Store.create({ storage: storage() });
  const id = 'PLL:T Perm';
  const otherId = 'OLL:OLL 27';
  const alternative = { algorithm: "R U'", active: false };
  source.formulaStudy.update(id, { favorite: true, status: 'mastered', custom: alternative });
  source.formulaStudy.update(otherId, { favorite: true, status: 'practicing', custom: { ...alternative, active: true } });
  const raw = JSON.stringify(source.exportData());
  const fresh = Store.create({ storage: storage() });
  assert.strictEqual(fresh.importRecords(raw).formulaStudyAdded, 2);
  assert.deepStrictEqual(fresh.formulaStudy.load(), source.formulaStudy.load());
  const local = Store.create({ storage: storage() });
  local.formulaStudy.update(id, { favorite: false, status: 'unlearned', custom: null });
  local.formulaStudy.update(otherId, { status: 'mastered' });
  assert.strictEqual(local.importRecords(raw).formulaStudyAdded, 1);
  assert.deepStrictEqual(local.formulaStudy.load()[id], { favorite: false, status: 'unlearned', custom: null });
  assert.deepStrictEqual(local.formulaStudy.load()[otherId], { favorite: true, status: 'mastered', custom: { ...alternative, active: true } });
  assert.strictEqual(local.importRecords(raw).formulaStudyAdded, 0);
});

test('invalid formula backups write nothing, and a blocked study write can be retried after a partial import', () => {
  const st = storage();
  const api = Store.create({ storage: st });
  const id = 'PLL:T Perm';
  const input = { ...backup([], [record()]), formulaStudy: { [id]: { custom: { algorithm: 'Q', active: true } } } };
  assert.throws(() => api.importRecords(JSON.stringify(input)), /无法识别魔方记号/);
  assert.throws(() => api.importRecords(JSON.stringify({ ...input, formulaStudy: JSON.parse('{"__proto__":{"favorite":true}}') })), /公式编号无效/);
  assert.strictEqual(st.writes, 0);
  input.formulaStudy[id].custom.algorithm = 'M2 U';
  const write = st.setItem;
  st.setItem = (key, value) => {
    if (key === K.formulaStudy) throw new Error('QuotaExceededError');
    write(key, value);
  };
  assert.throws(() => api.importRecords(input), err => err.partial?.added === 1 && /QuotaExceededError/.test(err.message));
  assert.strictEqual(st.getItem(K.formulaStudy), null);
  st.setItem = write;
  const retried = api.importRecords(input);
  assert.strictEqual(retried.added, 0);
  assert.strictEqual(retried.formulaStudyAdded, 1);
  assert.strictEqual(api.formulaStudy.load()[id].custom.algorithm, 'M2 U');
});

test('CFOP splits validate strictly, round-trip in v3 backup and keep legacy fingerprints byte-identical', () => {
  const st = storage();
  const api = Store.create({ storage: st });
  const splits = [1200, 5000, 1800, 3001];
  const saved = api.put(record(1, { uid: 'splits-1', ms: 11001, splits }));
  assert.deepStrictEqual(saved.splits, splits);
  const plain = api.put(record(2, { uid: 'plain-2' }));
  assert.strictEqual('splits' in plain, false);

  for (const bad of [[1, 2, 3], [1, 2, 3, 4, 5], 'not-array', { 0: 1, 1: 2, 2: 3, 3: 4 },
    [1, 2, 3, -1], [1, 2, 3, 4.5], [1, 2, 3, '4'], [1, 2, 3, NaN], [1, 2, 3, null], [1, 2, 3, Infinity]]) {
    assert.throws(() => Store.validateRecord(record(3, { ms: 10, splits: bad })),
      err => err.code === 'INVALID_RECORD', JSON.stringify(bad));
  }
  // 四段之和必须严格等于原始用时
  assert.throws(() => Store.validateRecord(record(3, { ms: 11001, splits: [1200, 5000, 1800, 3000] })), err => err.code === 'INVALID_RECORD');
  assert.throws(() => Store.validateRecord(record(3, { ms: 11001, splits: [1200, 5000, 1800, 3002] })), err => err.code === 'INVALID_RECORD');
  // 未提供 splits（含 null）时不写入该键
  assert.strictEqual('splits' in Store.validateRecord(record(3, { splits: undefined })), false);
  assert.strictEqual('splits' in Store.validateRecord(record(3, { splits: null })), false);
  assert.deepStrictEqual(Store.validateRecord(record(3, { ms: 0, splits: [0, 0, 0, 0] })).splits, [0, 0, 0, 0]);

  const exported = api.exportData();
  assert.deepStrictEqual(exported.records.find(r => r.uid === 'splits-1').splits, splits);
  const target = Store.create({ storage: storage() });
  assert.strictEqual(target.importRecords(exported).added, 2);
  const reloaded = target.load().records;
  assert.deepStrictEqual(reloaded.find(r => r.uid === 'splits-1').splits, splits);
  assert.strictEqual('splits' in reloaded.find(r => r.uid === 'plain-2'), false);

  // 仅 splits 不同的两条成绩内容不同，导入不会互相去重
  const twin = Store.create({ storage: storage() });
  const result = twin.importRecords({ format: 'starcube', version: 3, groups: [{ id: 'default', origin: 'builtin-default', name: '默认训练' }],
    records: [record(9, { ms: 10000, splits: [1000, 5000, 1600, 2400] }), record(10, { ms: 10000 })] });
  assert.strictEqual(result.added, 2);
});

test('only the five named subsets persist, and plain v2 and v3 scores remain unmarked', () => {
  const api = Store.create({ storage: storage() });
  const v2 = { format: 'starcube', version: 2, records: [record(1, { uid: 'legacy-plain' })] };
  const v3 = { format: 'starcube', version: 3, groups: [Store.defaultGroup()],
    records: [record(2, { uid: 'old-split', splits: [1000, 5000, 2000, 2002], tags: ['练习'], note: '旧记录' })] };
  assert.strictEqual(api.importRecords(v2).added, 1);
  assert.strictEqual(api.importRecords(v3).added, 1);
  for (const subset of [undefined, null, '', 'full', 'unknown', 'PLL', ['pll'], 1]) {
    assert.strictEqual(Object.hasOwn(Store.validateRecord(record(1, { subset })), 'subset'), false);
  }
  const subsets = ['f2l', 'lsll', 'll', 'zbll', 'pll'];
  subsets.forEach((subset, index) => {
    const saved = api.put(record(index + 3, { subset }));
    assert.strictEqual(api.put({ ...saved, penalty: '+2' }).subset, subset);
  });
  const exported = api.exportData();
  assert.strictEqual(exported.version, 3);
  assert.deepStrictEqual(exported.records.slice(0, 2), [v2.records[0], v3.records[0]].map(row => ({ ...row, groupId: 'default' })));
  assert.deepStrictEqual(exported.records.slice(2).map(row => row.subset), subsets);
  const st = storage();
  const target = Store.create({ storage: st });
  assert.strictEqual(target.importRecords(JSON.stringify(exported)).added, 7);
  assert.deepStrictEqual(Store.create({ storage: st }).exportData().records, exported.records);
  assert.strictEqual(target.importRecords(v2).skipped, 1);
  assert.strictEqual(target.importRecords(v3).skipped, 1);
});

test('import deduplication distinguishes each subset and preserves ordinary records sharing the same UID', () => {
  const api = Store.create({ storage: storage() });
  const plain = record(1, { uid: 'same-uid' });
  const rows = [plain, ...['f2l', 'lsll', 'll', 'zbll', 'pll'].map(subset => ({ ...plain, subset }))];
  const first = api.importRecords(rows);
  assert.strictEqual(first.added, 6);
  assert.strictEqual(first.conflicts, 5);
  assert.strictEqual(first.records.find(row => row.uid === 'same-uid').subset, undefined);
  assert.strictEqual(new Set(first.records.map(row => row.uid)).size, 6);
  assert.strictEqual(api.importRecords(rows).skipped, 6);
  assert.strictEqual(api.importRecords(rows.map(({ uid, ...row }) => row)).skipped, 6);
  assert.deepStrictEqual(api.load().records, first.records);
});

test('a subset name matching an old group ID cannot merge distinct performances during import', () => {
  const api = Store.create({ storage: storage() });
  const rows = [record(1, { groupId: 'pll' }), record(1, { subset: 'pll' })];
  assert.strictEqual(api.importRecords(rows).added, 2);
  const saved = api.load().records;
  assert.ok(saved.some(row => row.groupId === 'pll' && !Object.hasOwn(row, 'subset')));
  assert.ok(saved.some(row => row.groupId === 'default' && row.subset === 'pll'));
  assert.strictEqual(api.importRecords(rows).skipped, 2);
});

test('legacy migration identities stay byte-identical for ordinary records with or without splits', () => {
  // 复刻 v2.7.0 的 content() 与 hash()，保证新增 subset 不影响旧成绩指纹。
  function legacyContent(rec, includeId) {
    const fields = includeId ? [rec.id, rec.ms, rec.penalty, rec.scramble, rec.at] : [rec.ms, rec.penalty, rec.scramble, rec.at];
    if (rec.groupId && rec.groupId !== 'default') fields.push(rec.groupId);
    if ((rec.tags && rec.tags.length) || rec.note) {
      fields.push(rec.tags || []);
      fields.push(rec.note || '');
    }
    if (Array.isArray(rec.splits)) fields.push(rec.splits);
    return JSON.stringify(fields);
  }
  function legacyHash(text) {
    const seeds = [2166136261, 2246822507, 3266489909, 668265263];
    for (let p = 0; p < text.length; p++) {
      const c = text.charCodeAt(p);
      for (let i = 0; i < seeds.length; i++) seeds[i] = Math.imul(seeds[i] ^ (c + i * 257), 16777619) >>> 0;
    }
    return seeds.map(v => ('00000000' + v.toString(16)).slice(-8)).join('');
  }
  const rows = [record(1), record(2, { tags: ['Cross 卡顿'], note: '这把卡了' }), record(3, { groupId: 'practice' }),
    record(4, { splits: [1000, 5000, 2000, 2004] })];
  const api = Store.create({ storage: storage({ [K.legacy]: JSON.stringify(rows) }) });
  const migrated = api.load().records;
  assert.strictEqual(migrated.length, 4);
  assert.deepStrictEqual(migrated.map(r => r.uid), rows.map(row =>
    'legacy-' + legacyHash(legacyContent(Store.validateRecord(row), true)) + '-1'));
  assert.ok(migrated.slice(0, 3).every(r => !('splits' in r)));
  assert.ok(migrated.every(r => !Object.hasOwn(r, 'subset')));
});

console.log('\n' + passed + ' store regression groups passed.');
