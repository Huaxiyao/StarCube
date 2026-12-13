// Exercise the packaged Android HTML, bridge adapter and injected CSS in a clean, offline context.
// The WebView host is simulated. All controls below are operated by CDP touch events.
const androidPage = path.join(projectRoot, 'mobile/www/index.html');
const layouts = [];
const inspectDOM = () => {
  const root = Array.from(document.querySelectorAll('dialog[open]')).at(-1) ||
    document.querySelector('.is-sheet-open') || document.body;
  const visible = node => node.offsetWidth && node.offsetHeight && getComputedStyle(node).visibility !== 'hidden';
  const name = node => node.id || node.className || node.tagName;
  const controls = Array.from(root.querySelectorAll('button,summary,select,textarea,input:not([type=file])')).filter(visible);
  const problems = [];
  if (document.documentElement.scrollWidth > innerWidth) problems.push('Document exceeds ' + innerWidth);
  for (const node of controls) {
    const r = node.getBoundingClientRect();
    if (r.width < 43.99 || r.height < 43.99 || r.left < -.01 || r.right > innerWidth + .01) {
      problems.push(name(node) + ' ' + [r.left,r.right,r.width,r.height].map(Math.round).join('/'));
    }
  }
  for (const node of root.querySelectorAll('*')) {
    if (!visible(node) || !node.clientWidth || node.scrollWidth <= node.clientWidth + 1) continue;
    const style = getComputedStyle(node);
    if (style.textOverflow === 'ellipsis' || ['auto','scroll'].includes(style.overflowX) || node.tagName === 'INPUT') continue;
    problems.push(name(node) + ' content ' + node.scrollWidth + ' > ' + node.clientWidth);
  }
  if (root !== document.body) {
    const bounds = root.getBoundingClientRect();
    if (bounds.top < -.01 || bounds.bottom > innerHeight + .01) problems.push(name(root) + ' out of bounds');
    const close = root.querySelector('.record-heading button,.sheet-head button');
    const c = close.getBoundingClientRect();
    if (c.top < bounds.top || c.bottom > bounds.bottom || !close.contains(document.elementFromPoint(c.x+c.width/2,c.y+c.height/2))) {
      problems.push('Inaccessible close button ' + name(close));
    }
  }
  const nav = document.querySelector('.view-nav').getBoundingClientRect();
  const scroller = document.querySelector('#formulasView :not([hidden]) > .formula-scroll');
  if (scroller && visible(scroller)) {
    const dock = scroller.parentNode.querySelector('.trainer-dock,.formula-controls').getBoundingClientRect();
    if (scroller.getBoundingClientRect().bottom > dock.top + .01 || dock.bottom > nav.top + .01) problems.push('Dock overlaps scroll area or navigation');
  }
  if (root === document.body && !document.querySelector('#timerView').hidden) {
    const time = document.querySelector('#timer').getBoundingClientRect();
    const banner = document.querySelector('#pbCelebrateBanner');
    if (!banner.hidden && banner.getBoundingClientRect().bottom > time.top) problems.push('Celebration covers timer');
    const toast = document.querySelector('#toast');
    if (!toast.hidden && toast.getBoundingClientRect().bottom > time.top && toast.getBoundingClientRect().top < time.bottom) {
      problems.push('Toast covers timer');
    }
    const pad = document.querySelector('#pad').getBoundingClientRect();
    if (time.left < pad.left || time.right > pad.right) problems.push('Timer wider than pad');
    const actions = document.querySelector('#actions').getBoundingClientRect();
    for (const tile of document.querySelectorAll('.core-stat')) {
      const row = tile.getBoundingClientRect();
      const textBounds = node => {
        const range = document.createRange();
        range.selectNodeContents(node);
        return range.getBoundingClientRect();
      };
      const label = tile.querySelector('dt');
      const value = tile.querySelector('dd span') || tile.querySelector('dd');
      if (textBounds(label).bottom > textBounds(value).top + .5) {
        problems.push(label.textContent + ' label overlaps value');
      }
      for (const part of tile.querySelectorAll('dt,dd,button')) {
        const bounds = part.getBoundingClientRect();
        if (bounds.top < actions.bottom - .01 || bounds.top < row.top - .01 || bounds.bottom > row.bottom + .01) {
          problems.push(tile.querySelector('dt').textContent + ' overlaps timer controls or another row');
        }
      }
    }
  }
  const undo = document.querySelector('#undoNotice');
  if (root === document.body && visible(undo)) {
    const current = document.querySelector('main > section:not([hidden]):not(#trainingPanel)');
    if (undo.getBoundingClientRect().bottom > current.getBoundingClientRect().top + .01) problems.push('Undo covers page content');
  }
  for (const card of root.querySelectorAll('.formula-series-card')) {
    if (!visible(card)) continue;
    const title = card.querySelector('.formula-series-name').getBoundingClientRect();
    const meta = card.querySelector('.formula-series-meta').getBoundingClientRect();
    if (title.right > meta.left + .01 && title.bottom > meta.top + .01 && meta.bottom > title.top + .01) {
      problems.push(card.querySelector('.formula-series-code').textContent + ' title overlaps progress');
    }
  }
  return { theme:document.documentElement.dataset.theme, width:innerWidth, height:innerHeight,
    scope:name(root), targets:controls.length, problems:[...new Set(problems)] };
};

async function measure(label, capture = false) {
  const reading = await ev('(' + inspectDOM + ')()');
  const contrast = await ev(contrastExpression);
  reading.contrastChecks = contrast.checks.length;
  reading.skipped = contrast.skipped.length;
  for (const issue of contrast.failures) {
    reading.problems.push(issue.id + ' contrast ' + issue.ratio.toFixed(2) + ' < ' + issue.minimum);
  }
  layouts.push({ label, ...reading });
  if (capture) await shot(label);
  assert.deepEqual(reading.problems, [], label + ' / ' + reading.problems.join(', '));
  return reading;
}

async function hit(selector) {
  await point(selector);
  await wait(65);
  const target = await ev('(' + (selector => {
    const button = document.querySelector(selector);
    const rect = button.getBoundingClientRect();
    const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
    const element = document.elementFromPoint(x, y);
    return { x:x-visualViewport.offsetLeft, y:y-visualViewport.offsetTop,
      reachable:button.contains(element) && !button.disabled, hit:element?.id || element?.tagName };
  }) + ')(' + JSON.stringify(selector) + ')');
  assert.ok(target.reachable, selector + ' unreachable at ' + JSON.stringify(target));
  return target;
}

async function press(selector) {
  const p = await hit(selector);
  await touch('touchStart',p);
  await touch('touchEnd',p);
  await wait(260);
}

async function back() {
  await ev('window.__starCubeOnBackPressed()');
  await wait(90);
}

async function start(width, height, theme, populated = true) {
  await viewport(width, height);
  await ev('localStorage.setItem("starcube.settings.v1",' + JSON.stringify(JSON.stringify({theme,inspection:false})) + ');sessionStorage.removeItem("starcube.currentGroup.v1");');
  if (populated) await ev('(' + (() => {
    const store = StarCubeStore.create({ storage:localStorage });
    for (let i = 1; i <= 18; i++) store.put({
      id:i, uid:'phone-'+i, groupId:'default', ms:i===1 ? 3600123 : 11800 + i*143,
      at:new Date(Date.now()-(19-i)*7200000).toISOString(),
      scramble:"R U R' U'", penalty:i===8 ? 'dnf' : i===1 ? '+2' : 'ok'
    });
  }) + ')()');
  await cdp('Page.reload');
  await wait(100);
  await ready();
  await wait(250);
  assert.equal(await ev('document.documentElement.dataset.theme'), theme);
  assert.equal(await ev('getComputedStyle(document.querySelector("#pad")).touchAction'), 'none');
}

async function exerciseTheme(width,height,theme) {
  await start(width,height,theme);
  const prefix = width + '-' + theme + '-';
  const audit = name => measure(prefix + name, true);
  assert.equal(await ev('document.querySelectorAll(".view-nav button:not([hidden])").length'),4);
  assert.deepEqual(await ev('[...document.querySelectorAll(".topbar button")].filter(b => b.offsetWidth && !b.closest("nav")).map(b=>b.id)'),
    ['mobileGroupBtn','inspectionToggle','mobileSettingsBtn','timerMoreBtn']);
  await audit('timer');
  await press('#mobileGroupBtn');
  await audit('groups');
  assert.equal(await ev("timerView.inert && mobileGroupBtn.getAttribute('aria-expanded') === 'true'"),true);
  await back();
  assert.equal(await ev('!timerView.inert && document.activeElement === mobileGroupBtn'),true);
  await press('#mobileSettingsBtn');
  await audit('settings');
  await ev('settingsPanel.scrollTop=settingsPanel.scrollHeight');
  await measure(prefix + 'settings-bottom');
  await back();
  await press('#mobileSettingsBtn');
  assert.equal(await ev('settingsPanel.scrollTop'),0);
  await press('#settingsSheetClose');
  await press('#navRecords');
  await audit('records');
  await press('#recordsGrid button');
  await audit('detail');
  await ev('recordDialog.scrollTop=recordDialog.scrollHeight');
  await measure(prefix+'detail-bottom');
  await press('#recordClose');
  assert.equal(await ev('document.activeElement.matches("#recordsGrid button")'),true);
  await press('#navReview');
  await audit('review');
  await press('#reviewHeatmapPeriods button:first-child');
  await press('#reviewHeatmap button:not([hidden])');
  assert.match(await ev('reviewHeatmapInfo.textContent'), /次复原/);
  await audit('calendar');
  await press('#navFormulas');
  await audit('formulas');
  await press('#formulaSeriesList button:nth-child(2)');
  await measure(prefix+'library');
  await press('#formulaCases button');
  await audit('algorithm');
  await press('#formulaNext');
  await until("formulaStatus.textContent.includes('1 /')");
  await measure(prefix+'steps');
  await back(); await back();
  await press('#formulaTrainerEntry');
  await measure(prefix+'setup');
  await press('#formulaTrainerStart');
  await audit('quiz');
  await press('#formulaTrainerAnswerToggle');
  assert.equal(await ev('formulaTrainerAnswer.hidden'),false);
  await press('#formulaTrainerSkipTimer');
  await measure(prefix+'rating');
  return { width,height,theme };
}

async function exerciseSheets() {
  await start(360,640,'warm');
  for (const [trigger,id] of [['#scrambleSubsetBtn','scrambleSubsetDialog'],['#netPreviewTrigger','netPreviewDialog'],
    ['#coreAo5Detail','averageDialog'],['#menuManualScramble','manualScrambleDialog'],['#menuAddRecord','manualRecordDialog']]) {
    if (trigger.startsWith('#menu')) await press('#timerMoreBtn');
    await press(trigger);
    assert.equal((await measure(id,true)).scope,id);
    await back();
    assert.equal(await ev('document.querySelectorAll("dialog[open]").length'),0);
  }
  await press('#navReview');
  await press('#reviewPosterBtn');
  assert.equal((await measure('posterDialog',true)).scope,'posterDialog');
  await back();
  await press('#navTimer');
  await press('#mobileGroupBtn');
  await press('#groupNew');
  await cdp('Input.insertText',{text:'NightPractice'.repeat(3)});
  await press('#groupSave');
  await ready();
  await measure('long-group');
  await press('#timerMoreBtn');
  await press('#menuAddRecord');
  await cdp('Input.insertText',{text:'15.580'});
  await press('#manualRecordSave');
  assert.equal((await state()).count,1);
  await press('#mobileGroupBtn');
  await press('#groupDelete');
  assert.equal((await measure('groupDeleteDialog',true)).scope,'groupDeleteDialog');
  await back();
  assert.equal((await state()).count,1);
  assert.equal(await ev('document.activeElement === mobileGroupBtn'),true);
}

async function exerciseTightLayout() {
  await start(360,640,'warm');
  await press('#mobileSettingsBtn');
  await press('#twoHandToggle');
  assert.equal(await ev("twoHandToggle.getAttribute('aria-checked')"),'true');
  await ev('settingsPanel.scrollTop=settingsPanel.scrollHeight');
  const grip = await ev('(' + (() => {
    const r = document.querySelector('#settingsPanel .sheet-head').getBoundingClientRect();
    return { x:r.width/2, y:r.top + 10 };
  }) + ')()');
  await touch('touchStart',grip);
  for (const distance of [12,40,78,142]) await touch('touchMove',{x:grip.x,y:grip.y+distance});
  await touch('touchEnd',grip);
  await until('mobileSheetBackdrop.hidden');
  assert.equal(await ev('document.activeElement === mobileSettingsBtn'),true);

  const fingers = await ev('(' + (() => Array.from(twoHandZones.children,(zone,i) => {
    const r = zone.getBoundingClientRect();
    return { x:r.left+r.width/2,y:r.top+r.height/2,id:i+1 };
  })) + ')()');
  await touch('touchStart',fingers[0]);
  await cdp('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:fingers});
  await until("pad.dataset.state === 'ready'");
  assert.equal(await ev('subStatus.getBoundingClientRect().bottom <= twoHandZones.getBoundingClientRect().top'),true);
  await measure('two-hand-ready',true);
  await touch('touchCancel');
  await until("app.dataset.focus === 'false'");
  assert.equal((await state()).count,18);

  await start(360,640,'dark');
  await press('#timerMoreBtn');
  await press('#menuManualScramble');
  const algorithm = "R U F2 D L2 R B2 L U D' ".repeat(15).trim();
  await ev('manualScrambleInput.select()');
  await cdp('Input.insertText',{text:algorithm});
  await press('#manualScrambleApply');
  assert.equal(await ev('toast.hidden || (toast.getBoundingClientRect().top >= scrambleText.getBoundingClientRect().bottom && toast.getBoundingClientRect().bottom <= timer.getBoundingClientRect().top)'),true);
  await until('!manualScrambleDialog.open && toast.hidden');
  assert.equal(await ev('scrambleText.textContent'),algorithm);
  assert.equal(await ev('scrambleText.scrollHeight > scrambleText.clientHeight && document.documentElement.scrollHeight <= innerHeight'),true);
  assert.equal(await ev("netPreviewTrigger.getBoundingClientRect().bottom <= document.querySelector('.view-nav').getBoundingClientRect().top"),true);
  await measure('long-scramble',true);
  await ev('scrambleText.scrollTop=scrambleText.scrollHeight');
  await press('#penaltyPlus');
  assert.ok(await ev('scrambleText.scrollTop > 0'));
  await press('#newScramble');
  await ready();
  assert.equal(await ev('scrambleText.scrollTop'),0);
  await press('#deleteLatest');
  assert.equal((await state()).count,17);
  await measure('undo-on-timer',true);
  await press('#navFormulas');
  await press('#formulaSeriesList button:nth-child(2)');
  await press('#formulaCases button');
  await measure('undo-on-formulas',true);
  await press('#formulaNext');
  await until("formulaStatus.textContent.includes('1 /')");
  await press('#navTimer');
  await press('#undoDelete');
  assert.equal((await state()).count,18);
  await press('#undoDismiss');
  assert.equal(await ev('undoNotice.hidden'),true);
  await ev("document.documentElement.style.fontSize='130%'");
  for (const id of ['navTimer','navRecords','navReview','navFormulas']) {
    await press('#'+id);
    await measure('large-type-'+id);
  }
  await ev("document.documentElement.style.fontSize='200%'");
  if (await ev("formulaSeriesIndex.hidden")) await back();
  if (await ev("formulaSeriesIndex.hidden")) await back();
  assert.equal(await ev('formulaSeriesIndex.offsetHeight > 0'),true);
  await measure('double-size-formulas',true);
  await press('#navRecords');
  await measure('double-size-records',true);
  await press('#navReview');
  await point('#reviewChart');
  await wait(80);
  const chart = await ev('(' + (() => {
    const bounds = reviewChart.getBoundingClientRect();
    const labels = Array.from(reviewChart.querySelectorAll('text.review-axis'));
    const dots = reviewChart.querySelectorAll('.review-dot,.review-dot-pb');
    const positions = [dots[0],dots[dots.length-1]].map(dot => {
      const r = dot.getBoundingClientRect();
      return { x:r.left+r.width/2, y:r.top+r.height/2 };
    });
    return { positions, clipped:labels.filter(node=>node.getBoundingClientRect().left < bounds.left).map(node=>node.textContent) };
  }) + ')()');
  assert.deepEqual(chart.clipped,[]);
  await measure('double-size-chart',true);
  for (const [index,n] of [1,18].entries()) {
    await touch('touchStart',chart.positions[index]);
    await touch('touchEnd',chart.positions[index]);
    await until("reviewSelected.textContent.startsWith('#"+n+" ·')");
  }
}

async function exerciseCelebration() {
  await start(360,640,'dark');
  const media = value => cdp('Emulation.setEmulatedMedia',{features:[{ name:'prefers-reduced-motion',value }]});
  try {
    const p = await hit('#pad');
    await touch('touchStart',p);
    await wait(380);
    await touch('touchEnd',p);
    assert.equal((await state()).status,'计时中');
    await wait(320);
    await touch('touchStart',p);
    await touch('touchEnd',p);
    await ready();
    assert.equal((await state()).count,19);
    assert.match(await ev('pbCelebrateBanner.textContent'),/NEW PB/);
    assert.ok(await ev('!pbCelebrateBanner.hidden && confettiCanvas.width > 0'));
    await wait(250);
    await measure('celebration',true);
    await ev("document.documentElement.style.fontSize='200%'");
    await measure('celebration-double-size',true);
    await ev('scrollTo(0,document.documentElement.scrollHeight)');
    assert.equal(await ev("[...document.querySelectorAll('.core-stat')].every(node=>node.getBoundingClientRect().bottom <= document.querySelector('.view-nav').getBoundingClientRect().top)"),true);
    await ev("scrollTo(0,0);document.documentElement.style.fontSize=''");
    await media('reduce');
    await until('confettiCanvas.width === 0');
    assert.equal(await ev('pbCelebrateBanner.hidden'),false);
    await press('#penaltyPlus');
    assert.equal(await ev('pbCelebrateBanner.hidden'),true);
    await press('#mobileSettingsBtn');
    assert.equal(await ev('document.getAnimations().length'),0);
    await back();
    await press('#navFormulas');
    await press('#formulaSeriesList button:nth-child(2)');
    await press('#formulaSearch');
    await cdp('Input.insertText',{text:'nothing-matches-here'});
    await measure('empty-formulas');
    await press('#formulaClearFilters');
    assert.equal(await ev('formulaSearch.value'), '');
    assert.ok(await ev('formulaCases.childElementCount > 0'));
    await press('#formulaCases button');
    await press('#formulaNext');
    assert.equal(await ev('document.getAnimations().length'),0);
  } finally {
    await media('no-preference');
  }
}

async function exerciseFullScreenStop() {
  await ev('localStorage.clear();sessionStorage.clear()');
  await start(390,844,'light',false);
  const begin = async () => {
    await ready();
    const p = await hit('#pad');
    await touch('touchStart',p);
    await until('pad.dataset.state==="ready"');
    await touch('touchEnd',p);
    await until('pad.dataset.state==="running"');
    await wait(110);
  };
  const expectedControls = await ev('(' + (() => {
    return ['#mobileGroupBtn','#timerMoreBtn','#navFormulas','#navReview','#net'].map(selector => {
      const bounds = document.querySelector(selector).getBoundingClientRect();
      return {x:bounds.left+bounds.width/2,y:bounds.top+bounds.height/2};
    });
  }) + ')()');
  let completed = 0;
  const finish = async (p, second) => {
    assert.equal(await ev('document.elementFromPoint(' + p.x + ',' + p.y + ').closest("#pad")===pad'),true);
    await touch('touchStart',p);
    assert.equal(await ev('pad.dataset.state'),'stopped','Stop immediately at touch down');
    if (second) {
      await cdp('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...p,id:1},{...second,id:2}]});
    }
    await touch('touchEnd',p);
    await wait(180);
    completed++;
    const result = await ev('(' + (() => {
      const rows = StarCubeStore.create({storage:localStorage}).load().records;
      return [app.dataset.view,pad.dataset.state,rows.length,rows.at(-1)?.penalty,
        Boolean(document.querySelector('dialog[open],.is-sheet-open')),timerMoreMenu.hidden,pad.hasAttribute('data-stop-contact')];
    }) + ')()');
    assert.deepEqual(result,['timer','stopped',completed,'ok',false,true,false],JSON.stringify(p));
  };
  for (const p of expectedControls) {
    await begin();
    await finish(p);
  }
  const danger = await hit('#deleteLatest');
  const plus = await hit('#penaltyPlus');
  await begin();
  await finish(danger,plus);
  await begin();
  await finish(plus);
  await press('#penaltyPlus');
  assert.equal(await ev('penaltyPlus.getAttribute("aria-pressed")'),'true');
  await press('#penaltyPlus');
  assert.equal(await ev('penaltyPlus.getAttribute("aria-pressed")'),'false');
  await press('#mobileSettingsBtn');
  await press('#cfopSplitsToggle');
  await back();
  await begin();
  for (const p of expectedControls.slice(0,3)) {
    await wait(200);
    await touch('touchStart',p);
    await touch('touchEnd',p);
    assert.equal(await ev('pad.dataset.state'),'running');
  }
  await wait(220);
  await finish(expectedControls[3]);
  const row = (await state()).records.at(-1);
  assert.equal(row.splits.length,4);
  assert.equal(row.splits.reduce((a,b)=>a+b,0),row.ms);
  await press('#navReview');
  assert.equal(await ev('app.dataset.view'),'review');
}

async function exerciseTouchInterruptions() {
  await ev('localStorage.clear();sessionStorage.clear()');
  await start(320,568,'warm',false);
  await ev('window.exitCount=0;window.StarCubeAndroid.exitApp=()=>{window.exitCount++}');
  const twice = () => ev('window.__starCubeOnBackPressed();window.__starCubeOnBackPressed();window.exitCount');
  const p = await hit('#pad');
  await touch('touchStart',p);
  assert.equal(await ev('pad.dataset.state'),'holding');
  assert.equal(await twice(),0);
  await touch('touchCancel',p);
  await ready();
  await touch('touchStart',p);
  await until('pad.dataset.state==="ready"');
  await ev('window.dispatchEvent(new Event("blur"))');
  await touch('touchEnd',p);
  await ready();
  assert.equal((await state()).records.length,0);
  await touch('touchStart',p);
  await until('pad.dataset.state==="ready"');
  await touch('touchEnd',p);
  await until('pad.dataset.state==="running"');
  for (const [x,y] of [[2,2],[318,2],[2,566],[318,566]]) {
    assert.equal(await ev('document.elementFromPoint('+x+','+y+').closest("#pad")===pad'),true);
  }
  await touch('touchStart',{x:318,y:566});
  assert.equal(await twice(),0);
  await touch('touchCancel',p);
  await ready();
  assert.equal((await state()).records.length,1);
  assert.equal(await ev('pad.hasAttribute("data-stop-contact")'),false);
  assert.equal(await twice(),1,'Double back still exits when idle');
}

async function exerciseNoteDrafts() {
  await ev('localStorage.clear();sessionStorage.clear()');
  await start(360,640,'dark');
  await press('#navRecords');
  await press('#recordsGrid button');
  const title = await ev('recordTitle.textContent');
  await press('#recordNoteInput');
  await cdp('Input.insertText',{text:'十字转体后先看右槽'});
  await press('#recordPlus');
  await press('#recordReviewTags button');
  assert.equal(await ev('recordNoteInput.value'),'十字转体后先看右槽');
  assert.equal(await ev('recordNoteHint.hidden'),false);
  await measure('note-pending-after-penalty',true);
  await press('#recordAo5Detail');
  await back();
  assert.deepEqual(await ev('[recordTitle.textContent,recordNoteInput.value]'),[title,'十字转体后先看右槽']);
  await back();
  await press('#recordsGrid li:nth-child(2) button');
  assert.equal(await ev('recordNoteInput.value'),'');
  await back();
  await press('#recordsGrid button');
  assert.equal(await ev('recordNoteInput.value'),'十字转体后先看右槽');
  await press('#recordNoteSave');
  assert.equal(await ev('recordNoteHint.hidden'),true);
  await back();
  await cdp('Page.reload');
  await wait(200);
  await ready();
  const row=(await state()).records.at(-1);
  assert.equal(row.note,'十字转体后先看右槽');
  assert.equal(row.penalty,'+2');
  assert.equal(row.tags.length,1);
}

// The WebView delegates native select popups to Android. Check the real hit area, then
// simulate the change event the host sends after a choice. Other actions use touch.
async function exercisePracticeTypes() {
  await ev('(' + (() => {
    localStorage.clear(); sessionStorage.clear();
    const store = StarCubeStore.create({storage:localStorage});
    store.putGroup({id:'two', origin:'two-origin', name:'二阶专练', puzzle:'222'});
    store.put({id:13,uid:'practice-222',groupId:'two',ms:1400,penalty:'ok',at:new Date().toISOString(),scramble:'R U2'});
    for (let i=0;i<12;i++) {
      const row = {id:i+1, uid:'practice-'+i, groupId:'default', ms:i%2 ? 4000-50*(i-1) : 20000-500*i,
        penalty:'ok', at:new Date(Date.now()-(13-i)*10000).toISOString(), scramble:"R U R' U'"};
      if (i%2) row.subset='pll';
      store.put(row);
    }
  }) + ')()');
  await start(390,844,'light',false);
  const choose = async (selector,type) => {
    await hit(selector);
    await ev('(' + ((selector,type) => {
      const select = document.querySelector(selector);
      select.value = type;
      select.dispatchEvent(new Event('change',{bubbles:true}));
    }) + ')(' + JSON.stringify(selector) + ',' + JSON.stringify(type) + ')');
    assert.equal(await ev('document.querySelector("'+selector+'").value'),type);
  };
  assert.deepEqual(await ev('[coreCount.textContent,corePb.textContent,coreAo5.textContent]'),['6','15.000','17.000']);
  await measure('practice-full',true);
  await press('#scrambleSubsetBtn');
  await press('[data-subset="pll"]');
  await ready();
  await until('corePb.textContent==="3.500" && coreAo5.textContent==="3.700"');
  await measure('practice-pll',true);
  await press('#coreAo5Detail');
  assert.equal(await ev('averageResult.textContent'),'3.700');
  assert.deepEqual(await ev('[...averageRows.children].map(row=>row.dataset.recordUid)'),[3,5,7,9,11].map(i=>'practice-'+i));
  await measure('practice-average',true);
  await press('#averageRows button[data-record-uid="practice-9"]');
  assert.equal(await ev('recordTitle.textContent'),'第 10 次成绩');
  await press('#recordPlus');
  await back();
  assert.equal(await ev('averageResult.textContent'),'3.800');
  await back();
  await press('#navRecords');
  assert.equal(await ev('recordsGrid.childElementCount'),6);
  await choose('#recordsType','all');
  assert.equal(await ev('recordsGrid.childElementCount'),12);
  await measure('practice-mixed-records',true);
  await press('#navReview');
  assert.equal(await ev('reviewType.value'),'all');
  await choose('#reviewType','full');
  assert.equal(await ev('reviewAverage.textContent'),'17.500');
  assert.equal(await ev('globalPb.textContent'),'15.000');
  await press('#projectBestsTitle');
  await measure('practice-project-bests',true);
  await press('#projectBestsList [data-project="222"]');
  assert.deepEqual(await ev('[recordGroup.textContent,recordResult.textContent]'),['二阶专练','1.400']);
  assert.equal(await ev('recordTypeBar.hidden && recordType.disabled'),true);
  await back();
  assert.equal(await ev('globalPb.textContent'),'15.000');
  await press('#historyToggle');
  assert.equal(await ev('historyList.childElementCount'),6);
  await choose('#reviewType','pll');
  assert.equal(await ev('reviewAverage.textContent'),'4.083');
  assert.equal(await ev('historyList.querySelector("button").dataset.recordUid'),'practice-11');
  assert.equal(await ev('reviewToggleTarget.hidden && reviewCfopCard.hidden'),true);
  await ev('scrollTo(0,0)');
  await measure('practice-pll-review',true);
  await press('#reviewPosterBtn');
  assert.match(await ev('posterCanvas.getAttribute("aria-label")'),/PLL.*4\.083/);
  await measure('practice-pll-poster',true);
  await back();
  await choose('#reviewType','lsll');
  assert.equal(await ev('reviewContent.hidden && exportHistoryCsv.disabled && !reviewEmpty.hidden'),true);
  await choose('#reviewType','all');
  await viewport(320,640);
  await ev("document.documentElement.style.fontSize='200%'");
  await measure('practice-large-review',true);
  await press('#ao5Detail');
  assert.match(await ev('averageRows.textContent'),/PLL.*整拧/);
  await measure('practice-mixed-average',true);
  await press('#averageRows button[data-record-uid="practice-8"]');
  await choose('#recordType','f2l');
  assert.equal(await ev('recordResult.textContent'),'16.000');
  assert.match(await ev('recordTypeHint.textContent'),/已改为F2L/);
  await measure('practice-large-correction',true);
  await back();
  assert.match(await ev('averageRows.textContent'),/F2L/);
  await back();
  await press('#navRecords');
  await measure('practice-large-records',true);
  await ev("document.documentElement.style.fontSize=''");
  await viewport(1280,800);
  await measure('practice-wide-records',true);
  await viewport(390,844);
  await press('#navTimer');
  assert.equal(await ev('corePb.textContent'),'3.500');
  await press('#scrambleSubsetBtn');
  await press('[data-subset="f2l"]');
  await ready();
  await viewport(320,640);
  await ev("document.documentElement.style.fontSize='200%';scrollTo(0,document.body.scrollHeight)");
  assert.match(await ev('corePbLabel.textContent'),/F2L/);
  assert.equal(await ev('corePb.textContent'),'16.000');
  assert.equal(await ev('(' + (() => {
    if (toast.hidden || toast.parentNode !== pad) return false;
    for (const y of [0, document.documentElement.scrollHeight]) {
      scrollTo(0, y);
      const message = toast.getBoundingClientRect();
      if (message.top < pad.getBoundingClientRect().top || message.bottom > timer.getBoundingClientRect().top) return false;
    }
    return true;
  }) + ')()'),true,'The timer caption moves with the pad in the same frame');
  await measure('practice-large-timer',true);
  await press('#scrambleSubsetBtn');
  await press('[data-subset="lsll"]');
  await ready();
  await ev('scrollTo(0,document.body.scrollHeight)');
  assert.equal(await ev('coreCount.textContent'),'0');
  await measure('practice-large-timer-empty',true);
  await ev("document.documentElement.style.fontSize=''; scrollTo(0,0)");
  await press('#scrambleSubsetBtn');
  await press('[data-subset="full"]');
  await ready();
  assert.equal(await ev('corePb.textContent'),'15.000');
  assert.equal(await ev('reviewType.value'),'full');
}

(async () => {
  await new Promise((resolve,reject) => {
    ws.addEventListener('open',resolve,{once:true});
    ws.addEventListener('error',reject,{once:true});
  });
  const prepared = require('node:child_process').spawnSync(process.execPath,[path.join(projectRoot,'mobile/scripts/prepare-web.cjs')],{windowsHide:true});
  assert.equal(prepared.status,0);
  const { browserContextId } = await cdp('Target.createBrowserContext',{},null);
  try {
    targetId = (await cdp('Target.createTarget',{url:'about:blank',browserContextId},null)).targetId;
    active = (await cdp('Target.attachToTarget',{targetId,flatten:true},null)).sessionId;
    for (const domain of ['Page','Runtime','Network']) await cdp(domain+'.enable');
    const version = require(path.join(projectRoot,'mobile/package.json')).version;
    await cdp('Page.addScriptToEvaluateOnNewDocument',{source:'window.StarCubeAndroid={getAppVersion:()=>'+JSON.stringify(version)+'}'});
    await viewport(360,640);
    await cdp('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:-1,uploadThroughput:-1});
    await cdp('Page.navigate',{url:require('node:url').pathToFileURL(androidPage).href});
    await ready();
    await check('empty-group-starts-a-solve',async () => {
      await press('#navRecords');
      await measure('no-records',true);
      await press('#recordsEmptyAction');
      assert.equal(await ev('app.dataset.view'),'timer');
      assert.equal((await state()).count,0);
    });
    for (const [w,h,theme] of [[360,640,'light'],[360,640,'warm'],[360,640,'dark'],[390,844,'warm'],[430,932,'dark']]) {
      await check('android-'+w+'-'+theme,() => exerciseTheme(w,h,theme));
    }
    await check('dialogs-and-long-group-name',exerciseSheets);
    await check('drag-after-scroll-two-hand-long-scramble-and-large-type',exerciseTightLayout);
    await check('new-pb-and-live-reduced-motion',exerciseCelebration);
    await check('full-screen-stop-no-click-through-and-four-splits',exerciseFullScreenStop);
    await check('android-back-cancel-blur-and-small-screen-stop',exerciseTouchInterruptions);
    await check('note-draft-survives-penalty-tag-navigation-and-save',exerciseNoteDrafts);
    await check('practice-types-average-edit-records-history-and-poster',exercisePracticeTypes);
    const externalRequests = networkRequests.filter(url => /^https?:/.test(url));
    await check('offline-android-no-runtime-errors',async () => {
      assert.deepEqual(externalRequests,[]);
      assert.deepEqual(runtimeErrors,[]);
    });
    const summary = { passed:results.filter(t=>t.passed).length, failed:results.filter(t=>!t.passed).length, total:results.length };
    fs.writeFileSync(path.join(outDir,'browser-regression-results.json'),JSON.stringify({summary,results,layouts,runtimeErrors,externalRequests},null,2));
    console.log(JSON.stringify(summary));
    if (summary.failed) process.exitCode=1;
  } finally {
    await cdp('Target.disposeBrowserContext',{browserContextId},null);
    ws.close();
  }
})().catch(error=>{console.error(error);ws.close();process.exitCode=1;});
