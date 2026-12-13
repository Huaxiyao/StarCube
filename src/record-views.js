// 计时摘要、最近成绩、记录网格与共用的成绩显示格式。
(function (root) {
  'use strict';

  const Stats = root.StarCubeStats;
  const Scopes = root.StarCubeStatScopes;

  function formatAt(iso) {
    var date = new Date(iso);
    if (isNaN(date.getTime())) return '—';
    function pad(value) { return String(value).padStart(2, '0'); }
    return pad(date.getMonth() + 1) + '-' + pad(date.getDate()) + ' ' +
      pad(date.getHours()) + ':' + pad(date.getMinutes());
  }

  function reviewValue(value) { return value === null ? '—' : value === 'DNF' ? 'DNF' : Stats.formatMs(value); }

  var PHASE_KEYS = ['cross', 'f2l', 'oll', 'pll'];
  var PHASE_LABELS = ['Cross', 'F2L', 'OLL', 'PLL'];

  function buildPhaseSegments(values, total) {
    return PHASE_KEYS.map(function (key, index) {
      var seg = document.createElement('span');
      seg.className = 'phase-seg is-' + key;
      seg.setAttribute('data-phase', key);
      seg.style.width = (total > 0 ? Math.round(values[index] / total * 1000) / 10 : 0) + '%';
      return seg;
    });
  }

  function buildPhaseRow(key, label, metaText, valueText, isWeak) {
    var li = document.createElement('li');
    li.className = 'phase-row is-' + key + (isWeak ? ' is-weak' : '');
    var name = document.createElement('span');
    name.className = 'phase-name';
    name.append(document.createElement('i'), document.createTextNode(label));
    var meta = document.createElement('span');
    meta.className = 'phase-meta';
    meta.textContent = metaText;
    var value = document.createElement('span');
    value.className = 'phase-value';
    value.textContent = valueText;
    li.append(name, meta, value);
    return li;
  }

  function create(el, options) {
    const { session, settings, scopes, currentPuzzle, formatDisplayMs, formatDisplayResult,
      canChangeGroup, supportsSubsets, renderApp,
      openRecord, switchView, exportHistoryCsv } = options;
    let lastPrecision = null;
    let gridKey = null;
    let visibleEntries = [];
    let gridFormat = null;

    var recordsFilter = 'all';
    var recordsSort = 'latest';
    var recordsPageLimit = 60;

    let lastTimer, lastBrowse, recentScope;
    var recentDetailButtons = [];

    function setStatValue(node, value) {
      if (value === null) {
        node.textContent = '—';
        node.classList.remove('is-dnf');
        return;
      }
      if (value === 'DNF') {
        node.textContent = 'DNF';
        node.classList.add('is-dnf');
        return;
      }
      node.textContent = formatDisplayMs(value);
      node.classList.remove('is-dnf');
    }

    function renderTypeFilters(scope) {
      const supported = supportsSubsets(scope.puzzle);
      const types = Object.keys(Scopes.subsets).filter(type =>
        supported || type === 'full' || scope.counts.has(type));
      el.recordsTypeBar.hidden = el.reviewTypeBar.hidden = types.length === 1;
      for (const select of [el.recordsType, el.reviewType]) {
        const choices = [...types, 'all'].map(type => {
          const option = document.createElement('option');
          option.value = type;
          const n = type === 'all' ? scope.total : scope.counts.get(type) || 0;
          option.textContent = Scopes.label(type) + ' · ' + n + ' 把';
          return option;
        });
        select.replaceChildren(...choices);
        select.value = scope.type;
      }
    }

    function renderProjects(scope) {
      const bests = scope.projectBests;
      const visible = bests.size > (bests.has(scope.puzzle) ? 1 : 0);
      el.projectBests.hidden = !visible;
      el.projectBestsTitle.textContent = '各项目最佳 · ' + scope.label;
      if (!visible) {
        el.projectBests.open = false;
        el.projectBestsList.replaceChildren();
        return;
      }
      const buttons = [];
      for (const puzzle of root.StarCubePuzzles.list) {
        const best = bests.get(puzzle.id);
        if (!best) continue;
        const button = document.createElement('button');
        button.type = 'button';
        button.setAttribute('aria-haspopup', 'dialog');
        button.dataset.project = puzzle.id;
        button.setAttribute('data-record-uid', best.record.uid);
        button.textContent = puzzle.name;
        const time = document.createElement('strong');
        time.textContent = formatDisplayResult(best.record);
        button.appendChild(time);
        button.addEventListener('click', () => openRecord(best.record.uid, button));
        buttons.push(button);
      }
      el.projectBestsList.replaceChildren(...buttons);
    }

    function renderStats() {
      const timer = scopes.timer, browse = scopes.browse;
      if (lastTimer === timer && lastBrowse === browse && lastPrecision === settings.precision) return;
      if (lastBrowse && (lastBrowse.groupId !== browse.groupId || lastBrowse.type !== browse.type)) {
        recordsFilter = 'all';
        recordsPageLimit = 60;
      }
      lastPrecision = settings.precision;
      lastTimer = timer;
      lastBrowse = browse;
      renderTypeFilters(browse);
      renderProjects(browse);
      const mixed = browse.type === 'all';
      el.statsTitle.textContent = '本组统计 · ' + browse.label;
      el.pbLabel.textContent = mixed ? '本组最快' : '本组 PB';
      el.globalPbLabel.textContent = mixed ? '同项目最快' : '同项目 PB';
      el.corePbLabel.textContent = supportsSubsets(timer.puzzle) ? timer.label + ' PB' : 'PB';
      const renderMetrics = (scope, core) => {
        const list = scope.records;
        const averages = core ? [el.coreAo5, el.coreAo12, el.coreAo50, el.coreAo100] : [el.ao5, el.ao12, el.ao50, el.ao100];
        const mean = core ? el.coreMean : el.avg;
        const pb = core ? el.corePb : el.pb;
        const globalPb = core ? el.coreGlobalPb : el.globalPb;
        const count = core ? el.coreCount : el.count;
        [5, 12, 50, 100].forEach((n, i) => setStatValue(averages[i], Stats.aoN(list, n)));
        setStatValue(mean, Stats.overallAverage(list));
        setStatValue(pb, scope.best?.value ?? null);
        if (scope.best?.record.penalty === '+2') pb.textContent += '+';
        setStatValue(globalPb, scope.globalBest?.value ?? null);
        count.textContent = String(list.length);
        if (core) {
          for (const node of [...averages, mean, pb, globalPb, count]) {
            node.dataset.long = String(node.textContent.length >= 8);
          }
        }
      };
      renderMetrics(browse, false);
      renderMetrics(timer, true);
      setStatValue(el.bestAo5, browse.bestAo5?.value ?? null);
    }

    function renderRecent() {
      const scope = scopes.timer;
      if (recentScope === scope) return;
      recentScope = scope;
      const list = scope.records;
      el.recentEmpty.hidden = list.length > 0;
      var fragment = document.createDocumentFragment();
      recentDetailButtons = [];
      for (var i = list.length - 1; i >= Math.max(0, list.length - 5); i--) {
        var record = list[i];
        const ordinal = scope.numberOf(record.uid);
        var item = document.createElement('li');
        item.className = 'recent-item';
        var button = document.createElement('button');
        button.type = 'button';
        button.className = 'recent-result' + (record.penalty === 'dnf' ? ' is-dnf' : '');
        button.setAttribute('data-record-uid', record.uid);
        button.setAttribute('aria-label', '第 ' + ordinal + ' 次，' + Stats.formatResult(record) + '，查看详情与罚时');
        var number = document.createElement('span'); number.className = 'recent-number'; number.textContent = '#' + ordinal;
        var value = document.createElement('span'); value.className = 'recent-value'; value.textContent = Stats.formatResult(record);
        var time = document.createElement('span'); time.className = 'recent-at'; time.textContent = formatAt(record.at);
        button.append(number, value, time);
        recentDetailButtons.push(button);
        item.appendChild(button);
        fragment.appendChild(item);
      }
      el.recentList.replaceChildren(fragment);
    }

    function computePbUidSet(list) {
      const pbUids = new Set(), best = new Map();
      for (const record of list) {
        const type = Scopes.typeOf(record), value = Stats.effectiveMs(record);
        if (value !== null && value < (best.get(type) ?? Infinity)) {
          best.set(type, value);
          pbUids.add(record.uid);
        }
      }
      return pbUids;
    }

    function renderRecordsView() {
      if (session.currentView !== 'records' || !el.recordsGrid) return;
      // 弹窗开关不改变网格内容，保留触发按钮节点，返回时才能准确还原焦点。
      const scope = scopes.browse;
      const list = scope.records;
      const key = [session.dataVersion, session.currentGroupId, scope.type, settings.precision, recordsFilter, recordsSort, recordsPageLimit].join('|');
      if (gridKey === key) return;
      gridKey = key;
      var selected = session.groups.find(function (g) { return g.id === session.currentGroupId; });
      var puzzle = currentPuzzle();
      if (el.recordsHeading) el.recordsHeading.textContent = (selected ? selected.name : '默认训练') + ' · ' + puzzle.name;
      el.recBestLabel.textContent = scope.type === 'all' ? '最快单次' : '单次 PB';
      if (el.recSumCount) el.recSumCount.textContent = String(list.length);
      var pb = scope.best;
      if (el.recSumPb) el.recSumPb.textContent = pb ? formatDisplayMs(pb.value) + (pb.record.penalty === '+2' ? '+' : '') : '—';
      var mean = Stats.overallAverage(list);
      if (el.recSumMean) el.recSumMean.textContent = mean === null ? '—' : mean === 'DNF' ? 'DNF' : formatDisplayMs(mean);
      var ao100 = Stats.aoN(list, 100);
      if (el.recSumAo100) el.recSumAo100.textContent = ao100 === null ? '—' : ao100 === 'DNF' ? 'DNF' : formatDisplayMs(ao100);

      if (el.recordsFilters && el.recordsFilters.querySelectorAll) {
        el.recordsFilters.querySelectorAll('button').forEach(function (btn) {
          btn.setAttribute('aria-pressed', String(btn.getAttribute('data-filter') === recordsFilter));
        });
      }
      if (el.recordsSortBtn) el.recordsSortBtn.textContent = recordsSort === 'fastest' ? '最快在前' : '最新在前';
      if (el.recordsCsvBtn) el.recordsCsvBtn.disabled = !session.records.length;

      var pbUids = computePbUidSet(list);
      var indexed = list.map(function (r) { return { record: r, index: scope.numberOf(r.uid) - 1, isPb: pbUids.has(r.uid) }; });
      var filtered = indexed.filter(function (entry) {
        if (recordsFilter === 'pb') return entry.isPb;
        if (recordsFilter === '+2') return entry.record.penalty === '+2';
        if (recordsFilter === 'dnf') return entry.record.penalty === 'dnf';
        return true;
      });
      if (recordsSort === 'fastest') {
        filtered.sort(function (a, b) {
          var av = a.record.penalty === 'dnf' ? Infinity : Stats.effectiveMs(a.record);
          var bv = b.record.penalty === 'dnf' ? Infinity : Stats.effectiveMs(b.record);
          return av !== bv ? av - bv : a.index - b.index;
        });
      } else {
        filtered.reverse();
      }

      var total = filtered.length;
      if (el.recordsEmpty) el.recordsEmpty.hidden = total > 0;
      if (total === 0 && el.recordsEmptyAction) {
        const hasRecords = session.records.length > 0;
        el.recordsEmptyTitle.textContent = hasRecords ? (list.length ? '没有符合筛选条件的成绩' : '还没有' + scope.label + '成绩') : '这组还没有成绩';
        el.recordsEmptyHint.textContent = hasRecords ? '本组共 ' + session.records.length + ' 次复原，试试其他筛选条件。' : '完成第一次计时后，成绩会出现在这里。';
        el.recordsEmptyAction.textContent = !hasRecords ? '去计时' : list.length ? '清除筛选' : '查看全部';
      }
      if (el.recordsMoreBtn) {
        el.recordsMoreBtn.hidden = total <= recordsPageLimit;
        el.recordsMoreBtn.textContent = '再显示 60 条 · 已显示 ' + Math.min(recordsPageLimit, total) + ' / ' + total;
      }

      // 打开详情会重新读取本机存储。内容相同时保留原来的按钮和焦点。
      const slice = filtered.slice(0, recordsPageLimit);
      if (gridFormat === settings.precision + scope.type && slice.length === visibleEntries.length &&
          slice.every(({ record, index, isPb }, i) => {
            const before = visibleEntries[i];
            return before.index === index && before.isPb === isPb && before.record.uid === record.uid &&
              before.record.subset === record.subset && before.record.ms === record.ms && before.record.at === record.at && before.record.penalty === record.penalty;
          })) return;
      visibleEntries = slice;
      gridFormat = settings.precision + scope.type;
      var fragment = document.createDocumentFragment();
      slice.forEach(function (entry) {
        var li = document.createElement('li');
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'record-tile' + (entry.record.penalty === 'dnf' ? ' is-dnf' : entry.record.penalty === '+2' ? ' is-plus' : '');
        btn.setAttribute('data-record-uid', entry.record.uid);

        var top = document.createElement('span');
        top.className = 'record-tile-top';
        var num = document.createElement('span');
        num.textContent = '#' + (entry.index + 1);
        top.appendChild(num);
        if (entry.isPb) {
          var badge = document.createElement('span');
          badge.className = 'record-tile-pb';
          badge.textContent = 'PB';
          top.appendChild(badge);
        }

        var time = document.createElement('span');
        time.className = 'record-tile-time';
        time.textContent = formatDisplayResult(entry.record);
        if (time.textContent.length >= 8) time.dataset.long = 'true';

        var date = document.createElement('span');
        date.className = 'record-tile-date';
        date.textContent = formatAt(entry.record.at);

        btn.appendChild(top);
        btn.appendChild(time);
        if (scope.type === 'all') {
          const type = document.createElement('span');
          type.className = 'record-tile-type';
          type.textContent = Scopes.label(Scopes.typeOf(entry.record));
          btn.appendChild(type);
        }
        btn.appendChild(date);
        li.appendChild(btn);
        fragment.appendChild(li);
      });
      el.recordsGrid.replaceChildren(fragment);
    }

    function syncControls(canToggle) {
      const timer = scopes.timer, browse = scopes.browse;
      el.recordsType.disabled = el.reviewType.disabled = !canToggle;
      recentDetailButtons.forEach(function (button) { button.disabled = !canToggle; });
      for (const button of el.projectBestsList.children) button.disabled = !canToggle;
      for (const [scope, ao5, ao12, pb, globalPb] of [
        [timer, el.coreAo5Detail, el.coreAo12Detail, el.corePbDetail, el.coreGlobalPbDetail],
        [browse, el.ao5Detail, el.ao12Detail, el.pbDetail, el.globalPbDetail]
      ]) {
        for (const [button, n] of [[ao5, 5], [ao12, 12]]) {
          button.disabled = !canToggle || scope.records.length < n;
          button.title = scope.label + (scope.records.length < n ? '满 ' + n + ' 次后可查看明细' : ' · 查看 Ao' + n + ' 明细');
        }
        pb.disabled = !canToggle || !scope.best;
        globalPb.disabled = !canToggle || !scope.globalBest;
      }
      el.bestAo5Detail.disabled = !canToggle || !browse.bestAo5;
    }

    function selectFilter(filter) {
      recordsFilter = filter;
      recordsPageLimit = 60;
      renderRecordsView();
    }

    function bind() {
      for (const [select, view] of [[el.recordsType, 'records'], [el.reviewType, 'review']]) {
        select.addEventListener('change', () => {
          if (session.currentView !== view || !canChangeGroup() || session.editingGroup !== null || select.disabled) {
            select.value = scopes.browse.type;
            return;
          }
          scopes.select(select.value);
          renderApp();
        });
      }
      if (el.recordsEmptyAction) el.recordsEmptyAction.addEventListener('click', function () {
        if (!session.records.length) return switchView('timer');
        recordsFilter = 'all';
        recordsPageLimit = 60;
        if (!scopes.browse.records.length && !el.recordsTypeBar.hidden) scopes.select('all');
        renderApp();
        el.recordsFilters.querySelector('[data-filter="all"]')?.focus({ preventScroll: true });
      });
      if (el.recordsFilters && el.recordsFilters.querySelectorAll) {
        el.recordsFilters.querySelectorAll('button').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var f = btn.getAttribute('data-filter');
            if (f) selectFilter(f);
          });
        });
      }
      if (el.recordsSortBtn) el.recordsSortBtn.addEventListener('click', function () {
        recordsSort = recordsSort === 'latest' ? 'fastest' : 'latest';
        recordsPageLimit = 60;
        renderRecordsView();
      });
      if (el.recordsCsvBtn) el.recordsCsvBtn.addEventListener('click', exportHistoryCsv);
      if (el.recordsMoreBtn) el.recordsMoreBtn.addEventListener('click', function () {
        recordsPageLimit += 60;
        renderRecordsView();
      });
      if (el.recordsGrid) el.recordsGrid.addEventListener('click', function (event) {
        if (session.currentView !== 'records') return;
        var button = event.target.closest('[data-record-uid]');
        if (button) openRecord(button.getAttribute('data-record-uid'), button);
      });
      el.recentReview.addEventListener('click', function () { switchView('review'); });
      el.recentList.addEventListener('click', function (event) {
        if (session.currentView !== 'timer') return;
        var button = event.target.closest('[data-record-uid]');
        if (button) openRecord(button.getAttribute('data-record-uid'), button);
      });
    }

    function render() {
      renderStats();
      renderRecent();
      renderRecordsView();
    }

    return { bind, render, syncControls, resetPage() { recordsPageLimit = 60; } };
  }

  root.StarCubeRecordViews = { create, formatAt, reviewValue, PHASE_LABELS, PHASE_KEYS, buildPhaseRow, buildPhaseSegments };
})(window);
