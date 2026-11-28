(function (root) {
  'use strict';

  const { faces, solved, apply, describe, inverse } = root.StarCubeFormulaMoves;
  const catalog = root.StarCubeFormulaCatalog;
  const CrossSolver = root.StarCubeCrossSolver || null;
  const sune = "R U R' U R U2 R'";
  const ua = "R U' R U R U R U' R' U' R2";
  const complete = '顶层已完成，魔方已复原。';
  const pageSize = 24;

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

  function createScene(host) {
    const doc = host.ownerDocument;
    const cube = element(doc, 'div', 'formula-cube');
    const layer = element(doc, 'div', 'formula-rotating-layer');
    const pieces = [];
    const surfaces = [];
    cube.setAttribute('aria-hidden', 'true');
    cube.append(layer);
    host.append(cube);

    for (let x = -1; x <= 1; x++) {
      for (let y = -1; y <= 1; y++) {
        for (let z = -1; z <= 1; z++) {
          if (x === 0 && y === 0 && z === 0) continue;
          const node = element(doc, 'div', 'formula-piece');
          const coords = [x, y, z].map(value => 'calc(var(--cube-unit) * ' + value + ')');
          node.style.transform = 'translate3d(' + coords.join(',') + ')';
          const sides = {};
          for (const [letter, face] of Object.entries(faces)) {
            const side = element(doc, 'div', 'formula-face');
            side.style.setProperty('--face-tilt', face.tilt);
            sides[letter] = side;
            node.append(side);
          }
          pieces.push({ x, y, z, node, sides });
          cube.append(node);
        }
      }
    }
    for (const [letter, face] of Object.entries(faces)) {
      for (let i = 0; i < 9; i++) {
        const [x, y, z] = face.position(Math.floor(i / 3), i % 3);
        const piece = pieces.find(candidate => candidate.x === x && candidate.y === y && candidate.z === z);
        const sticker = element(doc, 'span', 'formula-sticker');
        piece.sides[letter].append(sticker);
        surfaces.push(sticker);
      }
    }

    let pitch, yaw, drag;
    function orbit() {
      pitch = Math.max(-78, Math.min(78, pitch));
      cube.style.transform = 'rotateX(' + pitch + 'deg) rotateY(' + yaw + 'deg)';
    }
    function resetCamera() {
      pitch = -27;
      yaw = -34;
      orbit();
    }
    resetCamera();
    host.addEventListener('pointerdown', event => {
      if (event.button !== 0 || drag) return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, pitch, yaw };
      host.setPointerCapture(event.pointerId);
    });
    host.addEventListener('pointermove', event => {
      if (drag?.id !== event.pointerId) return;
      yaw = drag.yaw + (event.clientX - drag.x) * 0.55;
      pitch = drag.pitch - (event.clientY - drag.y) * 0.55;
      orbit();
    });
    function stopDrag(event) {
      if (drag?.id === event.pointerId) drag = null;
    }
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(type => host.addEventListener(type, stopDrag));
    host.addEventListener('keydown', event => {
      const turns = { ArrowLeft: [0, -12], ArrowRight: [0, 12], ArrowUp: [-12, 0], ArrowDown: [12, 0] };
      const turn = turns[event.key];
      if (!turn) return;
      event.preventDefault();
      pitch += turn[0];
      yaw += turn[1];
      orbit();
    });

    function show(facelets, colorAttr) {
      for (const piece of pieces) {
        if (piece.node.parentNode === layer) cube.append(piece.node);
      }
      layer.style.transform = '';
      const useCubeColor = colorAttr === 'cubeColor';
      surfaces.forEach((node, index) => {
        if (useCubeColor) {
          delete node.dataset.formulaColor;
          node.dataset.cubeColor = facelets[index];
        } else {
          delete node.dataset.cubeColor;
          node.dataset.formulaColor = facelets[index];
        }
      });
    }

    function rotate(move, progress) {
      if (!layer.firstChild) {
        for (const piece of pieces) {
          if (move.layers.includes(piece[move.axis.toLowerCase()])) layer.append(piece.node);
        }
      }
      layer.style.transform = 'rotate' + move.axis + '(' + (move.degrees * progress) + 'deg)';
    }

    return { show, rotate, resetCamera };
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
    const noMatches = byId('NoMatches');
    const count = byId('Count');
    const more = byId('More');
    const detail = byId('Detail');
    const pages = [seriesIndex, library, detail];
    const title = byId('Title');
    const description = byId('Description');
    const orbitHelp = byId('OrbitHelp');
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
    const reducedMotion = root.matchMedia('(prefers-reduced-motion: reduce)');
    let selectedSeriesButton, crossSeriesButton, collection, selected, scene, mode, moves, states, buttons, step;
    let isCrossMode = false;
    let crossAllResult = null;
    let crossSelectedColor = 'auto';
    let crossSelectedSolution = 0;
    let filtered = [];
    let visible = 0;
    let turn = null;
    let playing = false;
    let delay = 0;
    let hintVisible = false;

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
      render();
    }

    function finishTurn() {
      if (!turn) return;
      cancelAnimationFrame(turn.frame);
      const to = turn.to;
      turn = null;
      showStep(to);
    }

    function pause() {
      clearTimeout(delay);
      playing = false;
      if (moves) render();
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
      if (index >= 0 && index <= moves.length) animateStep(index);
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
        button.addEventListener('click', () => navigate(index + 1));
        return button;
      });
      movesList.replaceChildren(...buttons);
      modes.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.formulaMode === mode)));
      showStep(0);
    }

    function showPage(page, focus) {
      pages.forEach(panel => { panel.hidden = panel !== page; });
      root.scrollTo(0, 0);
      if (focus && typeof focus.focus === 'function') focus.focus();
    }

    function openCase(entry) {
      isCrossMode = false;
      if (crossBar) crossBar.hidden = true;
      if (!scene) scene = createScene(byId('Orbit'));
      scene.resetCamera();
      title.textContent = entry.name;
      description.textContent = entry.recognize;
      if (orbitHelp) orbitHelp.innerHTML = '起始朝向 · 顶黄 / 前绿<br>拖动或按方向键查看';
      byId('Back').textContent = '← 返回 ' + collection.name;
      selected = entry;
      changeMode('demo');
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
        orbitHelp.innerHTML = 'Cross 朝向 · ' + res.label + '（' + res.orientation + '）<br>拖动或按方向键查看';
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
          crossSelectedSolution = idx;
          renderCrossSolutionsBar();
          applyCrossSelection();
        });
        return btn;
      });
      crossSolutions.replaceChildren(...solButtons);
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

    function openCross(scrambleText, triggerButton) {
      if (!CrossSolver) return;
      isCrossMode = true;
      collection = series[0];
      selectedSeriesButton = triggerButton || crossSeriesButton || null;
      if (crossBar) crossBar.hidden = false;
      if (!scene) scene = createScene(byId('Orbit'));
      scene.resetCamera();
      byId('Back').textContent = '← 返回公式系列';
      mode = 'demo';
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
      showPage(detail, title);
    }

    function caseCard([name, subset, algorithm]) {
      const moves = algorithm.split(' ');
      // F2L, OLL and COLL deliberately end at the next practice stage.
      const setup = setupMoves(collection, moves);
      const title = caseName(collection, name);
      const subsetText = subsetLabel(subset);
      const button = element(doc, 'button', 'formula-case');
      const label = doc.createElement('span');
      const arrow = element(doc, 'span', '', '›');
      arrow.setAttribute('aria-hidden', 'true');
      label.append(
        element(doc, 'strong', 'formula-case-name', title),
        element(doc, 'span', 'formula-case-meta', subsetText + ' · ' + moves.length + ' 步')
      );
      button.type = 'button';
      button.append(pattern(doc, facelets(setup), collection.name === 'F2L'), label, arrow);
      const noteKey = collection.name === 'COLL' ? 'COLL ' + name : name;
      const exercise = { name: title, recognize: recognition[noteKey] || subsetText + ' · ' + collection.description,
        moves, setup, button, completion: collection.completion };
      button.addEventListener('click', () => openCase(exercise));
      return button;
    }

    function showMore() {
      const batch = filtered.slice(visible, visible + pageSize);
      caseList.append(...batch.map(caseCard));
      visible += batch.length;
      count.textContent = '显示 ' + visible + ' / ' + filtered.length + ' 条';
      noMatches.hidden = filtered.length > 0;
      more.hidden = visible >= filtered.length;
    }

    function filterCases() {
      const query = searchKey(search.value);
      filtered = catalog[collection.name].filter(([name, subset]) =>
        (!group.value || groupKey(collection, subset) === group.value) &&
        searchKey(caseName(collection, name) + ' ' + subset + ' ' + subsetLabel(subset)).includes(query)
      );
      caseList.replaceChildren();
      visible = 0;
      showMore();
    }

    function openSeries(chosen, button) {
      isCrossMode = false;
      collection = chosen;
      selectedSeriesButton = button;
      libraryTitle.textContent = collection.name + ' · ' + collection.title;
      byId('LibraryDescription').textContent = collection.description;
      search.value = '';
      const all = element(doc, 'option', '', '全部分组');
      all.value = '';
      group.replaceChildren(all);
      const keys = new Set(catalog[collection.name].map(([, subset]) => groupKey(collection, subset)));
      for (const key of keys) {
        const option = element(doc, 'option', '', subsetLabel(key));
        option.value = key;
        group.append(option);
      }
      group.value = '';
      filterCases();
      showPage(library, libraryTitle);
    }

    for (const item of series) {
      const button = element(doc, 'button', 'formula-series-card');
      const text = doc.createElement('span');
      text.append(
        element(doc, 'strong', 'formula-series-name', item.title),
        element(doc, 'span', 'formula-series-description', item.description)
      );
      const metaLabel = item.isCrossSolver ? item.metaText : (catalog[item.name].length + ' 条');
      const meta = element(doc, 'span', 'formula-series-meta', metaLabel);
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

    if (crossSolveBtn && crossScrambleInput) {
      crossSolveBtn.addEventListener('click', () => solveCrossScramble(crossScrambleInput.value, true));
      crossScrambleInput.addEventListener('keydown', event => {
        if (event.key === 'Enter') {
          event.preventDefault();
          solveCrossScramble(crossScrambleInput.value, true);
        }
      });
    }
    if (crossUseCurrentBtn) {
      crossUseCurrentBtn.addEventListener('click', () => {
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
        if (typeof hooks.copyText === 'function') {
          hooks.copyText(copyText, '已复制 Cross 解法');
        } else if (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText) {
          root.navigator.clipboard.writeText(copyText).catch(() => {});
        }
      });
    }

    search.addEventListener('input', filterCases);
    group.addEventListener('change', filterCases);
    more.addEventListener('click', () => {
      const firstNew = visible;
      showMore();
      caseList.children[firstNew]?.focus();
    });
    byId('LibraryBack').addEventListener('click', () => showPage(seriesIndex, selectedSeriesButton));
    byId('Back').addEventListener('click', () => {
      pause();
      finishTurn();
      if (isCrossMode) {
        isCrossMode = false;
        showPage(seriesIndex, selectedSeriesButton || crossSeriesButton);
      } else {
        showPage(library, selected.button);
      }
    });
    const cameraReset = byId('CameraReset');
    cameraReset.addEventListener('click', () => scene.resetCamera());
    cameraReset.addEventListener('pointerup', event => {
      // A touch immediately after orbiting may deliver pointer events without a click.
      if (event.pointerType === 'touch' && doc.elementFromPoint(event.clientX, event.clientY) === cameraReset) {
        scene.resetCamera();
      }
    });
    modes.forEach(button => button.addEventListener('click', () => {
      if (button.dataset.formulaMode !== mode) changeMode(button.dataset.formulaMode);
    }));
    prev.addEventListener('click', () => stepBy(-1));
    next.addEventListener('click', () => stepBy(1));
    restart.addEventListener('click', () => navigate(0));
    hint.addEventListener('click', () => { hintVisible = true; render(); });
    play.addEventListener('click', () => {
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
      }
    });

    return {
      pause() { pause(); finishTurn(); },
      openCross(scrambleText) { openCross(scrambleText, crossSeriesButton); },
      syncSkin,
      focus() {
        const heading = !seriesIndex.hidden ? seriesTitle : !library.hidden ? libraryTitle : title;
        heading.focus({ preventScroll: true });
      }
    };
  }

  root.StarCubeFormulas = { create, createScene };
})(window);
