// 训练分组编辑、项目选择与删除确认。切组后的打乱切换交给计时器。
(function (root) {
  'use strict';

  function create(el, options) {
    const { session, store, sheets, audio, render, readStore, setMemoryMode, canChangeGroup,
      canEditRecords, currentPuzzle, currentPuzzleId, groupRecords, selectGroup, returnTimerFocus,
      showToast, exportData, onRemoved } = options;
    const Puzzles = root.StarCubePuzzles;
    var deleteGroupFocus = null;
    var groupsVersion = -1;
    var groupPointerSelection = false;

    function renderGroups() {
      if (groupsVersion !== session.dataVersion) {
        groupsVersion = session.dataVersion;
        var fragment = document.createDocumentFragment();
        const counts = new Map();
        for (const group of session.groups) counts.set(group.name, (counts.get(group.name) || 0) + 1);
        session.groups.forEach(function (group, index) {
          var option = document.createElement('option');
          option.value = group.id;
          var sameName = counts.get(group.name) > 1;
          option.textContent = group.name + (sameName ? ' · ' + (index + 1) : '');
          fragment.appendChild(option);
        });
        el.groupSelect.replaceChildren(fragment);
      }
      el.groupSelect.value = session.currentGroupId;
      var selected = session.groups.find(function (group) { return group.id === session.currentGroupId; });
      el.groupSelect.title = selected ? selected.name : '';
      el.timerGroupName.textContent = selected ? selected.name : '';
      var activePuzzle = currentPuzzle();
      if (el.mobileGroupName) el.mobileGroupName.textContent = selected ? selected.name : '默认训练';
      if (el.mobilePuzzleBadge) el.mobilePuzzleBadge.textContent = activePuzzle.name;
      var disabled = !canChangeGroup() || session.editingGroup !== null;
      if (el.puzzleBar && el.puzzleBar.querySelectorAll) {
        el.puzzleBar.querySelectorAll('button').forEach(function (btn) {
          var pid = btn.getAttribute('data-puzzle');
          btn.setAttribute('aria-pressed', String(pid === activePuzzle.id));
          btn.disabled = disabled;
        });
      }
      var isDefault = session.currentGroupId === window.StarCubeStore.defaultGroupId;
      el.groupSelect.disabled = disabled;
      el.groupNew.disabled = disabled;
      el.groupRename.disabled = disabled;
      el.groupDelete.disabled = disabled || isDefault;
      el.groupDelete.title = isDefault ? '默认训练不可删除' : '删除当前训练';
      if (el.groupDeleteExport) el.groupDeleteExport.disabled = el.exportBtn.disabled;
      if (el.groupDeleteConfirm) el.groupDeleteConfirm.disabled = !canEditRecords();
    }

    function switchPuzzle(puzzleId) {
      if (!Puzzles || !canChangeGroup() || session.editingGroup !== null) return;
      var targetId = Puzzles.normalize(puzzleId);
      if (targetId === currentPuzzleId()) {
        if (sheets.active === 'groups') sheets.close();
        return;
      }
      var existing = session.groups.find(function (g) { return Puzzles.normalize(g.puzzle) === targetId; });
      if (existing) {
        selectGroup(existing.id);
        showToast('已切换项目：' + Puzzles.get(targetId).name);
        return;
      }
      var puzzle = Puzzles.get(targetId);
      var group = {
        id: window.StarCubeStore.newUid(),
        origin: window.StarCubeStore.newUid(),
        name: puzzle.name + ' 训练'
      };
      if (targetId !== '333') group.puzzle = targetId;
      if (!session.memoryMode) {
        try { store.putGroup(group); readStore(); }
        catch (err) { setMemoryMode('训练保存失败'); session.groups.push(group); }
      } else {
        session.groups.push(group);
      }
      selectGroup(group.id);
      showToast('已切换项目：' + puzzle.name);
    }

    function openGroupEditor(rename) {
      if (!canChangeGroup() || session.editingGroup !== null) return;
      session.editingGroup = rename ? session.currentGroupId : '';
      el.groupLabel.textContent = rename ? '重命名训练' : '新建训练';
      el.groupName.value = rename ? session.groups.find(function (g) { return g.id === session.currentGroupId; }).name : '';
      el.groupError.textContent = '';
      el.groupForm.hidden = false;
      render();
      el.groupName.focus();
    }

    function closeGroupEditor() {
      session.editingGroup = null;
      el.groupForm.hidden = true;
      render();
      el.groupSelect.focus();
    }

    function saveGroup(event) {
      event.preventDefault();
      if (session.editingGroup === null || !canChangeGroup()) return;
      var group;
      try {
        var name = window.StarCubeStore.validateName(el.groupName.value);
        if (session.editingGroup && !session.memoryMode) {
          readStore();
          if (!session.groups.some(function (g) { return g.id === session.editingGroup; })) {
            closeGroupEditor();
            el.feedback.textContent = '该训练已在其他页面删除，无法重命名。';
            return;
          }
        }
        var existing = session.groups.find(function (g) { return g.id === session.editingGroup; });
        if (existing) {
          group = Object.assign({}, existing, { name: name });
        } else {
          var activePid = currentPuzzleId();
          group = { id: window.StarCubeStore.newUid(), origin: window.StarCubeStore.newUid(), name: name };
          if (activePid !== '333') group.puzzle = activePid;
        }
        if (!session.memoryMode) {
          try { store.putGroup(group); readStore(); }
          catch (err) {
            if (err.code === 'GROUP_CONFLICT') throw err;
            setMemoryMode('训练分组写入失败');
          }
        }
        var index = session.groups.findIndex(function (g) { return g.id === group.id; });
        if (index < 0) session.groups.push(group); else session.groups[index] = group;
        closeGroupEditor();
        selectGroup(group.id);
        if (session.currentView === 'timer') el.pad.focus(); else el.groupSelect.focus();
        el.feedback.textContent = '已保存训练「' + group.name + '」' + (session.memoryMode ? '，请导出备份保存本页数据。' : '。');
        showToast('已保存训练「' + group.name + '」');
      } catch (err) { el.groupError.textContent = err.message; el.groupName.focus(); }
    }

    function openGroupDeleteDialog(group, count) {
      deleteGroupFocus = sheets.active === 'groups' ? el.mobileGroupBtn : el.groupDelete;
      sheets.close();
      session.deletingGroupId = group.id;
      el.groupDeleteTitle.textContent = '删除训练「' + group.name + '」';
      el.groupDeleteMessage.textContent = '该训练包含 ' + count + ' 条成绩，删除后将连同全部成绩一起移除。建议先导出全量 JSON 备份，再确认删除。';
      el.groupDeleteFeedback.textContent = '';
      audio.stop();
      render();
      if (!el.groupDeleteDialog.open) el.groupDeleteDialog.showModal();
      el.groupDeleteClose.focus({ preventScroll: true });
    }

    function closeGroupDeleteDialog(restoreFocus) {
      if (session.deletingGroupId === null && !el.groupDeleteDialog.open) return;
      session.deletingGroupId = null;
      if (el.groupDeleteDialog.open) el.groupDeleteDialog.close();
      var target = deleteGroupFocus;
      deleteGroupFocus = null;
      render();
      if (restoreFocus === false) return;
      if (target && target.isConnected && !target.disabled) target.focus({ preventScroll: true });
      else if (el.groupSelect && !el.groupSelect.disabled) el.groupSelect.focus({ preventScroll: true });
    }

    function performDeleteGroup(group) {
      if (!group || group.id === window.StarCubeStore.defaultGroupId) return;
      var prevPuzzle = currentPuzzleId();
      var removedCount = groupRecords(group.id).length;
      if (!session.memoryMode) {
        try {
          var result = store.removeGroup(group.id);
          removedCount = result.removedRecords;
          readStore();
        } catch (err) {
          if (err.code === 'INVALID_GROUP') {
            el.feedback.textContent = '删除未完成：' + err.message;
            render();
            return;
          }
          // 存储不可写或写入中断时降级为内存只读模式，保留其余训练与成绩
          setMemoryMode('训练分组删除失败');
          session.groups = session.groups.filter(function (item) { return item.id !== group.id; });
          session.allRecords = session.allRecords.filter(function (item) { return item.groupId !== group.id; });
        }
      } else {
        session.groups = session.groups.filter(function (item) { return item.id !== group.id; });
        session.allRecords = session.allRecords.filter(function (item) { return item.groupId !== group.id; });
      }
      onRemoved(group.id, prevPuzzle);
      var detail = removedCount ? '（已移除 ' + removedCount + ' 条成绩）' : '';
      el.feedback.textContent = (session.memoryMode ? '仅在本页删除训练「' : '已删除训练「') + group.name + '」' + detail + '，已切回默认训练。' +
        (session.memoryMode ? '请导出备份保存当前数据。' : '');
      showToast('已删除训练「' + group.name + '」');
      if (session.currentView === 'timer') el.pad.focus({ preventScroll: true });
      else el.groupSelect.focus({ preventScroll: true });
    }

    function requestDeleteGroup() {
      if (!canChangeGroup() || session.editingGroup !== null || session.deletingGroupId !== null) return;
      if (!session.memoryMode) readStore();
      if (session.currentGroupId === window.StarCubeStore.defaultGroupId) { render(); return; }
      var group = session.groups.find(function (item) { return item.id === session.currentGroupId; });
      if (!group) { render(); return; }
      var count = groupRecords(group.id).length;
      if (count > 0) {
        openGroupDeleteDialog(group, count);
        return;
      }
      performDeleteGroup(group);
    }

    function confirmDeleteGroup() {
      if (!session.deletingGroupId || !canEditRecords()) return;
      var targetId = session.deletingGroupId;
      if (!session.memoryMode) readStore();
      var group = session.groups.find(function (item) { return item.id === targetId; });
      session.deletingGroupId = null;
      deleteGroupFocus = null;
      if (el.groupDeleteDialog.open) el.groupDeleteDialog.close();
      if (!group) {
        render();
        el.feedback.textContent = '该训练已不存在，已切回默认训练。';
        return;
      }
      performDeleteGroup(group);
    }

    function bind() {
      sheets.bindDialog(el.groupDeleteDialog, closeGroupDeleteDialog);
      el.groupSelect.addEventListener('pointerdown', function () { groupPointerSelection = true; });
      el.groupSelect.addEventListener('keydown', function () { groupPointerSelection = false; });
      el.groupSelect.addEventListener('change', function () {
        selectGroup(el.groupSelect.value);
        if (groupPointerSelection) returnTimerFocus({ detail: 1 });
        groupPointerSelection = false;
      });
      el.groupNew.addEventListener('click', function () { openGroupEditor(false); });
      el.groupRename.addEventListener('click', function () { openGroupEditor(true); });
      el.groupDelete.addEventListener('click', requestDeleteGroup);
      el.groupDeleteClose.addEventListener('click', function () { closeGroupDeleteDialog(true); });
      el.groupDeleteExport.addEventListener('click', function () { if (session.deletingGroupId) exportData(); });
      el.groupDeleteConfirm.addEventListener('click', confirmDeleteGroup);
      el.groupDeleteDialog.addEventListener('cancel', function (event) { event.preventDefault(); closeGroupDeleteDialog(true); });
      el.groupDeleteDialog.addEventListener('close', function () { if (!el.groupDeleteDialog.open && session.deletingGroupId !== null) closeGroupDeleteDialog(true); });
      el.groupForm.addEventListener('submit', saveGroup);
      el.groupCancel.addEventListener('click', closeGroupEditor);
      el.groupName.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') { event.preventDefault(); closeGroupEditor(); }
      });
      if (el.puzzleBar && el.puzzleBar.querySelectorAll) {
        el.puzzleBar.querySelectorAll('button').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var pid = btn.getAttribute('data-puzzle');
            if (pid) switchPuzzle(pid);
          });
        });
      }
    }

    function reconcile(groupIds) {
      if (session.editingGroup && !groupIds.has(session.editingGroup)) {
        session.editingGroup = null;
        el.groupForm.hidden = true;
      }
      if (session.deletingGroupId && !groupIds.has(session.deletingGroupId)) {
        session.deletingGroupId = null;
        deleteGroupFocus = null;
        if (el.groupDeleteDialog && el.groupDeleteDialog.open) el.groupDeleteDialog.close();
        el.feedback.textContent = '该训练已在另一页面删除，已切回默认训练。';
      }
    }

    return { render: renderGroups, bind, reconcile, closeGroupEditor, closeGroupDeleteDialog };
  }

  root.StarCubeTrainingGroups = { create };
})(window);
