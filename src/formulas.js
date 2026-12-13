(function (root) {
  'use strict';

  const { solved, apply, describe, inverse, parseAlgorithm, mirrorTokens, inverseTokens } = root.StarCubeFormulaMoves;
  const catalog = root.StarCubeFormulaCatalog;
  const CrossSolver = root.StarCubeCrossSolver || null;
  const Cube3D = root.StarCubeCube3D;
  const sune = "R U R' U R U2 R'";
  const ua = "R U' R U R U R U' R' U' R2";
  const complete = '顶层已完成，魔方已复原。';
  const pageSize = 24;
  const orbitHint = '<br>拖动或轻扫旋转 · 方向键微调';
  const statusLabels = { unlearned: '未学', practicing: '练习中', mastered: '已掌握' };

  const series = [
    {
      name: 'Cross', title: '底层十字', description: '输入或导入三阶打乱，一键给出六色最优 Cross 解法并 3D 演示。',
      isCrossSolver: true, metaText: '实时求解 · 最优解'
    },
    {
      name: 'F2L', title: '前两层', description: '把角块和棱块配成一对，再插进目标槽位。',
      target: sune, completion: '前两层已完成，可以接着做 OLL。'
    },
    {
      name: 'OLL', title: '顶层定向', description: '翻正顶层块，使顶面统一成同一种颜色。',
      target: ua, completion: '顶面颜色已统一，可以接着做 PLL。'
    },
    {
      name: 'PLL', title: '顶层换位', description: '顶面同色后，调整顶层块的位置。',
      completion: complete
    },
    {
      name: 'COLL', title: '顶层角块归位', description: '顶层棱块已定向时，同时翻正并归位四个角块。',
      target: ua, completion: '顶层四个角块已归位，接下来只需调整棱块位置。'
    },
    {
      name: 'ZBLL', title: '一步还原顶层', description: '顶层棱块已定向时，用一条公式完成整个顶层。',
      completion: complete
    }
  ];

  const subsetLabels = {
    'Basic insert': '基础插入', Split: '角棱分离', Connected: '角棱相连',
    'Corner in slot': '角块在槽', 'Edge in slot': '棱块在槽', 'Both in slot': '角棱均在槽',
    'Edges oriented': '黄十字', 'Corners oriented': '角已定向', Dot: '点形', Square: '方形',
    Line: '一字形', Fish: '鱼形', Lightning: '闪电形', Knight: '骑士形', Awkward: '不规则',
    'P shape': 'P 形', 'T shape': 'T 形', 'C shape': 'C 形', 'L shape': 'L 形', 'W shape': 'W 形',
    'Adj corners': '相邻角换位', 'Diag corners': '对角换位', 'G perm': 'G 系换位', 'Edge perm': '棱块换位',
    Sune: 'Sune', Antisune: 'Anti-Sune'
  };
  const aliases = { 'F2L 1': '右前槽插入', 'OLL 27': '小鱼' };
  const recognition = {
    'F2L 1': '先找顶层已经配对的角块和棱块，再把这一对插进右前槽。',
    'OLL 27': '顶面已有黄十字，观察左前角朝上的黄色和另外三个角的朝向。',
    'T Perm': '先找左侧顶层两端的同色角。这个局面会互换右侧的两个角块，以及一对棱块。',
    'Jb Perm': '先找左侧顶层的整条同色色带，正面右边还有一对同色块。',
    'Y Perm': '四个侧面的顶层都找不到同色角对。这个局面要互换两个对角位置的角块。',
    'Ua Perm': '后侧顶层已经对齐，四个角块也都在正确位置。留意其余三个侧面的顶层中间块。',
    'COLL H 1': '顶面是黄十字，四个顶角的黄色都在侧面。观察侧面两端角块的配色。'
  };

  function subsetLabel(name) {
    return subsetLabels[name] || name + ' 型';
  }

  function caseName(collection, name) {
    const title = collection.name === 'COLL' ? 'COLL ' + name : name;
    return aliases[name] ? title + ' · ' + aliases[name] : title;
  }

  function setupMoves(collection, moves) {
    const target = collection.target ? collection.target.split(' ') : [];
    return target.concat(moves.slice().reverse().map(inverse));
  }

  function facelets(moves) {
    return moves.reduce(apply, solved);
  }

  function wcaFacelets(moves) {
    const base = CrossSolver ? CrossSolver.WCA_SOLVED : 'WWWWWWWWWRRRRRRRRRGGGGGGGGGYYYYYYYYYOOOOOOOOOBBBBBBBBB';
    return moves.reduce(apply, base);
  }

  function element(doc, tag, className, content) {
    const node = doc.createElement(tag);
    node.className = className;
    if (content) node.textContent = content;
    return node;
  }

  function searchKey(value) {
    return value.toLowerCase().replace(/\s+/g, '');
  }

  function groupKey(collection, subset) {
    return collection.name === 'ZBLL' ? subset.replace(/\d+$/, '') : subset;
  }

  function studyId(collection, name) {
    return collection.name + ':' + name;
  }

  function activeAlgorithm(algorithm, study) {
    return study.custom?.active ? study.custom.algorithm : algorithm;
  }

  function pattern(doc, facelets, showSlot) {
    const grid = element(doc, 'span', 'formula-case-pattern');
    grid.setAttribute('aria-hidden', 'true');
    function sticker(index, row, col) {
      const tile = doc.createElement('i');
      tile.dataset.formulaColor = facelets[index];
      tile.style.gridArea = row + ' / ' + col;
      grid.append(tile);
    }
    if (showSlot) {
      grid.classList.add('formula-slot-pattern');
      for (let i = 0; i < 9; i++) {
        const row = 1 + Math.floor(i / 3);
        const col = 1 + i % 3;
        sticker(i, row, col);
        sticker(18 + i, row + 3, col);  // Front
        sticker(9 + i, row + 3, col + 3); // Right
      }
      return grid;
    }
    for (let i = 0; i < 9; i++) sticker(i, 2 + Math.floor(i / 3), 2 + i % 3);
    for (let i = 0; i < 3; i++) {
      sticker(47 - i, 1, 2 + i);       // Back
      sticker(11 - i, 2 + i, 5);       // Right
      sticker(18 + i, 5, 2 + i);       // Front
      sticker(36 + i, 2 + i, 1);       // Left
    }
    return grid;
  }

  // cube3d.js replaced the former CSS 3D cube with an offline canvas renderer. This stays the
  // public entry point shared by the formula page and the scramble preview.
  function createScene(host) {
    return Cube3D.createScene(host);
  }

  // Compact on-stage reminder of the move being shown: its token plus a turn arrow.
  function createTurnBadge(doc) {
    const svg = 'http://www.w3.org/2000/svg';
    const node = element(doc, 'span', 'formula-turn-badge');
    const token = element(doc, 'b', 'formula-turn-badge-token');
    const icon = doc.createElementNS(svg, 'svg');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('fill', 'none');
    icon.setAttribute('stroke', 'currentColor');
    icon.setAttribute('stroke-width', '2.4');
    icon.setAttribute('stroke-linecap', 'round');
    icon.setAttribute('stroke-linejoin', 'round');
    const arc = doc.createElementNS(svg, 'path');
    arc.setAttribute('d', 'M10.9 19.4a6.5 6.5 0 1 1 4.4-12');
    const head = doc.createElementNS(svg, 'path');
    head.setAttribute('d', 'M13.7 10.1 18.9 9.5 16.9 4.6');
    icon.append(arc, head);
    node.setAttribute('aria-hidden', 'true');
    node.append(token, icon);
    return { node, token, icon };
  }

  function create(view, hooks) {
    hooks = hooks || {};
    const doc = view.ownerDocument;
    const byId = id => view.querySelector('#formula' + id);
    const byDomId = id => doc.getElementById(id);
    const seriesIndex = byId('SeriesIndex');
    const seriesTitle = byId('SeriesTitle');
    const library = byId('Library');
    const libraryTitle = byId('LibraryTitle');
    const caseList = byId('Cases');
    const search = byId('Search');
    const group = byId('Group');
    const statusFilter = byId('StatusFilter');
    const favoritesFilter = byId('FavoritesFilter');
    const noMatches = byId('NoMatches');
    const count = byId('Count');
    const more = byId('More');
    const detail = byId('Detail');
    const trainerSetup = byId('TrainerSetup');
    const trainerRun = byId('TrainerRun');
    const trainerSetupTitle = byId('TrainerSetupTitle');
    const trainerRunTitle = byId('TrainerTitle');
    const trainerMeta = byId('TrainerMeta');
    const trainerCard = byId('TrainerCard');
    const trainerPatternHost = byId('TrainerPattern');
    const trainerOrbit = byId('TrainerOrbit');
    const trainerStageCaption = byId('TrainerStageCaption');
    const trainerCameraReset = byId('TrainerCameraReset');
    const trainerView2d = byId('TrainerView2d');
    const trainerView3d = byId('TrainerView3d');
    const trainerScrambleToggle = byId('TrainerScrambleToggle');
    const trainerScramble = byId('TrainerScramble');
    const trainerAnswerToggle = byId('TrainerAnswerToggle');
    const trainerAnswer = byId('TrainerAnswer');
    const trainerDemo = byId('TrainerDemo');
    const trainerStats = byId('TrainerStats');
    const trainerRating = byId('TrainerRating');
    const trainerRatings = [['good', byId('TrainerGood')], ['hard', byId('TrainerHard')], ['forgot', byId('TrainerForgot')]];
    const trainerPad = byId('TrainerPad');
    const trainerTime = byId('TrainerTime');
    const trainerPadHint = byId('TrainerPadHint');
    const trainerSkip = byId('TrainerSkipTimer');
    const trainerFeedback = byId('TrainerFeedback');
    const trainerPool = byId('TrainerPool');
    const trainerStart = byId('TrainerStart');
    const trainerFavorites = byId('TrainerFavorites');
    const trainerAuf = byId('TrainerAuf');
    const trainerSeriesHost = byId('TrainerSeries');
    const trainerStatusHost = byId('TrainerStatus');
    const trainerEntry = byId('TrainerEntry');
    const trainerLibraryEntry = byId('LibraryTrainerEntry');
    const trainerSetupBack = byId('TrainerSetupBack');
    const trainerRunBack = byId('TrainerRunBack');
    // The trainer pages stay hidden until they are opened, even if the host markup differs.
    trainerSetup.hidden = true;
    trainerRun.hidden = true;
    const pages = [seriesIndex, library, trainerSetup, trainerRun, detail];
    const title = byId('Title');
    const description = byId('Description');
    const studyPanel = byId('Study');
    const studyStatus = byId('StudyStatus');
    const favorite = byId('Favorite');
    const sourceRow = byId('SourceRow');
    const source = byId('Source');
    const editCustom = byId('EditCustom');
    const resetCustom = byId('ResetCustom');
    const customForm = byId('CustomForm');
    const customInput = byId('CustomInput');
    const studyFeedback = byId('StudyFeedback');
    const variantBar = byId('VariantBar');
    const variantHost = byId('Variant');
    const variantText = byId('VariantText');
    const copyButton = byId('Copy');
    const orbitHelp = byId('OrbitHelp');
    const orbit = byId('Orbit');
    const turnBadge = createTurnBadge(doc);
    orbit.append(turnBadge.node);
    const skinSelect = byId('SkinSelect');
    const status = byId('Status');
    const instruction = byId('StepDetail');
    const movesList = byId('Moves');
    const prev = byId('Prev');
    const next = byId('Next');
    const play = byId('Play');
    const hint = byId('Hint');
    const speed = byId('Speed');
    const speedControl = byId('SpeedControl');
    const modeHelp = byId('ModeHelp');
    const restart = byId('Restart');
    const modes = Array.from(byId('Modes').querySelectorAll('button'));
    const crossBar = byId('CrossBar');
    const crossScrambleInput = byDomId('crossScrambleInput');
    const crossSolveBtn = byDomId('crossSolveBtn');
    const crossUseCurrentBtn = byDomId('crossUseCurrentBtn');
    const crossRandomBtn = byDomId('crossRandomBtn');
    const crossStatus = byDomId('crossStatus');
    const crossColorBar = byDomId('crossColorBar');
    const crossSolutions = byDomId('crossSolutions');
    const crossCopyBtn = byDomId('crossCopyBtn');
    const crossModeSolveBtn = byDomId('crossModeSolve');
    const crossModeBlindBtn = byDomId('crossModeBlind');
    const crossInputRow = byDomId('crossInputRow');
    const crossSolutionsRow = byDomId('crossSolutionsRow');
    const crossBlindPanel = byDomId('crossBlindPanel');
    const crossBlindMoves = byDomId('crossBlindMoves');
    const crossBlindColors = byDomId('crossBlindColors');
    const crossBlindGenerate = byDomId('crossBlindGenerate');
    const crossBlindReveal = byDomId('crossBlindReveal');
    const crossBlindNext = byDomId('crossBlindNext');
    const crossBlindQuestion = byDomId('crossBlindQuestion');
    const crossBlindMeta = byDomId('crossBlindMeta');
    const crossBlindStatus = byDomId('crossBlindStatus');
    const crossBlindAnswers = byDomId('crossBlindAnswers');
    const crossBlindSolutions = byDomId('crossBlindSolutions');
    const crossBlindCopy = byDomId('crossBlindCopy');
    const crossBlindStats = byDomId('crossBlindStats');
    const reducedMotion = root.matchMedia('(prefers-reduced-motion: reduce)');
    let selectedSeriesButton, crossSeriesButton, collection, selected, scene, mode, moves, states, buttons, step;
    let isCrossMode = false;
    let crossAllResult = null;
    let crossSelectedColor = 'auto';
    let crossSelectedSolution = 0;
    let crossPanelMode = 'solve';
    let blindMovesSpec = 'random';
    let blindColor = 'W';
    let blindQuestion = null;
    let blindRevealed = false;
    let blindSelectedSolution = 0;
    let coachRun = null;
    const blindStats = { total: 0, byMoves: { 3: 0, 4: 0, 5: 0, 6: 0 } };
    const BLIND_MOVE_OPTIONS = [
      { value: '3', label: '3 步', moves: 3 },
      { value: '4', label: '4 步', moves: 4 },
      { value: '5', label: '5 步', moves: 5 },
      { value: '6', label: '6 步', moves: 6 },
      { value: 'random', label: '3–6 随机', moves: { min: 3, max: 6 } }
    ];
    let filtered = [];
    let visible = 0;
    let turn = null;
    let playing = false;
    let delay = 0;
    let hintVisible = false;
    let studyEntries = hooks.study.load();
    let listStudy;
    let onlyFavorites = false;
    let lastCameraResetHapticAt = 0;
    const seriesProgress = new Map();
    const variantLabels = { original: '原式', mirror: '左手镜像', inverse: '逆序' };
    const variantButtons = new Map();
    let variant = 'original';

    // 通过原生桥接或上层开关触发轻触觉反馈，支持 ready（刻度）与 tap（按键）
    function triggerHaptic(kind) {
      if (typeof hooks.haptic === 'function') {
        try { hooks.haptic(kind); } catch (err) {}
        return;
      }
      const nativeBridge = root.StarCubeNative;
      if (nativeBridge && typeof nativeBridge.haptic === 'function') {
        try { nativeBridge.haptic(kind); } catch (err) {}
      }
    }

    for (const [value, label] of Object.entries(variantLabels)) {
      const button = element(doc, 'button', 'formula-variant-btn', label);
      button.type = 'button';
      button.dataset.formulaVariant = value;
      button.setAttribute('aria-pressed', String(variant === value));
      button.addEventListener('click', () => selectVariant(value));
      variantHost.append(button);
      variantButtons.set(value, button);
    }

    function syncSkin(value) {
      if (skinSelect && value) skinSelect.value = value;
    }

    if (skinSelect) {
      if (typeof hooks.getCubeSkin === 'function') syncSkin(hooks.getCubeSkin());
      skinSelect.addEventListener('change', () => {
        if (typeof hooks.onCubeSkinChange === 'function') hooks.onCubeSkinChange(skinSelect.value);
      });
    }

    function activeColorAttr() {
      return isCrossMode ? 'cubeColor' : 'formulaColor';
    }

    // The move the step guide should point at. Blind practice keeps it hidden until asked.
    function nextMove() {
      const current = turn ? turn.to : step;
      if (!moves || current >= moves.length || (mode === 'practice' && !hintVisible)) return null;
      return moves[current];
    }

    function syncGuide() {
      const move = nextMove();
      scene.guide(move ? describe(move) : null);
    }

    function render() {
      const practicing = mode === 'practice';
      const current = turn ? turn.to : step;
      const highlighted = turn ? turn.moveIndex : step;
      const forward = current < moves.length;
      status.textContent = '第 ' + current + ' / ' + moves.length + ' 步';
      if (moves.length === 0 && !isCrossMode) {
        instruction.textContent = selected ? selected.completion : '';
      } else if (moves.length === 0 && isCrossMode) {
        instruction.textContent = mode === 'setup'
          ? '当前打乱无需额外动作，魔方已处于待求解状态。'
          : '当前底层十字已经完成，无需额外转动。';
      } else if (turn && !practicing) {
        instruction.textContent = turn.move + ' · ' + describe(turn.move).description;
      } else if (forward) {
        const upcoming = moves[current];
        instruction.textContent = practicing && !hintVisible
          ? '做完一步后点「下一步」，对照魔方的状态。'
          : '下一步 ' + upcoming + ' · ' + describe(upcoming).description;
      } else {
        instruction.textContent = mode === 'setup' ? '已摆好局面，可以切换到「实体跟练」。' : selected.completion;
      }
      buttons.forEach((button, index) => {
        if (index + 1 === highlighted) button.setAttribute('aria-current', 'step');
        else button.removeAttribute('aria-current');
      });
      // The badge names the move the arrow on the cube is describing.
      const badgeMove = turn ? (practicing && !hintVisible ? null : turn.move) : nextMove();
      turnBadge.node.classList.toggle('is-visible', !!badgeMove);
      if (badgeMove) {
        if (turnBadge.token.textContent !== badgeMove) turnBadge.token.textContent = badgeMove;
        turnBadge.icon.style.transform = badgeMove.includes("'") ? 'scaleX(-1)' : '';
      }
      prev.disabled = current === 0;
      next.disabled = !forward;
      play.hidden = practicing || moves.length === 0;
      play.textContent = playing ? '暂停' : forward ? '播放' : '重播';
      hint.hidden = !practicing || !forward;
      movesList.hidden = practicing;
      speedControl.hidden = practicing || moves.length === 0;
      restart.disabled = current === 0 && !playing;
    }

    function showStep(index) {
      step = index;
      hintVisible = false;
      scene.show(states[index], activeColorAttr());
      syncGuide();
      render();
    }

    function finishTurn() {
      if (!turn) return;
      cancelAnimationFrame(turn.frame);
      const to = turn.to;
      turn = null;
      showStep(to);
    }

    reducedMotion.addEventListener?.('change', event => {
      if (!event.matches || !turn) return;
      finishTurn();
      if (playing) scheduleNext();
    });

    function pause() {
      clearTimeout(delay);
      playing = false;
      if (moves) render();
      pauseTrainerTimer();
    }

    function scheduleNext() {
      if (step === moves.length) {
        pause();
        return;
      }
      delay = setTimeout(() => animateStep(step + 1), reducedMotion.matches ? Number(speed.value) : 140);
    }

    function animateStep(to) {
      const backwards = to < step;
      const move = moves[Math.min(step, to)];
      if (reducedMotion.matches) {
        showStep(to);
        if (playing) scheduleNext();
        return;
      }
      const started = performance.now();
      const duration = Number(speed.value);
      const rotation = describe(move);
      const motion = { to, move: backwards ? inverse(move) : move, moveIndex: Math.max(step, to), frame: 0 };
      turn = motion;
      render();
      function frame(now) {
        const progress = Math.min(1, Math.max(0, (now - started) / duration));
        if (progress >= 1) {
          finishTurn();
          if (playing) scheduleNext();
        } else {
          const eased = progress * progress * (3 - 2 * progress);
          scene.rotate(rotation, backwards ? -eased : eased);
          motion.frame = requestAnimationFrame(frame);
        }
      }
      motion.frame = requestAnimationFrame(frame);
    }

    function navigate(index) {
      pause();
      finishTurn();
      showStep(index);
    }

    function stepBy(offset) {
      pause();
      finishTurn();
      const index = step + offset;
      if (index >= 0 && index <= moves.length) {
        triggerHaptic('ready');
        animateStep(index);
      }
    }

    function changeMode(nextMode) {
      pause();
      finishTurn();
      mode = nextMode;
      const setup = mode === 'setup';
      modeHelp.hidden = mode === 'demo';
      if (isCrossMode) {
        const orient = selected && selected.orientationLabel ? selected.orientationLabel : '白顶 / 绿前';
        modeHelp.textContent = setup
          ? '从白顶绿前已复原的实体魔方开始，先执行打乱；如有起手翻面则随之翻正。'
          : '把实体魔方按打乱打乱后摆到「' + orient + '」，再凭记忆练习十字。';
      } else {
        modeHelp.textContent = setup
          ? '从已复原的实体魔方开始，黄面朝上、绿面朝前。'
          : '把实体魔方摆成这个局面，然后凭记忆练习。';
      }
      moves = setup ? selected.setup : selected.moves;
      const prefix = setup ? (selected.setupPrefix || []) : (selected.demoPrefix || selected.setup);
      const calcFacelets = isCrossMode ? wcaFacelets : facelets;
      states = [calcFacelets(prefix)];
      for (const move of moves) states.push(apply(states[states.length - 1], move));
      buttons = moves.map((move, index) => {
        const button = element(doc, 'button', 'formula-move', move);
        button.type = 'button';
        button.setAttribute('aria-label', '第 ' + (index + 1) + ' 步 ' + move);
        button.addEventListener('click', () => {
          triggerHaptic('ready');
          navigate(index + 1);
        });
        return button;
      });
      movesList.replaceChildren(...buttons);
      modes.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.formulaMode === mode)));
      showStep(0);
    }

    function showPage(page, focus) {
      const prevIdx = pages.findIndex(panel => !panel.hidden);
      const nextIdx = pages.indexOf(page);
      pages.forEach(panel => {
        panel.hidden = panel !== page;
        if (panel.classList) panel.classList.remove('formula-page-push', 'formula-page-pop');
      });
      if (prevIdx >= 0 && nextIdx >= 0 && prevIdx !== nextIdx && page.classList) {
        void page.offsetWidth;
        page.classList.add(nextIdx > prevIdx ? 'formula-page-push' : 'formula-page-pop');
      }
      root.scrollTo(0, 0);
      const scroller = page.querySelector('.formula-scroll');
      if (scroller) scroller.scrollTop = 0;
      if (focus && typeof focus.focus === 'function') focus.focus();
    }

    function studyFor(id) {
      return studyEntries[id] || {};
    }

    function renderSeriesProgress() {
      for (const [item, { label, bar }] of seriesProgress) {
        const cases = catalog[item.name];
        const mastered = cases.filter(([name]) => studyFor(studyId(item, name)).status === 'mastered').length;
        label.textContent = '已掌握 ' + mastered + '/' + cases.length;
        bar.value = mastered;
      }
    }

    function showStudyFeedback(message, invalid = false) {
      studyFeedback.textContent = message;
      studyFeedback.classList.toggle('is-error', invalid);
    }

    function setEditing(editing, restoreFocus = false) {
      customForm.hidden = !editing;
      editCustom.setAttribute('aria-expanded', String(editing));
      customInput.removeAttribute('aria-invalid');
      if (editing) {
        pause();
        finishTurn();
        // The editor always shows the stored base algorithm, so return to the original variant
        // before the textarea is filled to avoid showing a transformed sequence as editable text.
        if (variant !== 'original') {
          variant = 'original';
          renderStudyControls();
        }
        const custom = studyFor(selected.id).custom;
        customInput.value = custom ? custom.algorithm : selected.defaultAlgorithm;
        customInput.focus();
      } else if (restoreFocus) editCustom.focus();
      renderVariantControls();
    }

    function variantMoves(baseMoves) {
      if (variant === 'mirror') return mirrorTokens(baseMoves);
      if (variant === 'inverse') return inverseTokens(baseMoves);
      return baseMoves.slice();
    }

    // A mirrored demo starts from the mirrored setup, so the mirrored algorithm ends on the
    // mirrored target. The inverse demo keeps the series target and reverses the formula instead.
    function variantSetup(baseMoves, moves) {
      return variant === 'mirror' ? mirrorTokens(setupMoves(collection, baseMoves)) : setupMoves(collection, moves);
    }

    function renderVariantControls() {
      const editing = !customForm.hidden;
      for (const [value, button] of variantButtons) {
        button.disabled = editing;
        button.setAttribute('aria-pressed', String(variant === value));
      }
      if (copyButton) {
        copyButton.disabled = editing || !(selected && selected.algorithm);
        copyButton.setAttribute('aria-label', '复制当前公式（' + variantLabels[variant] + '）');
      }
      if (variantText) {
        const text = selected && selected.algorithm ? selected.algorithm : '';
        variantText.textContent = text ? (variant === 'original' ? '' : variantLabels[variant] + ' · ') + text : '';
      }
    }

    function selectVariant(value) {
      if (!customForm.hidden || variant === value || !variantLabels[value]) return;
      variant = value;
      triggerHaptic('tap');
      renderStudyControls();
    }

    function renderStudyControls() {
      const study = studyFor(selected.id);
      studyStatus.value = study.status || 'unlearned';
      favorite.textContent = study.favorite ? '★ 已收藏' : '☆ 收藏';
      favorite.setAttribute('aria-pressed', String(!!study.favorite));
      editCustom.textContent = study.custom ? '编辑公式' : '自定义公式';
      sourceRow.hidden = !study.custom;
      source.value = study.custom?.active ? 'custom' : 'default';
      if (orbitHelp) orbitHelp.innerHTML = (study.custom?.active ? '自定义练习局面' : '起始朝向 · 顶黄 / 前绿') + orbitHint;

      const algorithm = activeAlgorithm(selected.defaultAlgorithm, study);
      const baseMoves = parseAlgorithm(algorithm);
      const moves = variantMoves(baseMoves);
      const displayed = moves.join(' ');
      const changed = selected.variant !== variant || displayed !== selected.algorithm;
      selected.variant = variant;
      selected.baseAlgorithm = algorithm;
      selected.algorithm = displayed;
      selected.moves = moves;
      selected.setup = variantSetup(baseMoves, moves);
      renderVariantControls();
      if (changed) changeMode(mode);
    }

    function refreshStudy() {
      const latest = hooks.study.load();
      if (latest === studyEntries) return;
      studyEntries = latest;
      renderSeriesProgress();
      if (!library.hidden) {
        const focusedId = doc.activeElement?.dataset.formulaId;
        filterCases(visible);
        if (focusedId) focusCaseAfterRefresh(focusedId).focus({ preventScroll: true });
      }
      if (!detail.hidden && !isCrossMode) renderStudyControls();
      if (!trainerSetup.hidden) renderTrainerConfig();
    }

    function updateStudy(changes, message) {
      try {
        hooks.study.update(selected.id, changes);
      } catch (err) {
        renderStudyControls();
        const invalid = err.code === 'INVALID_FORMULA_STUDY';
        if (invalid && !customForm.hidden) customInput.setAttribute('aria-invalid', 'true');
        showStudyFeedback(invalid ? err.message : '本地存储写入失败，此次修改未保存。', true);
        return false;
      }
      refreshStudy();
      showStudyFeedback('');
      if (hooks.onStudyChange) hooks.onStudyChange(message);
      return true;
    }

    function openCase(entry) {
      isCrossMode = false;
      if (crossBar) crossBar.hidden = true;
      if (variantBar) variantBar.hidden = false;
      variant = 'original';
      if (!scene) scene = createScene(byId('Orbit'));
      scene.resetCamera();
      title.textContent = entry.name;
      description.textContent = entry.recognize;
      byId('Back').textContent = '← 返回 ' + collection.name;
      selected = { ...entry };
      mode = 'demo';
      studyPanel.hidden = false;
      setEditing(false);
      showStudyFeedback('');
      renderStudyControls();
      showPage(detail, title);
    }

    function activeCrossColorResult() {
      if (!crossAllResult || !crossAllResult.ok) return null;
      const key = crossSelectedColor === 'auto' ? crossAllResult.bestColor : crossSelectedColor;
      return crossAllResult.resultsByColor[key] || crossAllResult.resultsByColor[crossAllResult.bestColor];
    }

    function applyCrossSelection() {
      const res = activeCrossColorResult();
      if (!res) return;
      const solutions = res.solutions || [];
      if (crossSelectedSolution >= solutions.length) crossSelectedSolution = 0;
      const sol = solutions[crossSelectedSolution] || { moves: [], text: '', length: 0 };
      const setupDesc = res.setup ? '起手翻面 ' + res.setup + '（' + res.orientation + '）' : '无需翻面（' + res.orientation + '）';
      title.textContent = 'Cross · ' + res.label + '十字（' + res.optimalMoves + ' 步最优）';
      description.textContent = setupDesc + ' · 最优解法：' + (sol.text || '无需转动，底层十字已完成');
      if (orbitHelp) {
        orbitHelp.innerHTML = 'Cross 朝向 · ' + res.label + '（' + res.orientation + '）' + orbitHint;
      }
      if (crossStatus) {
        crossStatus.classList.remove('is-error');
        const bestCfg = crossAllResult.resultsByColor[crossAllResult.bestColor];
        crossStatus.textContent = '全六色最优推荐：' + bestCfg.label + '（' + bestCfg.optimalMoves + ' 步） · 当前查看：' + res.label + '（' + res.optimalMoves + ' 步）';
      }
      if (crossCopyBtn) {
        const copyText = (res.setup ? res.setup + (sol.text ? ' ' : '') : '') + sol.text;
        crossCopyBtn.disabled = !copyText;
      }
      selected = {
        name: title.textContent,
        orientationLabel: res.label + ' · ' + res.orientation,
        moves: sol.moves.slice(),
        setup: crossAllResult.scrambleMoves.concat(res.setupMoves),
        demoPrefix: crossAllResult.scrambleMoves.concat(res.setupMoves),
        setupPrefix: [],
        button: crossSeriesButton,
        completion: '底层十字已完成，可以继续衔接 F2L。'
      };
      changeMode(mode || 'demo');
    }

    function renderCrossSolutionsBar() {
      if (!crossColorBar || !crossSolutions || !crossAllResult || !crossAllResult.ok) return;
      const bestColor = crossAllResult.bestColor;
      const bestRes = crossAllResult.resultsByColor[bestColor];
      const colorButtons = [];

      const autoBtn = element(doc, 'button', 'cross-color-btn');
      autoBtn.type = 'button';
      autoBtn.setAttribute('data-cross-color', 'auto');
      autoBtn.setAttribute('aria-pressed', String(crossSelectedColor === 'auto'));
      const autoDot = element(doc, 'span', 'cross-color-dot');
      autoDot.style.background = bestRes.hex;
      autoBtn.append(autoDot, doc.createTextNode('自动 ★ ' + bestRes.shortLabel + ' ' + bestRes.optimalMoves + '步'));
      autoBtn.addEventListener('click', () => {
        triggerHaptic('ready');
        crossSelectedColor = 'auto';
        crossSelectedSolution = 0;
        renderCrossSolutionsBar();
        applyCrossSelection();
      });
      colorButtons.push(autoBtn);

      for (const colorKey of CrossSolver.COLOR_ORDER) {
        const res = crossAllResult.resultsByColor[colorKey];
        const btn = element(doc, 'button', 'cross-color-btn');
        btn.type = 'button';
        btn.setAttribute('data-cross-color', colorKey);
        btn.setAttribute('aria-pressed', String(crossSelectedColor === colorKey));
        const dot = element(doc, 'span', 'cross-color-dot');
        dot.style.background = res.hex;
        const star = colorKey === bestColor ? ' ★' : '';
        btn.append(dot, doc.createTextNode(res.shortLabel + ' · ' + res.optimalMoves + '步' + star));
        btn.addEventListener('click', () => {
          triggerHaptic('ready');
          crossSelectedColor = colorKey;
          crossSelectedSolution = 0;
          renderCrossSolutionsBar();
          applyCrossSelection();
        });
        colorButtons.push(btn);
      }
      crossColorBar.replaceChildren(...colorButtons);

      const activeRes = activeCrossColorResult();
      const solButtons = (activeRes.solutions || []).map((sol, idx) => {
        const btn = element(doc, 'button', 'cross-solution-btn');
        btn.type = 'button';
        btn.setAttribute('aria-pressed', String(idx === crossSelectedSolution));
        const prefixText = activeRes.setup ? activeRes.setup + ' · ' : '';
        const textSpan = element(doc, 'span', '', prefixText + (sol.text || '无需转动'));
        const lenSpan = element(doc, 'span', 'cross-solution-len', sol.length + '步');
        btn.append(textSpan, lenSpan);
        btn.addEventListener('click', () => {
          triggerHaptic('ready');
          crossSelectedSolution = idx;
          renderCrossSolutionsBar();
          applyCrossSelection();
        });
        return btn;
      });
      crossSolutions.replaceChildren(...solButtons);
    }

    // ===== Cross 盲拧练习：定步数出题，默认遮盖最优解与 3D 演示答案 =====
    function blindOption() {
      return BLIND_MOVE_OPTIONS.find(option => option.value === blindMovesSpec) || BLIND_MOVE_OPTIONS[0];
    }

    function setBlindStatus(text, isError) {
      if (!crossBlindStatus) return;
      crossBlindStatus.textContent = text || '';
      crossBlindStatus.classList.toggle('is-error', !!isError);
    }

    function buildBlindChips() {
      if (crossBlindMoves && !crossBlindMoves.children.length) {
        crossBlindMoves.replaceChildren(...BLIND_MOVE_OPTIONS.map(option => {
          const btn = element(doc, 'button', 'cross-color-btn');
          btn.type = 'button';
          btn.setAttribute('data-blind-moves', option.value);
          btn.setAttribute('aria-pressed', String(blindMovesSpec === option.value));
          btn.append(doc.createTextNode(option.label));
          btn.addEventListener('click', () => {
            triggerHaptic('tap');
            blindMovesSpec = option.value;
            generateBlindQuestion();
          });
          return btn;
        }));
      }
      if (crossBlindColors && CrossSolver && !crossBlindColors.children.length) {
        crossBlindColors.replaceChildren(...CrossSolver.COLOR_ORDER.map(key => {
          const cfg = CrossSolver.CROSS_COLORS[key];
          const btn = element(doc, 'button', 'cross-color-btn');
          btn.type = 'button';
          btn.setAttribute('data-blind-color', key);
          btn.setAttribute('aria-pressed', String(blindColor === key));
          const dot = element(doc, 'span', 'cross-color-dot');
          dot.style.background = cfg.hex;
          btn.append(dot, doc.createTextNode(cfg.label));
          btn.addEventListener('click', () => {
            triggerHaptic('tap');
            blindColor = key;
            generateBlindQuestion();
          });
          return btn;
        }));
      }
    }

    function syncBlindChips() {
      if (crossBlindMoves) {
        Array.from(crossBlindMoves.children).forEach(btn => {
          btn.setAttribute('aria-pressed', String(btn.getAttribute('data-blind-moves') === blindMovesSpec));
        });
      }
      if (crossBlindColors) {
        Array.from(crossBlindColors.children).forEach(btn => {
          btn.setAttribute('aria-pressed', String(btn.getAttribute('data-blind-color') === blindColor));
        });
      }
    }

    function renderBlindSolutions() {
      if (!crossBlindSolutions) return;
      const res = blindQuestion;
      const solutions = res ? (res.solutions || []) : [];
      crossBlindSolutions.replaceChildren(...solutions.map((sol, idx) => {
        const btn = element(doc, 'button', 'cross-solution-btn');
        btn.type = 'button';
        btn.setAttribute('aria-pressed', String(idx === blindSelectedSolution));
        const prefixText = res.setup ? res.setup + ' · ' : '';
        const textSpan = element(doc, 'span', '', prefixText + (sol.text || '无需转动'));
        const lenSpan = element(doc, 'span', 'cross-solution-len', sol.length + '步');
        btn.append(textSpan, lenSpan);
        btn.addEventListener('click', () => {
          triggerHaptic('tap');
          blindSelectedSolution = idx;
          renderBlindSolutions();
          applyBlindSelection();
        });
        return btn;
      }));
    }

    function applyBlindSelection() {
      const res = blindQuestion;
      if (!res) return;
      const solutions = res.solutions || [];
      const sol = blindRevealed ? (solutions[blindSelectedSolution] || { moves: [], text: '', length: 0 }) : null;
      const prefix = res.scrambleMoves.concat(res.setupMoves);
      title.textContent = blindRevealed
        ? 'Cross 盲拧练习 · ' + res.label + '（' + res.optimalMoves + ' 步最优）'
        : 'Cross 盲拧练习 · ' + res.label + '（目标 ' + res.targetMoves + ' 步）';
      description.textContent = blindRevealed
        ? (res.setup ? '起手翻面 ' + res.setup + '（' + res.orientation + '）' : '无需翻面（' + res.orientation + '）') +
          ' · 最优解法：' + (sol.text || '无需转动')
        : '先在脑中规划完整 Cross，答案已遮盖；想好后再点「揭晓答案」。';
      if (orbitHelp) orbitHelp.innerHTML = 'Cross 朝向 · ' + res.label + '（' + res.orientation + '）' + orbitHint;
      selected = {
        name: title.textContent,
        orientationLabel: res.label + ' · ' + res.orientation,
        moves: blindRevealed ? sol.moves.slice() : [],
        setup: prefix,
        demoPrefix: prefix,
        setupPrefix: [],
        button: crossSeriesButton,
        completion: '底层十字已完成，可以继续衔接 F2L。'
      };
      // 隐藏答案阶段一律用「摆出局面」呈现，只展示打乱与翻面，绝不泄露解法。
      if (scene) changeMode(blindRevealed ? 'demo' : 'setup');
    }

    function renderBlindPanel() {
      if (!crossBlindPanel) return;
      const q = blindQuestion;
      if (crossBlindQuestion) {
        crossBlindQuestion.hidden = !q;
        crossBlindQuestion.textContent = q ? q.scramble : '';
      }
      if (crossBlindMeta) {
        crossBlindMeta.hidden = !q;
        crossBlindMeta.textContent = q
          ? '目标 ' + q.targetMoves + ' 步 · ' + q.label + '（' + q.orientation + '）' + (q.setup ? ' · 起手翻面 ' + q.setup : '')
          : '';
      }
      if (crossBlindReveal) crossBlindReveal.hidden = !q || blindRevealed;
      if (crossBlindNext) crossBlindNext.hidden = !q || !blindRevealed;
      if (crossBlindAnswers) crossBlindAnswers.hidden = !q || !blindRevealed;
      if (crossBlindStats) {
        const parts = [3, 4, 5, 6].filter(n => blindStats.byMoves[n]).map(n => n + ' 步 ' + blindStats.byMoves[n] + ' 题');
        crossBlindStats.textContent = blindStats.total
          ? '本次已练 ' + blindStats.total + ' 题' + (parts.length ? ' · ' + parts.join(' / ') : '')
          : '本次还没有出题';
      }
      syncBlindChips();
      if (q && blindRevealed) renderBlindSolutions();
      else if (crossBlindSolutions) crossBlindSolutions.replaceChildren();
    }

    function generateBlindQuestion() {
      if (!CrossSolver) return;
      const option = blindOption();
      const result = CrossSolver.generateCrossTrainingScramble({ moves: option.moves, color: blindColor, maxSolutions: 3 });
      if (!result || !result.ok) {
        blindQuestion = null;
        blindRevealed = false;
        blindSelectedSolution = 0;
        renderBlindPanel();
        setBlindStatus((result && result.error) || '生成盲拧题失败，请重试', true);
        return;
      }
      blindQuestion = result;
      blindRevealed = false;
      blindSelectedSolution = 0;
      blindStats.total += 1;
      if (blindStats.byMoves[result.targetMoves] !== undefined) blindStats.byMoves[result.targetMoves] += 1;
      setBlindStatus('', false);
      renderBlindPanel();
      applyBlindSelection();
    }

    function setCrossPanelMode(next) {
      const blind = next === 'blind';
      crossPanelMode = blind ? 'blind' : 'solve';
      if (crossModeSolveBtn) crossModeSolveBtn.setAttribute('aria-pressed', String(!blind));
      if (crossModeBlindBtn) crossModeBlindBtn.setAttribute('aria-pressed', String(blind));
      [crossInputRow, crossStatus, crossColorBar, crossSolutionsRow].forEach(node => { if (node) node.hidden = blind; });
      if (crossBlindPanel) crossBlindPanel.hidden = !blind;
      if (!blind) {
        if (crossAllResult && crossAllResult.ok) {
          renderCrossSolutionsBar();
          applyCrossSelection();
        } else if (CrossSolver) {
          solveCrossScramble((hooks.getCurrentScramble && hooks.getCurrentScramble()) || CrossSolver.randomScramble(20), true);
        }
        return;
      }
      buildBlindChips();
      if (!blindQuestion) generateBlindQuestion();
      else {
        renderBlindPanel();
        applyBlindSelection();
      }
    }

    function solveCrossScramble(rawText, resetColor) {
      if (!CrossSolver) return;
      const result = CrossSolver.solveAll(rawText, { maxSolutions: 4 });
      if (!result.ok) {
        if (crossStatus) {
          crossStatus.classList.add('is-error');
          crossStatus.textContent = result.error;
        }
        return;
      }
      crossAllResult = result;
      if (crossScrambleInput) crossScrambleInput.value = result.scramble;
      if (resetColor) {
        crossSelectedColor = 'auto';
        crossSelectedSolution = 0;
      }
      renderCrossSolutionsBar();
      applyCrossSelection();
    }

    function openCross(scrambleText, triggerButton, blindMoves) {
      if (!CrossSolver) return;
      coachRun = null;
      trainerRunBack.textContent = '← 返回';
      trainerDemoReturn = false;
      trainerSavedCollection = null;
      isCrossMode = true;
      collection = series[0];
      selectedSeriesButton = triggerButton || crossSeriesButton || null;
      if (crossBar) crossBar.hidden = false;
      if (variantBar) variantBar.hidden = true;
      studyPanel.hidden = true;
      setEditing(false);
      if (!scene) scene = createScene(byId('Orbit'));
      scene.resetCamera();
      byId('Back').textContent = '← 返回公式系列';
      mode = 'demo';
      if (blindMoves) {
        coachRun = { mode: 'cross', moves: blindMoves };
        byId('Back').textContent = '← 返回今日训练';
        blindMovesSpec = String(blindMoves);
        blindQuestion = null;
        setCrossPanelMode('blind');
        showPage(detail, title);
        return;
      }
      let initialScramble = typeof scrambleText === 'string' ? scrambleText.trim() : '';
      if (!initialScramble && crossScrambleInput && crossScrambleInput.value.trim()) {
        initialScramble = crossScrambleInput.value.trim();
      }
      if (!initialScramble && typeof hooks.getCurrentScramble === 'function') {
        const current = hooks.getCurrentScramble();
        if (current) initialScramble = current;
      }
      if (!initialScramble) {
        initialScramble = CrossSolver.randomScramble(20);
      }
      solveCrossScramble(initialScramble, true);
      if (crossPanelMode !== 'solve') setCrossPanelMode('solve');
      showPage(detail, title);
    }

    function caseCard([name, subset, algorithm]) {
      const id = studyId(collection, name);
      const study = studyFor(id);
      const setup = setupMoves(collection, algorithm.split(' '));
      const moveCount = activeAlgorithm(algorithm, study).split(' ').length;
      const title = caseName(collection, name);
      const subsetText = subsetLabel(subset);
      const button = element(doc, 'button', 'formula-case');
      const label = doc.createElement('span');
      const arrow = element(doc, 'span', '', '›');
      arrow.setAttribute('aria-hidden', 'true');
      label.append(
        element(doc, 'strong', 'formula-case-name', title),
        element(doc, 'span', 'formula-case-meta', subsetText + ' · ' + moveCount + ' 步 · ' + statusLabels[study.status || 'unlearned'])
      );
      if (study.favorite) label.lastChild.append(' · ', element(doc, 'span', 'formula-case-favorite', '★ 收藏'));
      button.type = 'button';
      button.dataset.formulaId = id;
      button.append(pattern(doc, facelets(setup), collection.name === 'F2L'), label, arrow);
      const noteKey = collection.name === 'COLL' ? 'COLL ' + name : name;
      const exercise = { id, name: title, recognize: recognition[noteKey] || subsetText + ' · ' + collection.description,
        defaultAlgorithm: algorithm, completion: collection.completion };
      button.addEventListener('click', () => openCase(exercise));
      return button;
    }

    function showMore(size = pageSize) {
      const batch = filtered.slice(visible, visible + size);
      caseList.append(...batch.map(caseCard));
      visible += batch.length;
      count.textContent = '显示 ' + visible + ' / ' + filtered.length + ' 条';
      noMatches.hidden = filtered.length > 0;
      more.hidden = visible >= filtered.length;
    }

    function filterCases(limit = pageSize) {
      const query = searchKey(search.value);
      filtered = catalog[collection.name].filter(([name, subset]) => {
        const study = studyFor(studyId(collection, name));
        return (!group.value || groupKey(collection, subset) === group.value) &&
          (!onlyFavorites || study.favorite) && (!statusFilter.value || (study.status || 'unlearned') === statusFilter.value) &&
          searchKey(caseName(collection, name) + ' ' + subset + ' ' + subsetLabel(subset)).includes(query);
      });
      caseList.replaceChildren();
      visible = 0;
      listStudy = studyEntries;
      showMore(Math.max(limit, pageSize));
    }

    function focusCaseAfterRefresh(id) {
      return Array.from(caseList.children).find(button => button.dataset.formulaId === id) || libraryTitle;
    }

    function clearFilters() {
      search.value = '';
      group.value = '';
      statusFilter.value = '';
      onlyFavorites = false;
      favoritesFilter.setAttribute('aria-pressed', 'false');
      filterCases();
    }

    byId('ClearFilters').addEventListener('click', () => {
      clearFilters();
      libraryTitle.focus({ preventScroll: true });
    });

    function openSeries(chosen, button) {
      isCrossMode = false;
      trainerDemoReturn = false;
      trainerSavedCollection = null;
      collection = chosen;
      selectedSeriesButton = button;
      libraryTitle.textContent = collection.name + ' · ' + collection.title;
      byId('LibraryDescription').textContent = collection.description;
      const all = element(doc, 'option', '', '全部分组');
      all.value = '';
      group.replaceChildren(all);
      const keys = new Set(catalog[collection.name].map(([, subset]) => groupKey(collection, subset)));
      for (const key of keys) {
        const option = element(doc, 'option', '', subsetLabel(key));
        option.value = key;
        group.append(option);
      }
      clearFilters();
      showPage(library, libraryTitle);
    }

    for (const item of series) {
      const button = element(doc, 'button', 'formula-series-card');
      const text = doc.createElement('span');
      text.append(
        element(doc, 'strong', 'formula-series-name', item.title),
        element(doc, 'span', 'formula-series-description', item.description)
      );
      const meta = element(doc, 'span', 'formula-series-meta', item.isCrossSolver ? item.metaText : '');
      if (!item.isCrossSolver) {
        const progress = element(doc, 'span', 'formula-series-progress');
        const label = element(doc, 'span', '');
        const bar = doc.createElement('progress');
        bar.max = catalog[item.name].length;
        bar.setAttribute('aria-hidden', 'true');
        progress.append(label, bar);
        meta.append(progress);
        seriesProgress.set(item, { label, bar });
      }
      const arrow = element(doc, 'span', 'formula-series-arrow', '›');
      arrow.setAttribute('aria-hidden', 'true');
      meta.append(arrow);
      button.type = 'button';
      button.append(element(doc, 'span', 'formula-series-code', item.name), text, meta);
      if (item.isCrossSolver) {
        crossSeriesButton = button;
        button.addEventListener('click', () => openCross('', button));
      } else {
        button.addEventListener('click', () => openSeries(item, button));
      }
      byId('SeriesList').append(button);
    }
    renderSeriesProgress();

    if (crossSolveBtn && crossScrambleInput) {
      crossSolveBtn.addEventListener('click', () => {
        triggerHaptic('tap');
        solveCrossScramble(crossScrambleInput.value, true);
      });
      crossScrambleInput.addEventListener('keydown', event => {
        if (event.key === 'Enter') {
          event.preventDefault();
          solveCrossScramble(crossScrambleInput.value, true);
        }
      });
    }
    if (crossUseCurrentBtn) {
      crossUseCurrentBtn.addEventListener('click', () => {
        triggerHaptic('tap');
        const current = typeof hooks.getCurrentScramble === 'function' ? hooks.getCurrentScramble() : '';
        if (!current) {
          if (crossStatus) {
            crossStatus.classList.add('is-error');
            crossStatus.textContent = '当前没有可用的三阶打乱，请先切换到三阶训练组或手动输入打乱。';
          }
          return;
        }
        solveCrossScramble(current, true);
      });
    }
    if (crossRandomBtn && CrossSolver) {
      crossRandomBtn.addEventListener('click', () => {
        triggerHaptic('tap');
        solveCrossScramble(CrossSolver.randomScramble(20), true);
      });
    }
    if (crossCopyBtn) {
      crossCopyBtn.addEventListener('click', () => {
        const res = activeCrossColorResult();
        if (!res) return;
        const sol = (res.solutions || [])[crossSelectedSolution];
        const copyText = ((res.setup ? res.setup + (sol && sol.text ? ' ' : '') : '') + (sol && sol.text ? sol.text : '')).trim();
        if (!copyText) return;
        triggerHaptic('tap');
        if (typeof hooks.copyText === 'function') {
          hooks.copyText(copyText, '已复制 Cross 解法');
        } else if (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText) {
          root.navigator.clipboard.writeText(copyText).catch(() => {});
        }
      });
    }

    if (crossModeSolveBtn) crossModeSolveBtn.addEventListener('click', () => { triggerHaptic('tap'); setCrossPanelMode('solve'); });
    if (crossModeBlindBtn) crossModeBlindBtn.addEventListener('click', () => { triggerHaptic('tap'); setCrossPanelMode('blind'); });
    if (crossBlindGenerate) crossBlindGenerate.addEventListener('click', () => { triggerHaptic('tap'); generateBlindQuestion(); });
    if (crossBlindReveal) crossBlindReveal.addEventListener('click', () => {
      if (!blindQuestion || blindRevealed) return;
      triggerHaptic('tap');
      blindRevealed = true;
      if (coachRun?.mode === 'cross' && blindQuestion.targetMoves === coachRun.moves && hooks.onCoachCrossReveal) {
        const count = hooks.onCoachCrossReveal();
        if (count) setBlindStatus(count === 5 ? '今日 5 题已完成，可返回复盘。' : '今日盲拧已练 ' + count + ' / 5 题', false);
      }
      renderBlindPanel();
      applyBlindSelection();
    });
    if (crossBlindNext) crossBlindNext.addEventListener('click', () => { triggerHaptic('tap'); generateBlindQuestion(); });
    if (crossBlindCopy) crossBlindCopy.addEventListener('click', () => {
      const res = blindQuestion;
      if (!res || !blindRevealed) return;
      const sol = (res.solutions || [])[blindSelectedSolution];
      const copyText = ((res.setup ? res.setup + (sol && sol.text ? ' ' : '') : '') + (sol && sol.text ? sol.text : '')).trim();
      if (!copyText) return;
      triggerHaptic('tap');
      if (typeof hooks.copyText === 'function') {
        hooks.copyText(copyText, '已复制 Cross 解法');
      } else if (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText) {
        root.navigator.clipboard.writeText(copyText).catch(() => {});
      }
    });

    search.addEventListener('input', () => filterCases());
    group.addEventListener('change', () => filterCases());
    statusFilter.addEventListener('change', () => filterCases());
    favoritesFilter.addEventListener('click', () => {
      triggerHaptic('tap');
      onlyFavorites = !onlyFavorites;
      favoritesFilter.setAttribute('aria-pressed', String(onlyFavorites));
      filterCases();
    });
    if (copyButton) copyButton.addEventListener('click', () => {
      if (!selected || isCrossMode || !selected.algorithm) return;
      triggerHaptic('tap');
      const message = '已复制' + (variant === 'original' ? '原公式' : variantLabels[variant] + '公式');
      if (typeof hooks.copyText === 'function') {
        hooks.copyText(selected.algorithm, message);
      } else if (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText) {
        root.navigator.clipboard.writeText(selected.algorithm).catch(() => {});
      }
    });
    favorite.addEventListener('click', () => {
      triggerHaptic('tap');
      const value = !studyFor(selected.id).favorite;
      updateStudy({ favorite: value }, value ? '已收藏' : '已取消收藏');
    });
    studyStatus.addEventListener('change', () => {
      triggerHaptic('tap');
      updateStudy({ status: studyStatus.value }, '学习状态已更新');
    });
    editCustom.addEventListener('click', () => {
      showStudyFeedback('');
      setEditing(customForm.hidden);
    });
    byId('CancelCustom').addEventListener('click', () => {
      showStudyFeedback('');
      setEditing(false, true);
    });
    customInput.addEventListener('input', () => {
      customInput.removeAttribute('aria-invalid');
      showStudyFeedback('');
    });
    customForm.addEventListener('submit', event => {
      event.preventDefault();
      if (updateStudy({ custom: { algorithm: customInput.value, active: true } }, '已保存并使用自定义公式')) {
        triggerHaptic('tap');
        setEditing(false, true);
      }
    });
    source.addEventListener('change', () => {
      triggerHaptic('tap');
      const custom = studyFor(selected.id).custom;
      updateStudy({ custom: { ...custom, active: source.value === 'custom' } }, '已切换当前公式');
    });
    resetCustom.addEventListener('click', () => {
      if (updateStudy({ custom: null }, '已恢复默认公式')) {
        triggerHaptic('tap');
        setEditing(false, true);
      }
    });
    more.addEventListener('click', () => {
      const firstNew = visible;
      showMore();
      caseList.children[firstNew]?.focus();
    });
    function backFromLibrary() {
      showPage(seriesIndex, selectedSeriesButton);
    }

    function backFromDetail() {
      pause();
      finishTurn();
      if (trainerDemoReturn) {
        // The 3D demo was opened from the quiz: return to the same question instead of the library.
        trainerDemoReturn = false;
        restoreTrainerCollection();
        showPage(trainerRun, trainerRunTitle);
        return;
      }
      if (isCrossMode) {
        isCrossMode = false;
        if (coachRun) return finishCoachRun();
        showPage(seriesIndex, selectedSeriesButton || crossSeriesButton);
      } else {
        if (listStudy !== studyEntries) filterCases(visible);
        showPage(library, focusCaseAfterRefresh(selected.id));
      }
    }

    byId('LibraryBack').addEventListener('click', backFromLibrary);
    byId('Back').addEventListener('click', backFromDetail);
    const cameraReset = byId('CameraReset');
    function resetCameraWithHaptic() {
      scene.resetCamera();
      const now = Date.now();
      if (now - lastCameraResetHapticAt > 120) {
        lastCameraResetHapticAt = now;
        triggerHaptic('tap');
      }
    }
    cameraReset.addEventListener('click', resetCameraWithHaptic);
    cameraReset.addEventListener('pointerup', event => {
      // A touch immediately after orbiting may deliver pointer events without a click.
      if (event.pointerType === 'touch' && doc.elementFromPoint(event.clientX, event.clientY) === cameraReset) {
        resetCameraWithHaptic();
      }
    });
    modes.forEach(button => button.addEventListener('click', () => {
      if (isCrossMode && crossPanelMode === 'blind' && !blindRevealed && button.dataset.formulaMode === 'demo') return;
      if (button.dataset.formulaMode !== mode) {
        triggerHaptic('tap');
        changeMode(button.dataset.formulaMode);
      }
    }));
    prev.addEventListener('click', () => stepBy(-1));
    next.addEventListener('click', () => stepBy(1));
    restart.addEventListener('click', () => {
      triggerHaptic('ready');
      navigate(0);
    });
    hint.addEventListener('click', () => {
      triggerHaptic('ready');
      hintVisible = true;
      syncGuide();
      render();
    });
    play.addEventListener('click', () => {
      triggerHaptic('tap');
      if (playing) {
        pause();
        return;
      }
      finishTurn();
      if (step === moves.length) showStep(0);
      playing = true;
      animateStep(step + 1);
    });
    doc.addEventListener('visibilitychange', () => {
      if (doc.hidden) {
        pause();
        finishTurn();
        pauseTrainerTimer();
      }
    });

    // ===== 公式抽测训练器：配置、抽题、轻计时与自评落盘 =====
    const Trainer = root.StarCubeFormulaTrainer || null;
    const trainerReady = !!(Trainer && hooks.trainer && typeof hooks.trainer.load === 'function' &&
      typeof hooks.trainer.record === 'function');
    const trainerSeriesNames = ['F2L', 'OLL', 'PLL', 'COLL', 'ZBLL'];
    const trainerStatusOptions = [['', '全部'], ['unlearned', '未学'], ['practicing', '练习中'], ['mastered', '已掌握']];
    const trainerRatingLabels = { good: '秒出', hard: '卡顿', forgot: '忘了' };
    const trainerConfig = { series: new Set(), status: '', favoritesOnly: false, randomAuf: false };
    const trainerTimer = { running: false, accumulated: 0, startedAt: 0, stoppedMs: null, frame: 0 };
    const trainerSeriesButtons = [];
    const trainerStatusButtons = [];
    let trainerSession = null;
    let trainerQuestion = null;
    let trainerScene = null;
    let trainerView = '2d';
    let trainerScrambleOpen = true;
    let trainerAnswerShown = false;
    let trainerRated = false;
    let trainerDemoReturn = false;
    let trainerSavedCollection = null;
    let trainerSavedSeriesButton = null;
    let trainerOrigin = { page: seriesIndex, focus: null };
    let trainerRevealAt = 0;
    let trainerPointerDownAt = 0;

    function armTrainerReveal() {
      trainerRevealAt = trainerNow();
    }

    // The dock re-lays out when the rating row appears, so the tap that caused it can land on a
    // control that just moved under the finger. Only a gesture that started after the change counts.
    function trainerGestureStale() {
      const stale = trainerPointerDownAt !== 0 && trainerPointerDownAt <= trainerRevealAt;
      trainerPointerDownAt = 0;
      return stale;
    }

    function restoreTrainerCollection() {
      if (!trainerSavedCollection) return;
      collection = trainerSavedCollection;
      selectedSeriesButton = trainerSavedSeriesButton;
      trainerSavedCollection = null;
      trainerSavedSeriesButton = null;
    }

    function trainerNow() {
      return root.performance && typeof root.performance.now === 'function' ? root.performance.now() : Date.now();
    }

    function showTrainerFeedback(message, invalid = false) {
      trainerFeedback.textContent = message || '';
      trainerFeedback.classList.toggle('is-error', !!invalid);
    }

    function trainerFilters() {
      const picked = trainerSeriesNames.filter(name => trainerConfig.series.has(name));
      const filters = {};
      if (picked.length && picked.length < trainerSeriesNames.length) filters.series = picked;
      if (trainerConfig.status) filters.status = trainerConfig.status;
      if (trainerConfig.favoritesOnly) filters.favoritesOnly = true;
      return filters;
    }

    function renderTrainerConfig() {
      if (!trainerReady) return;
      const picked = trainerConfig.series;
      for (const { button, name } of trainerSeriesButtons) {
        button.setAttribute('aria-pressed', String(name ? picked.has(name) : picked.size === 0));
      }
      for (const { button, value } of trainerStatusButtons) {
        button.setAttribute('aria-pressed', String(trainerConfig.status === value));
      }
      trainerFavorites.setAttribute('aria-pressed', String(trainerConfig.favoritesOnly));
      trainerAuf.setAttribute('aria-pressed', String(trainerConfig.randomAuf));
      const size = Trainer.filterPool(trainerFilters(), hooks.study.load()).length;
      trainerPool.classList.toggle('is-empty', size === 0);
      trainerPool.textContent = size
        ? '当前题池 ' + size + ' 条公式'
        : '当前筛选下没有可抽测的公式，放宽系列、状态或「仅收藏」后再试。';
      trainerStart.disabled = size === 0;
      trainerStart.textContent = size ? '开始抽测 · ' + size + ' 条' : '暂无可抽测公式';
    }

    function trainerElapsed() {
      return trainerTimer.accumulated + (trainerTimer.running ? trainerNow() - trainerTimer.startedAt : 0);
    }

    function formatTrainerMs(ms) {
      return ms === null || ms === undefined ? '—' : (ms / 1000).toFixed(2) + 's';
    }

    function renderTrainerTimer() {
      const timer = trainerTimer;
      const shown = timer.running ? trainerElapsed() : (timer.stoppedMs !== null ? timer.stoppedMs : timer.accumulated);
      trainerTime.textContent = (Math.max(0, shown) / 1000).toFixed(2);
      const state = timer.running ? 'running'
        : timer.stoppedMs !== null ? 'stopped'
        : timer.accumulated > 0 ? 'paused'
        : 'idle';
      trainerPad.setAttribute('data-state', state);
      trainerPadHint.textContent = state === 'running' ? '轻点停表'
        : state === 'stopped' ? '轻点重新计时'
        : state === 'paused' ? '已暂停 · 轻点继续'
        : '轻点开始计时';
    }

    function tickTrainerTimer() {
      trainerTimer.frame = 0;
      if (!trainerTimer.running) return;
      renderTrainerTimer();
      trainerTimer.frame = requestAnimationFrame(tickTrainerTimer);
    }

    function resetTrainerTimer() {
      const timer = trainerTimer;
      if (timer.frame) cancelAnimationFrame(timer.frame);
      timer.frame = 0;
      timer.running = false;
      timer.accumulated = 0;
      timer.startedAt = 0;
      timer.stoppedMs = null;
      trainerRating.hidden = true;
      trainerSkip.hidden = false;
      trainerStats.textContent = '';
      armTrainerReveal();
      renderTrainerTimer();
    }

    function startTrainerTimer() {
      const timer = trainerTimer;
      if (timer.running || !trainerQuestion) return;
      if (timer.stoppedMs !== null) {
        timer.accumulated = 0;
        timer.stoppedMs = null;
      }
      timer.startedAt = trainerNow();
      timer.running = true;
      triggerHaptic('ready');
      trainerRating.hidden = true;
      trainerSkip.hidden = true;
      trainerStats.textContent = '';
      showTrainerFeedback('');
      renderTrainerTimer();
      timer.frame = requestAnimationFrame(tickTrainerTimer);
    }

    function stopTrainerTimer() {
      const timer = trainerTimer;
      if (!timer.running) return;
      timer.accumulated = trainerElapsed();
      timer.running = false;
      timer.stoppedMs = Math.max(0, Math.round(timer.accumulated));
      if (timer.frame) cancelAnimationFrame(timer.frame);
      timer.frame = 0;
      triggerHaptic('tap');
      renderTrainerTimer();
      renderTrainerStats();
      trainerRating.hidden = false;
      armTrainerReveal();
    }

    function pauseTrainerTimer() {
      const timer = trainerTimer;
      if (!timer.running) return;
      timer.accumulated = trainerElapsed();
      timer.running = false;
      if (timer.frame) cancelAnimationFrame(timer.frame);
      timer.frame = 0;
      renderTrainerTimer();
    }

    function renderTrainerStats() {
      const question = trainerQuestion;
      if (!question || !trainerReady) {
        trainerStats.textContent = '';
        return;
      }
      const entry = hooks.trainer.load()[question.id];
      const report = Trainer.summarize(entry, Date.now());
      const timedAttempts = entry && Array.isArray(entry.recentAttempts)
        ? entry.recentAttempts.filter(item => item.ms > 0)
        : [];
      const avgMs = timedAttempts.length
        ? timedAttempts.reduce((sum, item) => sum + item.ms, 0) / timedAttempts.length
        : null;
      const bestMs = report.bestMs > 0
        ? report.bestMs
        : (timedAttempts.length ? Math.min(...timedAttempts.map(item => item.ms)) : null);
      const parts = [];
      if (trainerTimer.stoppedMs !== null) parts.push('本次 ' + formatTrainerMs(trainerTimer.stoppedMs));
      parts.push('历史 ' + report.count + ' 次');
      parts.push('近 5 次均值 ' + (avgMs !== null ? formatTrainerMs(avgMs) : '—'));
      parts.push('最佳 ' + (bestMs !== null ? formatTrainerMs(bestMs) : '—'));
      trainerStats.textContent = parts.join(' · ');
    }

    function trainerCaseTitle(question) {
      const item = series.find(entry => entry.name === question.series);
      return item ? caseName(item, question.name) : question.series + ' ' + question.name;
    }

    function showTrainerScene() {
      if (!trainerQuestion) return;
      if (!trainerScene) trainerScene = createScene(trainerOrbit);
      trainerScene.show(facelets(trainerQuestion.setupMoves), 'formulaColor');
    }

    function syncTrainerView() {
      const threeD = trainerView === '3d';
      trainerView2d.setAttribute('aria-pressed', String(!threeD));
      trainerView3d.setAttribute('aria-pressed', String(threeD));
      trainerPatternHost.hidden = threeD;
      trainerOrbit.hidden = !threeD;
      trainerStageCaption.hidden = !threeD;
    }

    function setTrainerView(view) {
      const next = view === '3d' ? '3d' : '2d';
      if (next === trainerView) return;
      trainerView = next;
      triggerHaptic('tap');
      syncTrainerView();
      if (trainerView === '3d') showTrainerScene();
    }

    function renderTrainerQuestion() {
      const question = trainerQuestion;
      if (!question) return;
      trainerRunTitle.textContent = trainerCaseTitle(question);
      const progress = coachRun ? coachRun.label + ' ' + (coachRun.total - coachRun.ids.length + 1) + '/' + coachRun.total + ' · ' : '';
      trainerMeta.textContent = progress + question.series + ' · ' + subsetLabel(question.subset) +
        (question.auf ? ' · 顶层预转 ' + question.auf : '');
      trainerPatternHost.replaceChildren(pattern(doc, facelets(question.setupMoves), question.series === 'F2L'));
      trainerScramble.textContent = question.setupMoves.join(' ');
      trainerScramble.hidden = !trainerScrambleOpen;
      trainerScrambleToggle.setAttribute('aria-expanded', String(trainerScrambleOpen));
      trainerScrambleToggle.textContent = trainerScrambleOpen ? '收起打乱' : '展开打乱';
      trainerAnswer.textContent = question.algorithm;
      trainerAnswer.hidden = !trainerAnswerShown;
      trainerAnswerToggle.setAttribute('aria-pressed', String(trainerAnswerShown));
      trainerAnswerToggle.textContent = trainerAnswerShown ? '隐藏答案' : '显示答案';
      syncTrainerView();
      if (trainerView === '3d') showTrainerScene();
    }

    function drawTrainerQuestion() {
      if (!trainerReady) return false;
      if (!trainerSession) trainerSession = Trainer.createSession();
      let question = null;
      try {
        question = trainerSession.draw({
          filters: coachRun ? { series: coachRun.series, ids: coachRun.ids } : trainerFilters(),
          study: hooks.study.load(),
          stats: hooks.trainer.load(),
          randomAuf: trainerConfig.randomAuf
        });
      } catch (err) {
        question = null;
      }
      if (!question) return false;
      trainerQuestion = question;
      trainerAnswerShown = false;
      trainerRated = false;
      resetTrainerTimer();
      showTrainerFeedback('');
      renderTrainerQuestion();
      const scroller = trainerRun.querySelector('.formula-scroll');
      if (scroller) scroller.scrollTop = 0;
      if (trainerCard.classList) {
        trainerCard.classList.remove('is-entering');
        void trainerCard.offsetWidth;
        trainerCard.classList.add('is-entering');
      }
      return true;
    }

    function nextTrainerQuestion(message) {
      if (!drawTrainerQuestion()) {
        exitTrainer();
        renderTrainerConfig();
        return;
      }
      if (message) showTrainerFeedback(message);
    }

    function rateTrainerQuestion(rating) {
      const question = trainerQuestion;
      if (!question || !trainerReady || trainerRated) return;
      const timed = trainerTimer.stoppedMs !== null;
      const ms = timed ? trainerTimer.stoppedMs : 0;
      // The store validates attempts strictly and explicitly accepts a null-prototype record,
      // so the write stays valid no matter which realm the caller builds the object in.
      const attempt = Object.create(null);
      attempt.ms = ms;
      attempt.rating = rating;
      attempt.at = Date.now();
      try {
        hooks.trainer.record(question.id, attempt);
      } catch (err) {
        showTrainerFeedback(err && err.code === 'INVALID_FORMULA_TRAINER' ? err.message : '本地存储写入失败，本次自评未保存。', true);
        return;
      }
      trainerRated = true;
      triggerHaptic('tap');
      if (typeof hooks.onTrainerChange === 'function') {
        try { hooks.onTrainerChange(); } catch (err) {}
      }
      if (coachRun) {
        coachRun.ids = coachRun.ids.filter(id => id !== question.id);
        if (!coachRun.ids.length) return finishCoachRun('本轮 ' + coachRun.total + ' 题已完成');
      }
      // The next draw clears the previous feedback, so the receipt is shown once the new question is up.
      nextTrainerQuestion('已记录：' + (trainerRatingLabels[rating] || rating) + (timed ? ' ' + formatTrainerMs(ms) : '（未计时）'));
    }

    function openTrainerSetup(originPage, originFocus, presetSeries) {
      pauseTrainerTimer();
      trainerDemoReturn = false;
      trainerOrigin = { page: originPage === library ? library : seriesIndex, focus: originFocus || null };
      if (presetSeries) trainerConfig.series = new Set([presetSeries]);
      renderTrainerConfig();
      showPage(trainerSetup, trainerSetupTitle);
    }

    function startTrainerRun() {
      if (!trainerReady || trainerStart.disabled) return;
      if (!drawTrainerQuestion()) {
        renderTrainerConfig();
        return;
      }
      showPage(trainerRun, trainerRunTitle);
    }

    function exitTrainer() {
      pauseTrainerTimer();
      restoreTrainerCollection();
      trainerQuestion = null;
      trainerDemoReturn = false;
      if (coachRun) return finishCoachRun();
      const target = trainerOrigin.page === library ? library : seriesIndex;
      if (target === library && listStudy !== studyEntries) filterCases(visible);
      showPage(target, trainerOrigin.focus || (target === library ? libraryTitle : seriesTitle));
    }

    // A prescription is a finite set of cases. Keep the user's regular quiz filters intact.
    function startCoachRun(action) {
      pause();
      finishTurn();
      restoreTrainerCollection();
      trainerDemoReturn = false;
      trainerQuestion = null;
      if (action.type === 'cross' && CrossSolver && [3, 4, 5, 6].includes(action.moves)) {
        openCross('', crossSeriesButton, action.moves);
        return true;
      }
      if (!trainerReady || action.type !== 'formula' || !Array.isArray(action.filters?.ids)) return false;
      const ids = Trainer.filterPool(action.filters, hooks.study.load()).map(item => item.id);
      if (!ids.length) return false;
      isCrossMode = false;
      const labels = { due: '待复习', weak: '薄弱项', practicing: '练习中' };
      coachRun = { ids, total: ids.length, series: action.filters.series, label: labels[action.mode] || '今日训练' };
      if (!drawTrainerQuestion()) {
        coachRun = null;
        return false;
      }
      trainerRunBack.textContent = '← 返回今日训练';
      showPage(trainerRun, trainerRunTitle);
      return true;
    }

    function finishCoachRun(message) {
      coachRun = null;
      trainerQuestion = null;
      trainerRunBack.textContent = '← 返回';
      showPage(seriesIndex, seriesTitle);
      if (hooks.onCoachReturn) hooks.onCoachReturn(message);
    }

    function openTrainerDemo() {
      const question = trainerQuestion;
      if (!question) return;
      const item = series.find(entry => entry.name === question.series);
      if (!item) return;
      pauseTrainerTimer();
      triggerHaptic('tap');
      trainerSavedCollection = collection || null;
      trainerSavedSeriesButton = selectedSeriesButton || null;
      collection = item;
      trainerDemoReturn = true;
      const noteKey = item.name === 'COLL' ? 'COLL ' + question.name : question.name;
      const catalogEntry = (catalog[item.name] || []).find(([entryName]) => entryName === question.name);
      openCase({
        id: question.id,
        name: caseName(item, question.name),
        recognize: recognition[noteKey] || subsetLabel(question.subset) + ' · ' + item.description,
        defaultAlgorithm: catalogEntry ? catalogEntry[2] : question.algorithm,
        completion: item.completion
      });
      byId('Back').textContent = '← 返回抽测';
    }

    if (trainerReady) {
      const allChip = element(doc, 'button', 'trainer-chip', '全部');
      allChip.type = 'button';
      allChip.addEventListener('click', () => {
        trainerConfig.series.clear();
        triggerHaptic('tap');
        renderTrainerConfig();
      });
      trainerSeriesHost.append(allChip);
      trainerSeriesButtons.push({ button: allChip, name: '' });
      for (const name of trainerSeriesNames) {
        const chip = element(doc, 'button', 'trainer-chip', name);
        chip.type = 'button';
        chip.addEventListener('click', () => {
          if (trainerConfig.series.has(name)) trainerConfig.series.delete(name);
          else trainerConfig.series.add(name);
          if (trainerConfig.series.size === trainerSeriesNames.length) trainerConfig.series.clear();
          triggerHaptic('tap');
          renderTrainerConfig();
        });
        trainerSeriesHost.append(chip);
        trainerSeriesButtons.push({ button: chip, name });
      }
      for (const [value, label] of trainerStatusOptions) {
        const chip = element(doc, 'button', 'trainer-chip', label);
        chip.type = 'button';
        chip.addEventListener('click', () => {
          trainerConfig.status = value;
          triggerHaptic('tap');
          renderTrainerConfig();
        });
        trainerStatusHost.append(chip);
        trainerStatusButtons.push({ button: chip, value });
      }
      trainerFavorites.addEventListener('click', () => {
        trainerConfig.favoritesOnly = !trainerConfig.favoritesOnly;
        triggerHaptic('tap');
        renderTrainerConfig();
      });
      trainerAuf.addEventListener('click', () => {
        trainerConfig.randomAuf = !trainerConfig.randomAuf;
        triggerHaptic('tap');
        renderTrainerConfig();
      });
      trainerStart.addEventListener('click', () => {
        triggerHaptic('tap');
        startTrainerRun();
      });
      if (trainerSetupBack) trainerSetupBack.addEventListener('click', exitTrainer);
      if (trainerRunBack) trainerRunBack.addEventListener('click', exitTrainer);
      trainerView2d.addEventListener('click', () => setTrainerView('2d'));
      trainerView3d.addEventListener('click', () => setTrainerView('3d'));
      if (trainerCameraReset) trainerCameraReset.addEventListener('click', () => {
        if (trainerScene) trainerScene.resetCamera();
        triggerHaptic('tap');
      });
      trainerScrambleToggle.addEventListener('click', () => {
        trainerScrambleOpen = !trainerScrambleOpen;
        triggerHaptic('tap');
        renderTrainerQuestion();
      });
      trainerAnswerToggle.addEventListener('click', () => {
        trainerAnswerShown = !trainerAnswerShown;
        triggerHaptic('tap');
        renderTrainerQuestion();
      });
      trainerDemo.addEventListener('click', openTrainerDemo);
      const padDown = event => {
        if (event && typeof event.preventDefault === 'function') event.preventDefault();
        if (trainerTimer.running) stopTrainerTimer();
        else startTrainerTimer();
      };
      trainerPad.addEventListener('pointerdown', padDown);
      trainerPad.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
          event.preventDefault();
          padDown(event);
        }
      });
      trainerSkip.addEventListener('click', () => {
        if (trainerTimer.running) return;
        triggerHaptic('tap');
        trainerRating.hidden = false;
        trainerSkip.hidden = true;
        trainerStats.textContent = '未计时：自评只记录熟练度，不计入用时。';
        armTrainerReveal();
      });
      trainerRun.addEventListener('pointerdown', () => { trainerPointerDownAt = trainerNow(); }, true);
      for (const [rating, button] of trainerRatings) {
        if (!button) continue;
        button.addEventListener('click', () => {
          if (trainerGestureStale()) return;
          rateTrainerQuestion(rating);
        });
      }
      if (trainerEntry) trainerEntry.addEventListener('click', () => {
        triggerHaptic('tap');
        openTrainerSetup(seriesIndex, trainerEntry, '');
      });
      if (trainerLibraryEntry) trainerLibraryEntry.addEventListener('click', () => {
        triggerHaptic('tap');
        openTrainerSetup(library, trainerLibraryEntry, collection && !collection.isCrossSolver ? collection.name : '');
      });
    } else {
      if (trainerEntry) trainerEntry.hidden = true;
      if (trainerLibraryEntry) trainerLibraryEntry.hidden = true;
    }

    return {
      pause() { pause(); finishTurn(); },
      startCoachRun,
      openCross(scrambleText) { openCross(scrambleText, crossSeriesButton); },
      back() {
        if (!trainerRun.hidden || !trainerSetup.hidden) {
          exitTrainer();
          return true;
        }
        if (!detail.hidden) {
          if (!isCrossMode && !customForm.hidden) {
            showStudyFeedback('');
            setEditing(false, true);
          } else backFromDetail();
        } else if (!library.hidden) backFromLibrary();
        else return false;
        return true;
      },
      refreshStudy,
      syncSkin,
      focus() {
        const heading = !seriesIndex.hidden ? seriesTitle
          : !library.hidden ? libraryTitle
          : !trainerSetup.hidden ? trainerSetupTitle
          : !trainerRun.hidden ? trainerRunTitle
          : title;
        heading.focus({ preventScroll: true });
      }
    };
  }

  root.StarCubeFormulas = { create, createScene };
})(window);
