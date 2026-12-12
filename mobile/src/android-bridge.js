(function () {
  'use strict';

  var pendingExports = Object.create(null);
  var pendingUpdates = Object.create(null);
  var pendingDownloads = Object.create(null);
  var exportSeq = 0;
  var updateSeq = 0;
  var downloadSeq = 0;
  var lastBackPressAt = 0;
  var readyNotified = false;

  function getAndroid() {
    return typeof window !== 'undefined' && window.StarCubeAndroid ? window.StarCubeAndroid : null;
  }

  function notifyReadyOnce() {
    if (readyNotified) return;
    readyNotified = true;
    var android = getAndroid();
    if (!android || typeof android.onAppReady !== 'function') return;
    var notify = function () {
      try { android.onAppReady(); } catch (err) {}
    };
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(function () {
        requestAnimationFrame(notify);
      });
    } else {
      notify();
    }
  }

  window.__starCubeOnExportResult = function (requestId, status, message) {
    var resolver = pendingExports[requestId];
    if (!resolver) return;
    delete pendingExports[requestId];
    resolver({
      status: status || 'error',
      message: message || ''
    });
  };

  window.__starCubeOnUpdateResult = function (requestId, payloadJson) {
    var resolver = pendingUpdates[requestId];
    if (!resolver) return;
    delete pendingUpdates[requestId];
    try {
      resolver(JSON.parse(payloadJson || '{}'));
    } catch (err) {
      resolver({ status: 'error', message: '解析更新信息失败' });
    }
  };

  window.__starCubeOnUpdateProgress = function (requestId, loaded, total, percent) {
    var entry = pendingDownloads[requestId];
    if (!entry || typeof entry.onProgress !== 'function') return;
    try {
      entry.onProgress({
        loaded: Number(loaded) || 0,
        total: Number(total) || 0,
        percent: typeof percent === 'number' ? percent : -1
      });
    } catch (err) {}
  };

  window.__starCubeOnDownloadResult = function (requestId, status, message) {
    var entry = pendingDownloads[requestId];
    if (!entry) return;
    delete pendingDownloads[requestId];
    entry.resolve({
      status: status || 'error',
      message: message || ''
    });
  };

  window.__starCubeOnBackPressed = function () {
    var app = window.StarCubeApp;
    if (app && typeof app.handleBack === 'function') {
      try {
        if (app.handleBack()) {
          lastBackPressAt = 0;
          return;
        }
      } catch (err) {}
    }

    var now = Date.now();
    if (now - lastBackPressAt < 2000) {
      lastBackPressAt = 0;
      var android = getAndroid();
      if (android && typeof android.exitApp === 'function') {
        android.exitApp();
      }
      return;
    }

    lastBackPressAt = now;
    if (app && typeof app.showToast === 'function') {
      try {
        app.showToast('再按一次退出 StarCube');
        return;
      } catch (err) {}
    }
    var android = getAndroid();
    if (android && typeof android.showToast === 'function') {
      android.showToast('再按一次退出 StarCube');
    }
  };

  function syncCurrentTheme() {
    var android = getAndroid();
    if (!android || typeof android.setSystemTheme !== 'function') return;
    var meta = document.querySelector('meta[name="theme-color"]');
    var scheme = document.querySelector('meta[name="color-scheme"]');
    var bg = (meta && meta.getAttribute('content')) || '#f3f4f6';
    var isDark = !!(scheme && scheme.getAttribute('content') === 'dark');
    try {
      android.setSystemTheme(bg, isDark);
    } catch (err) {}
  }

  window.__starCubeSyncTheme = syncCurrentTheme;

  window.StarCubeNative = {
    platform: 'android',
    onReady: notifyReadyOnce,
    getVersion: function () {
      var android = getAndroid();
      if (android && typeof android.getAppVersion === 'function') {
        try {
          return String(android.getAppVersion() || '');
        } catch (err) {}
      }
      return '';
    },
    checkUpdate: function () {
      return new Promise(function (resolve) {
        var android = getAndroid();
        if (!android || typeof android.checkUpdate !== 'function') {
          resolve({ status: 'error', message: '当前环境不支持应用内检查更新' });
          return;
        }
        var requestId = 'upd-' + (++updateSeq);
        pendingUpdates[requestId] = resolve;
        try {
          android.checkUpdate(requestId);
        } catch (err) {
          delete pendingUpdates[requestId];
          resolve({ status: 'error', message: (err && err.message) || '发起更新检查失败' });
        }
      });
    },
    openUrl: function (url) {
      var android = getAndroid();
      if (android && typeof android.openExternalUrl === 'function') {
        try {
          return !!android.openExternalUrl(String(url || ''));
        } catch (err) {}
      }
      return false;
    },
    downloadUpdate: function (options) {
      return new Promise(function (resolve) {
        var android = getAndroid();
        if (!options || !options.url || !android || typeof android.downloadAndInstallUpdate !== 'function') {
          resolve({ status: 'error', message: '当前环境不支持应用内直接下载' });
          return;
        }
        var requestId = 'dl-' + (++downloadSeq);
        pendingDownloads[requestId] = {
          resolve: resolve,
          onProgress: typeof options.onProgress === 'function' ? options.onProgress : null
        };
        try {
          android.downloadAndInstallUpdate(
            requestId,
            String(options.url),
            String(options.filename || 'StarCube-update.apk')
          );
        } catch (err) {
          delete pendingDownloads[requestId];
          resolve({ status: 'error', message: (err && err.message) || '启动应用内下载失败' });
        }
      });
    },
    haptic: function (kind) {
      var android = getAndroid();
      if (android && typeof android.haptic === 'function') {
        try {
          android.haptic(String(kind || 'tap'));
        } catch (err) {}
      }
    },
    setKeepScreenOn: function (enabled) {
      var android = getAndroid();
      if (android && typeof android.setKeepScreenOn === 'function') {
        try {
          android.setKeepScreenOn(!!enabled);
        } catch (err) {}
      }
    },
    setTheme: function (themeColor, isDark) {
      var android = getAndroid();
      if (android && typeof android.setSystemTheme === 'function') {
        try {
          android.setSystemTheme(String(themeColor || '#f3f4f6'), !!isDark);
        } catch (err) {}
      }
    },
    exportBinaryFile: function (options) {
      return new Promise(function (resolve) {
        var android = getAndroid();
        if (!android || typeof android.exportBinaryFile !== 'function') {
          resolve({ status: 'error', message: '当前版本不支持保存 PNG 海报' });
          return;
        }
        if (!options || options.mimeType !== 'image/png' || !options.base64) {
          resolve({ status: 'error', message: '缺少 PNG 图片数据' });
          return;
        }
        var requestId = 'exp-' + (++exportSeq);
        pendingExports[requestId] = resolve;
        try {
          android.exportBinaryFile(requestId, String(options.filename || 'starcube.png'), 'image/png', options.base64);
        } catch (err) {
          delete pendingExports[requestId];
          resolve({ status: 'error', message: (err && err.message) || '调用系统保存窗口失败' });
        }
      });
    },
    exportFile: function (options) {
      return new Promise(function (resolve) {
        var android = getAndroid();
        if (!options || !android || typeof android.exportFile !== 'function') {
          resolve({ status: 'error', message: '原生文件导出接口不可用' });
          return;
        }
        var requestId = 'exp-' + (++exportSeq);
        pendingExports[requestId] = resolve;
        try {
          android.exportFile(
            requestId,
            String(options.filename || 'starcube-export.txt'),
            String(options.mimeType || 'application/octet-stream'),
            String(options.content || '')
          );
        } catch (err) {
          delete pendingExports[requestId];
          resolve({ status: 'error', message: (err && err.message) || '调用系统保存窗口失败' });
        }
      });
    }
  };

  function relaxAndroidJsonPicker() {
    var input = document.getElementById('importFile');
    if (input) {
      input.setAttribute('accept', '.json,.txt,.csv,application/json,text/plain,text/csv,application/octet-stream');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () {
      syncCurrentTheme();
      relaxAndroidJsonPicker();
      notifyReadyOnce();
    });
  } else {
    syncCurrentTheme();
    relaxAndroidJsonPicker();
    notifyReadyOnce();
  }
})();
