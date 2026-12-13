// Load the Android entry point on an isolated loopback origin, then go offline.
(async () => {
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  const prepared = require('node:child_process').spawnSync(process.execPath,
    [path.join(projectRoot, 'mobile/scripts/prepare-web.cjs')], { windowsHide: true });
  assert.equal(prepared.status, 0);
  const page = fs.readFileSync(path.join(projectRoot, 'mobile/www/index.html'));
  const server = require('node:http').createServer((req, res) => {
    if (req.url !== '/') return res.writeHead(204).end();
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(page);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const requests = [];
  ws.addEventListener('message', e => {
    const m = JSON.parse(e.data);
    if (m.method === 'Network.requestWillBeSent') requests.push(m.params.request.url);
  });
  try {
    targetId = (await cdp('Target.createTarget', { url: 'about:blank' }, null)).targetId;
    active = (await cdp('Target.attachToTarget', { targetId, flatten: true }, null)).sessionId;
    for (const domain of ['Page', 'Runtime', 'Network']) await cdp(domain + '.enable');
    await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
      window.StarCubeAndroid = { getAppVersion: () => '2.7.0' };
      window.tones = [];
      window.AudioContext = class extends AudioContext {
        createOscillator() {
          const o = super.createOscillator(), start = o.start.bind(o);
          o.start = time => { tones.push(o.type); start(time); };
          return o;
        }
      };
      if (!localStorage.getItem('starcube.settings.v1')) localStorage.setItem('starcube.settings.v1', JSON.stringify({inspection:false}));
    })()` });
    const back = () => ev('window.__starCubeOnBackPressed()');
    const press = async selector => {
      await point(selector);
      // Allow sticky controls to settle after scrolling before sending a real touch.
      await wait(80);
      const p = await ev(`(() => {
        const button = document.querySelector(${JSON.stringify(selector)});
        const rect = button.getBoundingClientRect();
        const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
        const hit = document.elementFromPoint(x,y);
        // DOM coordinates include the visual viewport's offset after resizing a mobile tab.
        return {x:x-visualViewport.offsetLeft, y:y-visualViewport.offsetTop,
          visible:button.contains(hit),hit:hit?.id,disabled:button.disabled};
      })()`);
      assert.ok(p.visible && !p.disabled, selector + ' touch target ' + JSON.stringify(p));
      await touch('touchStart',p);
      await wait(60);
      await touch('touchEnd',p);
      await wait(300);
    };
    const offline = enabled => cdp('Network.emulateNetworkConditions',
      { offline: enabled, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    const action = key => '[data-coach-key="' + key + '"]';
    await viewport(390, 844);
    await cdp('Page.navigate', { url: origin });
    await ready();
    await offline(true);
    await press('#navReview');
    await shot('cold-start');
    await press('#coachEdit');
    await ev('dailyGoalInput.value="12"; coachTargetInput.value="20"');
    await press('#coachEditor [type=submit]');
    assert.equal(await ev('coachDailyCount.textContent'), '0 / 12 把');
    await ev(`(() => {
      const now=Date.now();
      const store=StarCubeStore.create({storage:localStorage});
      for(let i=1;i<=5;i++) store.put({id:i,uid:'test-'+i,ms:20000,penalty:'ok',scramble:'R U',
        splits:[4000,12000,1500,2500],at:new Date(now-(6-i)*1000).toISOString()});
      store.formulaTrainer.record('PLL:T Perm',{rating:'forgot',ms:3000,at:now-7*3600000});
    })()`);
    await offline(false);
    await cdp('Page.reload');
    await wait(120);
    await ready();
    await offline(true);
    await press('#navReview');
    assert.equal(await ev('coachDailyCount.textContent'), '5 / 12 把');
    assert.equal(await ev('coachList.childElementCount'), 3);
    for (const [width,height,theme] of [[1280,800,'light'],[360,740,'light'],[390,844,'warm'],[430,932,'dark']]) {
      await viewport(width,height);
      if (theme !== 'light') await ev('themeToggle.click()');
      await ev('window.scrollTo(0,0)');
      await wait(theme === 'light' ? 300 : 2100);
      assert.equal(await ev('document.documentElement.dataset.theme'), theme);
      const overflow = await ev(`[document.documentElement,...document.querySelectorAll('.coach, .coach *')]
        .filter(n => n.clientWidth && n.scrollWidth > n.clientWidth + 1)
        .map(n => [n.id || n.className || n.tagName, n.scrollWidth, n.clientWidth])`);
      assert.deepEqual(overflow, [], 'No overflowing controls at ' + width);
      assert.ok(await ev(`[...coachList.querySelectorAll('button')].every(n => n.getBoundingClientRect().height >= 44)`), 'Tap target at ' + width);
      await shot('review-' + width);
    }
    console.log('PASS goal reload and responsive Android plan in all themes');
    await viewport(360,740);
    await cdp('Emulation.resetPageScaleFactor');
    await press('#mobileSettingsBtn');
    await press('#soundWood');
    await press('#pbSoundToggle');
    await press('#paceToggle');
    await press('#pacePreview');
    assert.deepEqual(await ev('tones'), Array(4).fill('sine'));
    assert.ok(await ev('settingsPanel.scrollWidth <= settingsPanel.clientWidth'));
    await point('.sound-settings');
    await shot('sound-360');
    await ev('paceTargetInput.value="1.5";paceTargetInput.dispatchEvent(new Event("change"))');
    await back();
    await press(action('formula:PLL'));
    assert.match(await ev('formulaTrainerMeta.textContent'), /待复习 1\/1/);
    await shot('quiz-360');
    await press('#formulaTrainerSkipTimer');
    assert.equal(await ev('formulaTrainerRating.hidden'),false,'Self-rating controls visible after skipping timer');
    await press('#formulaTrainerGood');
    assert.equal(await ev('app.dataset.view'), 'review');
    await press(action('cross:4'));
    assert.ok(await ev('crossBlindAnswers.hidden && !crossBlindPanel.hidden'));
    await shot('cross-360');
    const motion = await ev(`(async () => {
      const scene = formulaOrbit.starCubeScene;
      const initial = scene.inspect().facelets;
      const angles = [];
      window.framesShot = [];
      scene.enqueueTurn('R',420);
      scene.enqueueTurn("R'",100);
      do {
        await new Promise(requestAnimationFrame);
        const state = scene.inspect();
        const angle = Math.abs(state.turn?.angle || 0);
        angles.push(angle);
        if ((framesShot.length === 0 && angle > 25) || (framesShot.length === 1 && angle > 90))
          framesShot.push(formulaOrbit.querySelector('canvas').toDataURL());
      } while (scene.inspect().pendingTurns && angles.length < 500);
      return { angles, landed: scene.flushTurns() === initial };
    })()`);
    assert.ok(motion.landed && Math.max(...motion.angles)>90 && Math.max(...motion.angles)<=92.71);
    for(const [i,data] of (await ev('framesShot')).entries())
      fs.writeFileSync(path.join(outDir,'turn-'+i+'.png'), Buffer.from(data.split(',')[1],'base64'));
    const stream = await ev(`(async () => {
      const scene = formulaOrbit.starCubeScene;
      const initial = scene.inspect().facelets;
      const start = performance.now();
      let maxPending = 0;
      for (let i = 0; i < 10; i++) {
        scene.enqueueTurn(i % 2 ? "U'" : "U");
        maxPending = Math.max(maxPending, scene.inspect().pendingTurns);
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      while (scene.inspect().pendingTurns && performance.now() - start < 3000) await new Promise(requestAnimationFrame);
      return { elapsed: performance.now() - start, maxPending, landed: scene.inspect().facelets === initial,
        pending: scene.inspect().pendingTurns };
    })()`);
    assert.equal(stream.pending, 0);
    assert.ok(stream.landed);
    await cdp('Emulation.setEmulatedMedia',{ features:[{name:'prefers-reduced-motion',value:'reduce'}] });
    assert.equal(await ev('formulaOrbit.starCubeScene.enqueueTurn("U"); formulaOrbit.starCubeScene.inspect().pendingTurns'),0);
    await press('#crossBlindReveal');
    await back();
    assert.match(await ev('coachList.textContent'), /4 步 × 4 题/);
    await press(action('timer:f2l'));
    await ready();
    assert.equal(await ev('scrambleSubsetBtn.textContent'), 'F2L+LL');
    await shot('subset-360');
    await ev('tones.length=0; pad.focus()');
    const timerPad = await point('#pad');
    await touch('touchStart',timerPad);
    await wait(420);
    await touch('touchEnd',timerPad);
    await wait(1330);
    await touchTap('#pad');
    await ready();
    assert.equal((await state()).records.at(-1).subset,'f2l');
    assert.deepEqual(await ev('tones'), Array(4).fill('sine'));
    await back();
    assert.equal(await ev('coachDailyCount.textContent'),'6 / 12 把');
    assert.deepEqual(runtimeErrors, []);
    assert.deepEqual(requests.filter(s => /^https?:/.test(s) && !s.startsWith(origin + '/')), []);
    console.log('PASS offline quiz, Cross, snap, reduced motion, subset timer and Web Audio cues');
    fs.writeFileSync(path.join(outDir,'report.json'), JSON.stringify({
      androidSha256:crypto.createHash('sha256').update(page).digest('hex'),motion,stream,runtimeErrors,requests
    },null,2));
  } catch(error) {
    await shot('failure');
    throw error;
  } finally {
    server.close();
    server.closeAllConnections();
    if (targetId) await cdp('Target.closeTarget',{targetId},null).catch(()=>{});
    ws.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
