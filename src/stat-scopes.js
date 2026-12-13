// 练习类型与统计范围。只筛选内存中的引用，存储、备份和每日进度始终使用全量数据。
(function (root) {
  'use strict';

  const node = typeof module !== 'undefined' && module.exports;
  const Stats = node ? require('./stats.js') : root.StarCubeStats;
  const Puzzles = node ? require('./puzzles.js') : root.StarCubePuzzles;
  const subsets = {
    full: { label: '随机打乱', hint: '全随机状态' },
    f2l:  { label: 'F2L+LL', hint: '底层十字已完成' },
    lsll: { label: 'LS+LL', hint: '只练前右槽和顶层' },
    ll:   { label: '顶层 LL', hint: '前两层已完成' },
    zbll: { label: 'ZBLL', hint: '顶层十字已完成' },
    pll:  { label: '纯 PLL', hint: '顶面同色，只练排列' }
  };

  const typeOf = record => record?.subset || 'full';
  const label = type => type === 'all' ? '全部类型' : type === 'full' ? '整拧' : subsets[type].label;
  const ofType = (records, type) => type === 'all' ? records : records.filter(record => typeOf(record) === type);

  function create(session, timerType) {
    let version = -1;
    let lastGroup, lastType, selected;
    const groups = new Map();
    const projectBests = new Map();
    const puzzleByGroup = new Map();

    function sync() {
      if (version !== session.dataVersion) {
        groups.clear();
        projectBests.clear();
        puzzleByGroup.clear();
        for (const group of session.groups) puzzleByGroup.set(group.id, Puzzles.normalize(group.puzzle));
        version = session.dataVersion;
      }
      const type = timerType();
      if (lastGroup !== session.currentGroupId || lastType !== type) {
        lastGroup = session.currentGroupId;
        selected = lastType = type;
      }
    }

    // 每个项目各算一次。即使是“全部类型”，三阶、单手和二阶等也不会互相刷新纪录。
    function bests(type) {
      if (projectBests.has(type)) return projectBests.get(type);
      const result = new Map();
      for (const record of session.allRecords) {
        if (type !== 'all' && typeOf(record) !== type) continue;
        const puzzle = puzzleByGroup.get(record.groupId);
        const value = Stats.effectiveMs(record);
        if (!puzzle || value === null || value >= (result.get(puzzle)?.value ?? Infinity)) continue;
        result.set(puzzle, { record, value });
      }
      projectBests.set(type, result);
      return result;
    }

    function group(id, type) {
      sync();
      if (!groups.has(id)) {
        const records = id === session.currentGroupId ? session.records : session.allRecords.filter(r => r.groupId === id);
        const numbers = new Map();
        const counts = new Map();
        records.forEach((r, i) => {
          numbers.set(r.uid, i + 1);
          counts.set(typeOf(r), (counts.get(typeOf(r)) || 0) + 1);
        });
        groups.set(id, { records, numbers, counts, scopes: new Map() });
      }
      const source = groups.get(id);
      if (!source.scopes.has(type)) {
        const records = ofType(source.records, type);
        const puzzle = puzzleByGroup.get(id);
        let bestAo5;
        source.scopes.set(type, {
          groupId: id, type, puzzle, records, counts: source.counts,
          total: source.records.length, label: label(type), best: Stats.personalBest(records),
          // 筛选后沿用组内原序号，保证图表、明细、海报和撤销提示对应同一把。
          numberOf: uid => source.numbers.get(uid),
          get globalBest() { return bests(type).get(puzzle) || null; },
          get projectBests() { return bests(type); },
          get bestAo5() {
            if (bestAo5 === undefined) bestAo5 = Stats.bestAo5Details(records);
            return bestAo5;
          }
        });
      }
      return source.scopes.get(type);
    }

    return {
      group,
      get timer() { sync(); return group(lastGroup, lastType); },
      get browse() { sync(); return group(lastGroup, selected); },
      select(type) {
        sync();
        if (type === 'all' || Object.hasOwn(subsets, type)) selected = type;
      }
    };
  }

  root.StarCubeStatScopes = { create, subsets, typeOf, label, ofType };
  if (node) module.exports = root.StarCubeStatScopes;
})(typeof self !== 'undefined' ? self : globalThis);
