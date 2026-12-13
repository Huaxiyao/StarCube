// 关于与更新。仅在用户点击时使用已有 Android 桥接。
(function (root) {
  'use strict';

  function normalizeVersionLabel(version) {
    var text = String(version || '').trim();
    if (!text) return '';
    return /^[vV]/.test(text) ? 'v' + text.slice(1) : 'v' + text;
  }

  function parseVersionParts(version) {
    var cleaned = String(version || '').trim().replace(/^[vV]/, '').split(/[-+]/)[0];
    if (!cleaned) return [];
    return cleaned.split('.').map(function (part) {
      var n = parseInt(part, 10);
      return Number.isFinite(n) ? n : 0;
    });
  }

  function compareVersionTags(current, latest) {
    var a = parseVersionParts(current);
    var b = parseVersionParts(latest);
    var len = Math.max(a.length, b.length);
    for (var i = 0; i < len; i++) {
      var av = i < a.length ? a[i] : 0;
      var bv = i < b.length ? b[i] : 0;
      if (bv !== av) return bv > av ? 1 : -1;
    }
    // 核心版本相同时，正式版本优先于候选版本，否则装过 RC 的手机会错过正式更新。
    const prerelease = tag => String(tag || '').trim().split('+')[0].match(/-(.+)$/)?.[1].split('.') || [];
    const from = prerelease(current), to = prerelease(latest);
    if (!from.length || !to.length) return from.length ? 1 : to.length ? -1 : 0;
    for (let i = 0; i < Math.min(from.length, to.length); i++) {
      if (from[i] === to[i]) continue;
      const numeric = /^\d+$/;
      const an = numeric.test(from[i]), bn = numeric.test(to[i]);
      if (an !== bn) return an ? 1 : -1;
      if (an) return Math.sign(Number(to[i]) - Number(from[i]));
      return to[i] > from[i] ? 1 : -1;
    }
    return Math.sign(to.length - from.length);
  }

  function create(el, options) {
    const { getNativeBridge, showToast } = options;

    var checkingUpdate = false;
    var downloadingUpdate = false;
    var pendingUpdateUrl = '';
    var pendingReleaseHtmlUrl = '';
    var pendingUpdateAssetName = '';
    var pendingUpdateIsApk = false;
    var pendingUpdateLabel = '';
    var currentAppVersion = '';

    function initAboutSection() {
      var nativeBridge = getNativeBridge();
      if (!nativeBridge) return;
      if (typeof nativeBridge.getVersion === 'function') {
        try { currentAppVersion = String(nativeBridge.getVersion() || '').trim(); } catch (err) {}
      }
      if (el.aboutVersion && currentAppVersion) {
        el.aboutVersion.textContent = normalizeVersionLabel(currentAppVersion);
      }
      if (el.aboutActions && typeof nativeBridge.checkUpdate === 'function') {
        el.aboutActions.hidden = false;
      }
    }

    function formatMegabytes(bytes) {
      return (Math.max(0, Number(bytes) || 0) / (1024 * 1024)).toFixed(1) + ' MB';
    }

    function resetUpdateProgress() {
      if (el.updateProgressWrap) el.updateProgressWrap.hidden = true;
      if (el.updateProgressFill && el.updateProgressFill.style) el.updateProgressFill.style.width = '0%';
    }

    function checkForAppUpdate() {
      var nativeBridge = getNativeBridge();
      if (!nativeBridge || typeof nativeBridge.checkUpdate !== 'function' || checkingUpdate || downloadingUpdate) return;
      checkingUpdate = true;
      pendingUpdateUrl = '';
      pendingReleaseHtmlUrl = '';
      pendingUpdateAssetName = '';
      pendingUpdateIsApk = false;
      pendingUpdateLabel = '';
      resetUpdateProgress();
      if (el.checkUpdateBtn) {
        el.checkUpdateBtn.disabled = true;
        el.checkUpdateBtn.textContent = '检查中…';
      }
      if (el.downloadUpdateBtn) { el.downloadUpdateBtn.hidden = true; el.downloadUpdateBtn.disabled = false; }
      if (el.openReleaseBtn) el.openReleaseBtn.hidden = true;
      if (el.updateNotes) { el.updateNotes.hidden = true; el.updateNotes.textContent = ''; }
      if (el.updateStatus) el.updateStatus.textContent = '正在连接 GitHub 检查最新版本…';

      Promise.resolve().then(function () {
        return nativeBridge.checkUpdate();
      }).then(function (result) {
        checkingUpdate = false;
        if (el.checkUpdateBtn) {
          el.checkUpdateBtn.disabled = false;
          el.checkUpdateBtn.textContent = '检查更新';
        }
        if (!result || result.status === 'offline') {
          var offlineMsg = (result && result.message) || '当前未联网，离线模式不影响练习；联网后可再次检查更新';
          if (el.updateStatus) el.updateStatus.textContent = offlineMsg;
          showToast('当前处于离线状态');
          return;
        }
        if (result.status !== 'ok') {
          var errMsg = result.message || '检查更新失败，请稍后再试';
          if (el.updateStatus) el.updateStatus.textContent = errMsg;
          if (result.htmlUrl && el.downloadUpdateBtn) {
            pendingUpdateUrl = result.htmlUrl;
            pendingReleaseHtmlUrl = result.htmlUrl;
            pendingUpdateIsApk = false;
            el.downloadUpdateBtn.textContent = '查看 Releases';
            el.downloadUpdateBtn.hidden = false;
          }
          showToast('检查更新失败');
          return;
        }

        var latestTag = String(result.tag || '').trim();
        var latestLabel = normalizeVersionLabel(latestTag);
        var currentLabel = normalizeVersionLabel(currentAppVersion || '1.0.0');
        if (latestTag && compareVersionTags(currentAppVersion || '0.0.0', latestTag) > 0) {
          pendingUpdateUrl = result.downloadUrl || result.htmlUrl || '';
          pendingReleaseHtmlUrl = result.htmlUrl || pendingUpdateUrl;
          pendingUpdateAssetName = String(result.assetName || ('StarCube-' + latestLabel + '.apk'));
          pendingUpdateIsApk = !!(result.isApk || /\.apk(?:$|\?)/i.test(pendingUpdateUrl));
          pendingUpdateLabel = latestLabel;
          var canInAppDownload = pendingUpdateIsApk && typeof nativeBridge.downloadUpdate === 'function';
          if (el.updateStatus) {
            el.updateStatus.textContent = '发现新版本 ' + latestLabel + '（当前 ' + currentLabel + '）。更新前建议先导出备份。';
          }
          if (el.downloadUpdateBtn && pendingUpdateUrl) {
            el.downloadUpdateBtn.textContent = canInAppDownload ? ('下载并安装 ' + latestLabel) : ('下载 ' + latestLabel);
            el.downloadUpdateBtn.hidden = false;
          }
          var notes = String(result.notes || '').trim();
          if (el.updateNotes && notes) {
            el.updateNotes.textContent = notes.length > 360 ? notes.slice(0, 360) + '…' : notes;
            el.updateNotes.hidden = false;
          }
          showToast('发现新版本 ' + latestLabel);
        } else {
          if (el.updateStatus) {
            el.updateStatus.textContent = '当前已是最新版本（' + (currentLabel || latestLabel) + '）。';
          }
          showToast('当前已是最新版本');
        }
      }, function () {
        checkingUpdate = false;
        if (el.checkUpdateBtn) {
          el.checkUpdateBtn.disabled = false;
          el.checkUpdateBtn.textContent = '检查更新';
        }
        if (el.updateStatus) el.updateStatus.textContent = '检查更新失败，请稍后再试';
        showToast('检查更新失败');
      });
    }

    function startAppUpdateDownload() {
      var nativeBridge = getNativeBridge();
      if (!pendingUpdateUrl || !nativeBridge || downloadingUpdate) return;
      if (pendingUpdateIsApk && typeof nativeBridge.downloadUpdate === 'function') {
        downloadingUpdate = true;
        if (el.checkUpdateBtn) el.checkUpdateBtn.disabled = true;
        if (el.downloadUpdateBtn) {
          el.downloadUpdateBtn.disabled = true;
          el.downloadUpdateBtn.textContent = '下载中…';
        }
        if (el.openReleaseBtn) el.openReleaseBtn.hidden = true;
        if (el.updateProgressWrap) el.updateProgressWrap.hidden = false;
        if (el.updateProgressFill && el.updateProgressFill.style) el.updateProgressFill.style.width = '4%';
        if (el.updateStatus) el.updateStatus.textContent = '正在下载 ' + (pendingUpdateLabel || '新版') + ' 安装包…';

        Promise.resolve().then(function () {
          return nativeBridge.downloadUpdate({
            url: pendingUpdateUrl,
            filename: pendingUpdateAssetName || 'StarCube-update.apk',
            onProgress: function (info) {
              if (!info) return;
              var pct = info.percent;
              if (pct >= 0 && el.updateProgressFill && el.updateProgressFill.style) {
                el.updateProgressFill.style.width = Math.max(4, Math.min(100, pct)) + '%';
              }
              if (el.updateStatus) {
                if (info.total > 0 && pct >= 0) {
                  el.updateStatus.textContent = '正在下载：' + formatMegabytes(info.loaded) + ' / ' + formatMegabytes(info.total) + '（' + pct + '%）';
                } else {
                  el.updateStatus.textContent = '正在下载：已下载 ' + formatMegabytes(info.loaded) + '…';
                }
              }
            }
          });
        }).then(function (result) {
          downloadingUpdate = false;
          if (el.checkUpdateBtn) el.checkUpdateBtn.disabled = false;
          if (el.downloadUpdateBtn) {
            el.downloadUpdateBtn.disabled = false;
            el.downloadUpdateBtn.textContent = '重新下载 ' + (pendingUpdateLabel || '更新');
          }
          if (result && result.status === 'installing') {
            if (el.updateProgressFill && el.updateProgressFill.style) el.updateProgressFill.style.width = '100%';
            if (el.updateStatus) el.updateStatus.textContent = '下载完成，正在拉起系统安装界面…';
            showToast('已下载，正在打开安装器');
          } else if (result && result.status === 'need_permission') {
            if (el.updateProgressFill && el.updateProgressFill.style) el.updateProgressFill.style.width = '100%';
            if (el.updateStatus) el.updateStatus.textContent = result.message || '请先在系统设置中允许 StarCube 安装应用，返回后将自动继续';
            showToast('请允许安装未知应用');
          } else {
            resetUpdateProgress();
            if (el.updateStatus) el.updateStatus.textContent = (result && result.message) || '应用内下载失败，可重试或改用浏览器打开下载。';
            if (el.openReleaseBtn && pendingReleaseHtmlUrl) el.openReleaseBtn.hidden = false;
            showToast('下载失败');
          }
        }, function () {
          downloadingUpdate = false;
          resetUpdateProgress();
          if (el.checkUpdateBtn) el.checkUpdateBtn.disabled = false;
          if (el.downloadUpdateBtn) {
            el.downloadUpdateBtn.disabled = false;
            el.downloadUpdateBtn.textContent = '重新下载 ' + (pendingUpdateLabel || '更新');
          }
          if (el.updateStatus) el.updateStatus.textContent = '应用内下载失败，可重试或改用浏览器打开下载。';
          if (el.openReleaseBtn && pendingReleaseHtmlUrl) el.openReleaseBtn.hidden = false;
          showToast('下载失败');
        });
        return;
      }

      if (typeof nativeBridge.openUrl === 'function') {
        if (nativeBridge.openUrl(pendingUpdateUrl)) {
          showToast('正在打开下载页面…');
        } else {
          showToast('无法打开下载链接');
        }
      }
    }

    initAboutSection();
    if (el.checkUpdateBtn) el.checkUpdateBtn.addEventListener('click', checkForAppUpdate);
    if (el.downloadUpdateBtn) el.downloadUpdateBtn.addEventListener('click', startAppUpdateDownload);
    if (el.openReleaseBtn) el.openReleaseBtn.addEventListener('click', function () {
      var nativeBridge = getNativeBridge();
      if (!pendingReleaseHtmlUrl || !nativeBridge || typeof nativeBridge.openUrl !== 'function') return;
      if (nativeBridge.openUrl(pendingReleaseHtmlUrl)) showToast('正在打开 Releases 页面…');
    });
  }

  root.StarCubeAppUpdate = { create, compareVersionTags };
})(window);
