// 单次与平均明细、复盘标注、成绩海报和嵌套弹窗的返回路径。
(function (root) {
  'use strict';

  var Poster = window.StarCubePoster;

  const Stats = root.StarCubeStats;
  const Scopes = root.StarCubeStatScopes;
  const CrossSolver = root.StarCubeCrossSolver || null;
  const Puzzles = root.StarCubePuzzles || null;
  const { normalizeScrambleText } = root.StarCubeScrambleEngine;
  const { PHASE_LABELS, PHASE_KEYS, buildPhaseSegments, buildPhaseRow, reviewValue } = root.StarCubeRecordViews;

  function create(el, options) {
    const { session, settings, scopes, audio, sheets, reviewView, THEMES, supportsSubsets,
      readStore, saveRecord, groupRecords, canChangeGroup, canEditRecords, render, deleteRecord,
      detailsOpen, clearUndoMessage, replayRecordScramble, openCrossInFormulas, copyScramble,
      triggerNativeHaptic, showToast, localDayKey, getNativeBridge } = options;

    var recordCrossAnalyzedUid = null;

    var selectedRecordUid = null;
    var posterPreview = null;
    var selectedAverage = null;
    var averageVersion = -1;
    var detailTrail = [];
    var detailRootFocus = null;
    var detailRootView = null;
    var detailRootScroll = null;

    var recordSplitsRenderedUid = null;
    // 只有“保存笔记”才写入成绩。改判、重绘或在明细间往返时，按成绩身份取回未保存的文字。
    const noteDrafts = new Map();
    let savedNote = '';

    // 重测与进入 Cross 会离开整个弹窗栈，不应逐层恢复旧页面焦点。
    function leave() {
      selectedRecordUid = null;
      selectedAverage = null;
      detailTrail = [];
      detailRootFocus = null;
      detailRootView = null;
      detailRootScroll = null;
      el.recordContinue.hidden = true;
      el.averageContinue.hidden = true;
      if (el.recordDialog.open) el.recordDialog.close();
      if (el.averageDialog.open) el.averageDialog.close();
    }

    function averageDetail(selection) {
      const scope = scopes.group(selection.groupId, selection.type);
      const detail = Stats.averageDetails(scope.records, selection.n, selection.endUid);
      if (detail) for (const row of detail.rows) row.number = scope.numberOf(row.uid);
      return detail;
    }

    function validDetail(entry) {
      return entry.kind === 'record' ? session.allRecords.some(function (record) { return record.uid === entry.uid; }) : !!averageDetail(entry.average);
    }

    function showDetail(entry, trigger, returning) {
      if (!canEditRecords()) return;
      if (!session.memoryMode && !returning) readStore();
      // 最佳成绩的目标由刚读到的数据决定，避免先找最佳、再打开详情时读两遍全库。
      if (typeof entry === 'function') entry = entry();
      if (!entry || !validDetail(entry)) { render(); return; }
      if (!returning) {
        if (detailsOpen()) {
          var previous = selectedRecordUid ? { kind: 'record', uid: selectedRecordUid } : { kind: 'average', average: selectedAverage };
          previous.scrollTop = (selectedRecordUid ? el.recordDialog : el.averageDialog).scrollTop;
          previous.focusId = trigger && trigger.id;
          previous.focusUid = trigger && trigger.getAttribute('data-record-uid');
          detailTrail.push(previous);
        } else {
          detailTrail = [];
          detailRootFocus = trigger || document.activeElement;
          detailRootView = session.currentView;
          detailRootScroll = { x: window.scrollX, y: window.scrollY };
          clearUndoMessage();
        }
      }
      // Set selection before closing: native close events must not pop the new page.
      selectedRecordUid = entry.kind === 'record' ? entry.uid : null;
      selectedAverage = entry.kind === 'average' ? entry.average : null;
      averageVersion = -1;
      el.recordContinue.hidden = detailRootView !== 'timer';
      el.averageContinue.hidden = detailRootView !== 'timer';
      if (!selectedRecordUid && el.recordDialog.open) el.recordDialog.close();
      if (!selectedAverage && el.averageDialog.open) el.averageDialog.close();
      audio.stop();
      el.recordFeedback.textContent = '';
      render();
      var dialog = selectedRecordUid ? el.recordDialog : el.averageDialog;
      if (!dialog.open) dialog.showModal();
      var focus = selectedRecordUid ? el.recordClose : el.averageClose;
      if (returning && entry.focusId) focus = document.getElementById(entry.focusId) || focus;
      if (returning && entry.focusUid && selectedAverage) {
        focus = Array.from(el.averageRows.querySelectorAll('button')).find(function (button) {
          return button.getAttribute('data-record-uid') === entry.focusUid;
        }) || focus;
      }
      if (focus.disabled) focus = selectedRecordUid ? el.recordClose : el.averageClose;
      focus.focus({ preventScroll: true });
      dialog.scrollTop = returning ? entry.scrollTop || 0 : 0;
    }

    function closeDetail(event, resumeTimer) {
      if (posterPreview) closePoster();
      selectedRecordUid = null;
      selectedAverage = null;
      if (el.recordDialog.open) el.recordDialog.close();
      if (el.averageDialog.open) el.averageDialog.close();
      if (resumeTimer) detailTrail = [];
      while (detailTrail.length) {
        var parent = detailTrail.pop();
        if (validDetail(parent)) { showDetail(parent, null, true); return; }
      }
      render();
      var returnToTimer = session.currentView === 'timer' && detailRootView === 'timer' &&
        (resumeTimer || (event && event.detail > 0));
      var target = returnToTimer ? el.pad : detailRootFocus;
      var scroll = detailRootScroll;
      detailRootFocus = null;
      detailRootView = null;
      detailRootScroll = null;
      el.recordContinue.hidden = true;
      el.averageContinue.hidden = true;
      if (scroll) window.scrollTo(scroll.x, scroll.y);
      // 罚时和排序可能替换触发按钮。按 UID 找回该次成绩，删除后退回本页的可用操作。
      if (session.currentView === 'records' && target && !target.isConnected && target.getAttribute('data-record-uid')) {
        const uid = target.getAttribute('data-record-uid');
        target = Array.from(el.recordsGrid.querySelectorAll('button')).find(button => button.getAttribute('data-record-uid') === uid);
      }
      if (session.currentView === 'review' && target?.dataset.project && !target.isConnected && !el.projectBests.hidden) {
        const project = target.dataset.project;
        target = Array.from(el.projectBestsList.children).find(button => button.dataset.project === project) || el.projectBestsTitle;
      }
      if (target && target.isConnected && !target.disabled) target.focus({ preventScroll: true });
      else if (session.currentView === 'timer') el.pad.focus({ preventScroll: true });
      else if (session.currentView === 'records') el.recordsSortBtn.focus({ preventScroll: true });
      else el.historyToggle.focus({ preventScroll: true });
    }

    function continueTiming() {
      if (detailRootView !== 'timer' || session.currentView !== 'timer' || !detailsOpen() || !canEditRecords()) return;
      closeDetail(null, true);
    }

    function detailCloseLabel() {
      if (!detailTrail.length) return '关闭';
      return detailTrail[detailTrail.length - 1].kind === 'average' ? '返回明细' : '返回成绩';
    }

    function openAverage(n, trigger, scope, endUid) {
      if (!canEditRecords()) return;
      const uid = endUid || scope.records.at(-1)?.uid;
      if (!uid) return;
      showDetail({ kind: 'average', average: { n, endUid: uid, groupId: scope.groupId, type: scope.type } }, trigger);
    }

    function closeAverage(event) { closeDetail(event); }

    function renderAverageDialog() {
      if (selectedAverage === null || averageVersion === session.dataVersion) return;
      averageVersion = session.dataVersion;
      var detail = averageDetail(selectedAverage);
      if (!detail) {
        el.feedback.textContent = '当前训练成绩数量已变化，平均值明细已关闭。';
        closeAverage(); return;
      }
      var group = session.groups.find(function (item) { return item.id === selectedAverage.groupId; });
      el.averageClose.textContent = detailCloseLabel();
      el.averageTitle.textContent = 'Ao' + detail.n + ' 明细';
      const scope = scopes.group(selectedAverage.groupId, selectedAverage.type);
      const showType = scope.type !== 'full' || scope.total !== scope.records.length;
      const first = detail.rows[0].number, last = detail.rows.at(-1).number;
      el.averageGroup.textContent = (group ? group.name : '') + (showType ? ' · ' + scope.label : '') +
        ' · 第 ' + first + '–' + last + ' 次' + (last - first + 1 === detail.n ? '' : '中的 ' + detail.n + ' 把');
      el.averageResult.textContent = reviewValue(detail.value);
      el.averageResult.classList.toggle('is-dnf', detail.value === 'DNF');
      el.averageFormula.textContent = detail.sum === null ? '去尾后仍有 DNF，本次平均为 DNF。' :
        '计入总用时 ' + Stats.formatMs(detail.sum) + ' ÷ ' + detail.includedCount + ' = ' + Stats.formatMs(detail.value);
      var fragment = document.createDocumentFragment();
      detail.rows.forEach(function (row) {
        var item = document.createElement('li');
        item.className = 'average-row' + (row.excluded ? ' is-excluded' : '');
        item.setAttribute('data-record-uid', row.uid);
        item.setAttribute('data-excluded', row.excluded || '');
        var number = document.createElement('span'); number.className = 'average-number'; number.textContent = '#' + row.number;
        var value = document.createElement('button'); value.type = 'button'; value.className = 'average-value average-record'; value.textContent = Stats.formatResult(row.record);
        value.setAttribute('data-record-uid', row.uid);
        const type = scope.type === 'all' ? Scopes.label(Scopes.typeOf(row.record)) + ' · ' : '';
        value.setAttribute('aria-label', '第 ' + row.number + ' 次，' + type + Stats.formatResult(row.record) + '，查看详情与罚时');
        var label = document.createElement('span'); label.className = 'average-disposition';
        label.textContent = type + (row.excluded === 'best' ? '去掉 · 最好' : row.excluded === 'worst' ? '去掉 · 最差' : '计入平均');
        item.append(number, value, label);
        if (row.record.penalty === '+2') {
          var raw = document.createElement('small'); raw.className = 'average-penalty'; raw.textContent = '原始 ' + Stats.formatMs(row.record.ms) + ' + 2 秒'; item.appendChild(raw);
        }
        fragment.appendChild(item);
      });
      el.averageRows.replaceChildren(fragment);
    }

    function paintPoster(theme) {
      var preview = posterPreview;
      if (!preview || preview.saving) return;
      el.posterSave.disabled = true;
      try {
        Poster.draw(el.posterCanvas, preview.data, theme);
        el.posterThemes.forEach(function (btn, i) {
          btn.setAttribute('aria-pressed', String(THEMES[i] === theme));
        });
        el.posterStatus.textContent = '1080 × 1440 px · PNG';
        el.posterSave.disabled = false;
      } catch (err) {
        el.posterStatus.textContent = '海报绘制失败，请重新打开预览';
      }
    }

    function openPoster(single) {
      if (posterPreview || !canEditRecords()) return;
      if (single ? !selectedRecordUid : (session.currentView !== 'review' || !reviewView.expanded || detailsOpen())) return;
      var record = single && session.allRecords.find(function (r) { return r.uid === selectedRecordUid; });
      if (single && !record) return;
      var groupId = single ? record.groupId : session.currentGroupId;
      var group = session.groups.find(function (g) { return g.id === groupId; });
      if (!group) return;
      var now = Date.now();
      var data = single ? Poster.single(groupRecords(groupId), record.uid, group) :
        Poster.review(session.records, reviewView.range, now, group, scopes.browse.type);
      if (!data) return;
      posterPreview = { data: data, saving: false,
        filename: 'StarCube-' + data.kind + '-' + localDayKey(now) + '-' + now + '.png' };
      el.posterTitle.textContent = single ? '成绩海报' : '复盘海报';
      el.posterCanvas.setAttribute('aria-label', data.puzzle + ' ' + el.posterTitle.textContent +
        (single ? '，成绩 ' : '，有效均时 ') + data.result);
      el.posterThemes.forEach(function (btn) { btn.disabled = false; });
      paintPoster(settings.theme);
      el.posterDialog.showModal();
      el.posterDialog.scrollTop = 0;
      triggerNativeHaptic('tap');
    }

    function closePoster() {
      if (!posterPreview) return;
      posterPreview = null;
      if (el.posterDialog.open) el.posterDialog.close();
      el.posterCanvas.width = el.posterCanvas.height = 0;
      if (!selectedRecordUid) render();
    }

    async function savePoster() {
      var preview = posterPreview;
      if (!preview || preview.saving || el.posterSave.disabled) return;
      preview.saving = true;
      el.posterSave.disabled = true;
      el.posterThemes.forEach(function (btn) { btn.disabled = true; });
      el.posterStatus.textContent = '请选择保存位置…';
      try {
        var base64 = Poster.png(el.posterCanvas);
        var bridge = getNativeBridge();
        if (bridge) {
          if (typeof bridge.exportBinaryFile !== 'function') throw new Error('当前版本不支持保存 PNG');
          var result = await bridge.exportBinaryFile({ filename: preview.filename, mimeType: 'image/png', base64: base64 });
          if (preview !== posterPreview) return;
          if (result && result.status === 'saved') el.posterStatus.textContent = 'PNG 海报已保存';
          else if (result && result.status === 'cancelled') el.posterStatus.textContent = '已取消保存';
          else throw new Error((result && result.message) || '无法写入文件');
        } else {
          var link = document.createElement('a');
          link.href = 'data:image/png;base64,' + base64;
          link.download = preview.filename;
          el.posterDialog.appendChild(link);
          link.click();
          link.remove();
          el.posterStatus.textContent = '已发起 PNG 下载，请检查下载目录';
        }
      } catch (err) {
        if (preview === posterPreview) el.posterStatus.textContent = '保存失败，' + ((err && err.message) || '请重试');
      } finally {
        if (preview === posterPreview) {
          preview.saving = false;
          el.posterSave.disabled = false;
          el.posterThemes.forEach(function (btn) { btn.disabled = false; });
        }
      }
    }

    function openRecord(uid, trigger) {
      showDetail({ kind: 'record', uid: uid }, trigger);
    }

    function closeRecord(event) { closeDetail(event); }

    function renderRecordDialog() {
      if (!selectedRecordUid) return;
      var record = session.allRecords.find(function (item) { return item.uid === selectedRecordUid; });
      if (!record) {
        el.feedback.textContent = '该成绩已删除，详情已关闭。';
        closeRecord(); return;
      }
      const scope = scopes.group(record.groupId, Scopes.typeOf(record));
      const list = scope.records;
      const index = list.findIndex(item => item.uid === record.uid);
      var group = session.groups.find(function (item) { return item.id === record.groupId; });
      el.recordClose.textContent = detailCloseLabel();
      el.recordTitle.textContent = '第 ' + scope.numberOf(record.uid) + ' 次成绩';
      el.recordGroup.textContent = (group ? group.name : '') +
        (record.subset || scope.total !== list.length ? ' · ' + scope.label : '');
      el.recordResult.textContent = Stats.formatResult(record);
      el.recordResult.dataset.long = String(el.recordResult.textContent.length >= 9);
      el.recordResult.classList.toggle('is-dnf', record.penalty === 'dnf');
      el.recordRaw.textContent = Stats.formatMs(record.ms);
      el.recordDate.textContent = new Date(record.at).toLocaleString('zh-CN', { hour12: false });
      el.recordScramble.textContent = record.scramble || '—';
      var hasScramble = !!normalizeScrambleText(record.scramble);
      el.recordCopyScramble.disabled = !hasScramble;
      el.recordCopyScramble.title = hasScramble ? '复制该条打乱公式' : '该次成绩没有可复制的打乱公式';
      el.recordReplayScramble.disabled = !hasScramble || !canEditRecords();
      el.recordReplayScramble.title = hasScramble ? '关闭详情并回到计时页，将当前打乱替换为该条打乱' : '该次成绩没有可用的打乱公式';
      el.recordAo5.textContent = reviewValue(Stats.aoN(list.slice(Math.max(0, index - 4), index + 1), 5));
      el.recordAo5Detail.disabled = index < 4;
      el.recordAo5Detail.title = index < 4 ? '截至该次同类成绩不足 5 把' : '查看截至该次的同类 Ao5 明细';
      renderRecordSplits(record);
      [el.recordOk, el.recordPlus, el.recordDnf].forEach(function (button, i) {
        var active = record.penalty === ['ok', '+2', 'dnf'][i];
        button.setAttribute('aria-pressed', String(active)); button.classList.toggle('is-active', active);
      });
      var groupPuzzle = Puzzles ? Puzzles.normalize(group && group.puzzle) : '333';
      const editableType = supportsSubsets(groupPuzzle);
      el.recordTypeBar.hidden = !editableType;
      el.recordType.disabled = !editableType || !canEditRecords();
      el.recordType.value = scope.type;
      el.recordTypeHint.textContent = !record.subset ? '旧版未标注的成绩按整拧统计。更改后只调整这把。' : '更改后只调整这把，统计会随之更新。';
      var showCrossBox = hasScramble && !!CrossSolver && editableType;
      if (el.recordCrossSection) {
        el.recordCrossSection.hidden = !showCrossBox;
        if (el.recordOpenCross3D) el.recordOpenCross3D.hidden = !showCrossBox || !el.navFormulas || el.navFormulas.hidden || !window.StarCubeFormulas;
        if (el.recordCrossResult && recordCrossAnalyzedUid !== record.uid) {
          el.recordCrossResult.hidden = true;
          el.recordCrossResult.replaceChildren();
        }
      }
      var tags = Array.isArray(record.tags) ? record.tags : [];
      if (el.recordReviewTags && el.recordReviewTags.querySelectorAll) {
        el.recordReviewTags.querySelectorAll('button').forEach(function (btn) {
          var t = btn.getAttribute('data-review-tag');
          btn.setAttribute('aria-pressed', String(tags.includes(t)));
          btn.disabled = !canEditRecords();
        });
      }
      savedNote = record.note || '';
      const draft = noteDrafts.get(record.uid);
      if (draft?.text === savedNote) noteDrafts.delete(record.uid);
      const note = draft?.text ?? savedNote;
      if (el.recordNoteInput.value !== note) el.recordNoteInput.value = note;
      renderNoteHint();
      if (el.recordNoteSave) el.recordNoteSave.disabled = !canEditRecords();
    }

    function analyzeRecordCross() {
      if (!selectedRecordUid || !CrossSolver) return;
      var record = session.allRecords.find(function (item) { return item.uid === selectedRecordUid; });
      if (!record || !el.recordCrossResult) return;
      var solved = CrossSolver.solveAll(record.scramble, { maxSolutions: 1 });
      if (!solved.ok) {
        el.recordCrossResult.hidden = false;
        el.recordCrossResult.textContent = solved.error || '当前打乱暂无法分析 Cross';
        return;
      }
      recordCrossAnalyzedUid = record.uid;
      var best = solved.resultsByColor[solved.bestColor];
      var sol = best.solutions && best.solutions[0];
      var formulaText = ((best.setup ? best.setup + (sol && sol.text ? ' ' : '') : '') + (sol && sol.text ? sol.text : '')).trim() || '无需转动';
      var head = document.createElement('div');
      head.textContent = '推荐 ' + best.label + '十字（' + best.optimalMoves + ' 步最优' + (best.setup ? ' · ' + best.orientation : '') + '）';
      var code = document.createElement('code');
      code.textContent = formulaText;
      el.recordCrossResult.replaceChildren(head, code);
      el.recordCrossResult.hidden = false;
    }

    function toggleRecordReviewTag(tag) {
      if (!selectedRecordUid || !canEditRecords() || !tag) return;
      var uid = selectedRecordUid;
      if (!session.memoryMode) readStore();
      var record = session.allRecords.find(function (item) { return item.uid === uid; });
      if (!record) { render(); return; }
      var currentTags = Array.isArray(record.tags) ? record.tags.slice() : [];
      var idx = currentTags.indexOf(tag);
      if (idx >= 0) currentTags.splice(idx, 1);
      else currentTags.push(tag);
      var next = Object.assign({}, record);
      if (currentTags.length) next.tags = currentTags; else delete next.tags;
      try {
        window.StarCubeStore.validateRecord(next);
        const saved = saveRecord(next);
        render();
        if (saved && selectedRecordUid) el.recordFeedback.textContent = session.memoryMode ?
          '标签仅在本页生效，请导出备份。' : '已更新复盘标签。';
      } catch (err) {
        if (el.recordFeedback) el.recordFeedback.textContent = err.message;
      }
    }

    function renderNoteHint() {
      const draft = noteDrafts.get(selectedRecordUid);
      el.recordNoteHint.hidden = !draft;
      if (!draft) return;
      const hint = draft.original !== savedNote ? '这把的笔记已在别处更新，点保存会用当前文字覆盖。' :
        '笔记尚未保存。退出应用前请点「保存笔记」。';
      if (el.recordNoteHint.textContent !== hint) el.recordNoteHint.textContent = hint;
    }

    function editRecordNote() {
      if (!selectedRecordUid) return;
      const text = el.recordNoteInput.value;
      if (text === savedNote) noteDrafts.delete(selectedRecordUid);
      else {
        const original = noteDrafts.get(selectedRecordUid)?.original ?? savedNote;
        noteDrafts.set(selectedRecordUid, { text, original });
      }
      renderNoteHint();
    }

    function saveRecordReviewNote() {
      if (!selectedRecordUid || !canEditRecords() || !el.recordNoteInput) return;
      var uid = selectedRecordUid;
      if (!session.memoryMode) readStore();
      var record = session.allRecords.find(function (item) { return item.uid === uid; });
      if (!record) { render(); return; }
      var text = el.recordNoteInput.value.trim();
      if ((record.note || '') !== savedNote && text !== (record.note || '')) {
        editRecordNote();
        render();
        return;
      }
      var next = Object.assign({}, record);
      if (text) next.note = text; else delete next.note;
      try {
        window.StarCubeStore.validateRecord(next);
        const saved = saveRecord(next);
        if (saved) noteDrafts.delete(uid);
        render();
        if (!saved || !selectedRecordUid) return;
        const message = session.memoryMode ? '笔记仅在本页生效，请导出备份' : text ? '已保存复盘笔记' : '已清除复盘笔记';
        el.recordFeedback.textContent = message + '。';
        showToast(message);
      } catch (err) {
        if (el.recordFeedback) el.recordFeedback.textContent = err.message;
      }
    }

    function changeRecordType() {
      const type = el.recordType.value;
      if (!selectedRecordUid || el.recordType.disabled || !canEditRecords() || !Object.hasOwn(Scopes.subsets, type)) {
        renderRecordDialog();
        return;
      }
      if (!session.memoryMode) readStore();
      const record = session.allRecords.find(item => item.uid === selectedRecordUid);
      const group = record && session.groups.find(item => item.id === record.groupId);
      if (!group || !supportsSubsets(Puzzles.normalize(group.puzzle)) || Scopes.typeOf(record) === type) {
        render();
        return;
      }
      const next = { ...record };
      if (type === 'full') delete next.subset;
      else next.subset = type;
      const saved = saveRecord(next);
      render();
      if (!saved || !selectedRecordUid) return;
      el.recordTypeHint.textContent = session.memoryMode ? '仅在本页更改，请导出备份保存。' :
        '已改为' + Scopes.label(type) + '。这把的用时和打乱保持不变。';
    }

    function setRecordPenalty(penalty) {
      if (!selectedRecordUid || !['ok', '+2', 'dnf'].includes(penalty) || !canEditRecords()) return;
      var uid = selectedRecordUid;
      if (!session.memoryMode) readStore();
      var record = session.allRecords.find(function (item) { return item.uid === uid; });
      if (!record) { render(); return; }
      saveRecord(Object.assign({}, record, { penalty: penalty }));
      render();
      if (selectedRecordUid) el.recordFeedback.textContent = session.memoryMode ? '已在本页修改，请导出备份保存。' : '罚时已保存，统计与曲线已更新。';
    }

    function renderRecordSplits(record) {
      if (!el.recordSplitsSection) return;
      var splits = record && Array.isArray(record.splits) && record.splits.length === 4 ? record.splits : null;
      el.recordSplitsSection.hidden = !splits;
      if (!splits) {
        recordSplitsRenderedUid = null;
        if (el.recordSplitsBar) el.recordSplitsBar.replaceChildren();
        if (el.recordSplitsList) el.recordSplitsList.replaceChildren();
        return;
      }
      if (recordSplitsRenderedUid === record.uid) return;
      recordSplitsRenderedUid = record.uid;
      var total = splits.reduce(function (sum, value) { return sum + value; }, 0);
      if (el.recordSplitsBar) el.recordSplitsBar.replaceChildren.apply(el.recordSplitsBar, buildPhaseSegments(splits, total));
      if (el.recordSplitsList) {
        el.recordSplitsList.replaceChildren.apply(el.recordSplitsList, PHASE_KEYS.map(function (key, index) {
          return buildPhaseRow(key, PHASE_LABELS[index], Stats.formatMs(splits[index]),
            (total > 0 ? (splits[index] / total * 100).toFixed(1) : '0.0') + '%', false);
        }));
      }
    }

    function bind() {
      sheets.bindDialog(el.posterDialog, closePoster);
      sheets.bindDialog(el.recordDialog, closeDetail);
      sheets.bindDialog(el.averageDialog, closeAverage);
      el.recordPosterBtn.addEventListener('click', function () { openPoster(true); });
      el.reviewPosterBtn.addEventListener('click', function () { openPoster(false); });
      el.posterThemes.forEach(function (btn, i) {
        btn.addEventListener('click', function () { paintPoster(THEMES[i]); });
      });
      el.posterSave.addEventListener('click', savePoster);
      el.posterClose.addEventListener('click', closePoster);
      el.posterDialog.addEventListener('cancel', function (event) { event.preventDefault(); closePoster(); });
      el.posterDialog.addEventListener('close', function () { if (!el.posterDialog.open) closePoster(); });
      el.posterDialog.addEventListener('click', function (event) { if (event.target === el.posterDialog) closePoster(); });
      [[el.coreAo5Detail, 5], [el.ao5Detail, 5], [el.coreAo12Detail, 12], [el.ao12Detail, 12]].forEach(function (pair) {
        pair[0].addEventListener('click', function () {
          const core = pair[0] === el.coreAo5Detail || pair[0] === el.coreAo12Detail;
          openAverage(pair[1], pair[0], core ? scopes.timer : scopes.browse);
        });
      });
      [el.corePbDetail, el.pbDetail, el.coreGlobalPbDetail, el.globalPbDetail].forEach(function (button) {
        button.addEventListener('click', function () {
          if (!canChangeGroup() || session.editingGroup !== null) return;
          showDetail(() => {
            const scope = button === el.corePbDetail || button === el.coreGlobalPbDetail ? scopes.timer : scopes.browse;
            const best = button === el.coreGlobalPbDetail || button === el.globalPbDetail ? scope.globalBest : scope.best;
            return best && { kind: 'record', uid: best.record.uid };
          }, button);
        });
      });
      el.bestAo5Detail.addEventListener('click', function () {
        if (!canChangeGroup() || session.editingGroup !== null) return;
        showDetail(() => {
          const scope = scopes.browse;
          return scope.bestAo5 && { kind: 'average', average: {
            n: 5, endUid: scope.bestAo5.endUid, groupId: scope.groupId, type: scope.type
          }};
        }, el.bestAo5Detail);
      });
      el.averageRows.addEventListener('click', function (event) {
        if (!selectedAverage) return;
        var button = event.target.closest('[data-record-uid]');
        if (button) openRecord(button.getAttribute('data-record-uid'), button);
      });
      el.averageClose.addEventListener('click', closeAverage);
      el.averageContinue.addEventListener('click', continueTiming);
      el.averageDialog.addEventListener('cancel', function (event) { event.preventDefault(); closeAverage(); });
      el.averageDialog.addEventListener('close', function () { if (!el.averageDialog.open && selectedAverage !== null) closeAverage(); });
      el.recordClose.addEventListener('click', closeRecord);
      el.recordContinue.addEventListener('click', continueTiming);
      el.recordDialog.addEventListener('cancel', function (event) { event.preventDefault(); closeRecord(); });
      el.recordDialog.addEventListener('close', function () { if (!el.recordDialog.open && selectedRecordUid) closeRecord(); });
      el.recordOk.addEventListener('click', function () { setRecordPenalty('ok'); });
      el.recordPlus.addEventListener('click', function () { setRecordPenalty('+2'); });
      el.recordDnf.addEventListener('click', function () { setRecordPenalty('dnf'); });
      for (const type of Object.keys(Scopes.subsets)) {
        const option = document.createElement('option');
        option.value = type;
        option.textContent = Scopes.label(type);
        el.recordType.appendChild(option);
      }
      el.recordType.addEventListener('change', changeRecordType);
      el.recordCopyScramble.addEventListener('click', function () {
        if (!selectedRecordUid || el.recordCopyScramble.disabled) return;
        var record = session.allRecords.find(function (item) { return item.uid === selectedRecordUid; });
        if (record) copyScramble(record.scramble, { inDialog: true });
      });
      el.recordReplayScramble.addEventListener('click', replayRecordScramble);
      if (el.recordSolveCross) el.recordSolveCross.addEventListener('click', analyzeRecordCross);
      if (el.recordOpenCross3D) el.recordOpenCross3D.addEventListener('click', function () {
        if (!selectedRecordUid) return;
        var record = session.allRecords.find(function (item) { return item.uid === selectedRecordUid; });
        if (record) openCrossInFormulas(record.scramble);
      });
      if (el.recordReviewTags && el.recordReviewTags.querySelectorAll) {
        el.recordReviewTags.querySelectorAll('button').forEach(function (btn) {
          btn.addEventListener('click', function () {
            toggleRecordReviewTag(btn.getAttribute('data-review-tag'));
          });
        });
      }
      if (el.recordNoteSave) el.recordNoteSave.addEventListener('click', saveRecordReviewNote);
      el.recordNoteInput.addEventListener('input', editRecordNote);
      if (el.recordNoteInput) el.recordNoteInput.addEventListener('keydown', function (event) {
        if (event.key === 'Enter' && !event.isComposing && event.keyCode !== 229) {
          event.preventDefault();
          saveRecordReviewNote();
        }
      });
      el.recordDelete.addEventListener('click', function () { if (selectedRecordUid) deleteRecord(selectedRecordUid); });
      el.recordAo5Detail.addEventListener('click', function () {
        if (!selectedRecordUid) return;
        var record = session.allRecords.find(function (item) { return item.uid === selectedRecordUid; });
        if (record) openAverage(5, el.recordAo5Detail, scopes.group(record.groupId, Scopes.typeOf(record)), record.uid);
      });
    }

    return {
      bind, leave, openRecord, closeDetail, closePoster,
      render() { renderRecordDialog(); renderAverageDialog(); },
      get recordUid() { return selectedRecordUid; },
      get average() { return selectedAverage; },
      get posterOpen() { return !!posterPreview; }
    };
  }

  root.StarCubeRecordDetails = { create };
})(window);
