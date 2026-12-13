// 打乱生成、校验及 Worker 降级。引擎只发布当前请求的结果，计时器持有本次打乱。
(function (root) {
  'use strict';

  var GEN_TIMEOUT = 5000;
  var INIT_TIMEOUT = 30000;

  const FACE_ORDER = Object.freeze(['U', 'R', 'F', 'D', 'L', 'B']);

  var ALG_RE = /^[URFDLB](2|')?$/;
  var SOLVED_FACELETS = 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB';
  var MOVE_CYCLES = {
    U: [[0, 2, 8, 6], [1, 5, 7, 3], [18, 36, 45, 9], [19, 37, 46, 10], [20, 38, 47, 11]],
    R: [[9, 11, 17, 15], [10, 14, 16, 12], [20, 2, 51, 29], [23, 5, 48, 32], [26, 8, 45, 35]],
    F: [[18, 20, 26, 24], [19, 23, 25, 21], [6, 9, 29, 44], [7, 12, 28, 41], [8, 15, 27, 38]],
    D: [[27, 29, 35, 33], [28, 32, 34, 30], [24, 15, 51, 42], [25, 16, 52, 43], [26, 17, 53, 44]],
    L: [[36, 38, 44, 42], [37, 41, 43, 39], [0, 18, 27, 53], [3, 21, 30, 50], [6, 24, 33, 47]],
    B: [[45, 47, 53, 51], [46, 50, 52, 48], [2, 36, 33, 17], [1, 39, 34, 14], [0, 42, 35, 11]]
  };

  const Puzzles = root.StarCubePuzzles || null;

  function normalizeScrambleText(text) {
    const cleaned = String(text || '').replace(/\s+/g, ' ').trim();
    return cleaned === '—' ? '' : cleaned;
  }

  function computeFacelets(algorithm) {
    var cleaned = normalizeScrambleText(algorithm);
    if (!cleaned) return null;
    var moves = cleaned.split(' ');
    var stickers = SOLVED_FACELETS.split('');
    for (var i = 0; i < moves.length; i++) {
      var move = moves[i];
      if (!ALG_RE.test(move)) return null;
      var turns = move.charAt(1) === '2' ? 2 : move.charAt(1) === "'" ? 3 : 1;
      var cycles = MOVE_CYCLES[move.charAt(0)];
      for (var t = 0; t < turns; t++) {
        for (var c = 0; c < cycles.length; c++) {
          var cycle = cycles[c];
          var last = stickers[cycle[3]];
          stickers[cycle[3]] = stickers[cycle[2]];
          stickers[cycle[2]] = stickers[cycle[1]];
          stickers[cycle[1]] = stickers[cycle[0]];
          stickers[cycle[0]] = last;
        }
      }
    }
    return stickers.join('');
  }

  function isValidAlgorithm(algorithm) {
    var moves = algorithm.split(' ');
    if (moves.length < 1 || moves.length > 22) return false;
    for (var i = 0; i < moves.length; i++) {
      if (!ALG_RE.test(moves[i])) return false;
    }
    return true;
  }

  function create(el, options) {
    const { currentPuzzle, canRequest, canAccept, onResult, render, settings } = options;

    var generating = false;
    var genFailed = false;
    var genTimer = 0;
    var requestSerial = 0;
    var pendingRequestId = null;

    var engineMode = 'worker';
    var engineReady = false;
    var engineFallback = false;
    var engineDead = false;
    var solverSource = '';
    var worker = null;
    var blobUrl = '';
    var initTimer = 0;

    // 项目或专项切换后，上下条导航和异步回包都不能带回旧模式的打乱。
    function cancelScrambleRequest() {
      if (genTimer) { clearTimeout(genTimer); genTimer = 0; }
      generating = false;
      pendingRequestId = null;
      genFailed = false;
    }

    function acceptScramble(data) {
      if (!generating || pendingRequestId === null || !data || data.requestId !== pendingRequestId ||
          !canAccept() || (data.subset === undefined ? 'full' : data.subset) !== settings.scrambleSubset) return;
      if (genTimer) {
        clearTimeout(genTimer);
        genTimer = 0;
      }
      var algorithm = String((data && data.algorithm) || '').replace(/\s+/g, ' ').trim();
      var facelets = String((data && data.facelets) || '');
      if (!isValidAlgorithm(algorithm) || !/^[URFDLB]{54}$/.test(facelets)) {
        onGenFailure(new Error('打乱数据校验失败'));
        return;
      }
      for (var faceIndex = 0; faceIndex < FACE_ORDER.length; faceIndex++) {
        var letter = FACE_ORDER[faceIndex];
        if (facelets.charAt(faceIndex * 9 + 4) !== letter || facelets.split(letter).length - 1 !== 9) {
          onGenFailure(new Error('打乱配色数据校验失败'));
          return;
        }
      }
      generating = false;
      genFailed = false;
      const result = { algorithm, facelets, puzzle: currentPuzzle().id, requestId: pendingRequestId };
      if (data.subset && data.subset !== 'full') result.subset = data.subset;
      pendingRequestId = null;
      onResult(result);
    }

    function onGenFailure(err, requestId) {
      if (requestId !== undefined && requestId !== pendingRequestId) return;
      if (!generating || !canAccept()) return;
      if (genTimer) {
        clearTimeout(genTimer);
        genTimer = 0;
      }
      console.warn('打乱生成失败：' + (err && err.message ? err.message : err));
      generating = false;
      pendingRequestId = null;
      genFailed = true;
      onResult(null);
    }

    function requestScramble(force) {
      var puzzle = currentPuzzle();
      if (generating || !canRequest(force)) return;
      if (!puzzle.usesWorker && Puzzles) {
        var generated = Puzzles.generateScramble(puzzle.id);
        if (generated) {
          genFailed = false;
          onResult({
            algorithm: generated.algorithm,
            facelets: generated.facelets,
            puzzle: generated.puzzle,
            requestId: ++requestSerial
          });
        }
        return;
      }
      if (engineDead || !engineReady) return;
      generating = true;
      var subset = settings.scrambleSubset;
      var requestId = ++requestSerial;
      pendingRequestId = requestId;
      genFailed = false;
      render();
      genTimer = setTimeout(function () {
        genTimer = 0;
        if (!generating || pendingRequestId !== requestId) return;
        console.warn('打乱生成超时');
        generating = false;
        pendingRequestId = null;
        genFailed = true;
        onResult(null);
      }, GEN_TIMEOUT);

      if (engineMode === 'worker') {
        if (!worker) {
          onGenFailure(new Error('Worker 不可用'));
          return;
        }
        try {
          worker.postMessage({ cmd: 'scramble', requestId: requestId, subset: subset });
        } catch (err) {
          onGenFailure(err);
        }
        return;
      }

      setTimeout(function () {
        if (!generating || pendingRequestId !== requestId) return;
        try {
          var result = self.StarCubeSolver.scramble({ subset: subset });
          if (!generating || pendingRequestId !== requestId) return;
          result.requestId = requestId;
          result.subset = subset;
          acceptScramble(result);
        } catch (err) {
          onGenFailure(err);
        }
      }, 0);
    }

    function handleWorkerMessage(event) {
      var data = event.data || {};
      if (data.cmd === 'ready') {
        if (engineReady || engineMode !== 'worker') return;
        if (initTimer) {
          clearTimeout(initTimer);
          initTimer = 0;
        }
        engineReady = true;
        engineMode = 'worker';
        render();
        if (currentPuzzle().usesWorker) requestScramble(false);
        return;
      }
      if (data.cmd === 'scramble') {
        acceptScramble(data);
        return;
      }
      if (data.cmd === 'error') {
        if (!engineReady) {
          fallbackToMain(data.message || 'Worker 初始化失败');
        } else {
          onGenFailure(new Error(data.message || 'Worker 运行错误'), data.requestId);
        }
      }
    }

    function handleWorkerError(event) {
      if (event && event.preventDefault) event.preventDefault();
      if (!engineReady) {
        fallbackToMain('Worker 启动失败');
      } else {
        onGenFailure(new Error('Worker 运行错误'));
      }
    }

    function fallbackToMain(reason) {
      if (engineReady || engineMode === 'main' || engineMode === 'dead') return;
      console.warn('Worker 不可用，改用主线程：' + reason);
      engineMode = 'main';
      engineFallback = true;
      if (initTimer) {
        clearTimeout(initTimer);
        initTimer = 0;
      }
      if (worker) {
        try { worker.terminate(); } catch (err) {}
        worker = null;
      }
      if (blobUrl) {
        try { URL.revokeObjectURL(blobUrl); } catch (err) {}
        blobUrl = '';
      }
      render();

      setTimeout(function () {
        if (engineMode !== 'main' || engineReady) return;
        try {
          new Function(solverSource)();
          if (!self.StarCubeSolver || typeof self.StarCubeSolver.init !== 'function') {
            throw new Error('求解器加载失败');
          }
          self.StarCubeSolver.init();
          engineReady = true;
          engineFallback = false;
          render();
          if (currentPuzzle().usesWorker) requestScramble(false);
        } catch (err) {
          console.warn('主线程初始化失败：' + (err && err.message ? err.message : err));
          engineMode = 'dead';
          engineDead = true;
          engineReady = false;
          engineFallback = false;
          generating = false;
          onResult(null);
        }
      }, 60);
    }

    function bootSolver() {
      solverSource = el.solverSrc ? el.solverSrc.textContent : '';
      if (!solverSource || solverSource.length < 1000) {
        engineMode = 'dead';
        engineDead = true;
        onResult(null);
        return;
      }
      var url;
      try {
        url = URL.createObjectURL(new Blob([solverSource], { type: 'text/javascript' }));
      } catch (err) {
        fallbackToMain('Blob 创建失败');
        return;
      }
      try {
        worker = new Worker(url);
      } catch (err) {
        try { URL.revokeObjectURL(url); } catch (revokeErr) {}
        fallbackToMain('Worker 创建失败');
        return;
      }
      blobUrl = url;
      worker.onmessage = handleWorkerMessage;
      worker.onerror = handleWorkerError;
      worker.onmessageerror = handleWorkerError;
      try {
        worker.postMessage({ cmd: 'init' });
      } catch (err) {
        fallbackToMain('Worker 通信失败');
        return;
      }
      initTimer = setTimeout(function () {
        initTimer = 0;
        if (!engineReady) fallbackToMain('初始化超时');
      }, INIT_TIMEOUT);
    }

    return {
      boot: bootSolver, request: requestScramble, cancel: cancelScrambleRequest,
      nextId: () => ++requestSerial,
      get generating() { return generating; },
      get failed() { return genFailed; },
      get ready() { return engineReady; },
      get dead() { return engineDead; },
      get fallback() { return engineFallback; }
    };
  }

  root.StarCubeScrambleEngine = { create, normalizeScrambleText, computeFacelets, FACE_ORDER };
})(window);
