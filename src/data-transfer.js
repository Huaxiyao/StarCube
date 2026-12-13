// 备份提醒、导入和导出。序列化与兼容逻辑仍由 store、importers、review 负责。
(function (root) {
  'use strict';

  const Review = root.StarCubeReview;

  function create(el, options) {
    const { session, scopes, store, backup, reviewView, canChangeGroup, detailsOpen, readStore, render,
      localDayKey, getNativeBridge, showToast, refreshStudy } = options;

    function renderBackup() {
      var status = backup.status();
      el.backupReminder.hidden = !status.due;
      if (el.mobileSettingsBtn && el.mobileSettingsBtn.dataset) {
        el.mobileSettingsBtn.dataset.badge = status.due ? 'true' : 'false';
      }
      // Keep the reminder in its place during a solve; only its actions become unavailable.
      el.backupExport.disabled = el.exportBtn.disabled || detailsOpen() || session.editingGroup !== null;
      el.backupLater.disabled = !canChangeGroup() || session.editingGroup !== null;
      el.backupMessage.textContent = '自上次导出净新增 ' + status.pendingCount + ' 条成绩，建议备份一份。';
      el.backupStatus.textContent = status.lastExportRequestedAt ?
        '上次发起导出：' + new Date(status.lastExportRequestedAt).toLocaleString('zh-CN', { hour12: false }) +
        (status.changed ? ' · 此后数据有更改' : ' · 请确认文件已保存') : '尚未发起过备份导出';
      if (!status.metadataWritable) el.backupStatus.textContent += ' · 提醒状态仅保留在本页';
    }

    function csvFilenamePart(text, fallback) {
      var cleaned = String(text || '').trim().replace(/[\\/:*?"<>|\x00-\x1f]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
      return cleaned || fallback;
    }

    function exportHistoryCsv(event) {
      const fromRecords = (event?.currentTarget || event?.target) === el.recordsCsvBtn;
      const trigger = fromRecords ? el.recordsCsvBtn : el.exportHistoryCsv;
      if (trigger.disabled || !canChangeGroup() || session.editingGroup !== null) return;
      if (!session.memoryMode) readStore();
      var now = Date.now();
      // 记录页“导出本组”始终是整组。复盘页同时应用练习类型和日期范围。
      const scope = scopes.browse;
      var filtered = Review.filterHistory(fromRecords ? session.records : scope.records, fromRecords ? 'all' : reviewView.range, now);
      if (!filtered.entries.length) {
        el.feedback.textContent = '当前筛选范围内没有可导出的成绩。';
        render();
        return;
      }
      var group = session.groups.find(function (item) { return item.id === session.currentGroupId; });
      var groupName = group ? group.name : '默认训练';
      var scopeLabel = filtered.range ? filtered.range.currentLabel : '全部历史';
      var scopeFile = filtered.range ? (filtered.range.mode === 'today' ? '今天' : filtered.range.mode === '30days' ? '最近30天' : '最近7天') : '全部';
      if (!fromRecords && (scope.type !== 'full' || scope.total !== scope.records.length)) {
        scopeLabel = scope.label + ' · ' + scopeLabel;
        scopeFile = scope.label + '-' + scopeFile;
      }
      var csv = Review.historyCsv(filtered.entries);
      var filename = 'starcube-' + csvFilenamePart(groupName, '训练') + '-' + scopeFile + '-' + localDayKey(now) + '.csv';
      var count = filtered.entries.length;
      var nativeBridge = getNativeBridge();
      if (nativeBridge && typeof nativeBridge.exportFile === 'function') {
        el.feedback.textContent = '请选择 CSV 保存位置…';
        render();
        Promise.resolve().then(function () {
          return nativeBridge.exportFile({ filename: filename, mimeType: 'text/csv', content: csv });
        }).then(function (result) {
          if (result && result.status === 'saved') {
            el.feedback.textContent = '已保存 CSV：「' + groupName + '」' + scopeLabel + '，共 ' + count + ' 条成绩。';
            showToast('已保存 CSV（' + count + ' 条成绩）');
          } else if (result && result.status === 'cancelled') {
            el.feedback.textContent = '已取消 CSV 导出。';
            showToast('已取消 CSV 导出');
          } else {
            var message = (result && result.message) || '未能保存文件';
            el.feedback.textContent = 'CSV 导出失败：' + message;
            showToast('CSV 导出失败');
          }
          render();
        }, function (err) {
          el.feedback.textContent = 'CSV 导出失败：' + ((err && err.message) || '未知错误');
          showToast('CSV 导出失败');
          render();
        });
        return;
      }
      try {
        var url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        var link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        el.feedback.textContent = '已发起 CSV 导出：「' + groupName + '」' + scopeLabel + '，共 ' + count + ' 条成绩。请确认文件已保存。';
        showToast('已导出 CSV（' + count + ' 条成绩）');
      } catch (err) {
        el.feedback.textContent = 'CSV 导出失败：' + err.message;
        showToast('CSV 导出失败');
      }
      render();
    }

    function exportData() {
      if (el.exportBtn.disabled) return;
      if (!session.memoryMode) readStore();
      var payload = store.exportData({ groups: session.groups, records: session.allRecords });
      payload.exportedAt = new Date().toISOString();
      var jsonText = JSON.stringify(payload, null, 2);
      var filename = 'starcube-backup-' + new Date().toISOString().slice(0, 10) + '.json';
      var groupCount = session.groups.length;
      var recordCount = session.allRecords.length;
      backup.observe(payload.records, payload.groups, payload.formulaStudy, payload.formulaTrainer);
      var markExported = backup.captureExport();
      var nativeBridge = getNativeBridge();
      if (nativeBridge && typeof nativeBridge.exportFile === 'function') {
        el.feedback.textContent = '请选择备份文件保存位置…';
        if (session.deletingGroupId && el.groupDeleteFeedback) {
          el.groupDeleteFeedback.textContent = '请选择全量 JSON 备份保存位置…';
        }
        render();
        Promise.resolve().then(function () {
          return nativeBridge.exportFile({ filename: filename, mimeType: 'application/json', content: jsonText });
        }).then(function (result) {
          if (result && result.status === 'saved') {
            markExported();
            el.feedback.textContent = '已保存备份：全部 ' + groupCount + ' 个训练、' + recordCount + ' 条成绩及可恢复的原始备份。';
            if (session.deletingGroupId && el.groupDeleteFeedback) {
              el.groupDeleteFeedback.textContent = '已保存全量 JSON 备份，现在可以放心确认删除。';
            }
            showToast('已保存备份（' + recordCount + ' 条成绩）');
          } else if (result && result.status === 'cancelled') {
            el.feedback.textContent = '已取消备份导出。';
            if (session.deletingGroupId && el.groupDeleteFeedback) {
              el.groupDeleteFeedback.textContent = '已取消备份保存。';
            }
            showToast('已取消备份导出');
          } else {
            var message = (result && result.message) || '未能保存文件';
            el.feedback.textContent = '导出失败：' + message;
            if (session.deletingGroupId && el.groupDeleteFeedback) {
              el.groupDeleteFeedback.textContent = '导出失败：' + message;
            }
            showToast('备份导出失败');
          }
          render();
        }, function (err) {
          var message = (err && err.message) || '未知错误';
          el.feedback.textContent = '导出失败：' + message;
          if (session.deletingGroupId && el.groupDeleteFeedback) {
            el.groupDeleteFeedback.textContent = '导出失败：' + message;
          }
          showToast('备份导出失败');
          render();
        });
        return;
      }
      try {
        var url = URL.createObjectURL(new Blob([jsonText], { type: 'application/json' }));
        var link = document.createElement('a');
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        markExported();
        setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
        el.feedback.textContent = '已发起下载：全部 ' + groupCount + ' 个训练、' + recordCount + ' 条成绩及可恢复的原始备份。请确认文件已保存。';
        if (session.deletingGroupId && el.groupDeleteFeedback) {
          el.groupDeleteFeedback.textContent = '已发起全量 JSON 备份下载，请确认文件保存后再确认删除。';
        }
        showToast('已导出备份（' + recordCount + ' 条成绩）');
      } catch (err) {
        el.feedback.textContent = '导出失败：' + err.message;
        if (session.deletingGroupId && el.groupDeleteFeedback) {
          el.groupDeleteFeedback.textContent = '导出失败：' + err.message;
        }
        showToast('备份导出失败');
      }
      render();
    }

    function importData() {
      var file = el.importFile.files && el.importFile.files[0];
      if (!file) return;
      if (el.importBtn.disabled || session.importing) { el.importFile.value = ''; return; }
      if (file.size > 10 * 1024 * 1024) {
        el.feedback.textContent = '文件超过 10 MB，请拆分后导入。';
        showToast('文件超过 10 MB');
        el.importFile.value = '';
        return;
      }
      session.importing = true;
      el.feedback.textContent = '正在校验备份…';
      render();
      file.text().then(function (raw) {
        var parsed = window.StarCubeImporters.parse(raw, file.name);
        var result = store.importRecords(parsed.backup);
        var skipped = result.skipped + (parsed.stats.skipped || 0);
        var importedGroups = parsed.stats.source === 'starcube' ? 0 : parsed.backup.groups.length;
        readStore();
        if (result.formulaStudyAdded) refreshStudy();
        el.feedback.textContent = '已导入 ' + result.added + ' 条，跳过 ' + skipped + ' 条重复、已删除或损坏成绩' +
          (result.conflicts ? '，保留 ' + result.conflicts + ' 条编号冲突成绩' : '') +
          '；新增 ' + result.groupsAdded + ' 个训练' +
          (importedGroups ? '，合并 ' + Math.max(0, importedGroups - result.groupsAdded) + ' 个外部训练' : '') +
          (result.groupConflicts ? '，另存 ' + result.groupConflicts + ' 个 ID 冲突训练' : '') +
          (result.recoveredGroups ? '，恢复 ' + result.recoveredGroups + ' 个缺失分组' : '') + '（同名训练保留独立身份）。' +
          (result.formulaStudyAdded ? '已补充 ' + result.formulaStudyAdded + ' 条公式的学习数据。' : '');
        showToast('已导入 ' + result.added + ' 条成绩');
      }).catch(function (err) {
        if (err.partial) readStore();
        el.feedback.textContent = '导入失败：' + err.message;
        showToast('导入失败');
      }).finally(function () {
        session.importing = false;
        el.importFile.value = '';
        render();
      });
    }

    function bind() {
      el.backupExport.addEventListener('click', function () { if (!el.backupExport.disabled) exportData(); });
      el.backupLater.addEventListener('click', function () {
        if (el.backupLater.disabled) return;
        backup.snooze();
        renderBackup();
        showToast('已暂缓备份提醒');
        el.exportBtn.focus({ preventScroll: true });
      });
      el.exportBtn.addEventListener('click', exportData);
      el.exportHistoryCsv.addEventListener('click', exportHistoryCsv);
      el.importBtn.addEventListener('click', function () { if (!el.importBtn.disabled) el.importFile.click(); });
      el.importFile.addEventListener('change', importData);
    }

    return { bind, renderBackup, exportData, exportHistoryCsv };
  }

  root.StarCubeDataTransfer = { create };
})(window);
