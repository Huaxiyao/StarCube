// 沿用现有设置键和默认值，集中管理主题、皮肤、计时与声音控件。
(function (root) {
  'use strict';

  var THEMES = ['light', 'warm', 'dark'];
  var THEME_META = {
    light: { label: '纯净纸白', shortLabel: '纸白', colorScheme: 'light', themeColor: '#f3f4f6' },
    warm: { label: '复古暖纸', shortLabel: '暖纸', colorScheme: 'light', themeColor: '#efe6d5' },
    dark: { label: '极简曜黑', shortLabel: '曜黑', colorScheme: 'dark', themeColor: '#0c0f14' }
  };
  var CUBE_SKINS = ['classic', 'stickerless', 'white', 'carbon', 'pastel', 'contrast'];
  var CUBE_SKIN_LABELS = {
    classic: '经典黑底',
    stickerless: '炫彩无贴纸',
    white: '纯净白底',
    carbon: '极客碳纤',
    pastel: '马卡龙粉彩',
    contrast: '高对比色觉'
  };
  var VALID_REVIEW_RANGES = ['50', '100', 'today', '7days', '30days', 'all'];

  var VALID_HOLD_MS = [0, 200, 300, 500];

  function normalizeCubeSkin(value) {
    return typeof value === 'string' && CUBE_SKINS.includes(value) ? value : 'classic';
  }

  function normalizeTheme(value) {
    return typeof value === 'string' && THEMES.includes(value) ? value : 'light';
  }

  function defaults() {
    return {
      scrambleSubset: 'full',
      inspection: true,
      inspectionSound: false,
      soundStyle: 'competition',
      pbSound: false,
      paceCue: false,
      dailyGoal: 20,
      reviewRange: '50',
      theme: 'light',
      cubeSkin: 'classic',
      holdMs: 300,
      precision: 3,
      hideTimer: false,
      haptics: true,
      keepScreenOn: true,
      showNet: true,
      padGestures: true,
      twoHandStart: false,
      cfopSplits: false,
      reviewTargetSec: null,
      reviewShowAo12: false,
      reviewShowTarget: false
    };
  }

  function create(el, options) {
    const { settings, session, audio, showAudioStatus, SCRAMBLE_SUBSETS, SETTINGS_KEY, localDayKey, getNativeBridge,
      canChangeGroup, controlsLocked, persistSettings, render, returnTimerFocus, saveTarget,
      showToast, syncSkin, triggerNativeHaptic, resetGestures } = options;

    function applyCubeSkin(skin) {
      var normalized = normalizeCubeSkin(skin);
      settings.cubeSkin = normalized;
      if (document.documentElement && document.documentElement.dataset) {
        document.documentElement.dataset.cubeSkin = normalized;
      }
      if (el.netPreviewSkinSelect) el.netPreviewSkinSelect.value = normalized;
      syncSkin(normalized);
    }

    function applyTheme(theme) {
      var normalized = normalizeTheme(theme);
      settings.theme = normalized;
      var meta = THEME_META[normalized];
      var next = THEMES[(THEMES.indexOf(normalized) + 1) % THEMES.length];
      if (document.documentElement) {
        document.documentElement.dataset.theme = normalized;
        if (document.documentElement.style) document.documentElement.style.colorScheme = meta.colorScheme;
      }
      var colorSchemeMeta = el.metaColorScheme || (document.querySelector ? document.querySelector('meta[name="color-scheme"]') : null);
      if (colorSchemeMeta) colorSchemeMeta.setAttribute('content', meta.colorScheme);
      var themeColorMeta = el.metaThemeColor || (document.querySelector ? document.querySelector('meta[name="theme-color"]') : null);
      if (themeColorMeta) themeColorMeta.setAttribute('content', meta.themeColor);
      if (el.themeToggle) {
        el.themeToggle.dataset.theme = normalized;
        el.themeToggle.setAttribute('aria-label', '切换主题，当前：' + meta.label + '，点击切换为' + THEME_META[next].label);
        el.themeToggle.title = '当前主题：' + meta.label + '（点击切换为' + THEME_META[next].label + '）';
      }
      if (el.themeLabel) el.themeLabel.textContent = meta.shortLabel;
      var nativeBridge = typeof window !== 'undefined' && window.StarCubeNative;
      if (nativeBridge && typeof nativeBridge.setTheme === 'function') {
        try { nativeBridge.setTheme(meta.themeColor, meta.colorScheme === 'dark'); } catch (err) {}
      }
    }

    function load() {
      var storage = null;
      try {
        storage = window.localStorage;
        var settingsRaw = storage.getItem(SETTINGS_KEY);
        var parsedSettings = settingsRaw ? JSON.parse(settingsRaw) : null;
        if (parsedSettings && typeof parsedSettings.scrambleSubset === 'string' &&
            Object.prototype.hasOwnProperty.call(SCRAMBLE_SUBSETS, parsedSettings.scrambleSubset)) {
          settings.scrambleSubset = parsedSettings.scrambleSubset;
        }
        if (parsedSettings && typeof parsedSettings.inspection === 'boolean') settings.inspection = parsedSettings.inspection;
        if (parsedSettings && typeof parsedSettings.inspectionSound === 'boolean') settings.inspectionSound = parsedSettings.inspectionSound;
        if (parsedSettings && parsedSettings.soundStyle === 'wood') settings.soundStyle = 'wood';
        if (parsedSettings && typeof parsedSettings.pbSound === 'boolean') settings.pbSound = parsedSettings.pbSound;
        if (parsedSettings && typeof parsedSettings.paceCue === 'boolean') settings.paceCue = parsedSettings.paceCue;
        if (parsedSettings && Number.isInteger(parsedSettings.dailyGoal) && parsedSettings.dailyGoal >= 1 && parsedSettings.dailyGoal <= 999) {
          settings.dailyGoal = parsedSettings.dailyGoal;
        }
        var blind = parsedSettings && parsedSettings.coachCross;
        if (blind && blind.day === localDayKey(Date.now()) && blind.counts && typeof blind.counts === 'object') {
          settings.coachCross = { day: blind.day, counts: Object.create(null) };
          Object.keys(blind.counts).forEach(function (id) {
            var n = blind.counts[id];
            if (Number.isInteger(n) && n > 0 && n <= 5) settings.coachCross.counts[id] = n;
          });
        }
        if (parsedSettings && VALID_REVIEW_RANGES.includes(parsedSettings.reviewRange)) settings.reviewRange = parsedSettings.reviewRange;
        if (parsedSettings && VALID_HOLD_MS.includes(parsedSettings.holdMs)) settings.holdMs = parsedSettings.holdMs;
        if (parsedSettings && (parsedSettings.precision === 2 || parsedSettings.precision === 3)) settings.precision = parsedSettings.precision;
        if (parsedSettings && typeof parsedSettings.hideTimer === 'boolean') settings.hideTimer = parsedSettings.hideTimer;
        if (parsedSettings && typeof parsedSettings.haptics === 'boolean') settings.haptics = parsedSettings.haptics;
        if (parsedSettings && typeof parsedSettings.padGestures === 'boolean') settings.padGestures = parsedSettings.padGestures;
        if (parsedSettings && typeof parsedSettings.twoHandStart === 'boolean') settings.twoHandStart = parsedSettings.twoHandStart;
        if (parsedSettings && typeof parsedSettings.cfopSplits === 'boolean') settings.cfopSplits = parsedSettings.cfopSplits;
        if (parsedSettings && typeof parsedSettings.keepScreenOn === 'boolean') settings.keepScreenOn = parsedSettings.keepScreenOn;
        if (parsedSettings && typeof parsedSettings.showNet === 'boolean') settings.showNet = parsedSettings.showNet;
        if (parsedSettings && typeof parsedSettings.reviewTargetSec === 'number' && isFinite(parsedSettings.reviewTargetSec) && parsedSettings.reviewTargetSec > 0) {
          settings.reviewTargetSec = parsedSettings.reviewTargetSec;
        }
        if (parsedSettings && typeof parsedSettings.reviewShowAo12 === 'boolean') settings.reviewShowAo12 = parsedSettings.reviewShowAo12;
        if (parsedSettings && typeof parsedSettings.reviewShowTarget === 'boolean') settings.reviewShowTarget = parsedSettings.reviewShowTarget;
        settings.theme = normalizeTheme(parsedSettings && parsedSettings.theme);
        settings.cubeSkin = normalizeCubeSkin(parsedSettings && parsedSettings.cubeSkin);
      } catch (err) {
        settings.theme = 'light';
        settings.cubeSkin = 'classic';
        console.warn('设置读取失败，使用默认设置', err);
      }
      applyTheme(settings.theme);
      applyCubeSkin(settings.cubeSkin);
      var initBridge = getNativeBridge();
      if (initBridge && typeof initBridge.setKeepScreenOn === 'function') {
        try { initBridge.setKeepScreenOn(settings.keepScreenOn); } catch (err) {}
      }
      audio.setEnabled(settings.inspectionSound);
      if (settings.soundStyle !== 'competition') audio.setStyle(settings.soundStyle);
      showAudioStatus(audio.getStatus());
      return storage;
    }

    function renderSettingsPanel(canToggle) {
      el.soundToggle.setAttribute('aria-checked', String(settings.inspectionSound));
      el.soundPreview.disabled = !canToggle;
      [el.soundCompetition, el.soundWood, el.pbSoundToggle, el.pbPreview, el.pacePreview, el.paceTargetInput, el.paceToggle].forEach(function (control) {
        control.disabled = !canToggle;
      });
      el.soundCompetition.setAttribute('aria-pressed', String(settings.soundStyle === 'competition'));
      el.soundWood.setAttribute('aria-pressed', String(settings.soundStyle === 'wood'));
      el.pbSoundToggle.setAttribute('aria-checked', String(settings.pbSound));
      el.paceToggle.setAttribute('aria-checked', String(settings.paceCue));
      if (document.activeElement !== el.paceTargetInput) el.paceTargetInput.value = settings.reviewTargetSec === null ? '' : String(settings.reviewTargetSec);
      el.paceHint.textContent = settings.reviewTargetSec === null ? '先填目标秒数，计时到 50% 和 80% 时各响一声' :
        '计时到 ' + Number((settings.reviewTargetSec * 0.5).toFixed(2)) + ' 秒和 ' +
          Number((settings.reviewTargetSec * 0.8).toFixed(2)) + ' 秒时各响一声';
      var locked = !canToggle;
      if (el.hideTimerToggle) {
        el.hideTimerToggle.setAttribute('aria-checked', String(settings.hideTimer));
        el.hideTimerToggle.disabled = locked;
      }
      if (el.hapticsToggle) {
        el.hapticsToggle.setAttribute('aria-checked', String(settings.haptics));
        el.hapticsToggle.disabled = locked;
      }
      if (el.keepScreenToggle) {
        el.keepScreenToggle.setAttribute('aria-checked', String(settings.keepScreenOn));
        el.keepScreenToggle.disabled = locked;
      }
      if (el.padGesturesToggle) {
        el.padGesturesToggle.setAttribute('aria-checked', String(settings.padGestures));
        el.padGesturesToggle.disabled = locked;
      }
      if (el.twoHandToggle) {
        el.twoHandToggle.setAttribute('aria-checked', String(settings.twoHandStart));
        el.twoHandToggle.disabled = locked;
      }
      if (el.showNetToggle) {
        el.showNetToggle.setAttribute('aria-checked', String(settings.showNet));
        el.showNetToggle.disabled = locked;
      }
      if (el.cfopSplitsToggle) {
        el.cfopSplitsToggle.setAttribute('aria-checked', String(settings.cfopSplits));
        el.cfopSplitsToggle.disabled = locked;
      }
      if (el.holdDelayGroup && el.holdDelayGroup.querySelectorAll) {
        el.holdDelayGroup.querySelectorAll('button').forEach(function (btn) {
          var val = Number(btn.getAttribute('data-hold-ms'));
          btn.setAttribute('aria-pressed', String(val === settings.holdMs));
          btn.disabled = locked;
        });
      }
      if (el.precisionGroup && el.precisionGroup.querySelectorAll) {
        el.precisionGroup.querySelectorAll('button').forEach(function (btn) {
          var val = Number(btn.getAttribute('data-precision'));
          btn.setAttribute('aria-pressed', String(val === settings.precision));
          btn.disabled = locked;
        });
      }
      if (el.themePickerGroup && el.themePickerGroup.querySelectorAll) {
        var themeDisabled = controlsLocked();
        el.themePickerGroup.querySelectorAll('button').forEach(function (btn) {
          var t = btn.getAttribute('data-theme-pick');
          btn.setAttribute('aria-pressed', String(t === settings.theme));
          btn.disabled = themeDisabled;
        });
      }
      if (el.cubeSkinPickerGroup && el.cubeSkinPickerGroup.querySelectorAll) {
        var skinDisabled = controlsLocked();
        el.cubeSkinPickerGroup.querySelectorAll('button').forEach(function (btn) {
          var sk = btn.getAttribute('data-cube-skin-pick');
          btn.setAttribute('aria-pressed', String(sk === settings.cubeSkin));
          btn.disabled = skinDisabled;
        });
      }
    }

    function cycleTheme() {
      if (controlsLocked()) return;
      var next = THEMES[(THEMES.indexOf(normalizeTheme(settings.theme)) + 1) % THEMES.length];
      applyTheme(next);
      persistSettings();
      render();
      showToast('已切换主题：' + THEME_META[next].label);
    }

    function bind() {
      if (el.themeToggle) el.themeToggle.addEventListener('click', function (event) { cycleTheme(); returnTimerFocus(event); });
      el.soundToggle.addEventListener('click', function (event) {
        if (!canChangeGroup() || session.editingGroup !== null) return;
        settings.inspectionSound = !settings.inspectionSound;
        audio.setEnabled(settings.inspectionSound);
        if (settings.inspectionSound) audio.unlock();
        persistSettings();
        render();
        returnTimerFocus(event);
      });
      el.soundPreview.addEventListener('click', function (event) {
        if (canChangeGroup() && session.editingGroup === null) { audio.preview(); returnTimerFocus(event); }
      });
      [[el.soundCompetition, 'competition'], [el.soundWood, 'wood']].forEach(function (pair) {
        pair[0].addEventListener('click', function () {
          if (!canChangeGroup() || session.editingGroup !== null) return;
          settings.soundStyle = pair[1];
          audio.setStyle(pair[1]);
          persistSettings();
          render();
        });
      });
      [[el.pbSoundToggle, 'pbSound'], [el.paceToggle, 'paceCue']].forEach(function (pair) {
        pair[0].addEventListener('click', function () {
          if (!canChangeGroup() || session.editingGroup !== null) return;
          settings[pair[1]] = !settings[pair[1]];
          persistSettings();
          render();
          if (settings.paceCue && !settings.reviewTargetSec && pair[1] === 'paceCue') el.paceTargetInput.focus();
        });
      });
      [[el.pbPreview, 'pb'], [el.pacePreview, 'pace']].forEach(function (pair) {
        pair[0].addEventListener('click', function (event) {
          if (!canChangeGroup() || session.editingGroup !== null) return;
          audio.preview(pair[1]);
          returnTimerFocus(event);
        });
      });
      el.paceTargetInput.addEventListener('change', function () {
        if (!canChangeGroup() || session.editingGroup !== null) return;
        saveTarget(el.paceTargetInput.value);
        el.paceTargetInput.value = settings.reviewTargetSec === null ? '' : String(settings.reviewTargetSec);
      });
      if (el.holdDelayGroup && el.holdDelayGroup.querySelectorAll) {
        el.holdDelayGroup.querySelectorAll('button').forEach(function (btn) {
          btn.addEventListener('click', function () {
            if (!canChangeGroup() || session.editingGroup !== null) return;
            var val = Number(btn.getAttribute('data-hold-ms'));
            if (!VALID_HOLD_MS.includes(val)) return;
            settings.holdMs = val;
            persistSettings();
            render();
            showToast('起表延迟已设为 ' + (val / 1000) + ' 秒');
          });
        });
      }
      if (el.precisionGroup && el.precisionGroup.querySelectorAll) {
        el.precisionGroup.querySelectorAll('button').forEach(function (btn) {
          btn.addEventListener('click', function () {
            if (!canChangeGroup() || session.editingGroup !== null) return;
            var val = Number(btn.getAttribute('data-precision'));
            if (val !== 2 && val !== 3) return;
            settings.precision = val;
            persistSettings();
            render();
            showToast('已切换为 ' + (val === 2 ? '0.01s（两位小数）' : '0.001s（三位小数）'));
          });
        });
      }
      if (el.hideTimerToggle) el.hideTimerToggle.addEventListener('click', function () {
        if (!canChangeGroup() || session.editingGroup !== null) return;
        settings.hideTimer = !settings.hideTimer;
        persistSettings();
        render();
        showToast(settings.hideTimer ? '已开启计时隐藏数字' : '已关闭计时隐藏数字');
      });
      if (el.hapticsToggle) el.hapticsToggle.addEventListener('click', function () {
        if (!canChangeGroup() || session.editingGroup !== null) return;
        settings.haptics = !settings.haptics;
        persistSettings();
        render();
        if (settings.haptics) triggerNativeHaptic('ready');
        showToast(settings.haptics ? '已开启触觉轻震动' : '已关闭触觉轻震动');
      });
      if (el.padGesturesToggle) el.padGesturesToggle.addEventListener('click', function () {
        if (!canChangeGroup() || session.editingGroup !== null) return;
        settings.padGestures = !settings.padGestures;
        resetGestures(false);
        persistSettings();
        render();
        showToast(settings.padGestures ? '已开启计时区快捷手势' : '已关闭计时区快捷手势');
      });
      if (el.twoHandToggle) el.twoHandToggle.addEventListener('click', function () {
        if (!canChangeGroup() || session.editingGroup !== null) return;
        settings.twoHandStart = !settings.twoHandStart;
        resetGestures(true);
        persistSettings();
        render();
        showToast(settings.twoHandStart ? '已开启双手放屏起表' : '已关闭双手放屏起表');
      });
      if (el.keepScreenToggle) el.keepScreenToggle.addEventListener('click', function () {
        if (!canChangeGroup() || session.editingGroup !== null) return;
        settings.keepScreenOn = !settings.keepScreenOn;
        persistSettings();
        var bridge = getNativeBridge();
        if (bridge && typeof bridge.setKeepScreenOn === 'function') {
          try { bridge.setKeepScreenOn(settings.keepScreenOn); } catch (err) {}
        }
        render();
        showToast(settings.keepScreenOn ? '已开启练习时屏幕常亮' : '已关闭屏幕常亮');
      });
      if (el.showNetToggle) el.showNetToggle.addEventListener('click', function () {
        if (!canChangeGroup() || session.editingGroup !== null) return;
        settings.showNet = !settings.showNet;
        persistSettings();
        render();
        showToast(settings.showNet ? '已显示魔方展开图' : '已隐藏魔方展开图');
      });
      if (el.cfopSplitsToggle) el.cfopSplitsToggle.addEventListener('click', function () {
        if (!canChangeGroup() || session.editingGroup !== null) return;
        settings.cfopSplits = !settings.cfopSplits;
        persistSettings();
        render();
        showToast(settings.cfopSplits ? '已开启 CFOP 四段分段计时' : '已关闭 CFOP 四段分段计时');
      });
      if (el.themePickerGroup && el.themePickerGroup.querySelectorAll) {
        el.themePickerGroup.querySelectorAll('button').forEach(function (btn) {
          btn.addEventListener('click', function () {
            if (controlsLocked()) return;
            var chosen = normalizeTheme(btn.getAttribute('data-theme-pick'));
            applyTheme(chosen);
            persistSettings();
            render();
            showToast('已切换主题：' + THEME_META[chosen].label);
          });
        });
      }
      if (el.cubeSkinPickerGroup && el.cubeSkinPickerGroup.querySelectorAll) {
        el.cubeSkinPickerGroup.querySelectorAll('button').forEach(function (btn) {
          btn.addEventListener('click', function () {
            if (controlsLocked()) return;
            var chosen = normalizeCubeSkin(btn.getAttribute('data-cube-skin-pick'));
            applyCubeSkin(chosen);
            persistSettings();
            render();
            showToast('已切换 3D 魔方皮肤：' + CUBE_SKIN_LABELS[chosen]);
          });
        });
      }
    }

    return { load, bind, applyCubeSkin, applyTheme, render: renderSettingsPanel };
  }

  root.StarCubePreferences = { create, defaults, THEMES, CUBE_SKIN_LABELS };
})(window);
