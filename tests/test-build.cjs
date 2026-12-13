'use strict';
const fs=require('fs'),path=require('path'),assert=require('assert/strict'),crypto=require('crypto');
const vm = require('node:vm');
const read=name=>fs.readFileSync(path.join(__dirname,'../src',name),'utf8');
const html=fs.readFileSync(path.join(__dirname,'../starcube.html'),'utf8');
const escapeInline=source=>source.replace(/<\/script/gi,'<\\/script');
const { scripts: appFiles, styles } = require('../scripts/app-sources.cjs');
assert.equal(new Set(appFiles).size, appFiles.length);
assert.equal(appFiles.at(-1), 'app.js');
assert.equal(new Set(styles).size, styles.length);
const expected = read('template.html')
  .replace('/*__APP_STYLES__*/', () => styles.map(read).join('\n'))
  .replace('__SOLVER_SOURCE__', () => escapeInline(read('solver.bundle.js')))
  .replace('//__APP_SCRIPTS__', () => escapeInline(appFiles.map(read).join('\n')));
assert.equal(html,expected,'Shipping single file must contain the current store, timer, stats and solver');
assert.doesNotMatch(html,/<(?:script|link)\b[^>]*(?:src|href)\s*=/i,'No external script or stylesheet dependencies');
assert.doesNotMatch(html,/__(?:SOLVER_SOURCE|APP_SCRIPTS|APP_STYLES)__/,'No unresolved template placeholders');
assert.doesNotMatch(html,/(?:user-scalable\s*=\s*no|maximum-scale\s*=\s*1)/i,'Mobile zoom must remain available');
assert.match(read('template.html'),/id="importFile"[^>]*accept="[^"]*\.json[^"]*\.txt[^"]*\.csv/,'Import picker accepts JSON, TXT and CSV');
for(const name of [...appFiles,'solver.bundle.js']) new Function(read(name));
console.log('PASS Single-file build includes exact current sources, standalone resources, resolved placeholders, zoom and parseable scripts');
const browser = { window: {} };
browser.self = browser.window;
vm.runInNewContext(appFiles.slice(0, appFiles.indexOf('cube3d.js')).map(read).join('\n'), browser);
const { StarCubeFormulaTrainer, StarCubeStore } = browser.window;
const trainer = StarCubeFormulaTrainer.createSession({ random: () => 0 });
const store = StarCubeStore.create();
assert.equal(trainer.draw({ filters: { series: 'F2L' }, stats: store.formulaTrainer.load() }).id, 'F2L:F2L 1');
console.log('PASS Bundled trainer resolves its offline dependencies and is available to the browser store');
assert.ok(browser.window.StarCubeCoach.build([], { puzzle: '333', now: Date.now() }).prescriptions.length);
console.log('PASS Bundled coach can build a new group plan with offline dependencies');
vm.runInNewContext(appFiles.slice(appFiles.indexOf('cube3d.js'), -1).map(read).join('\n'), browser);
for (const name of ['StatScopes','ScrambleEngine','Feedback','Sheets','AppUpdate','Preferences','ScrambleView',
  'RecordViews','ReviewView','RecordDetails','DataTransfer','TrainingGroups','TimerGestures']) {
  assert.equal(typeof browser.window['StarCube'+name]?.create, 'function', name+' must load before app.js');
}
assert.equal(browser.window.StarCubeApp, undefined, 'Importing modules alone does not mount the timer or access the Android bridge');
console.log('PASS Offline UI factories load in build order without a DOM, storage or native bridge');
const { StarCubeScrambleEngine: engine, StarCubePreferences: prefs, StarCubeAppUpdate: updates } = browser.window;
assert.equal(engine.normalizeScrambleText("  R   U2 \n R'  "), "R U2 R'");
assert.equal(engine.computeFacelets('—'), null);
assert.equal(engine.computeFacelets('R invalid'), null);
const solved = 'URFDLB'.split('').map(face => face.repeat(9)).join('');
for (const face of 'URFDLB') {
  assert.equal(engine.computeFacelets([face,face,face,face].join(' ')), solved);
  assert.notEqual(engine.computeFacelets(face), solved);
}
console.log('PASS Extracted scramble replay rejects invalid moves and retains all six face orientations');
const settings = prefs.defaults();
settings.holdMs = 0;
assert.equal(prefs.defaults().holdMs, 300);
assert.equal(prefs.defaults().theme, 'light');
assert.equal(updates.compareVersionTags('v2.9', 'v2.10.0'), 1);
assert.equal(updates.compareVersionTags('3.0.0', 'v3'), 0);
assert.equal(updates.compareVersionTags('v3.0.0', 'v2.10'), -1);
assert.equal(updates.compareVersionTags('3.0.0-rc.1', 'v3.0.0'), 1);
assert.equal(updates.compareVersionTags('3.0.0', 'v3.0.0-rc.2'), -1);
assert.equal(updates.compareVersionTags('3.0.0-rc.2', 'v3.0.0-rc.10'), 1);
assert.equal(updates.compareVersionTags('v3.0.0+build-41', 'v3.0.0+build-42'), 0);
console.log('PASS Preferences start fresh and version checks still compare numeric components offline');
const css = html.match(/<style>([\s\S]*?)<\/style>/)[1];
assert.doesNotMatch(css, /@import\b|url\(\s*['"]?(?!data:|#)[a-z]+:\/\//i);
const declared = new Set(Array.from(css.matchAll(/(--[\w-]+)\s*:/g), match => match[1]));
for (const [,name] of css.matchAll(/var\((--[\w-]+)\s*\)/g)) {
  assert.ok(declared.has(name), name+' needs a value or fallback');
}
assert.match(css, /--tap:\s*44px/);
assert.match(css, /prefers-reduced-motion:\s*reduce/);
const ids = Array.from(read('template.html').matchAll(/\bid="([^"]+)"/g), match => match[1]);
assert.equal(new Set(ids).size, ids.length, 'Each interaction ID must be unique');
console.log('PASS Inlined theme values, mobile touch size, reduced motion and interaction IDs are valid');
console.log('SHA256 '+crypto.createHash('sha256').update(html).digest('hex'));
