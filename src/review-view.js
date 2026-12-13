// 复盘、今日训练和日期历史共用选中范围、前台刷新时钟及数据版本。
(function (root) {
  'use strict';

  const Stats = root.StarCubeStats;
  const Review = root.StarCubeReview;
  const Scopes = root.StarCubeStatScopes;
  const { formatAt, reviewValue, PHASE_LABELS, buildPhaseRow, buildPhaseSegments } = root.StarCubeRecordViews;
  const SVG_NS = 'http://www.w3.org/2000/svg';

  function create(el, options) {
    const { session, settings, scopes, store, engine, sheets, currentPuzzleId, supportsSubsets,
      localDayKey, canChangeGroup, persistSettings, render, openRecord, startPrescription } = options;

    var historyOpen = window.innerWidth >= 720;

    var historyVersion = -1;
    var historyDataVersion = -1;
    var historyScopeKey = null;
    var historyDateKey = null;
    var historyEntries = [];
    var historyDetailButtons = [];

    var historyLimit = 50;

    var reviewAnalysis = null;

    var reviewOpen = true;
    var reviewLimit = 50;
    var reviewVersion = -1;
    var reviewTimeKey = null;
    var reviewRefreshTimer = 0;
    var coachCacheKey = null;

    var reviewData = null;
    var chartPlot = null;
    var reviewSelectedUid = null;
    let historyType;

    function resetHistory() {
      historyLimit = 50;
      historyVersion = -1;
      reviewSelectedUid = null;
      el.historyBody.scrollTop = 0;
    }

    function syncControls(canToggle) {
      const locked = !canToggle;
      historyDetailButtons.forEach(function (button) { button.disabled = !canToggle; });
      if (el.reviewScopePills && el.reviewScopePills.querySelectorAll) {
        el.reviewScopePills.querySelectorAll('button').forEach(function (btn) {
          var r = btn.getAttribute('data-range');
          btn.setAttribute('aria-pressed', String(r === String(reviewLimit)));
          btn.disabled = locked;
        });
      }
      syncHistoryExportControl();
    }

    function syncHistoryExportControl() {
      var canExport = canChangeGroup() && session.editingGroup === null && historyEntries.length > 0;
      el.exportHistoryCsv.disabled = !canExport;
      el.exportHistoryCsv.title = historyEntries.length ?
        '导出当前训练当前筛选范围内的全部成绩（CSV）' : '当前筛选范围内没有可导出的成绩';
    }

    function renderHistory() {
      const scope = scopes.browse;
      if (historyType !== scope.type) {
        historyType = scope.type;
        resetHistory();
        historyDataVersion = reviewVersion = -1;
        clearHeatmap();
      }
      var now = Date.now();
      var range = dateReview() ? Review.dateRange(reviewLimit, now) : null;
      var scopeKey = range ? reviewLimit + ':' + Math.floor(now / 60000) + ':' + new Date(now).getTimezoneOffset() : 'all';
      if (historyDataVersion !== session.dataVersion || historyScopeKey !== scopeKey) {
        var filtered = Review.filterHistory(scope.records, reviewLimit, now);
        range = filtered.range;
        var entries = filtered.entries;
        var dateKey = range ? range.dayKey + ':' + new Date(now).getTimezoneOffset() : null;
        if (historyDataVersion !== session.dataVersion || historyDateKey !== dateKey || entries.length !== historyEntries.length ||
            entries.some(function (entry, index) { return entry.index !== historyEntries[index].index || entry.record.uid !== historyEntries[index].record.uid; })) {
          historyVersion = -1;
        }
        historyEntries = entries;
        historyDataVersion = session.dataVersion;
        historyScopeKey = scopeKey;
        historyDateKey = dateKey;
      }
      var total = historyEntries.length;
      el.historyTitle.textContent = range ? range.currentLabel + '成绩' : '本组历史';
      if (scope.type !== 'full' || scope.total !== scope.records.length) el.historyTitle.textContent += ' · ' + scope.label;
      el.historyCount.textContent = String(total);
      el.historyScopeBar.hidden = !range;
      el.historyScope.textContent = range ? scope.label + ' · ' + reviewDateSpan(range.periodStart, range.periodEnd) : '';
      el.historyEmpty.hidden = total > 0;
      el.historyEmpty.textContent = range ? range.currentLabel + '还没有成绩，可切换范围或查看全部历史。' : '还没有记录';
      el.historyMore.hidden = !historyOpen || total <= historyLimit;
      el.historyMore.textContent = '再显示 50 条 · 已显示 ' + Math.min(historyLimit, total) + ' / ' + total;
      el.reviewHistory.hidden = !range;
      el.reviewHistory.textContent = range ? '查看' + range.currentLabel + '的成绩 · ' + total + ' 次 →' : '';
      el.historyAll.disabled = !canChangeGroup() || session.editingGroup !== null;
      syncHistoryExportControl();
      if (session.currentView !== 'review' || !historyOpen) {
        if (historyVersion !== -1) { el.historyList.replaceChildren(); historyDetailButtons = []; historyVersion = -1; }
        return;
      }
      if (historyVersion === session.dataVersion) return;
      historyVersion = session.dataVersion;
      var scrollTop = el.historyBody.scrollTop;
      var focusUid = historyDetailButtons.includes(document.activeElement) ? document.activeElement.getAttribute('data-record-uid') : null;
      var fragment = document.createDocumentFragment();
      historyDetailButtons = [];
      var previousDate = null;
      for (var j = total - 1; j >= Math.max(0, total - historyLimit); j--) {
        var entry = historyEntries[j], record = entry.record, i = entry.index;
        const ordinal = scope.numberOf(record.uid);
        var item = document.createElement('li');
        item.className = 'history-item';
        if (range) {
          var date = reviewDate(Date.parse(record.at));
          if (date !== previousDate) {
            var heading = document.createElement('h3');
            heading.className = 'history-date';
            heading.textContent = date;
            item.appendChild(heading);
            previousDate = date;
          }
        }

        var top = document.createElement('div');
        top.className = 'history-top';

        var id = document.createElement('span');
        id.className = 'history-id';
        id.textContent = '#' + ordinal;

        var result = document.createElement('button');
        result.type = 'button';
        result.className = 'history-result history-detail' + (record.penalty === 'dnf' ? ' is-dnf' : '');
        result.setAttribute('data-record-uid', record.uid);
        result.setAttribute('aria-label', '第 ' + ordinal + ' 次，' + Stats.formatResult(record) + '，查看详情与罚时');
        result.disabled = !canChangeGroup() || session.editingGroup !== null;
        historyDetailButtons.push(result);
        result.textContent = Stats.formatResult(record);
        if (result.textContent.length >= 8) result.dataset.long = 'true';

        top.appendChild(id);
        top.appendChild(result);
        if (i === scope.records.length - 1) {
          var newest = document.createElement('span');
          newest.className = 'history-latest';
          newest.textContent = '最新';
          top.appendChild(newest);
        }
        if ((Array.isArray(record.tags) && record.tags.length) || record.note) {
          var noteMark = document.createElement('span');
          noteMark.className = 'history-note-mark';
          noteMark.textContent = (Array.isArray(record.tags) && record.tags.length) ? record.tags[0] : '笔记';
          top.appendChild(noteMark);
        }

        var at = document.createElement('span');
        at.className = 'history-at';
        at.textContent = range ? formatAt(record.at).slice(6) : formatAt(record.at);
        top.appendChild(at);

        var scramble = document.createElement('div');
        scramble.className = 'history-scramble';
        scramble.textContent = (scope.type === 'all' ? Scopes.label(Scopes.typeOf(record)) + ' · ' : '') + (record.scramble || '—');

        item.appendChild(top);
        item.appendChild(scramble);
        fragment.appendChild(item);
      }
      el.historyList.replaceChildren(fragment);
      el.historyBody.scrollTop = scrollTop;
      if (focusUid) {
        var focus = historyDetailButtons.find(function (button) { return button.getAttribute('data-record-uid') === focusUid; });
        (focus || el.historyToggle).focus({ preventScroll: true });
      }
    }

    // 112 天保留完整的日期顺序，缩略图只选区间，单日按钮始终有一指宽。
    const daysPerPeriod = 4 * 7;
    let calendarKey = '';

    function clearHeatmap() {
      calendarKey = '';
      el.reviewHeatmap.replaceChildren();
      el.reviewHeatmapPeriods.replaceChildren();
      el.reviewHeatmapRange.textContent = '';
      el.reviewHeatmapInfo.textContent = '';
    }

    function choosePeriod(period) {
      const current = Number(period.dataset.period);
      for (const button of el.reviewHeatmapPeriods.children) {
        button.setAttribute('aria-pressed', String(button === period));
      }
      for (const day of el.reviewHeatmap.children) {
        day.hidden = Number(day.dataset.period) !== current;
        day.setAttribute('aria-pressed', 'false');
      }
      el.reviewHeatmapRange.textContent = period.dataset.range;
      el.reviewHeatmapInfo.textContent = period.dataset.summary;
    }

    function renderHeatmap(activity, now) {
      // 日历独立于趋势范围。分钟刷新或更换趋势范围时，保留当前选中的周和日期。
      const key = JSON.stringify([session.currentGroupId, localDayKey(now), activity.activeDays,
        activity.streakDays, activity.cells.map(cell => cell.count)]);
      if (calendarKey === key) return;
      calendarKey = key;
      const days = document.createDocumentFragment();
      const periods = document.createDocumentFragment();
      const summary = '累计活跃 ' + activity.activeDays + ' 天 · 连续 ' + activity.streakDays + ' 天';
      let period;
      activity.cells.forEach((cell, index) => {
        if (index % daysPerPeriod === 0) {
          const end = activity.cells[Math.min(index + daysPerPeriod, activity.cells.length) - 1];
          period = document.createElement('button');
          period.type = 'button';
          period.className = 'heatmap-period';
          period.dataset.period = String(index / daysPerPeriod);
          period.dataset.range = cell.dayKey.slice(5).replace('-', '/') + ' – ' + end.dayKey.slice(5).replace('-', '/');
          period.dataset.summary = summary;
          period.setAttribute('aria-label', cell.dayKey + ' 至 ' + end.dayKey);
          period.setAttribute('aria-controls', 'reviewHeatmap');
          periods.appendChild(period);
        }
        const mark = document.createElement('i');
        mark.setAttribute('data-level', cell.level);
        mark.setAttribute('aria-hidden', 'true');
        period.appendChild(mark);

        const day = document.createElement('button');
        day.type = 'button';
        day.className = 'heatmap-cell';
        day.dataset.period = period.dataset.period;
        day.setAttribute('data-level', cell.level);
        if (cell.isToday) day.setAttribute('data-today', 'true');
        if (cell.isFuture) day.setAttribute('data-future', 'true');
        day.disabled = cell.isFuture;
        const desc = cell.dateLabel + ' · ' + cell.count + ' 次复原';
        day.setAttribute('data-day-info', desc);
        day.setAttribute('aria-label', desc);
        day.textContent = cell.dayKey.endsWith('-01') ? Number(cell.dayKey.slice(5, 7)) + '月' : String(Number(cell.dayKey.slice(-2)));
        days.appendChild(day);
      });
      el.reviewHeatmapPeriods.replaceChildren(periods);
      el.reviewHeatmap.replaceChildren(days);
      if (period) choosePeriod(period);
    }

    function dateReview() { return reviewLimit === 'today' || reviewLimit === '7days' || reviewLimit === '30days'; }

    function reviewDate(ms) {
      var date = new Date(ms);
      return date.getFullYear() + '/' + (date.getMonth() + 1) + '/' + date.getDate();
    }

    function reviewDateSpan(start, end) {
      var first = reviewDate(start), last = reviewDate(end);
      return first === last ? first : first + '–' + last;
    }

    function reviewPercent(value) { return value === null ? '—' : (value * 100).toFixed(1) + '%'; }

    function renderComparison(data) {
      var range = data.dateRange;
      el.reviewComparison.hidden = !range;
      el.reviewMetrics.hidden = !!range;
      if (!range) return;
      var previous = data.comparison.previous, delta = data.comparison.delta;
      el.reviewCurrentLabel.textContent = range.currentLabel;
      el.reviewPreviousLabel.textContent = range.priorLabel;
      el.reviewPeriod.textContent = range.currentLabel + '：' + reviewDateSpan(range.periodStart, range.periodEnd) +
        '；' + range.priorLabel + '：' + reviewDateSpan(range.priorStart, range.priorEnd - 1) + '。按设备本地日期。';
      el.compareCountCurrent.textContent = String(data.shown);
      el.compareCountPrevious.textContent = String(previous.count);
      var countDelta = data.shown - previous.count;
      el.compareCountDelta.textContent = countDelta ? (countDelta > 0 ? '多 ' : '少 ') + Math.abs(countDelta) + ' 次' : '持平';
      el.compareAverageCurrent.textContent = reviewValue(data.average);
      el.compareAveragePrevious.textContent = reviewValue(previous.average);
      el.compareStddevCurrent.textContent = reviewValue(data.stddev);
      el.compareStddevPrevious.textContent = reviewValue(previous.stddev);
      el.compareDnfCurrent.textContent = reviewPercent(data.dnfRate);
      el.compareDnfPrevious.textContent = reviewPercent(previous.dnfRate);
      function difference(node, value, type) {
        var rounded = value === null ? null : type === 'dnf' ? Math.round(value * 1000) / 10 : Math.round(value);
        node.classList.toggle('is-better', rounded !== null && rounded < 0);
        node.classList.toggle('is-worse', rounded !== null && rounded > 0);
        if (rounded === null) { node.textContent = '—'; return; }
        if (rounded === 0) { node.textContent = '持平'; return; }
        if (type === 'dnf') {
          var change = document.createElement('span');
          change.textContent = (rounded < 0 ? '下降 ' : '上升 ') + Math.abs(rounded).toFixed(1) + ' ';
          var unit = document.createElement('span'); unit.className = 'comparison-unit'; unit.textContent = '个百分点';
          node.replaceChildren(change, unit);
        }
        else node.textContent = (type === 'average' ? (rounded < 0 ? '快 ' : '慢 ') : (rounded < 0 ? '减小 ' : '增大 ')) +
          (Math.abs(rounded) / 1000).toFixed(3) + ' 秒';
      }
      difference(el.compareAverageDelta, delta.average, 'average');
      difference(el.compareStddevDelta, delta.stddev, 'stddev');
      difference(el.compareDnfDelta, delta.dnfRate, 'dnf');
      var note = '当前时段含今天，尚未结束。有效成绩 ' + data.validCount + ' / ' + previous.validCount + ' 次';
      note += data.smallSample || previous.smallSample ? '，样本较少，变化仅供参考。' : '。';
      if (!data.shown) note += '当前时段没有成绩。';
      if (!previous.count) note += '前一时段没有成绩，暂不能比较。';
      note += '平均与波动排除 DNF，+2 计入；波动为标准差，越小越稳定，至少需 2 次有效成绩。';
      el.reviewCompareNote.textContent = note;
    }

    function refreshReviewPanels() {
      renderHistory();
      renderReview();
    }

    function setCoachEditor(open) {
      el.coachEditor.hidden = !open;
      el.coachProgress.hidden = open;
      el.coachEdit.setAttribute('aria-expanded', String(open));
      if (open) {
        el.dailyGoalInput.value = String(settings.dailyGoal);
        el.coachTargetInput.value = settings.reviewTargetSec === null ? '' : String(settings.reviewTargetSec);
        el.dailyGoalInput.focus({ preventScroll: true });
      }
    }

    function saveTarget(value) {
      var seconds = Number(value);
      settings.reviewTargetSec = isFinite(seconds) && seconds > 0 ? Math.min(600, Math.max(1, Math.round(seconds * 100) / 100)) : null;
      persistSettings();
      reviewVersion = -1;
      render();
    }

    // The plan follows the current group and local day, independently of chart filters.
    function renderCoach(now) {
      var locked = !canChangeGroup() || session.editingGroup !== null;
      el.coachEdit.disabled = locked;
      var focused = null;
      var key = [session.dataVersion, session.currentGroupId, Math.floor(now / 60000), new Date(now).getTimezoneOffset(),
        settings.dailyGoal, settings.reviewTargetSec, settings.cfopSplits].join('|');
      if (key !== coachCacheKey) {
        var blind = settings.coachCross;
        var plan = window.StarCubeCoach.build(session.records, {
          puzzle: currentPuzzleId(), now: now, dailyGoal: settings.dailyGoal, targetSec: settings.reviewTargetSec,
          cfopSplits: settings.cfopSplits,
          crossCount: blind && blind.day === localDayKey(now) ? blind.counts[session.currentGroupId] : 0,
          study: store.formulaStudy.load(), stats: store.formulaTrainer.load()
        });
        coachCacheKey = key;
        var daily = plan.daily, target = plan.target;
        el.coachDailyLabel.textContent = daily.remaining ? '本组今日有效' : '今日目标已完成';
        el.coachDailyCount.textContent = daily.count + ' / ' + daily.goal + ' 把';
        el.coachDailyFill.style.width = (daily.ratio * 100) + '%';
        el.coachTargetLabel.textContent = 'Sub-' + target.targetSec + (target.autoRecommended ? '（自动）' : '') + ' · 整拧';
        el.coachTargetCount.textContent = target.validTotal ? target.metCount + ' / ' + target.validTotal + ' 把达标' : '待首把成绩';
        el.coachTargetFill.style.width = ((target.metRate || 0) * 100) + '%';
        focused = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.coachKey;
        var rows = plan.prescriptions.map(function (item) {
          var row = document.createElement('li');
          row.className = 'coach-task';
          var title = document.createElement('h4');
          title.textContent = item.title;
          var reason = document.createElement('p');
          reason.textContent = item.reason;
          var button = document.createElement('button');
          button.type = 'button';
          button.dataset.coachAction = item.action.type;
          button.dataset.coachKey = item.action.type + ':' + (item.action.subset || item.action.moves || item.action.filters.series);
          button.textContent = item.label;
          button.setAttribute('aria-label', item.label + '，' + item.title);
          button.addEventListener('click', function () { startPrescription(item.action, button); });
          row.append(title, button, reason);
          return row;
        });
        el.coachList.replaceChildren.apply(el.coachList, rows);
      }
      var focusTarget = null;
      el.coachList.querySelectorAll('button').forEach(function (button) {
        var timer = button.dataset.coachAction === 'timer';
        button.disabled = locked || !el.coachEditor.hidden || (timer
          ? supportsSubsets(currentPuzzleId()) && (!engine.ready || engine.dead)
          : el.navFormulas.hidden);
        if (button.dataset.coachKey === focused && !button.disabled) focusTarget = button;
      });
      if (focused) (focusTarget || el.coachHeading).focus({ preventScroll: true });
    }

    function renderReview() {
      const selection = scopes.browse;
      const records = selection.records;
      el.reviewPosterBtn.hidden = session.currentView !== 'review' || !reviewOpen || !records.length;
      el.reviewInspect.disabled = !canChangeGroup() || session.editingGroup !== null || !reviewSelectedUid;
      var now = Date.now();
      // Today's goals and spaced reviews still advance when the chart is collapsed.
      var refreshDates = session.currentView === 'review' && !document.hidden;
      if (refreshDates) renderCoach(now);
      if (refreshDates && !reviewRefreshTimer) {
        reviewRefreshTimer = setTimeout(function () { reviewRefreshTimer = 0; refreshReviewPanels(); }, 60000 - now % 60000);
      } else if (!refreshDates && reviewRefreshTimer) {
        clearTimeout(reviewRefreshTimer); reviewRefreshTimer = 0;
      }
      if (session.currentView !== 'review' || !reviewOpen) {
        if (reviewVersion !== -1) {
          el.reviewChart.replaceChildren();
          el.reviewRecord.replaceChildren();
          if (el.reviewHistogram) el.reviewHistogram.replaceChildren();
          if (el.reviewInsightsList) el.reviewInsightsList.replaceChildren();
          if (el.reviewTagStats) el.reviewTagStats.replaceChildren();
          clearHeatmap();
          if (el.reviewCfopBar) el.reviewCfopBar.replaceChildren();
          if (el.reviewCfopList) el.reviewCfopList.replaceChildren();
          if (el.reviewDeepGrid) el.reviewDeepGrid.hidden = true;
          reviewVersion = -1;
        }
        return;
      }
      var timeKey = (dateReview() ? Math.floor(now / 60000) : localDayKey(now)) + ':' + new Date(now).getTimezoneOffset();
      if (reviewVersion === session.dataVersion && reviewTimeKey === timeKey) return;
      reviewVersion = session.dataVersion;
      reviewTimeKey = timeKey;
      reviewData = Review.build(records, reviewLimit, now);
      reviewAnalysis = Review.analyze ? Review.analyze(records, reviewLimit, now, { targetSec: settings.reviewTargetSec }) : null;
      var data = reviewData;
      // 计算窗口使用同类成绩的顺序，展示编号始终沿用本组全部成绩的顺序。
      for (const point of data.points) {
        point.number = selection.numberOf(point.uid);
        const record = session.records[point.number - 1];
        point.caption = '#' + point.number + ' · ' + Stats.formatResult(record) +
          (selection.type === 'all' ? ' · ' + Scopes.label(Scopes.typeOf(record)) : '') +
          ' · Ao5 ' + reviewValue(point.ao5);
      }
      const drill = selection.type !== 'full' && selection.type !== 'all';
      el.reviewToggleTarget.hidden = el.reviewTargetBar.hidden = el.reviewTargetProgress.hidden = drill;
      el.distributionTitle.textContent = drill ? '成绩分布' : '成绩分布与整拧目标';
      el.reviewPosterBtn.disabled = !data.shown;
      renderComparison(data);
      el.reviewContent.hidden = !data.shown;
      el.reviewEmpty.hidden = !!data.shown;
      el.reviewEmpty.textContent = !records.length && session.records.length ? '还没有' + selection.label + '成绩，试试切换练习类型。' :
        data.dateRange ? data.dateRange.currentLabel + '还没有成绩，可换一个范围查看。' :
        '先完成一把，成绩就会出现在这里。练习满 5 次后可查看 Ao5 趋势。';
      var scope = data.dateRange ? data.dateRange.currentLabel + ' · 共 ' + data.shown + ' 次' :
        reviewLimit === 'all' ? '全部 · 共 ' + data.shown + ' 次' :
        selection.total !== records.length ? '最近 ' + data.shown + ' 次' :
        '第 ' + (data.startIndex + 1) + '–' + data.total + ' 次';
      el.reviewSummary.textContent = data.shown ? scope + ' · 有效 ' + data.validCount + ' · DNF ' + data.dnfCount + ' · +2 ' + data.plus2Count :
        data.dateRange ? data.dateRange.currentLabel + ' · 共 0 次' : '暂无成绩';
      if (selection.type === 'all') el.reviewSummary.textContent = '合并统计 · ' + el.reviewSummary.textContent;
      if (data.plotTruncated) el.reviewSummary.textContent += ' · 曲线仅显示最近 ' + data.points.length + ' 次，对比统计涵盖本期全部成绩';
      el.reviewAverage.textContent = reviewValue(data.average);
      el.reviewBest.textContent = reviewValue(data.best);
      if (!data.points.some(function (p) { return p.uid === reviewSelectedUid; })) {
        reviewSelectedUid = data.points.length ? data.points[data.points.length - 1].uid : null;
      }
      var options = document.createDocumentFragment();
      data.points.forEach(function (p) {
        var option = document.createElement('option');
        option.value = p.uid;
        option.textContent = p.caption;
        options.appendChild(option);
      });
      el.reviewRecord.replaceChildren(options);
      el.reviewRecord.value = reviewSelectedUid || '';
      el.reviewInspect.disabled = !canChangeGroup() || session.editingGroup !== null || !reviewSelectedUid;
      drawReviewChart();
      renderReviewDeep(now);
    }

    function renderReviewCfop(now) {
      if (!el.reviewCfopCard) return;
      const selection = scopes.browse;
      var data = Review.cfopPhases ? Review.cfopPhases(selection.records, reviewLimit, now || Date.now()) : null;
      var puzzle = currentPuzzleId();
      var isCfopPuzzle = puzzle === '333' || puzzle === '333oh';
      if ((selection.type !== 'full' && selection.type !== 'all') || (!isCfopPuzzle && (!data || !data.count))) {
        el.reviewCfopCard.hidden = true;
        if (el.reviewCfopBar) el.reviewCfopBar.replaceChildren();
        if (el.reviewCfopList) el.reviewCfopList.replaceChildren();
        if (el.reviewCfopMeta) el.reviewCfopMeta.textContent = '';
        if (el.reviewCfopHint) el.reviewCfopHint.textContent = '';
        return;
      }
      el.reviewCfopCard.hidden = false;
      if (!data || !data.count) {
        if (el.reviewCfopBar) el.reviewCfopBar.replaceChildren();
        if (el.reviewCfopList) el.reviewCfopList.replaceChildren();
        if (el.reviewCfopMeta) el.reviewCfopMeta.textContent = '';
        if (el.reviewCfopHint) {
          el.reviewCfopHint.textContent = '还没有分段成绩。在设置里开启「CFOP 四段分段计时」，完成一次三阶复原，就能看到各段占比和练习建议。';
        }
        return;
      }
      var weak = data.weakest;
      if (el.reviewCfopMeta) {
        el.reviewCfopMeta.textContent = '样本 ' + data.count + ' 把 · 平均 ' + Stats.formatMs(Math.round(data.avgTotalMs));
      }
      if (el.reviewCfopBar) {
        el.reviewCfopBar.replaceChildren.apply(el.reviewCfopBar,
          buildPhaseSegments(data.phases.map(function (phase) { return phase.share; }), 1));
      }
      if (el.reviewCfopList) {
        el.reviewCfopList.replaceChildren.apply(el.reviewCfopList, data.phases.map(function (phase, index) {
          return buildPhaseRow(phase.key, PHASE_LABELS[index],
            '均时 ' + Stats.formatMs(Math.round(phase.avgMs)) + ' · 基准 ' + Math.round(phase.baseline * 100) + '%',
            (phase.share * 100).toFixed(1) + '%', !!weak && weak.key === phase.key);
        }));
      }
      if (el.reviewCfopHint && weak) {
        var points = (weak.delta * 100).toFixed(1);
        el.reviewCfopHint.textContent = weak.delta > 0
          ? '优先突破 ' + weak.label + '：占比 ' + (weak.share * 100).toFixed(1) + '%，比经典基准 ' +
            Math.round(weak.baseline * 100) + '% 高 ' + points + ' 个百分点。'
          : '四段占比都在经典基准之内，其中 ' + weak.label + ' 相对最接近上限（' +
            (weak.share * 100).toFixed(1) + '% / 基准 ' + Math.round(weak.baseline * 100) + '%）。';
        if (data.smallSample) el.reviewCfopHint.textContent += ' 当前样本不足 5 把，结论仅供参考。';
      }
    }

    function renderReviewDeep(now) {
      if (!el.reviewDeepGrid) return;
      if (session.currentView !== 'review' || !reviewOpen || !reviewAnalysis || !scopes.browse.records.length) {
        el.reviewDeepGrid.hidden = true;
        if (el.reviewHistogram) el.reviewHistogram.replaceChildren();
        if (el.reviewInsightsList) el.reviewInsightsList.replaceChildren();
        if (el.reviewTagStats) el.reviewTagStats.replaceChildren();
        clearHeatmap();
        if (el.reviewCfopBar) el.reviewCfopBar.replaceChildren();
        if (el.reviewCfopList) el.reviewCfopList.replaceChildren();
        return;
      }
      el.reviewDeepGrid.hidden = false;
      var a = reviewAnalysis;
      var sum = a.summary;
      var tgt = a.target;

      if (el.reviewTargetBar && el.reviewTargetBar.querySelectorAll) {
        var activeTarget = settings.reviewTargetSec === null ? 'auto' : String(settings.reviewTargetSec);
        el.reviewTargetBar.querySelectorAll('button').forEach(function (btn) {
          btn.setAttribute('aria-pressed', String(btn.getAttribute('data-target-sec') === activeTarget));
        });
      }
      if (el.reviewTargetInput) {
        el.reviewTargetInput.value = settings.reviewTargetSec !== null ? String(settings.reviewTargetSec) : '';
      }
      if (el.reviewTargetLabel) {
        el.reviewTargetLabel.textContent = '整拧 Sub-' + tgt.targetSec + 's' + (tgt.autoRecommended ? '（自动）' : '');
      }
      if (el.reviewTargetRate) {
        el.reviewTargetRate.textContent = tgt.metRate === null ? '—' :
          (tgt.metRate * 100).toFixed(1) + '%（' + tgt.metCount + ' / ' + tgt.validTotal + '）';
      }
      if (el.reviewTargetFill && el.reviewTargetFill.style) {
        el.reviewTargetFill.style.width = tgt.metRate === null ? '0%' : Math.round(tgt.metRate * 100) + '%';
      }

      if (el.reviewHistogram) {
        var histFrag = document.createDocumentFragment();
        if (!a.buckets.length) {
          var emptyHist = document.createElement('p');
          emptyHist.className = 'review-note';
          emptyHist.textContent = '暂无有效用时，无法绘制分布直方图。';
          histFrag.appendChild(emptyHist);
        } else {
          var maxCount = a.buckets.reduce(function (m, b) { return Math.max(m, b.count); }, 1);
          a.buckets.forEach(function (b) {
            var row = document.createElement('div');
            row.className = 'review-bucket-row' + (b.isPeak ? ' is-peak' : '');
            var lbl = document.createElement('span');
            lbl.className = 'review-bucket-label';
            lbl.textContent = b.label;
            var track = document.createElement('div');
            track.className = 'review-bucket-track';
            var fill = document.createElement('div');
            fill.className = 'review-bucket-fill';
            fill.style.width = Math.max(6, Math.round(b.count / maxCount * 100)) + '%';
            track.appendChild(fill);
            var cnt = document.createElement('span');
            cnt.className = 'review-bucket-count';
            cnt.textContent = b.count + '次 · ' + Math.round(b.ratio * 100) + '%';
            row.append(lbl, track, cnt);
            histFrag.appendChild(row);
          });
        }
        el.reviewHistogram.replaceChildren(histFrag);
      }

      if (el.reviewMedian) el.reviewMedian.textContent = reviewValue(sum.median);
      if (el.reviewStddev) el.reviewStddev.textContent = reviewValue(sum.stddev);
      if (el.reviewSpread) el.reviewSpread.textContent = reviewValue(sum.spread);
      if (el.reviewStreak) el.reviewStreak.textContent = sum.currentCleanStreak + ' / 最佳 ' + sum.bestCleanStreak;
      if (el.reviewPbBreaks) el.reviewPbBreaks.textContent = sum.pbBreakCount + ' 次';
      if (el.reviewCleanRate) el.reviewCleanRate.textContent = reviewPercent(sum.cleanRate);

      if (el.reviewInsightsList) {
        var insFrag = document.createDocumentFragment();
        a.insights.forEach(function (text) {
          var li = document.createElement('li');
          li.textContent = text;
          insFrag.appendChild(li);
        });
        el.reviewInsightsList.replaceChildren(insFrag);
      }

      if (el.reviewTagStats) {
        if (!a.tagStats.length) {
          el.reviewTagStats.hidden = true;
          el.reviewTagStats.replaceChildren();
        } else {
          el.reviewTagStats.hidden = false;
          var tagFrag = document.createDocumentFragment();
          a.tagStats.slice(0, 8).forEach(function (t) {
            var pill = document.createElement('span');
            pill.className = 'review-tag-pill';
            pill.textContent = t.tag + ' ';
            var num = document.createElement('strong');
            num.textContent = '×' + t.count;
            pill.appendChild(num);
            tagFrag.appendChild(pill);
          });
          el.reviewTagStats.replaceChildren(tagFrag);
        }
      }

      if (el.reviewHeatmap && Review.activityStats) {
        renderHeatmap(Review.activityStats(scopes.browse.records, now, 16), now);
      }
      renderReviewCfop(now);
    }

    function drawReviewChart() {
      if (session.currentView !== 'review' || !reviewOpen) return;
      chartPlot = null;
      el.reviewChart.replaceChildren();
      if (el.reviewToggleAo12) el.reviewToggleAo12.setAttribute('aria-pressed', String(settings.reviewShowAo12));
      if (el.reviewToggleTarget) el.reviewToggleTarget.setAttribute('aria-pressed', String(settings.reviewShowTarget));
      if (!reviewData || !reviewData.shown) { el.reviewSelected.textContent = ''; return; }
      var points = reviewData.points;
      var ao12Series = (settings.reviewShowAo12 && reviewAnalysis && Array.isArray(reviewAnalysis.ao12Series)) ? reviewAnalysis.ao12Series : null;
      var pbUidSet = new Set(reviewAnalysis && reviewAnalysis.summary ? reviewAnalysis.summary.pbUids : []);
      var width = Math.max(280, el.reviewChart.clientWidth || 760), height = Math.max(236, el.reviewChart.clientHeight || 236);
      var right = width - 14, top = 22, bottom = height - 62, dnfY = height - 38;
      var values = [];
      points.forEach(function (p, i) {
        if (p.value !== null) values.push(p.value);
        if (typeof p.ao5 === 'number') values.push(p.ao5);
        if (ao12Series && typeof ao12Series[i] === 'number') values.push(ao12Series[i]);
      });
      var minimum = values.length ? Math.min.apply(null, values) : 0;
      var maximum = values.length ? Math.max.apply(null, values) : 1000;
      var padding = Math.max(500, (maximum - minimum) * 0.12);
      minimum = Math.max(0, minimum - padding); maximum += padding;
      function x(i) { return points.length === 1 ? (left + right) / 2 : left + i * (right - left) / (points.length - 1); }
      function y(value) { return bottom - (value - minimum) / (maximum - minimum) * (bottom - top); }
      function mark(tag, attrs, text) {
        var node = document.createElementNS(SVG_NS, tag);
        Object.keys(attrs || {}).forEach(function (key) { node.setAttribute(key, attrs[key]); });
        if (text !== undefined) node.textContent = text;
        el.reviewChart.appendChild(node); return node;
      }
      el.reviewChart.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
      mark('title', { id: 'reviewChartTitle' }, '本组成绩趋势：单次实线，Ao5 虚线，越低越快');
      mark('desc', {}, '横轴为本组次数，纵轴为用时。DNF 在下方单独以叉号标记，不计为零。每次具体数值可在下方选择成绩查看。');
      // 先一次性测量四个刻度，再给曲线和点选共用同一个横向范围。
      const ticks = Array.from({ length: 4 }, (_, i) => {
        const value = minimum + (maximum - minimum) * i / 3;
        const yy = y(value);
        const label = mark('text', { y: yy + 4, 'text-anchor': 'end', 'class': 'review-axis' }, Stats.formatMs(value));
        return { yy, label };
      });
      const widths = ticks.map(tick => tick.label.getComputedTextLength?.() || 0);
      const left = Math.min(width * .45, Math.max(74, Math.ceil(Math.max(...widths)) + 12));
      chartPlot = { left, right, width };
      ticks.forEach(({ yy, label }, index) => {
        label.setAttribute('x', left - 8);
        if (widths[index] > left - 12) {
          label.setAttribute('textLength', left - 12);
          label.setAttribute('lengthAdjust', 'spacingAndGlyphs');
        }
        mark('line', { x1: left, x2: right, y1: yy, y2: yy, 'class': 'review-grid' });
      });
      if (settings.reviewShowTarget && !el.reviewToggleTarget.hidden && reviewAnalysis && reviewAnalysis.target) {
        var tMs = reviewAnalysis.target.targetMs;
        var inRange = tMs >= minimum && tMs <= maximum;
        var ty = inRange ? y(tMs) : (tMs < minimum ? bottom - 4 : top + 4);
        mark('line', { x1: left, x2: right, y1: ty, y2: ty, 'class': 'review-target-line', 'data-series': 'target' });
        var tSuffix = inRange ? '' : (tMs < minimum ? ' ↓' : ' ↑');
        mark('text', { x: right - 2, y: Math.max(top + 10, ty - 4), 'text-anchor': 'end', 'class': 'review-target-label' },
          'Sub-' + reviewAnalysis.target.targetSec + 's' + tSuffix);
      }
      mark('text', { x: left - 8, y: dnfY + 4, 'text-anchor': 'end', 'class': 'review-axis' }, 'DNF');
      mark('text', { x: x(0), y: height - 8, 'text-anchor': points.length === 1 ? 'middle' : 'start', 'class': 'review-axis' }, '#' + points[0].number);
      if (points.length > 1) mark('text', { x: right, y: height - 8, 'text-anchor': 'end', 'class': 'review-axis' }, '#' + points[points.length - 1].number);
      ['value', 'ao5'].forEach(function (key) {
        var path = '', connected = false;
        points.forEach(function (p, i) {
          if (typeof p[key] !== 'number') { connected = false; return; }
          path += (connected ? ' L' : ' M') + x(i).toFixed(2) + ',' + y(p[key]).toFixed(2); connected = true;
        });
        mark('path', { d: path.trim(), 'class': key === 'value' ? 'review-single' : 'review-ao5', 'data-series': key });
      });
      if (ao12Series) {
        var ao12Path = '', ao12Connected = false;
        ao12Series.forEach(function (val, i) {
          if (typeof val !== 'number') { ao12Connected = false; return; }
          ao12Path += (ao12Connected ? ' L' : ' M') + x(i).toFixed(2) + ',' + y(val).toFixed(2); ao12Connected = true;
        });
        mark('path', { d: ao12Path.trim(), 'class': 'review-ao12', 'data-series': 'ao12' });
      }
      points.forEach(function (p, i) {
        if (typeof p.ao5 === 'number') mark('circle', { cx: x(i), cy: y(p.ao5), r: 2.5, 'class': 'review-ao5-dot' });
        if (p.value === null) {
          mark('path', { d: 'M' + (x(i)-3) + ',' + (dnfY-3) + 'l6,6m-6,0l6,-6', 'class': 'review-dnf', 'data-dnf': p.uid });
        } else {
          var isPb = pbUidSet.has(p.uid);
          mark('circle', { cx: x(i), cy: y(p.value), r: isPb ? 3.8 : 2.5, 'class': isPb ? 'review-dot-pb' : 'review-dot' });
        }
        if (p.uid === reviewSelectedUid) {
          var selectedY = p.value === null ? dnfY : y(p.value);
          mark('line', { x1: x(i), x2: x(i), y1: top, y2: dnfY + 8, 'class': 'review-cursor' });
          mark('circle', { cx: x(i), cy: selectedY, r: 6, 'class': 'review-selection' });
          el.reviewSelected.textContent = p.caption;
        }
      });
      if (!values.length) mark('text', { x: (left + right) / 2, y: 100, 'text-anchor': 'middle', 'class': 'review-axis' }, '暂无有效用时');
    }

    function bind() {
      reviewLimit = settings.reviewRange === '100' ? 100 : settings.reviewRange === '50' ? 50 : settings.reviewRange;
      el.reviewRange.value = String(reviewLimit);
      setCoachEditor(false);
      el.historyBody.hidden = !historyOpen;
      el.historyToggle.setAttribute('aria-expanded', String(historyOpen));
      el.reviewBody.hidden = !reviewOpen;
      el.reviewToggle.setAttribute('aria-expanded', String(reviewOpen));
      el.reviewHeatmapPeriods.addEventListener('click', function (event) {
        const period = event.target.closest('button');
        if (period) choosePeriod(period);
      });
      el.reviewHeatmap.addEventListener('click', function (event) {
        const cell = event.target.closest('[data-day-info]');
        if (!cell || cell.hidden || cell.disabled) return;
        for (const day of el.reviewHeatmap.children) day.setAttribute('aria-pressed', String(day === cell));
        el.reviewHeatmapInfo.textContent = cell.getAttribute('data-day-info');
      });
      el.historyToggle.addEventListener('click', function () {
        if (session.currentView !== 'review') return;
        historyOpen = !historyOpen;
        el.historyBody.hidden = !historyOpen;
        el.historyToggle.setAttribute('aria-expanded', String(historyOpen));
        refreshReviewPanels();
      });
      el.historyMore.addEventListener('click', function () {
        if (session.currentView !== 'review' || !historyOpen) return;
        historyLimit += 50;
        historyVersion = -1;
        renderHistory();
      });
      el.historyList.addEventListener('click', function (event) {
        if (session.currentView !== 'review') return;
        var button = event.target.closest('[data-record-uid]');
        if (button) openRecord(button.getAttribute('data-record-uid'), button);
      });
      el.reviewToggle.addEventListener('click', function () {
        if (session.currentView !== 'review') return;
        reviewOpen = !reviewOpen;
        el.reviewBody.hidden = !reviewOpen;
        el.reviewToggle.setAttribute('aria-expanded', String(reviewOpen));
        renderReview();
      });
      function changeReviewRange(value) {
        reviewLimit = (value === 'today' || value === '7days' || value === '30days' || value === 'all') ? value : value === '100' ? 100 : 50;
        el.reviewRange.value = String(reviewLimit);
        settings.reviewRange = String(reviewLimit);
        persistSettings();
        historyLimit = 50;
        historyVersion = -1;
        el.historyBody.scrollTop = 0;
        reviewVersion = -1;
        render();
      }
      if (el.reviewToggleAo12) el.reviewToggleAo12.addEventListener('click', function () {
        if (session.currentView !== 'review') return;
        settings.reviewShowAo12 = !settings.reviewShowAo12;
        persistSettings();
        drawReviewChart();
      });
      if (el.reviewToggleTarget) el.reviewToggleTarget.addEventListener('click', function () {
        if (session.currentView !== 'review') return;
        settings.reviewShowTarget = !settings.reviewShowTarget;
        persistSettings();
        drawReviewChart();
      });
      el.coachEdit.addEventListener('click', function () {
        if (session.currentView !== 'review' || !canChangeGroup() || session.editingGroup !== null || sheets.active) return;
        if (!el.coachEditor.hidden) return el.coachCancel.click();
        setCoachEditor(true);
        renderCoach(Date.now());
      });
      el.coachCancel.addEventListener('click', function () {
        setCoachEditor(false);
        renderCoach(Date.now());
        el.coachEdit.focus({ preventScroll: true });
      });
      el.coachEditor.addEventListener('submit', function (event) {
        event.preventDefault();
        if (session.currentView !== 'review' || el.coachEditor.hidden || !canChangeGroup() || session.editingGroup !== null || sheets.active) return;
        var goal = Number(el.dailyGoalInput.value);
        if (!Number.isInteger(goal) || goal < 1 || goal > 999) return;
        settings.dailyGoal = goal;
        setCoachEditor(false);
        saveTarget(el.coachTargetInput.value);
        el.coachEdit.focus({ preventScroll: true });
      });
      if (el.reviewTargetBar && el.reviewTargetBar.querySelectorAll) {
        el.reviewTargetBar.querySelectorAll('button').forEach(function (btn) {
          btn.addEventListener('click', function () {
            if (session.currentView !== 'review' || !canChangeGroup()) return;
            var val = btn.getAttribute('data-target-sec');
            saveTarget(val);
          });
        });
      }
      if (el.reviewTargetInput) {
        el.reviewTargetInput.addEventListener('change', function () {
          if (session.currentView === 'review' && canChangeGroup()) saveTarget(el.reviewTargetInput.value);
        });
      }
      el.reviewRange.addEventListener('change', function () {
        changeReviewRange(el.reviewRange.value);
      });
      el.historyAll.addEventListener('click', function () {
        if (!canChangeGroup() || session.editingGroup !== null || session.currentView !== 'review') return;
        changeReviewRange('50');
        el.historyToggle.focus({ preventScroll: true });
      });
      el.reviewHistory.addEventListener('click', function () {
        if (session.currentView !== 'review' || !dateReview() || !canChangeGroup() || session.editingGroup !== null) return;
        historyOpen = true;
        el.historyBody.hidden = false;
        el.historyToggle.setAttribute('aria-expanded', 'true');
        refreshReviewPanels();
        el.historyToggle.scrollIntoView({ block: 'start', behavior: 'auto' });
        el.historyToggle.focus({ preventScroll: true });
      });
      el.reviewRecord.addEventListener('change', function () {
        reviewSelectedUid = el.reviewRecord.value; drawReviewChart();
      });
      el.reviewInspect.addEventListener('click', function () { if (session.currentView === 'review' && reviewOpen) openRecord(reviewSelectedUid, el.reviewInspect); });
      el.reviewChart.addEventListener('click', function (event) {
        if (!chartPlot || !reviewData || !reviewData.points.length) return;
        const matrix = el.reviewChart.getScreenCTM?.();
        const rect = el.reviewChart.getBoundingClientRect();
        const horizontal = matrix?.a ? (event.clientX - matrix.e) / matrix.a : (event.clientX - rect.left) * chartPlot.width / rect.width;
        var i = Math.round((horizontal - chartPlot.left) / (chartPlot.right - chartPlot.left) * (reviewData.points.length - 1));
        i = Math.max(0, Math.min(reviewData.points.length - 1, i));
        reviewSelectedUid = reviewData.points[i].uid;
        el.reviewRecord.value = reviewSelectedUid; drawReviewChart();
      });
      window.addEventListener('resize', function () { if (session.currentView === 'review' && reviewOpen) drawReviewChart(); });
      if (el.reviewScopePills && el.reviewScopePills.querySelectorAll) {
        el.reviewScopePills.querySelectorAll('button').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var rangeVal = btn.getAttribute('data-range');
            if (!rangeVal || btn.disabled) return;
            changeReviewRange(rangeVal);
          });
        });
      }
    }

    return {
      bind, renderHistory, renderReview, refresh: refreshReviewPanels, syncControls,
      setCoachEditor, saveTarget, resetHistory,
      invalidateCoach() { coachCacheKey = null; },
      get range() { return reviewLimit; },
      get expanded() { return reviewOpen; }
    };
  }

  root.StarCubeReviewView = { create };
})(window);
