(function (root) {
  'use strict';

  var DEFAULT_KEY = 'starcube.backup.v1';
  var MAX_SAFE = 9007199254740991;

  function integer(value, maximum) {
    return typeof value === 'number' && isFinite(value) && value >= 0 &&
      Math.floor(value) === value && value <= maximum;
  }

  // A compact content fingerprint, not a security primitive. Sorting canonical
  // rows makes display order irrelevant while preserving every exported field.
  function fingerprint(records, groups, formulaStudy, formulaTrainer) {
    function row(record) {
      record = record || {};
      var base = [record.uid, record.id, record.ms, record.penalty,
        record.scramble, record.at, record.groupId];
      if ((Array.isArray(record.tags) && record.tags.length) || (typeof record.note === 'string' && record.note)) {
        base.push(record.tags || []);
        base.push(record.note || '');
      }
      // 仅有 splits 的成绩才追加该字段：不含 splits 的旧备份指纹保持字节级不变。
      if (Array.isArray(record.splits)) base.push(record.splits);
      if (record.subset) base.push({ subset: record.subset });
      return JSON.stringify(base);
    }
    function groupRow(group) {
      group = group || {};
      return JSON.stringify([group.id, group.origin, group.name]);
    }
    var rows = [records.map(row).sort(), groups.map(groupRow).sort()];
    var ids = Object.keys(formulaStudy || {}).sort();
    // Keep the old fingerprint for backups with no formula study data.
    if (ids.length) rows.push(ids.map(function (id) {
      var entry = formulaStudy[id];
      return [id, entry.favorite, entry.status, entry.custom && [entry.custom.algorithm, entry.custom.active], entry.custom === null];
    }));
    var trainerIds = Object.keys(formulaTrainer || {}).sort();
    if (trainerIds.length) rows.push(['formulaTrainer', trainerIds.map(function (id) {
      var entry = formulaTrainer[id];
      return [id, entry.count, entry.bestMs, entry.consecutiveGood, entry.recentAttempts.map(function (attempt) {
        return [attempt.ms, attempt.rating, attempt.at];
      })];
    })]);
    var text = JSON.stringify(rows);
    var seeds = [2166136261, 2246822507, 3266489909, 668265263];
    for (var p = 0; p < text.length; p++) {
      var c = text.charCodeAt(p);
      for (var i = 0; i < seeds.length; i++) {
        seeds[i] = Math.imul(seeds[i] ^ (c + i * 257), 16777619) >>> 0;
      }
    }
    return seeds.map(function (value) { return ('00000000' + value.toString(16)).slice(-8); }).join('');
  }

  function emptyMetadata() {
    return { version: 1, lastExportRequestedAt: null, exportedFingerprint: null,
      exportedCount: 0, reminderCount: 0 };
  }

  function validMetadata(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value) || value.version !== 1 ||
        !integer(value.exportedCount, MAX_SAFE) || !integer(value.reminderCount, MAX_SAFE) ||
        value.reminderCount < value.exportedCount) return false;
    if (value.lastExportRequestedAt === null) {
      return value.exportedFingerprint === null && value.exportedCount === 0;
    }
    return integer(value.lastExportRequestedAt, 8640000000000000) &&
      typeof value.exportedFingerprint === 'string' && /^[0-9a-f]{32}$/.test(value.exportedFingerprint);
  }

  function create(options) {
    options = options || {};
    var key = typeof options.key === 'string' && options.key.length ? options.key : DEFAULT_KEY;
    var threshold = integer(options.threshold, MAX_SAFE) && options.threshold > 0 ? options.threshold : 100;
    var storage;
    try {
      storage = Object.prototype.hasOwnProperty.call(options, 'storage') ? options.storage : root.localStorage;
    } catch (err) { storage = null; }
    var metadata = emptyMetadata();
    var lastRaw;
    var canPersist = false;
    var writeFailed = false;
    var observed = false;
    var count = 0;
    var emptyFingerprint = fingerprint([], []);
    var currentFingerprint = emptyFingerprint;
    var pendingFingerprint = null;

    function getFingerprint() {
      if (pendingFingerprint) {
        currentFingerprint = pendingFingerprint();
        pendingFingerprint = null;
      }
      return currentFingerprint;
    }

    function readLatest() {
      // Never repair or replace malformed metadata automatically. This module
      // owns only its dedicated key; failures never affect the record store.
      try {
        if (!storage || typeof storage.getItem !== 'function') {
          canPersist = false;
          return;
        }
        var raw = storage.getItem(key);
        if (raw !== null && (typeof raw !== 'string' || raw.length > 2048)) {
          canPersist = false;
          return;
        }
        var parsed = raw === null ? emptyMetadata() : JSON.parse(raw);
        if (!validMetadata(parsed)) { canPersist = false; return; }
        canPersist = typeof storage.setItem === 'function';
        // A failed write can still update this tab's reminder. Keep that local
        // state until the durable key actually changes (e.g. in another tab).
        if (raw !== lastRaw) {
          metadata = { version: 1, lastExportRequestedAt: parsed.lastExportRequestedAt,
            exportedFingerprint: parsed.exportedFingerprint, exportedCount: parsed.exportedCount,
            reminderCount: parsed.reminderCount };
          lastRaw = raw;
        }
      } catch (err) { canPersist = false; }
    }

    function describe() {
      var changed = observed && (count !== metadata.exportedCount ||
        getFingerprint() !== (metadata.exportedFingerprint || emptyFingerprint));
      return {
        due: changed && count - metadata.reminderCount >= threshold,
        changed: changed,
        // This is net growth since export, not a cumulative solve counter.
        // Edits/deletions are represented by changed even when this is zero.
        pendingCount: Math.max(0, count - metadata.exportedCount),
        lastExportRequestedAt: metadata.lastExportRequestedAt,
        metadataWritable: canPersist && !writeFailed
      };
    }

    function save(next) {
      metadata = next;
      if (!canPersist) return describe();
      try {
        var raw = JSON.stringify(next);
        storage.setItem(key, raw);
        lastRaw = raw;
        writeFailed = false;
      } catch (err) { writeFailed = true; }
      return describe();
    }

    function refresh() { readLatest(); return describe(); }

    function observe(records, groups, formulaStudy, formulaTrainer) {
      records = Array.isArray(records) ? records : [];
      groups = Array.isArray(groups) ? groups : [];
      // 条数变化时可以直接确定有改动。条数相等、导出或其他端更新标记时再比较完整内容。
      // App 通过替换对象更新单条成绩；复制数组可防止下一次增删影响待计算的快照。
      if (options.deferFingerprint) {
        const rows = records.slice(), training = groups.slice();
        pendingFingerprint = () => fingerprint(rows, training, formulaStudy, formulaTrainer);
      } else {
        currentFingerprint = fingerprint(records, groups, formulaStudy, formulaTrainer);
      }
      count = records.length;
      observed = true;
      return refresh();
    }

    function markExportRequested(now, exported) {
      readLatest();
      if (!observed) return describe();
      var at = now === undefined ? Date.now() : now;
      if (!integer(at, 8640000000000000)) return describe();
      // A delayed action from an older tab must not regress a newer marker.
      if (metadata.lastExportRequestedAt !== null && at < metadata.lastExportRequestedAt) return describe();
      var snapshot = exported || { fingerprint: getFingerprint(), count: count };
      return save({ version: 1, lastExportRequestedAt: at, exportedFingerprint: snapshot.fingerprint,
        exportedCount: snapshot.count, reminderCount: snapshot.count });
    }

    function captureExport() {
      var snapshot = { fingerprint: getFingerprint(), count: count };
      var requestedAt = Date.now();
      return function () { return markExportRequested(requestedAt, snapshot); };
    }

    function snooze() {
      readLatest();
      if (!observed) return describe();
      return save({ version: 1, lastExportRequestedAt: metadata.lastExportRequestedAt,
        exportedFingerprint: metadata.exportedFingerprint, exportedCount: metadata.exportedCount,
        reminderCount: Math.max(count, metadata.reminderCount) });
    }

    readLatest();
    return { observe: observe, status: refresh, refresh: refresh,
      markExportRequested: markExportRequested, captureExport: captureExport, snooze: snooze };
  }

  var api = { create: create };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.StarCubeBackup = api;
})(typeof self !== 'undefined' ? self : globalThis);
