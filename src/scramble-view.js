// 打乱文字、展开图和 2D / 3D 预览。
(function (root) {
  'use strict';

  const Puzzles = root.StarCubePuzzles || null;
  const { FACE_ORDER } = root.StarCubeScrambleEngine;
  const CrossSolver = root.StarCubeCrossSolver || null;

  var SOLVED_COLORS = { U: '#F2F2F2', R: '#C62828', F: '#2E7D32', D: '#F2C230', L: '#E06C00', B: '#1565C0' };

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var NET_FACE_POS = { U: [3, 0], L: [0, 3], F: [3, 3], R: [6, 3], B: [9, 3], D: [3, 6] };
  var CELL = 15;
  var GAP = 1;
  var NET_W = 12 * CELL + 11 * GAP;
  var NET_H = 9 * CELL + 8 * GAP;

  function create(el, options) {
    const { settings, SCRAMBLE_SUBSETS, engine, sheets, isTouchOnlyUi, currentPuzzle, currentPuzzleId,
      getScramble, supportsSubsets, canSelectSubset, closeSubsetDialog, currentCopyableScramble,
      controlsLocked, closeTimerMoreMenu, selectSkin } = options;

    var netPreviewOpen = false;
    var netPreviewMode = '2d';
    var netPreviewScene = null;

    var netKey = undefined;

    function renderScramblePanel({ state, currentScramble, activeScramble, press }) {
      var puzzle = currentPuzzle();
      var subsetBtn = el.scrambleSubsetBtn;
      subsetBtn.hidden = !supportsSubsets(puzzle.id);
      subsetBtn.disabled = !canSelectSubset();
      if (subsetBtn.disabled) closeSubsetDialog();
      var source = !engine.generating && !engine.failed && currentScramble && currentScramble.source;
      subsetBtn.textContent = source || SCRAMBLE_SUBSETS[settings.scrambleSubset].label;
      subsetBtn.classList.toggle('is-special', !source && settings.scrambleSubset !== 'full');
      var text = '—';
      var message = false;
      var hint = '';
      var showRetry = false;
      var facelets = null;
      var puzzleForNet = puzzle.id;

      if (activeScramble) {
        text = activeScramble.algorithm;
        facelets = activeScramble.facelets;
        puzzleForNet = activeScramble.puzzle || puzzle.id;
        hint = '本次打乱 · 已固定';
      } else if (engine.generating) {
        text = '生成中…';
        message = true;
        hint = '随机状态打乱生成中';
      } else if (engine.failed) {
        text = '生成失败';
        message = true;
        hint = isTouchOnlyUi() ? '打乱未就绪，点击重试' : '打乱未就绪，按 N 或点击重试';
        showRetry = true;
      } else if (currentScramble) {
        text = currentScramble.algorithm;
        facelets = currentScramble.facelets;
        puzzleForNet = currentScramble.puzzle || puzzle.id;
        var isRandomState = puzzle.scrambleMode === 'random-state' || puzzle.usesWorker;
        hint = (source || (isRandomState ? '随机状态' : puzzle.name)) + ' · ' + currentScramble.algorithm.split(' ').length + ' 步';
      } else if (engine.dead && puzzle.usesWorker) {
        text = '打乱不可用';
        message = true;
        hint = '仍可计时，记录中打乱显示 —';
      } else if ((!engine.ready || state === 'BOOT') && puzzle.usesWorker) {
        text = '打乱引擎初始化中…';
        message = true;
        hint = engine.fallback ? '主线程初始化，可能卡顿数秒' : '首次初始化约需数秒';
      }

      if (el.scramblePuzzleLabel) el.scramblePuzzleLabel.textContent = puzzle.name.replace('×', ' × ');
      if (el.scrambleText.textContent !== text) {
        el.scrambleText.textContent = text;
        el.scrambleText.scrollTop = 0;
      }
      el.scrambleText.classList.toggle('is-message', message);
      el.scrambleHint.textContent = hint;
      if (el.scrambleHintWrap) {
        el.scrambleHintWrap.dataset.important = String(showRetry || !!source || (engine.dead && puzzle.usesWorker));
      }
      el.retryBtn.hidden = !showRetry;
      el.copyScrambleBtn.disabled = !currentCopyableScramble() || !!press || state === 'RUNNING' || state === 'INSPECTING' || state === 'READY';
      var canNew = !press && !activeScramble && !engine.generating && (state === 'IDLE' || state === 'STOPPED') &&
        (!puzzle.usesWorker || (engine.ready && !engine.dead));
      el.newScrambleBtn.disabled = !canNew;
      if (el.netPreviewTrigger) {
        el.netPreviewTrigger.hidden = !settings.showNet;
        el.netPreviewTrigger.disabled = !facelets || !!press || state === 'RUNNING' || state === 'INSPECTING' || state === 'READY';
      }
      renderNet(facelets, puzzleForNet);
    }

    function buildNetSvg(facelets, puzzleId) {
      var pid = puzzleId || currentPuzzleId();
      if (Puzzles && pid !== '333' && pid !== '333oh') {
        return Puzzles.buildNetSvg(document, facelets, pid);
      }
      var svg = document.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('viewBox', '0 0 ' + NET_W + ' ' + NET_H);
      svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
      svg.setAttribute('focusable', 'false');

      var valid = typeof facelets === 'string' && /^[URFDLB]{54}$/.test(facelets);
      for (var f = 0; f < FACE_ORDER.length; f++) {
        var face = FACE_ORDER[f];
        var pos = NET_FACE_POS[face];
        var segment = valid ? facelets.slice(f * 9, f * 9 + 9) : null;
        for (var i = 0; i < 9; i++) {
          var col = i % 3;
          var row = Math.floor(i / 3);
          var rect = document.createElementNS(SVG_NS, 'rect');
          var x = (pos[0] + col) * (CELL + GAP);
          var y = (pos[1] + row) * (CELL + GAP);
          rect.setAttribute('x', String(x));
          rect.setAttribute('y', String(y));
          rect.setAttribute('width', String(CELL));
          rect.setAttribute('height', String(CELL));
          rect.setAttribute('rx', '1');
          rect.setAttribute('ry', '1');
          rect.setAttribute('fill', valid ? SOLVED_COLORS[segment.charAt(i)] : 'var(--line-soft)');
          svg.appendChild(rect);
        }
      }
      return svg;
    }

    function renderNet(facelets, puzzleId) {
      var pid = puzzleId || currentPuzzleId();
      var cacheKey = pid + ':' + String(facelets || '');
      if (cacheKey === netKey) return;
      netKey = cacheKey;
      el.net.replaceChildren(buildNetSvg(facelets, pid));
    }

    function canPreview3D(currentScramble) {
      if (!currentScramble || !currentScramble.algorithm) return false;
      var pid = currentScramble.puzzle || currentPuzzleId();
      return (pid === '333' || pid === '333oh') && !!window.StarCubeFormulas &&
        typeof window.StarCubeFormulas.createScene === 'function' && !!CrossSolver;
    }

    function renderNetPreviewStage() {
      const currentScramble = getScramble();
      if (!currentScramble) return;
      var pid = currentScramble.puzzle || currentPuzzleId();
      var allow3d = canPreview3D(currentScramble);
      if (!allow3d) netPreviewMode = '2d';
      if (el.netPreviewToolbar) el.netPreviewToolbar.hidden = !allow3d;
      if (el.netPreviewModeGroup && el.netPreviewModeGroup.querySelectorAll) {
        el.netPreviewModeGroup.querySelectorAll('button').forEach(function (btn) {
          btn.setAttribute('aria-pressed', String(btn.getAttribute('data-preview-mode') === netPreviewMode));
        });
      }
      var is3d = allow3d && netPreviewMode === '3d';
      if (el.netPreview3dControls) el.netPreview3dControls.hidden = !is3d;
      if (el.netPreviewCanvas) {
        el.netPreviewCanvas.hidden = is3d;
        if (!is3d) el.netPreviewCanvas.replaceChildren(buildNetSvg(currentScramble.facelets, pid));
      }
      if (el.netPreview3dHost) el.netPreview3dHost.hidden = !is3d;
      if (el.netPreviewSkinSelect) el.netPreviewSkinSelect.value = settings.cubeSkin;
      if (el.netPreviewOrient) {
        el.netPreviewOrient.textContent = is3d
          ? '标准朝向：白顶（U）· 绿前（F） · 拖动旋转查看 3D 状态'
          : '标准朝向：白顶（U）· 绿前（F）';
      }
      if (is3d && el.netPreview3dHost) {
        var parsed = CrossSolver.parseScramble(currentScramble.algorithm);
        if (parsed.ok) {
          if (!netPreviewScene) {
            netPreviewScene = window.StarCubeFormulas.createScene(el.netPreview3dHost);
          }
          var colors = CrossSolver.applyTokens(CrossSolver.WCA_SOLVED, parsed.moves);
          netPreviewScene.show(colors, 'cubeColor');
        } else {
          netPreviewMode = '2d';
          renderNetPreviewStage();
        }
      }
    }

    function openNetPreview() {
      const currentScramble = getScramble();
      if (!el.netPreviewDialog || !currentScramble || !currentScramble.facelets) return;
      if (controlsLocked()) return;
      closeTimerMoreMenu();
      sheets.close();
      netPreviewOpen = true;
      renderNetPreviewStage();
      if (el.netPreviewScramble) el.netPreviewScramble.textContent = currentScramble.algorithm || '';
      if (!el.netPreviewDialog.open && typeof el.netPreviewDialog.showModal === 'function') {
        el.netPreviewDialog.showModal();
      }
      if (el.netPreviewClose && typeof el.netPreviewClose.focus === 'function') {
        el.netPreviewClose.focus({ preventScroll: true });
      }
    }

    function closeNetPreview() {
      if (!netPreviewOpen && (!el.netPreviewDialog || !el.netPreviewDialog.open)) return;
      netPreviewOpen = false;
      netPreviewMode = '2d';
      if (el.netPreview3dHost) el.netPreview3dHost.hidden = true;
      if (el.netPreviewCanvas) el.netPreviewCanvas.hidden = false;
      if (el.netPreviewDialog && el.netPreviewDialog.open) el.netPreviewDialog.close();
      el.netPreviewTrigger.focus({ preventScroll: true });
    }

    function bind() {
      sheets.bindDialog(el.netPreviewDialog, closeNetPreview);
      if (el.netPreviewTrigger) el.netPreviewTrigger.addEventListener('click', openNetPreview);
      if (el.netPreviewClose) el.netPreviewClose.addEventListener('click', closeNetPreview);
      if (el.netPreviewModeGroup && el.netPreviewModeGroup.querySelectorAll) {
        el.netPreviewModeGroup.querySelectorAll('button').forEach(function (btn) {
          btn.addEventListener('click', function () {
            var mode = btn.getAttribute('data-preview-mode') === '3d' ? '3d' : '2d';
            if (netPreviewMode === mode) return;
            netPreviewMode = mode;
            renderNetPreviewStage();
          });
        });
      }
      if (el.netPreviewSkinSelect) {
        el.netPreviewSkinSelect.addEventListener('change', function () {
          selectSkin(el.netPreviewSkinSelect.value);
        });
      }
      if (el.netPreviewResetCam) {
        el.netPreviewResetCam.addEventListener('click', function () {
          if (netPreviewScene && typeof netPreviewScene.resetCamera === 'function') netPreviewScene.resetCamera();
        });
      }
      if (el.netPreviewDialog) {
        el.netPreviewDialog.addEventListener('cancel', function (event) { event.preventDefault(); closeNetPreview(); });
        el.netPreviewDialog.addEventListener('close', function () { if (!el.netPreviewDialog.open && netPreviewOpen) closeNetPreview(); });
        el.netPreviewDialog.addEventListener('click', function (event) {
          if (event.target === el.netPreviewDialog) closeNetPreview();
        });
      }
    }

    return {
      bind, render: renderScramblePanel, close: closeNetPreview,
      get open() { return netPreviewOpen; }
    };
  }

  root.StarCubeScrambleView = { create };
})(window);
