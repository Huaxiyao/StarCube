'use strict';

const assert = require('node:assert/strict');
const Poster = require('../src/poster.js');
const Puzzles = require('../src/puzzles.js');
const ReferenceCube = require('./fixtures/reference-cube.cjs');
const mockCanvas = require('./fixtures/poster-canvas.cjs');
const group = {name:'周末训练', puzzle:'333'};
const now = new Date(2026, 11, 12, 17).getTime();
const row = (uid, ms, penalty='ok') => ({
  uid, ms, penalty, at:new Date(now - 1000).toISOString(), scramble:"R2 U L' F D B2"
});
const rows = [18000, 17000, 16000, 15000, 12000, 10000].map((ms,i) => row(String(i), ms));
rows[4].penalty = '+2';
rows[4].splits = [1000,6000,2000,3000];
const score = Poster.single(rows,'4',group);
assert.equal(score.result,'14.000');
assert.equal(score.raw,'12.000');
assert.equal(score.ao5,'16.000');
assert.ok(score.pb);
assert.equal(score.number,5);
assert.equal(score.phases[1].value,'6.000');
assert.equal(Poster.single(rows,'0',group).ao5,'—');
assert.equal(Poster.single(rows,'unknown',group),null);
assert.equal(Poster.single([row('a',10),row('b',10)],'b',group).pb,false);
const invalid = rows.map(r=>({...r,penalty:'dnf'}));
const dnf = Poster.single(invalid,'4',group);
assert.equal(dnf.result,'DNF');
assert.equal(dnf.pb,false);
assert.equal(dnf.ao5,'DNF');
console.log('PASS historical PB and Ao5 end at the selected result, +2 applied once, ties and DNF');

const interleaved = rows.flatMap((r,i)=>[r,{...row('p'+i,4000-100*i),subset:'pll'}]);
const pll = Poster.single(interleaved,'p4',group);
assert.equal(pll.number,10);
assert.match(pll.puzzle,/PLL/);
assert.equal(pll.ao5,'3.800');
assert.ok(pll.pb);
assert.ok(Poster.single(interleaved,'4',group).pb);
assert.equal(Poster.single(interleaved,'4',group).ao5,'16.000');
const pllSummary=Poster.review(interleaved,50,now,group,'pll');
assert.equal(pllSummary.count,6);
assert.equal(pllSummary.result,'3.750');
assert.equal(pllSummary.sample,0);
assert.match(pllSummary.puzzle,/PLL/);
assert.deepEqual(pllSummary.points.map(p=>p.number),[2,4,6,8,10,12]);
assert.equal(Poster.review(interleaved,50,now,group,'full').result,'15.000');
assert.equal(Poster.review(interleaved,50,now,group,'all').count,12);
assert.equal(Poster.review(interleaved,50,now,group,'lsll'),null);
console.log('PASS single and review posters separate practice types and retain original group numbers');

const summary = Poster.review(rows,50,now,group);
assert.equal(summary.result,'15.000');
assert.equal(summary.valid,6);
assert.equal(summary.best,'10.000');
assert.equal(summary.plus,1);
assert.equal(summary.phases[1].value,'50.0%');
assert.equal(Poster.review([],50,now,group),null);
const many = Array.from({length:110},(_,i)=>row(String(i),10000+i));
many[0].splits = [2000,5000,1000,2000];
const all = Poster.review(many,'all',now,group);
assert.equal(all.points.length,100);
assert.equal(all.count,110);
assert.equal(all.best,'10.000');
assert.equal(all.sample,1);
assert.equal(Poster.review(many,50,now,group).best,'10.060');
const dates = [...many,{...row('old',10),at:new Date(now-86400000).toISOString()},
  {...row('future',10),at:new Date(now+1000).toISOString()}];
const today = Poster.review(dates,'today',now,group);
assert.equal(today.count,110);
assert.equal(today.points.length,100);
assert.equal(today.sample,1);
console.log('PASS review ranges use full scope for stats and valid CFOP samples while chart caps at 100');

for (const {id} of Puzzles.list) {
  const sample = Puzzles.generateScramble(id,Math.random);
  const facelets = Puzzles.replayScramble(id,sample.algorithm);
  assert.equal(facelets,sample.facelets,id);
  if (id==='333'||id==='333oh') assert.equal(facelets,new ReferenceCube().move(sample.algorithm).asString());
  const model = Poster.single([{...row('x',70001),scramble:sample.algorithm}],'x',{...group,puzzle:id});
  assert.equal(model.result,'1:10.001');
  assert.equal(model.net.shapes.length,facelets.replace(/^(PYRAM|SKEWB):/,'').length);
  const canvas = mockCanvas();
  Poster.draw(canvas, model, 'light');
  assert.ok(!canvas.labels.some(v=>v.includes('…')),id+' generated scramble should fit');
}
console.log('PASS all seven puzzles reproduce saved scrambles and fit their full nets and algorithms');

for (const model of [score,summary,dnf,all]) {
  const colors = new Set();
  for (const theme of ['light','warm','dark']) {
    const canvas = mockCanvas();
    Poster.draw(canvas,model,theme);
    assert.deepEqual([canvas.width,canvas.height],[1080,1440]);
    assert.deepEqual(canvas.calls[0].args,[0,0,1080,1440]);
    colors.add(canvas.calls[0].color);
    assert.ok(canvas.labels.includes(model.result));
    assert.ok(canvas.labels.includes(group.name));
    assert.equal(canvas.labels.includes('PB'),!!model.pb);
    if (model === score) assert.ok(canvas.labels.includes('+2'));
    if (model === all) assert.ok(canvas.labels.includes('最近 100 次'));
    assert.equal(Poster.png(canvas),'iVBORw0KGgoAAAANSUhEUg==');
  }
  assert.equal(colors.size,3);
}
assert.throws(()=>Poster.png({toDataURL:()=> 'data:,'}),/PNG/);
assert.throws(()=>Poster.draw({getContext:()=>null},score,'dark'),/画布/);
console.log('PASS exact 1080×1440 dimensions, theme separation, labels, raw base64 and encoding errors');

for (const records of [invalid,[row('one',0)],[row('a',1000),row('b',1000)], [row('a',20),row('b',0,'dnf'),row('c',15)]]) {
  const canvas = mockCanvas();
  const model = Poster.review(records,'all',now,group);
  Poster.draw(canvas,model,'dark');
  assert.equal(canvas.calls.filter(c=>c.name==='arc').length,model.valid);
  assert.equal(model.phases,null);
  assert.equal(canvas.labels.includes('本段没有有效成绩'),!model.valid);
}
console.log('PASS all DNF, zero time, flat, isolated and broken trend series never plot invalid values');

for (const scramble of ['','—','not a scramble','R U '.repeat(2500),'x'.repeat(10000)]) {
  const model = Poster.single([{...row('r',12000),splits:[1,2,3,4],scramble}],'r',{name:'训练'.repeat(30)});
  if (scramble!=='R U '.repeat(2500)) assert.equal(model.net,null);
  assert.equal(model.phases,null);
  const canvas = mockCanvas();
  Poster.draw(canvas,model,'constructor');
  assert.ok(canvas.labels.every(label=>label.length<=70));
  if (!model.scramble) assert.ok(canvas.labels.includes('本次未记录打乱'));
}
console.log('PASS unsupported moves omit the diagram, missing text, oversized input and invalid splits handled');
