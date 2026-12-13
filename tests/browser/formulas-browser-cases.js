(async () => {
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  try {
    targetId = (await cdp('Target.createTarget', { url: 'about:blank' }, null)).targetId;
    active = (await cdp('Target.attachToTarget', { targetId, flatten: true }, null)).sessionId;
    await cdp('Page.enable');
    await cdp('Runtime.enable');
    await cdp('Network.enable');
    await cdp('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    await cdp('Page.navigate', { url });
    await ready();
    // Begin from a known store and settings; the profile may have served other suites before.
    await reset([], true);
    await viewport(1280, 800);
    const before = await state();
    const seriesButton = index => '#formulaSeriesList button:nth-child(' + index + ')';
    const caseButton = index => '#formulaCases .formula-case:nth-child(' + index + ')';
    const modeButton = mode => '[data-formula-mode="' + mode + '"]';
    const moveButton = index => '#formulaMoves button:nth-child(' + index + ')';
    const settled = `document.querySelector('#formulaStepDetail').textContent.startsWith('下一步')`;
    // The canvas cube exposes its state on the scene and on data attributes of the canvas.
    const canvas = `document.querySelector('#formulaOrbit canvas')`;
    const scene = expression => `document.querySelector('#formulaOrbit').starCubeScene.inspect().${expression}`;
    const angleExpression = `Number(${canvas}.dataset.turnAngle)`;
    const turning = count => `Number(${canvas}.dataset.turnPieces) === ${count}`;
    const camera = () => ev(scene('camera.join(",")'));
    const cameraExpression = scene('camera.join(",")');
    const coords = position => position.split(',').map(Number);
    const UP = '0,-1,0';
    const caseCount = () => ev(`document.querySelector('#formulaCases').childElementCount`);
    const selectGroup = value => ev(`(() => {
      const select = document.querySelector('#formulaGroup');
      select.value = ${JSON.stringify(value)};
      select.dispatchEvent(new Event('change', {bubbles:true}));
    })()`);
    const searchFor = value => ev(`(() => {
      const input = document.querySelector('#formulaSearch');
      input.value = ${JSON.stringify(value)};
      input.dispatchEvent(new Event('input', {bubbles:true}));
    })()`);

    // Every piece as [position, [[outward normal, colour], ...]] in a stable order.
    function sceneState() {
      return ev(`(() => {
        const pieces = new Map();
        for (const sticker of ${scene('stickers')}) {
          const key = sticker.position.join(',');
          if (!pieces.has(key)) pieces.set(key, []);
          pieces.get(key).push([sticker.normal.join(','), sticker.color]);
        }
        return [...pieces].sort((a, b) => a[0].localeCompare(b[0]));
      })()`);
    }
    // Device pixel under the centre of a sticker on the canvas, as [r, g, b].
    const stickerPixel = index => ev(`(() => {
      const canvas = ${canvas};
      const [x, y] = ${scene(`stickers[${index}].screen`)};
      const scale = canvas.width / canvas.getBoundingClientRect().width;
      return [...canvas.getContext('2d').getImageData(Math.round(x * scale), Math.round(y * scale), 1, 1).data].slice(0, 3);
    })()`);

    await check('offline-series-index-pll-library-and-animated-turn', async () => {
      await click('#navFormulas');
      const series = await ev(`Array.from(document.querySelectorAll('.formula-series-code'), node => node.textContent)`);
      assert.deepEqual(series, ['Cross', 'F2L', 'OLL', 'PLL', 'COLL', 'ZBLL']);
      assert.equal(await ev(`document.querySelector('#formulaLibrary').hidden`), true);
      await wait(180);
      await shot('desktop-series');
      await click(seriesButton(4));
      assert.equal(await ev(`document.querySelector('#formulaLibraryTitle').textContent`), 'PLL · 顶层换位');
      assert.equal(await caseCount(), 21);
      assert.equal(await ev('navigator.onLine'), false);
      await wait(180);
      await shot('desktop-library');
      await click('#formulaSearch');
      await cdp('Input.insertText', {text:'T Perm'});
      assert.equal(await caseCount(), 1);
      await click(caseButton(1));
      assert.equal(await ev(`document.querySelector('#formulaTitle').textContent`), 'T Perm');
      assert.equal(await ev(scene('stickers.length')), 54);
      assert.equal(await ev(`document.querySelectorAll('#formulaOrbit canvas').length`), 1, 'The cube is one canvas instead of layered DOM');
      assert.equal(await ev(`document.querySelectorAll('.formula-piece,.formula-sticker,.formula-rotating-layer').length`), 0, 'No compositor 3D layers remain');
      const initial = await sceneState();
      await until(`${canvas}.dataset.guide === 'X:1:1'`, active, 5000);
      const [front, top] = [await stickerPixel(22), await stickerPixel(4)];
      assert.ok(front[1] > 140 && front[1] > front[0] + 70 && front[1] > front[2] + 25, 'Front centre is painted green: ' + front);
      assert.ok(top[0] > 200 && top[1] > 170 && top[2] < 110, 'Top centre is painted yellow: ' + top);
      assert.equal(await ev(`document.querySelector('.formula-turn-badge.is-visible .formula-turn-badge-token').textContent`), 'R', 'The badge names the move the arrow describes');
      await wait(300);
      await shot('desktop-detail');
      await click('#formulaNext');
      await until(`${turning(9)} && ${angleExpression} > 15`);
      const angle = await ev(angleExpression);
      assert.ok(angle > 15 && angle < 90, 'Right layer rotates clockwise through an intermediate angle');
      await until(settled);
      const firstStep = await sceneState();
      assert.notDeepEqual(firstStep, initial);
      await click('#formulaPrev');
      await until(settled);
      assert.deepEqual(await sceneState(), initial);
      await click(moveButton(1));
      assert.deepEqual(await sceneState(), firstStep);
      await click('#formulaPlay');
      await until(`document.querySelector('#formulaPlay').textContent === '暂停'`);
      await click('#formulaPlay');
      await until(settled);
      const paused = await sceneState();
      await wait(600);
      assert.deepEqual(await sceneState(), paused);
      await click('#formulaBack');
      assert.equal(await ev('document.activeElement.className'), 'formula-case');
      return { series, pllCount: 21, sampledAngle: angle, stickers: 54 };
    });

    await check('wide-slice-and-whole-cube-turns-animate-the-correct-layers', async () => {
      for (const [query, pieceCount, mark] of [['Nb Perm', 17, 'Rw'], ['H Perm', 8, 'M'], ['Aa Perm', 26, 'x']]) {
        await searchFor(query);
        assert.equal(await caseCount(), 1);
        await click(caseButton(1));
        assert.match(await ev(`document.querySelector('#formulaStepDetail').textContent`), new RegExp(mark));
        await click('#formulaNext');
        await until(turning(pieceCount));
        await until(settled);
        await click('#formulaBack');
      }
      return { animatedPieces: [17, 8, 26] };
    });

    await check('four-pll-cases-solve-and-setup-matches-practice', async () => {
      if (await ev(`!document.querySelector('#formulaDetail').hidden`)) await click('#formulaBack');
      await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
      const counts = [];
      for (const name of ['T Perm', 'Jb Perm', 'Y Perm', 'Ua Perm']) {
        await searchFor(name);
        await click(caseButton(1));
        const initial = await sceneState();
        const count = await ev(`document.querySelector('#formulaMoves').childElementCount`);
        counts.push(count);
        await click(moveButton(count));
        const solved = await sceneState();
        assert.notDeepEqual(solved, initial);
        const faces = new Map();
        for (const [, sides] of solved) {
          for (const [orientation, color] of sides) {
            if (!color) continue;
            if (!faces.has(orientation)) faces.set(orientation, []);
            faces.get(orientation).push(color);
          }
        }
        assert.equal(faces.size, 6);
        assert.equal(new Set([...faces.values()].map(colors => colors[0])).size, 6);
        for (const colors of faces.values()) {
          assert.equal(colors.length, 9);
          assert.equal(new Set(colors).size, 1);
        }
        initial.forEach(([position, sides], i) => {
          const [, y] = coords(position);
          if (y !== -1) assert.deepEqual(sides, solved[i][1], 'Lower layers are already solved in a PLL case');
          const topSticker = sides.find(([orientation]) => orientation === UP)?.[1];
          if (topSticker) assert.equal(topSticker, 'U', 'Top face starts with a single color');
        });
        await click(modeButton('setup'));
        assert.deepEqual(await sceneState(), solved);
        await click(moveButton(count));
        assert.deepEqual(await sceneState(), initial);
        await click(modeButton('practice'));
        assert.deepEqual(await sceneState(), initial);
        assert.equal(await ev(`document.querySelector('#formulaMoves').hidden`), true);
        await click('#formulaHint');
        assert.match(await ev(`document.querySelector('#formulaStepDetail').textContent`), /^下一步 [URFDLB]/);
        await click('#formulaNext');
        assert.match(await ev(`document.querySelector('#formulaStepDetail').textContent`), /^做完一步后/);
        await click('#formulaBack');
      }
      return { counts };
    });

    await check('each-series-has-a-practice-case-with-the-correct-goal', async () => {
      await click('#formulaLibraryBack');
      assert.equal(await ev(`document.activeElement.querySelector('.formula-series-code').textContent`), 'PLL');
      const examples = [[2, 'F2L', '右前槽插入'], [3, 'OLL', 'OLL27'], [5, 'COLL', 'COLL H 1'], [6, 'ZBLL', 'ZBLL 472']];
      for (const [index, name, query] of examples) {
        await click(seriesButton(index));
        assert.match(await ev(`document.querySelector('#formulaLibraryTitle').textContent`), new RegExp('^' + name));
        if (name === 'ZBLL') {
          assert.equal(await caseCount(), 24);
          assert.match(await ev(`document.querySelector('#formulaCount').textContent`), /24 \/ 472/);
          await click('#formulaMore');
          assert.equal(await caseCount(), 48);
          await selectGroup('T');
          assert.match(await ev(`document.querySelector('#formulaCount').textContent`), /24 \/ 72/);
          await searchFor(query);
          assert.equal(await caseCount(), 0);
          assert.equal(await ev(`document.querySelector('#formulaNoMatches').hidden`), false);
          await selectGroup('');
        } else {
          await searchFor(query);
        }
        assert.equal(await caseCount(), 1);
        await click(caseButton(1));
        const start = await sceneState();
        const length = await ev(`document.querySelector('#formulaMoves').childElementCount`);
        await click(moveButton(length));
        const finish = await sceneState();
        await click(modeButton('setup'));
        const solved = await sceneState();
        const setupLength = await ev(`document.querySelector('#formulaMoves').childElementCount`);
        await click(moveButton(setupLength));
        assert.deepEqual(await sceneState(), start);
        await click(modeButton('practice'));
        assert.deepEqual(await sceneState(), start);
        assert.notDeepEqual(finish, start);
        if (name === 'ZBLL') {
          assert.deepEqual(finish, solved);
        } else {
          assert.notDeepEqual(finish, solved, name + ' ends before the full cube is solved');
          finish.forEach(([position, sides], i) => {
            const [x, y, z] = coords(position);
            if (y !== -1 || (name === 'COLL' && x !== 0 && z !== 0)) {
              assert.deepEqual(sides, solved[i][1], 'Resolved pieces in ' + name);
            }
            const topColor = sides.find(([orientation]) => orientation === UP)?.[1];
            if (topColor && (name === 'OLL' || name === 'COLL')) assert.equal(topColor, 'U');
          });
        }
        await click('#formulaBack');
        await click('#formulaLibraryBack');
        assert.equal(await ev(`document.activeElement.querySelector('.formula-series-code').textContent`), name);
      }
      return { checkedSeries: examples.map(([, name]) => name) };
    });

    await check('cross-solver-3d-demonstration-and-cube-skin-switch', async () => {
      await click('#navFormulas');
      await click(seriesButton(1));
      assert.equal(await ev(`document.querySelector('#formulaCrossBar').hidden`), false);
      await ev(`(() => {
        const input = document.querySelector('#crossScrambleInput');
        input.value = "R U' F2 D L' B2 R2 U F";
      })()`);
      await click('#crossSolveBtn');
      const colorCount = await ev(`document.querySelector('#crossColorBar').childElementCount`);
      assert.equal(colorCount, 7);
      assert.match(await ev(`document.querySelector('#formulaTitle').textContent`), /Cross · .*十字（\d+ 步最优）/);
      assert.match(await ev(scene('facelets')), /^[WYGBRO]{54}$/, 'Cross shows WCA face colours');
      assert.equal(await ev(scene('colorAttr')), 'cubeColor');
      await ev(`(() => {
        const select = document.querySelector('#formulaSkinSelect');
        select.value = 'stickerless';
        select.dispatchEvent(new Event('change', {bubbles:true}));
      })()`);
      assert.equal(await ev(`document.documentElement.dataset.cubeSkin`), 'stickerless');
      const moveCount = await ev(`document.querySelector('#formulaMoves').childElementCount`);
      if (moveCount > 0) {
        await click(moveButton(moveCount));
        assert.match(await ev(`document.querySelector('#formulaStepDetail').textContent`), /底层十字已完成/);
      }
      await click('#formulaBack');
      assert.equal(await ev(`document.querySelector('#formulaSeriesIndex').hidden`), false);
      return { colorCount, skin: 'stickerless', moveCount };
    });

    await check('step-guide-names-the-move-and-stays-hidden-in-blind-practice', async () => {
      await cdp('Emulation.setEmulatedMedia', { features: [] });
      if (await ev(`!document.querySelector('#formulaDetail').hidden`)) await click('#formulaBack');
      if (await ev(`!document.querySelector('#formulaLibrary').hidden`)) await click('#formulaLibraryBack');
      await viewport(1280, 800);
      await click(seriesButton(4));
      await searchFor('T Perm');
      await click(caseButton(1));
      await until(`${canvas}.dataset.guide === 'X:1:1'`, active, 5000);
      const badge = () => ev(`document.querySelector(".formula-turn-badge.is-visible .formula-turn-badge-token")?.textContent || ""`);
      assert.equal(await badge(), 'R');
      await click('#formulaNext');
      await until(`${turning(9)} && ${angleExpression} > 10 && ${angleExpression} < 90`, active, 5000);
      assert.equal(await ev(`${canvas}.dataset.guide`), 'X:1:1', 'The turning layer stays lit while it moves');
      assert.equal(await badge(), 'R');
      await click('#formulaPrev');
      await until(`${settled} && ${canvas}.dataset.guide === 'X:1:1'`);
      assert.equal(await badge(), 'R', 'Going back a step points at the same move again');
      await click(moveButton(1));
      await until(`${canvas}.dataset.guide === 'Y:-1:-1'`, active, 5000);
      assert.equal(await badge(), 'U', 'The guide moves on to the next move');
      await click(modeButton('practice'));
      assert.equal(await ev(`${canvas}.dataset.guide`), '', 'Blind practice shows no direction cue');
      assert.equal(await badge(), '', 'and names no move');
      await click('#formulaNext');
      await until(`${turning(9)} && ${angleExpression} > 10`, active, 5000);
      assert.equal(await ev(`${canvas}.dataset.guide`), '', 'The turn itself stays unguided');
      await until(`${canvas}.dataset.turnAngle === ''`);
      await click('#formulaHint');
      await until(`${canvas}.dataset.guide === 'Y:-1:-1'`, active, 5000);
      assert.equal(await badge(), 'U', 'Asking for a hint lights up the next move');
      await shot('desktop-practice-hint');
      await click('#formulaBack');
      return { guided: ['R', 'U'], blindUntilAsked: true };
    });

    await check('canvas-cube-follows-skins-and-themes', async () => {
      if (await ev(`!document.querySelector('#formulaDetail').hidden`)) await click('#formulaBack');
      if (await ev(`!document.querySelector('#formulaLibrary').hidden`)) await click('#formulaLibraryBack');
      await viewport(1280, 800);
      await click(seriesButton(4));
      await searchFor('T Perm');
      await click(caseButton(1));
      await until(`${canvas}.dataset.guide === 'X:1:1'`, active, 5000);
      const skins = [];
      for (const skin of ['classic', 'stickerless', 'white', 'carbon', 'pastel', 'contrast']) {
        await ev(`(() => {
          const select = document.querySelector('#formulaSkinSelect');
          select.value = '${skin}';
          select.dispatchEvent(new Event('change', {bubbles:true}));
        })()`);
        await wait(160);
        const [expected, pixel] = await ev(`(() => {
          const canvas = ${canvas};
          const scale = canvas.width / canvas.getBoundingClientRect().width;
          const [x, y] = ${scene('stickers[4].screen')};
          const hex = getComputedStyle(document.documentElement).getPropertyValue('--cube-y').trim().slice(1);
          return [[0, 2, 4].map(offset => parseInt(hex.slice(offset, offset + 2), 16)),
            [...canvas.getContext('2d').getImageData(Math.round(x * scale), Math.round(y * scale), 1, 1).data].slice(0, 3)];
        })()`);
        assert.ok(pixel.every((channel, index) => channel <= expected[index] + 2 && channel >= expected[index] * 0.85 - 2),
          skin + ' top centre follows its skin colour: ' + pixel + ' against ' + expected);
        skins.push(skin);
      }
      await ev(`(() => {
        const select = document.querySelector('#formulaSkinSelect');
        select.value = 'classic';
        select.dispatchEvent(new Event('change', {bubbles:true}));
      })()`);
      const themes = [];
      for (const theme of ['warm', 'dark', 'light']) {
        await ev(`document.documentElement.dataset.theme = '${theme}'`);
        await wait(160);
        const top = await stickerPixel(4);
        assert.ok(top[0] > 200 && top[1] > 170 && top[2] < 110, theme + ' theme keeps the cube painted: ' + top);
        if (theme !== 'light') await shot('desktop-detail-' + theme);
        themes.push(theme);
      }
      await click('#formulaBack');
      return { skins, themes };
    });

    await check('orbit-glides-with-inertia-and-never-scrolls-the-page', async () => {
      await cdp('Emulation.setEmulatedMedia', { features: [] });
      if (await ev(`!document.querySelector('#formulaDetail').hidden`)) await click('#formulaBack');
      if (await ev(`!document.querySelector('#formulaLibrary').hidden`)) await click('#formulaLibraryBack');
      await viewport(390, 844);
      await touchTap(seriesButton(4));
      await until(`!document.querySelector('#formulaLibrary').hidden`);
      await touchTap(caseButton(1));
      await until(`!document.querySelector('#formulaDetail').hidden`);
      // Leave room to scroll both ways, so an unhandled drag would move the page.
      await ev('document.querySelector("#formulaDetail .formula-scroll").scrollTo(0, 100)');
      await wait(80);
      const scroll = () => ev('document.querySelector("#formulaDetail .formula-scroll").scrollTop');
      const scrolled = await scroll();
      assert.ok(scrolled > 40, 'The page is scrolled before the gesture');
      const start = await ev(`(() => {
        const rect = document.querySelector('#formulaOrbit').getBoundingClientRect();
        return {x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, id: 1};
      })()`);
      const flick = async (dx, dy) => {
        const started = Date.now() / 1000;
        await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start], timestamp: started });
        for (let step = 1; step <= 6; step++) {
          const position = { ...start, x: start.x + dx * step / 6, y: start.y + dy * step / 6 };
          await cdp('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [position], timestamp: started + step * 0.018 });
        }
        await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [], timestamp: started + 0.12 });
      };
      await flick(90, 24);
      const lifted = await camera();
      await wait(140);
      assert.notEqual(await camera(), lifted, 'The cube keeps gliding after the finger lifts');
      await until(`${scene('motion')} === null`, active, 5000);
      const rest = await camera();
      await wait(220);
      assert.equal(await camera(), rest, 'The glide comes to rest');
      assert.equal(await scroll(), scrolled, 'A drag on the stage never scrolls the page');
      // A tap with a little jitter must not send the cube spinning.
      await touch('touchStart', start);
      await touch('touchMove', { ...start, x: start.x + 3, y: start.y - 2 });
      await touch('touchEnd', start);
      await until(`${scene('motion')} === null`, active, 5000);
      const tapped = await camera();
      await wait(220);
      assert.equal(await camera(), tapped, 'A tap settles at once');
      assert.equal(await scroll(), scrolled);
      await flick(-30, 120);
      await until(`${scene('motion')} === null`, active, 5000);
      assert.notEqual(await camera(), tapped, 'A vertical drag orbits the cube');
      assert.equal(await scroll(), scrolled, 'even vertically the page stays put');
      assert.equal(await ev('scrollY'), 0, 'The surrounding page stays put too');
      await click('#formulaCameraReset');
      await until(`${cameraExpression} === '-27,-34'`, active, 2000);
      await shot('phone-glide');
      await click('#formulaBack');
      return { scrolled, rest };
    });

    await check('touch-orbit-responsive-and-timer-isolation', async () => {
      await cdp('Emulation.setEmulatedMedia', { features: [] });
      if (await ev(`!document.querySelector('#formulaDetail').hidden`)) await click('#formulaBack');
      if (await ev(`!document.querySelector('#formulaLibrary').hidden`)) await click('#formulaLibraryBack');
      await viewport(390, 844);
      await shot('phone-series');
      await touchTap(seriesButton(4));
      await until(`!document.querySelector('#formulaLibrary').hidden`);
      await touchTap(caseButton(1));
      await until(`!document.querySelector('#formulaDetail').hidden`);
      const base = await camera();
      const start = await point('#formulaOrbit');
      await touch('touchStart', start);
      await touch('touchMove', { ...start, x: start.x + 42, y: start.y + 16 });
      await touch('touchEnd', start);
      assert.notEqual(await camera(), base);
      // The button is already on screen. Avoid scrolling it to the viewport center
      // between a touch drag and a tap while Chromium settles the compositor hit areas.
      const resetPoint = await ev(`(() => {
        const button = document.querySelector('#formulaCameraReset');
        const rect = button.getBoundingClientRect();
        const x = rect.x + rect.width / 2;
        const y = rect.y + rect.height / 2;
        return {x, y, visible: document.elementFromPoint(x, y) === button};
      })()`);
      assert.ok(resetPoint.visible, 'Reset view is reachable without scrolling after a drag');
      await touch('touchStart', resetPoint);
      await touch('touchEnd', resetPoint);
      await until(`${scene('camera.join(",")')} === ${JSON.stringify(base)}`, active, 1500);
      await ev('window.scrollTo(0,0)');
      await shot('phone-detail');
      for (const width of [320, 375, 414, 768, 1280]) {
        await viewport(width, 844);
        assert.ok(await ev('document.documentElement.scrollWidth <= innerWidth'), 'No horizontal overflow at ' + width);
        assert.ok(await ev(`document.querySelector('#formulaNext').getBoundingClientRect().height >= 44`));
      }
      await tap();
      assert.equal((await state()).count, before.count);
      await click('#navTimer');
      const after = await state();
      assert.equal(after.count, before.count);
      assert.equal(after.status, before.status);
      assert.equal(after.scramble, before.scramble);
      await click('#inspectionToggle');
      await hold();
      assert.equal((await state()).status, '计时中');
      await tap();
      await ready();
      assert.equal((await state()).count, before.count + 1);
      assert.deepEqual(runtimeErrors, []);
      return { widths: [320, 375, 390, 414, 768, 1280], timerCount: after.count };
    });

    await check('android-offline-study-filters-custom-playback-and-backup', async () => {
      const androidPage = path.join(projectRoot, 'mobile', 'www', 'index.html');
      const prepared = require('node:child_process').spawnSync(process.execPath, [path.join(projectRoot, 'mobile', 'scripts', 'prepare-web.cjs')], { encoding: 'utf8', windowsHide: true });
      assert.equal(prepared.status, 0, prepared.stderr || prepared.stdout);
      await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `window.StarCubeAndroid = {
        getAppVersion: () => '2.3.0',
        exportFile(id, filename, mime, content) {
          window.exportedStudyBackup = JSON.parse(content);
          window.__starCubeOnExportResult(id, 'saved', '');
        }
      };` });
      await viewport(390, 844);
      await cdp('Page.navigate', { url: require('node:url').pathToFileURL(androidPage).href });
      await ready();
      await reset();
      assert.equal(await ev('navigator.onLine'), false);
      assert.equal(await ev(`typeof window.StarCubeNative.exportFile`), 'function');
      const select = (id, value) => ev(`(() => {
        const node = document.getElementById(${JSON.stringify(id)});
        node.value = ${JSON.stringify(value)};
        node.dispatchEvent(new Event('change', { bubbles:true }));
      })()`);
      const buttons = () => ev(`Array.from(document.querySelectorAll('#formulaMoves button'), button => button.textContent)`);
      const setMoves = value => ev(`(() => {
        const node = document.querySelector('#formulaCustomInput');
        node.value = ${JSON.stringify(value)};
        node.dispatchEvent(new Event('input', { bubbles:true }));
      })()`);
      const openT = async () => {
        await touchTap('#navFormulas');
        await touchTap(seriesButton(4));
        await searchFor('T Perm');
        assert.equal(await caseCount(), 1);
        await touchTap(caseButton(1));
        await until(`!document.querySelector('#formulaDetail').hidden`);
      };

      await openT();
      const original = await buttons();
      const defaultState = await sceneState();
      await touchTap('#formulaFavorite');
      await select('formulaStudyStatus', 'mastered');
      await touchTap('#formulaEditCustom');
      await setMoves('R Q');
      await touchTap('#formulaCustomForm button[type="submit"]');
      assert.match(await ev(`document.querySelector('#formulaStudyFeedback').textContent`), /无法识别魔方记号 Q/);
      assert.deepEqual(await buttons(), original);
      await setMoves('  u′\n M2 ');
      await touchTap('#formulaCustomForm button[type="submit"]');
      assert.deepEqual(await buttons(), ["Uw'", 'M2']);
      const customState = await sceneState();
      assert.notDeepEqual(customState, defaultState);
      await cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
      await touchTap('#formulaPlay');
      await until(`document.querySelector('#formulaStatus').textContent === '第 2 / 2 步'`);
      assert.deepEqual(await sceneState(), await ev(`(() => {
        const cube = window.StarCubeFormulaMoves;
        return Object.entries(cube.stickers.reduce((pieces, {position, normal}, index) => {
          (pieces[position.join(',')] ||= []).push([normal.join(','), cube.solved[index]]);
          return pieces;
        }, {})).sort((a,b) => a[0].localeCompare(b[0]));
      })()`));
      await select('formulaSource', 'default');
      assert.deepEqual(await buttons(), original);
      assert.deepEqual(await sceneState(), defaultState);
      await select('formulaSource', 'custom');
      assert.deepEqual(await sceneState(), customState);
      await ev('window.scrollTo(0,0)');
      await shot('phone-study-detail');

      await ev('window.__starCubeOnBackPressed()');
      await searchFor('');
      await touchTap('#formulaFavoritesFilter');
      assert.equal(await caseCount(), 1);
      await select('formulaStatusFilter', 'practicing');
      assert.equal(await caseCount(), 0);
      await select('formulaStatusFilter', 'mastered');
      assert.equal(await caseCount(), 1);
      await shot('phone-study-filters');
      for (const width of [320, 390, 414]) {
        await viewport(width, 844);
        assert.ok(await ev('document.documentElement.scrollWidth <= innerWidth'));
        assert.ok(await ev(`document.querySelector('#formulaFavoritesFilter').getBoundingClientRect().height >= 44`));
      }
      await viewport(390, 844);
      await ev('window.__starCubeOnBackPressed()');
      assert.match(await ev(`document.querySelector('${seriesButton(4)}').textContent`), /已掌握 1\/21/);
      await shot('phone-study-progress');

      await cdp('Page.reload');
      await ready();
      await openT();
      assert.equal(await ev(`document.querySelector('#formulaFavorite').getAttribute('aria-pressed')`), 'true');
      assert.equal(await ev(`document.querySelector('#formulaStudyStatus').value`), 'mastered');
      assert.deepEqual(await buttons(), ["Uw'", 'M2']);
      await importFile(JSON.stringify({ format: 'starcube', version: 2, records: [record(1)] }));
      assert.equal((await state()).count, 1);
      assert.deepEqual(await buttons(), ["Uw'", 'M2']);
      await ev(`document.querySelector('#exportData').click()`);
      await until('!!window.exportedStudyBackup');
      const exported = await ev('window.exportedStudyBackup');
      assert.deepEqual(exported.formulaStudy['PLL:T Perm'], { favorite: true, status: 'mastered', custom: { algorithm: "Uw' M2", active: true } });
      await touchTap('#formulaResetCustom');
      assert.deepEqual(await buttons(), original);
      assert.equal(await ev(`document.querySelector('#formulaSourceRow').hidden`), true);
      assert.equal(await ev(`document.querySelector('#formulaFavorite').getAttribute('aria-pressed')`), 'true');
      await touchTap('#formulaEditCustom');
      await ev('window.__starCubeOnBackPressed()');
      assert.equal(await ev(`document.querySelector('#formulaCustomForm').hidden`), true);
      assert.deepEqual(runtimeErrors, []);
      return { offline: true, recordCount: exported.records.length, mastered: 1 };
    });

    const summary = { passed: results.filter(result => result.passed).length, total: results.length };
    const htmlSha256 = crypto.createHash('sha256').update(fs.readFileSync(htmlPath)).digest('hex');
    fs.writeFileSync(path.join(outDir, 'browser-regression-results.json'), JSON.stringify({ htmlSha256, summary, results, runtimeErrors }, null, 2) + '\n');
    if (summary.passed !== summary.total) process.exitCode = 1;
  } finally {
    if (targetId) await cdp('Target.closeTarget', { targetId }, null).catch(() => {});
    ws.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
