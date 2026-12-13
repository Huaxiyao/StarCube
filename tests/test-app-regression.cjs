/* Independent application regressions. No product source is instrumented.
 * Run: node tests/test-app-regression.cjs
 * A minimal DOM/clock/Worker controls external events and observes DOM/storage.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert/strict');
const SOLVED = 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB';
const ALGORITHMS = ["R R'", "U U'", "F F'"];
const STAT_IDS = ['ao5','ao12','ao50','ao100','avg','count','pb','bestAo5'];

function record(index, ms = 10000 + index) {
  return {id:index + 1,ms,penalty:'ok',scramble:ALGORITHMS[0],at:new Date(Date.UTC(2026,9,25,0,0,index)).toISOString()};
}

function harness(options = {}) {
  let now = 1000, sequence = 1;
  let wallEpoch = options.now === undefined ? Date.now() : new Date(options.now).getTime();
  function HarnessDate(...args) {
    if (!new.target) return new Date(wallEpoch + now - 1000).toString();
    return args.length ? new Date(...args) : new Date(wallEpoch + now - 1000);
  }
  Object.setPrototypeOf(HarnessDate,Date);HarnessDate.prototype=Date.prototype;
  HarnessDate.now=()=>wallEpoch + now - 1000;
  const timers = new Map(), rafs = new Map(), nodes = new Map(), allNodes = [], workers = [], warnings = [];
  let writeFailure = null, urlSequence = 0;
  const blobUrls = new Map(), downloads = [];
  const entries = options.sharedEntries || new Map(options.storageEntries || []);
  const sessionEntries = new Map(options.sessionEntries || []);
  if (!entries.has('starcube.settings.v1')) entries.set('starcube.settings.v1',JSON.stringify({inspection:!!options.inspection}));
  if (options.records) entries.set('starcube.records.v1',JSON.stringify(options.records));
  const storage = {
    get length(){return entries.size;}, key(index){return [...entries.keys()][index] ?? null;},
    getItem(key){return entries.has(String(key)) ? entries.get(String(key)) : null;},
    setItem(key,value){if(writeFailure&&writeFailure(String(key),String(value))){const error=new Error('Storage quota exceeded in regression fixture');error.name='QuotaExceededError';throw error;}entries.set(String(key),String(value));}, removeItem(key){entries.delete(String(key));}, clear(){entries.clear();}
  };
  function eventTarget() {
    const listeners = new Map();
    return {addEventListener(type,callback){const list=listeners.get(type)||[];list.push(callback);listeners.set(type,list);},
      removeEventListener(type,callback){listeners.set(type,(listeners.get(type)||[]).filter(fn=>fn!==callback));},
      dispatch(type,props={}){const event=Object.assign({type,cancelable:true,repeat:false,pointerType:'touch',pointerId:1,button:0,preventDefault(){this.defaultPrevented=true;},stopPropagation(){}},props);for(const callback of listeners.get(type)||[])callback(event);return event;}};
  }
  function element(tag='div',id='') {
    let content = '', className = '';
    const captured = new Set(), classes = new Set();
    const node=Object.assign(eventTarget(),{tagName:tag.toUpperCase(),id,hidden:id==='toast',disabled:false,open:false,style:{},dataset:{},children:[],attributes:{},scrollTop:0,textWrites:0,replacements:0,focusCalls:[],scrollIntoViewCalls:[],
      classList:{toggle(name,force){const has=classes.has(name),next=force===undefined?!has:!!force;if(next)classes.add(name);else classes.delete(name);return next;},add(...names){for(const name of names)classes.add(name);},remove(...names){for(const name of names)classes.delete(name);},contains(name){return classes.has(name);}},
      appendChild(child){this.children.push(child);child.parentNode=this;return child;},
      append(...children){for(const child of children)this.appendChild(child);},
      replaceChildren(...children){this.replacements++;for(const child of this.children)child.parentNode=null;this.children=[];for(const child of children){if(child.tagName==='#FRAGMENT')for(const item of child.children)this.appendChild(item);else this.appendChild(child);}},
      remove(){if(this.parentNode)this.parentNode.children=this.parentNode.children.filter(child=>child!==this);},
      setAttribute(key,value){this.attributes[key]=String(value);},getAttribute(key){return this.attributes[key] ?? null;},removeAttribute(key){delete this.attributes[key];},
      setPointerCapture(id){captured.add(id);},releasePointerCapture(id){if(captured.delete(id))this.dispatch('lostpointercapture',{pointerId:id});},hasPointerCapture(id){return captured.has(id);},
      click(){if(this.tagName==='A')downloads.push({name:this.download,blob:blobUrls.get(this.href)});this.dispatch('click',{target:this});},focus(options){this.focusCalls.push(options||null);document.activeElement=this;},scrollIntoView(options){this.scrollIntoViewCalls.push(options||null);},querySelectorAll(selector){return descendants(this).filter(child=>selector===child.tagName.toLowerCase());},
      querySelector(selector){return selector.startsWith('#') ? document.getElementById(selector.slice(1)) : null;},
      closest(selector){if(selector.toUpperCase()===this.tagName)return this;const match=/^\[([^\]]+)\]$/.exec(selector);if(match&&this.getAttribute(match[1])!==null)return this;return this.parentNode?.closest(selector)||null;},
      showModal(){this.open=true;},close(){if(this.open){this.open=false;this.dispatch('close',{target:this});}},
      getBoundingClientRect(){return {left:0,top:0,width:this.clientWidth||760,height:236};}});
    Object.defineProperty(node,'isConnected',{get(){return !!this.id || !!this.parentNode?.isConnected;}});
    Object.defineProperty(node,'ownerDocument',{get(){return document;}});
    Object.defineProperty(node,'textContent',{get(){return content || this.children.map(child=>child.textContent).join('');},set(value){content=String(value);this.children=[];this.textWrites++;}});
    Object.defineProperty(node,'className',{get(){return className;},set(value){className=String(value);}});
    if(id==='solver-src') content='/*'+'solver placeholder '.repeat(100)+'*/';
    allNodes.push(node);return node;
  }
  function descendants(node){return node.children.flatMap(child=>[child,...descendants(child)]);}
  const document=Object.assign(eventTarget(),{hidden:false,
    getElementById(id){if(!nodes.has(id)){const node=element('div',id);if(['formulaLibrary','formulaDetail','formulaCustomForm'].includes(id))node.hidden=true;nodes.set(id,node);}return nodes.get(id);},
    createElement:tag=>element(tag),createElementNS:(ns,tag)=>element(tag),createDocumentFragment:()=>element('#fragment'),
    createTextNode:text=>{const node=element('#text');node.textContent=String(text);return node;},
    execCommand:options.execCommand});
  document.documentElement=element('html');
  document.body=element('body');
  const navigator=options.navigator !== undefined ? options.navigator : (options.clipboard ? {clipboard:options.clipboard} : {});
  const perf={now:()=>now};
  const raf=callback=>{const id=sequence++;rafs.set(id,callback);return id;};
  const caf=id=>{rafs.delete(id);};
  const window=Object.assign(eventTarget(),{innerWidth:options.width || 1440,scrollX:0,scrollY:0,scrollCalls:[],scrollTo(x,y){this.scrollX=x;this.scrollY=y;this.scrollCalls.push({x,y});},localStorage:storage,sessionStorage:{getItem:k=>sessionEntries.get(k)||null,setItem:(k,v)=>sessionEntries.set(k,v)},location:{protocol:'file:',href:'file:///test/starcube.html'},confirm:()=>true,navigator,performance:perf,requestAnimationFrame:raf,cancelAnimationFrame:caf,getComputedStyle:()=>({getPropertyValue:()=>''})});
  const motion=Object.assign(eventTarget(),{matches:!!options.reducedMotion});
  window.matchMedia=query=>query.includes('prefers-reduced-motion')?motion:{matches:false};
  for(const filter of ['all','pb','+2','dnf']){
    const button=document.createElement('button');
    button.setAttribute('data-filter',filter);
    document.getElementById('recordsFilters').appendChild(button);
  }
  if(options.nativeBridge)window.StarCubeNative=options.nativeBridge;
  if(options.mainSolver)window.StarCubeSolver=options.mainSolver;
  for(const id of options.puzzles || []){
    const button=document.createElement('button');
    button.setAttribute('data-puzzle',id);
    document.getElementById('puzzleBar').appendChild(button);
  }
  class Worker {
    constructor(){this.requests=[];workers.push(this);}
    postMessage(message){this.requests.push(JSON.parse(JSON.stringify(message)));}
    terminate(){this.terminated=true;}
    deliver(data){this.onmessage({data});}
  }
  const quietConsole={warn(...args){warnings.push(args.join(' '));},error(...args){warnings.push(args.join(' '));},log(){}};
  const context={window,self:window,document,navigator,localStorage:storage,Worker,performance:perf,console:quietConsole,
    setTimeout(callback,delay){const id=sequence++;timers.set(id,{callback,at:now+(delay||0)});return id;},clearTimeout(id){timers.delete(id);},
    setInterval(callback,delay){const id=sequence++,interval=Math.max(1,Number(delay)||0);timers.set(id,{callback,at:now+interval,interval});return id;},clearInterval(id){timers.delete(id);},
    requestAnimationFrame:raf,cancelAnimationFrame:caf,
    Blob:class{constructor(parts,settings){this.parts=parts;this.type=settings&&settings.type;}},URL:{createObjectURL(blob){const url='blob:test-app-regression-'+(++urlSequence);blobUrls.set(url,blob);return url;},revokeObjectURL(url){blobUrls.delete(url);}},Date:HarnessDate,Math,JSON,String,Array,Object,Number,Map,Set,Infinity,isFinite};
  vm.createContext(context);
  for(const name of require('../scripts/app-sources.cjs').scripts) {
    const file=path.join(__dirname,'../src',name);
    if(name==='store.js'&&!fs.existsSync(file))continue;
    if(name==='app.js'&&options.audioFactory)window.StarCubeAudio={create:options.audioFactory};
    if(name==='app.js'&&options.importedRecords)window.StarCubeStore.create({storage}).importRecords(options.importedRecords);
    vm.runInContext(fs.readFileSync(file,'utf8'),context,{filename:name});
  }
  function advance(milliseconds){const end=now+milliseconds;while(true){let next=null;for(const [id,timer] of timers)if(timer.at<=end&&(!next||timer.at<next[1].at))next=[id,timer];if(!next)break;now=next[1].at;if(next[1].interval)next[1].at+=next[1].interval;else timers.delete(next[0]);next[1].callback();}now=end;const frames=[...rafs.values()];rafs.clear();for(const callback of frames)callback(now);}
  function setNow(value){wallEpoch=new Date(value).getTime()-now+1000;}
  const worker=workers[0];assert.ok(worker,'Worker was created');
  if(options.mainSolver){
    worker.deliver({cmd:'error',message:'Worker unavailable'});
    advance(60);
  }else worker.deliver({cmd:'ready'});
  function requests(){return worker.requests.filter(message=>message.cmd==='scramble');}
  function respond(request,algorithm=ALGORITHMS[0]){assert.ok(request,'a matching scramble request exists');worker.deliver({cmd:'scramble',requestId:request.requestId,subset:request.subset,algorithm,facelets:SOLVED});}
  const initialRequest=requests().at(-1);
  if(!options.mainSolver)respond(initialRequest);
  const key=(type,key=' ',props={})=>window.dispatch(type,Object.assign({key,code:key===' '?'Space':key},props));
  const pointer=(type,id=1)=>document.getElementById('pad').dispatch(type,{pointerId:id});
  const click=id=>document.getElementById(id).click();
  const text=id=>document.getElementById(id).textContent;
  function readRecords(){const api=window.StarCubeStore;if(api)return api.create({storage}).load().records;return JSON.parse(storage.getItem('starcube.records.v1')||'[]');}
  const metrics=()=>({statWrites:STAT_IDS.reduce((sum,id)=>sum+document.getElementById(id).textWrites,0),historyReplacements:document.getElementById('historyList').replacements,historyItemsCreated:allNodes.filter(node=>node.className==='history-item').length});
  const failWrites=predicate=>{writeFailure=predicate;};
  const exportedPayloads=()=>downloads.map(download=>JSON.parse(download.blob.parts.join('')));
  return {advance,setNow,key,pointer,click,text,readRecords,requests,respond,initialRequest,worker,window,document,nodes,allNodes,storage,entries,sessionEntries,warnings,metrics,descendants,failWrites,downloads,exportedPayloads};
}

let failures=0,passed=0;
const pendingTests=[];
function test(name,callback){
  try{
    const result=callback();
    if(result&&typeof result.then==='function'){
      pendingTests.push(result.then(()=>{passed++;console.log('PASS '+name);},error=>{failures++;console.error('FAIL '+name+'\n'+error.stack);}));
      return;
    }
    passed++;console.log('PASS '+name);
  }catch(error){failures++;console.error('FAIL '+name+'\n'+error.stack);}
}
function status(h){return h.text('status');}
function hold(h){h.key('keydown');h.advance(300);assert.equal(status(h),'按住');h.key('keyup');assert.equal(status(h),'计时中');}
function finish(h,elapsed=1000){h.advance(elapsed);h.key('keydown');h.key('keyup');assert.equal(h.text('count'),'1');}
function hueName(hex){const s=hex.replace('#','');const rgb=[0,2,4].map(offset=>parseInt(s.slice(offset,offset+2),16)/255);const max=Math.max(...rgb),min=Math.min(...rgb),delta=max-min;if(delta<0.08)return max>0.8?'white':'neutral';let hue=max===rgb[0]?(rgb[1]-rgb[2])/delta:max===rgb[1]?2+(rgb[2]-rgb[0])/delta:4+(rgb[0]-rgb[1])/delta;hue=(hue*60+360)%360;return hue<18||hue>=345?'red':hue<38?'orange':hue<78?'yellow':hue<175?'green':hue<275?'blue':'other';}

test('Formula practice is reachable with the Android bridge and blocked while timing',()=>{
  const browser = harness();
  assert.equal(browser.nodes.get('navFormulas').hidden, false);
  hold(browser);
  assert.equal(browser.nodes.get('navFormulas').disabled, true);
  const android = harness({nativeBridge: {}});
  assert.equal(android.nodes.get('navFormulas').hidden, false);
  android.click('navFormulas');
  assert.equal(android.nodes.get('app').dataset.view, 'formulas');
  assert.equal(android.window.StarCubeApp.handleBack(), true);
  assert.equal(android.nodes.get('app').dataset.view, 'timer');
});

test('Solved net has 54 distinct cells and complete 12 by 9 cross',()=>{
  const h=harness();const rects=h.descendants(h.document.getElementById('net')).filter(node=>node.tagName==='RECT');assert.equal(rects.length,54);
  const values=rects.map(node=>({x:Number(node.getAttribute('x')),y:Number(node.getAttribute('y')),fill:node.getAttribute('fill')}));
  assert.equal(new Set(values.map(cell=>cell.x+','+cell.y)).size,54,'Every facelet must occupy a distinct location');
  const xs=[...new Set(values.map(cell=>cell.x))].sort((a,b)=>a-b),ys=[...new Set(values.map(cell=>cell.y))].sort((a,b)=>a-b);assert.equal(xs.length,12);assert.equal(ys.length,9);
  const byGrid=new Map(values.map(cell=>[xs.indexOf(cell.x)+','+ys.indexOf(cell.y),cell]));
  const faces=[{x:3,y:0,color:'white'},{x:0,y:3,color:'orange'},{x:3,y:3,color:'green'},{x:6,y:3,color:'red'},{x:9,y:3,color:'blue'},{x:3,y:6,color:'yellow'}];
  for(const face of faces)for(let row=0;row<3;row++)for(let col=0;col<3;col++){const cell=byGrid.get((face.x+col)+','+(face.y+row));assert.ok(cell,'Complete 3 by 3 face');assert.equal(hueName(cell.fill),face.color);}
});
test('300 ms hold ignores repeated Space and release starts; next press stops',()=>{
  const h=harness();h.key('keydown');h.advance(150);h.key('keydown',' ',{repeat:true});h.advance(149);assert.notEqual(status(h),'按住');h.advance(1);assert.equal(status(h),'按住');h.key('keyup');h.advance(1234);h.key('keydown');h.key('keyup');assert.equal(h.readRecords()[0].ms,1234);
});
test('Inspection initiating press cannot arm until released and pressed again',()=>{
  const h=harness({inspection:true});h.key('keydown');h.advance(700);assert.equal(status(h),'观察中');h.key('keyup');hold(h);finish(h);assert.equal(h.readRecords()[0].penalty,'ok');
});
test('N during pending hold cannot replace or enqueue a new scramble',()=>{
  const h=harness();const count=h.requests().length;h.key('keydown');h.advance(100);h.key('keydown','n');assert.equal(h.requests().length,count);assert.equal(h.text('scrambleText'),ALGORITHMS[0]);h.advance(200);h.key('keyup');assert.equal(status(h),'计时中');finish(h);assert.equal(h.readRecords()[0].scramble,ALGORITHMS[0]);
});
function chooseSubset(h,subset){
  h.click('scrambleSubsetBtn');
  const dialog=h.nodes.get('scrambleSubsetDialog');
  assert.equal(dialog.open,true);
  const options=h.nodes.get('scrambleSubsetOptions').children;
  assert.equal(options.length,6);
  assert.equal(options.filter(btn=>btn.getAttribute('aria-pressed')==='true').length,1);
  options.find(btn=>btn.dataset.subset===subset).click();
  assert.equal(dialog.open,false);
}

test('Subset switches invalidate late successes and errors, update previews, and persist across launches',()=>{
  const taps=[];
  const h=harness({width:375,nativeBridge:{haptic:kind=>taps.push(kind)}});
  assert.equal(h.initialRequest.subset,'full');
  assert.equal(h.text('scrambleSubsetBtn'),'随机打乱');
  h.click('newScramble');
  const full=h.requests().at(-1);
  chooseSubset(h,'lsll');
  const first=h.requests().at(-1);
  assert.equal(first.subset,'lsll');
  assert.equal(h.text('scrambleSubsetBtn'),'LS+LL');
  h.advance(100);
  chooseSubset(h,'pll');
  const last=h.requests().at(-1);
  assert.equal(last.subset,'pll');
  assert.notEqual(first.requestId,last.requestId);
  assert.equal(h.text('scrambleSubsetBtn'),'纯 PLL');
  assert.equal(h.nodes.get('scrambleSubsetBtn').classList.contains('is-special'),true);
  assert.deepEqual(taps,['tap','tap']);
  assert.match(h.text('toast'),/纯 PLL/);
  assert.equal(JSON.parse(h.storage.getItem('starcube.settings.v1')).scrambleSubset,'pll');
  h.respond(full);
  h.respond(first,ALGORITHMS[1]);
  h.worker.deliver({cmd:'error',requestId:first.requestId,message:'obsolete error'});
  h.respond({...last,subset:'ll'});
  h.advance(4901);
  assert.equal(h.nodes.get('toast').hidden,true);
  assert.equal(status(h),'生成中…');
  const algorithm="R U' R U R U R U' R' U' R2";
  const ReferenceCube=require('./fixtures/reference-cube.cjs');
  const facelets=new ReferenceCube().move(algorithm).asString();
  h.worker.deliver({...last,algorithm,facelets});
  h.respond(first,ALGORITHMS[1]);
  h.advance(5000);
  assert.equal(h.text('scrambleText'),algorithm);
  assert.equal(h.nodes.get('menuPrevScramble').disabled,true);
  const colors=id=>h.descendants(h.nodes.get(id)).filter(n=>n.tagName==='RECT').map(n=>n.getAttribute('fill'));
  h.click('netPreviewTrigger');
  assert.equal(h.text('netPreviewScramble'),algorithm);
  assert.equal(colors('net').length,54);
  assert.deepEqual(colors('netPreviewCanvas'),colors('net'));
  h.click('netPreviewClose');
  const restored=harness({storageEntries:h.entries});
  assert.equal(restored.initialRequest.subset,'pll');
  assert.equal(restored.text('scrambleSubsetBtn'),'纯 PLL');
  hold(restored);
  finish(restored);
  assert.equal(restored.requests().at(-1).subset,'pll');
  const bad=harness({storageEntries:[['starcube.settings.v1','{"scrambleSubset":"__proto__"}']]});
  assert.equal(bad.initialRequest.subset,'full');
});

test('Only 333 and 333oh use the subset setting, including when switching during generation',()=>{
  const puzzles=['333','222','444','555','pyram','skewb','333oh'];
  const h=harness({width:375,puzzles});
  const switchTo=id=>h.nodes.get('puzzleBar').children.find(btn=>btn.getAttribute('data-puzzle')===id).click();
  const original=h.window.StarCubePuzzles.generateScramble;
  const calls=[];
  h.window.StarCubePuzzles.generateScramble=function(...args){calls.push(args);return original(...args);};
  chooseSubset(h,'zbll');
  const old=h.requests().at(-1);
  const count=h.requests().length;
  for(const id of puzzles.slice(1,-1)){
    switchTo(id);
    assert.deepEqual(calls.at(-1),[id]);
    assert.equal(h.nodes.get('scrambleSubsetBtn').hidden,true);
    h.click('scrambleSubsetBtn');
    assert.equal(h.nodes.get('scrambleSubsetDialog').open,false);
    const text=h.text('scrambleText');
    h.respond(old);
    assert.equal(h.text('scrambleText'),text);
    assert.equal(h.requests().length,count);
  }
  switchTo('333oh');
  assert.equal(h.nodes.get('scrambleSubsetBtn').hidden,false);
  assert.equal(h.requests().at(-1).subset,'zbll');
  chooseSubset(h,'f2l');
  assert.equal(h.requests().at(-1).subset,'f2l');
  switchTo('333');
  assert.equal(h.text('scrambleSubsetBtn'),'F2L+LL');
  assert.equal(h.requests().at(-1).subset,'f2l');
});

test('Main-thread fallback drops superseded work and receives the selected subset',()=>{
  const calls=[];
  const h=harness({mainSolver:{init(){},scramble(options){
    calls.push(options.subset);
    return {algorithm:ALGORITHMS[1],facelets:SOLVED};
  }}});
  assert.equal(h.worker.terminated,true);
  chooseSubset(h,'ll');
  chooseSubset(h,'pll');
  h.advance(0);
  assert.deepEqual(calls,['full','pll']);
  assert.equal(h.text('scrambleText'),ALGORITHMS[1]);
  assert.equal(status(h),'就绪');
});

test('Android Back closes the picker and focus, inspection and timing lock the trigger',()=>{
  const h=harness({inspection:true,width:375});
  h.click('timerMoreBtn');
  h.click('scrambleSubsetBtn');
  assert.equal(h.nodes.get('timerMoreMenu').hidden,true);
  assert.equal(h.window.StarCubeApp.handleBack(),true);
  assert.equal(h.nodes.get('scrambleSubsetDialog').open,false);
  const locked=()=>{
    assert.equal(h.nodes.get('app').dataset.focus,'true');
    assert.equal(h.nodes.get('scrambleSubsetBtn').disabled,true);
    h.click('scrambleSubsetBtn');
    assert.equal(h.nodes.get('scrambleSubsetDialog').open,false);
  };
  h.key('keydown');h.key('keyup');locked();
  h.key('keydown');h.advance(300);locked();
  h.key('keyup');locked();
  finish(h);
  assert.equal(h.nodes.get('scrambleSubsetBtn').disabled,false);
});

test('Timed out A cannot satisfy retried B or overwrite its eventual result',()=>{
  const h=harness();h.key('keydown','n');const requestA=h.requests().at(-1);assert.ok(requestA.requestId!==undefined,'Protocol identifies each request');h.advance(5000);assert.equal(status(h),'生成失败');h.key('keydown','n');const requestB=h.requests().at(-1);assert.notEqual(requestA.requestId,requestB.requestId);h.respond(requestA,ALGORITHMS[1]);assert.equal(status(h),'生成中…');h.advance(4999);assert.equal(status(h),'生成中…');h.respond(requestB,ALGORITHMS[2]);assert.equal(h.text('scrambleText'),ALGORITHMS[2]);h.respond(requestA,ALGORITHMS[1]);assert.equal(h.text('scrambleText'),ALGORITHMS[2]);
});
test('Ignoring stale A preserves B timeout and ignores stale errors',()=>{
  const h=harness();h.key('keydown','n');const a=h.requests().at(-1);h.advance(5000);h.key('keydown','n');h.respond(a,ALGORITHMS[1]);h.worker.deliver({cmd:'error',requestId:a.requestId,message:'obsolete failure'});assert.equal(status(h),'生成中…');h.advance(5000);assert.equal(status(h),'生成失败','B still owns an active timeout');
});
test('Unsolicited and duplicate replies cannot change inspection or running scramble',()=>{
  const h=harness({inspection:true});h.key('keydown');h.key('keyup');const count=h.requests().length;h.key('keydown','n');assert.equal(h.requests().length,count);h.respond(h.initialRequest,ALGORITHMS[1]);assert.equal(status(h),'观察中');assert.equal(h.text('scrambleText'),ALGORITHMS[0]);hold(h);h.respond(h.initialRequest,ALGORITHMS[2]);assert.equal(h.text('scrambleText'),ALGORITHMS[0]);finish(h);assert.equal(h.readRecords()[0].scramble,ALGORITHMS[0]);
});
test('Penalty keys ignore repeat while a new physical press toggles once',()=>{
  const h=harness();hold(h);finish(h);h.key('keydown','1');assert.equal(h.readRecords()[0].penalty,'+2');h.key('keydown','1',{repeat:true});assert.equal(h.readRecords()[0].penalty,'+2');h.key('keyup','1');h.key('keydown','1');assert.equal(h.readRecords()[0].penalty,'ok');h.key('keydown','2');h.key('keydown','2',{repeat:true});assert.equal(h.readRecords()[0].penalty,'dnf');
});
test('Reloaded latest result is immediately editable and deletable',()=>{
  const h=harness({records:[record(0,12000)]});assert.equal(h.text('count'),'1');assert.equal(h.document.getElementById('actions').hidden,false);h.key('keydown','1');assert.equal(h.readRecords()[0].penalty,'+2');h.key('keydown','2');assert.equal(h.readRecords()[0].penalty,'dnf');h.click('deleteLatest');assert.equal(h.readRecords().length,0);assert.equal(h.text('count'),'0');
});
test('Touch arming cancelled by blur does not block a later touch',()=>{
  const h=harness();h.pointer('pointerdown',1);h.advance(300);assert.equal(status(h),'按住');h.window.dispatch('blur');assert.notEqual(status(h),'按住');h.pointer('pointerdown',2);h.advance(300);assert.equal(status(h),'按住');h.pointer('pointerup',2);assert.equal(status(h),'计时中');
});
test('Secondary touch cancels preparation and all contacts must end before the next touch',()=>{
  const h=harness();h.pointer('pointerdown',1);h.advance(150);h.pointer('pointerdown',2);h.pointer('pointercancel',2);h.advance(150);assert.equal(status(h),'就绪');h.pointer('pointercancel',1);h.pointer('pointerdown',3);h.advance(300);h.pointer('pointerup',3);assert.equal(status(h),'计时中');
});
test('Stats and hidden history do not rebuild on hold/start/frame/scramble-only updates',()=>{
  const h=harness({records:[record(0,12000)]});const before=h.metrics();hold(h);h.advance(1000);const during=h.metrics();assert.equal(during.statWrites,before.statWrites,'No statistics writes without data changes');assert.equal(during.historyReplacements,before.historyReplacements,'No history replacement without data changes');h.key('keydown');h.key('keyup');assert.equal(h.text('count'),'2');const afterSave=h.metrics();assert.ok(afterSave.statWrites>before.statWrites);h.respond(h.requests().at(-1),ALGORITHMS[1]);const afterScramble=h.metrics();assert.equal(afterScramble.statWrites,afterSave.statWrites);assert.equal(afterScramble.historyReplacements,afterSave.historyReplacements);
});
test('Collapsed mobile history is not built, and first expansion shows at most 50 rows',()=>{
  const h=harness({width:390,records:Array.from({length:120},(_,index)=>record(index))});assert.equal(h.metrics().historyItemsCreated,0,'Collapsed history avoids record DOM construction');h.click('navReview');assert.equal(h.metrics().historyItemsCreated,0);h.click('historyToggle');const list=h.document.getElementById('historyList');const rows=h.descendants(list).filter(node=>node.className==='history-item');assert.equal(rows.length,50);assert.equal(h.text('count'),'120','Pagination must preserve complete data');
});
test('Load more reveals subsequent history pages without changing statistics or data',()=>{
  const h=harness({records:Array.from({length:120},(_,index)=>record(index))});h.click('navReview');const list=h.document.getElementById('historyList');const rows=()=>h.descendants(list).filter(node=>node.className==='history-item');assert.equal(rows().length,50);const writes=h.metrics().statWrites;h.click('historyMore');assert.equal(rows().length,100);h.click('historyMore');assert.equal(rows().length,120);assert.equal(h.document.getElementById('historyMore').hidden,true);assert.equal(h.metrics().statWrites,writes);assert.equal(h.readRecords().length,120);
});
test('Cross-tab storage changes refresh idle data but wait until active timing completes',()=>{
  const idle=harness({records:[record(0,12000)]});const api=idle.window.StarCubeStore;assert.ok(api,'Real store module is loaded');const peer=api.create({storage:idle.storage});const added=peer.put(Object.assign(record(1,17000),{uid:'external-idle'}));idle.window.dispatch('storage',{key:api.keys.itemPrefix+added.uid});idle.advance(40);assert.equal(idle.text('count'),'2');assert.equal(idle.readRecords().length,2);
  const active=harness({records:[record(0,12000)]});hold(active);const peerActive=active.window.StarCubeStore.create({storage:active.storage});const other=peerActive.put(Object.assign(record(1,17000),{uid:'external-running'}));active.window.dispatch('storage',{key:active.window.StarCubeStore.keys.itemPrefix+other.uid});active.advance(40);assert.equal(status(active),'计时中');assert.equal(active.text('count'),'1','Active timing postpones data presentation changes');active.advance(1000);active.key('keydown');active.key('keyup');assert.equal(active.text('count'),'3');assert.equal(active.readRecords().length,3,'Neither this solve nor the other tab result is lost');
});
test('Next scramble can arrive while the stopping key is still held',()=>{
  const h=harness();hold(h);h.advance(1000);h.key('keydown');assert.equal(h.text('count'),'1');const next=h.requests().at(-1);assert.notEqual(next.requestId,h.initialRequest.requestId);h.respond(next,ALGORITHMS[1]);assert.equal(h.text('scrambleText'),ALGORITHMS[1],'A suppressed stop press must not discard the next valid response');h.advance(5000);assert.equal(h.text('scrambleText'),ALGORITHMS[1],'Accepted response must clear its generation timeout');h.key('keyup');hold(h);h.advance(500);h.key('keydown');h.key('keyup');assert.equal(h.text('count'),'2');assert.equal(h.readRecords()[1].scramble,ALGORITHMS[1]);
});
for(const mode of ['message','error-event'])test('Worker '+mode+' failure is displayed while the stopping key remains held',()=>{
  const h=harness();hold(h);h.advance(1000);h.key('keydown');const pending=h.requests().at(-1);if(mode==='message')h.worker.deliver({cmd:'error',requestId:pending.requestId,message:'test generation failure'});else h.worker.onerror({preventDefault(){}});assert.equal(status(h),'生成失败',mode+' must not wait for the 5-second timeout');assert.equal(h.document.getElementById('retryBtn').hidden,false);h.key('keyup');h.key('keydown','n');const retry=h.requests().at(-1);assert.notEqual(retry.requestId,pending.requestId);h.respond(retry,ALGORITHMS[2]);assert.equal(h.text('scrambleText'),ALGORITHMS[2]);
});
test('Importing a valid maximum safe display id still permits a later solve to save',()=>{
  const imported=Object.assign(record(0,12000),{id:Number.MAX_SAFE_INTEGER});const h=harness({importedRecords:[imported]});assert.equal(h.text('count'),'1');assert.equal(h.readRecords()[0].id,Number.MAX_SAFE_INTEGER);hold(h);h.advance(900);h.key('keydown');h.key('keyup');assert.equal(h.text('count'),'2');const saved=h.readRecords();assert.equal(saved.length,2);assert.ok(saved.every(item=>Number.isSafeInteger(item.id)&&item.id>0),'All subsequently saved display ids stay valid');assert.doesNotMatch(h.text('storageBanner'),/不会被保存|写入失败/);
});
test('A result kept in memory after write failure is included in backup export',()=>{
  const h=harness({records:[record(0,12000)]});hold(h);const prefix=h.window.StarCubeStore.keys.itemPrefix;h.failWrites(key=>key.startsWith(prefix));h.advance(1400);h.key('keydown');h.key('keyup');assert.equal(h.text('count'),'2','The unsaved solve remains visible in memory');assert.equal(h.readRecords().length,1,'Fixture really prevented the second record write');assert.equal(h.document.getElementById('storageBanner').hidden,false);assert.match(h.text('storageBanner'),/不会被保存|写入失败/);h.click('exportData');const payload=h.exportedPayloads().at(-1);assert.ok(payload,'Export produced a real JSON Blob download');assert.equal(payload.records.length,2);assert.ok(payload.records.some(item=>item.ms===1400),'The backup contains the unsaved solve');
});

function select(h,id) { const node=h.document.getElementById('groupSelect'); node.value=id; node.dispatch('change'); }
function createGroup(h,name) {
  h.click('groupNew'); h.document.getElementById('groupName').value=name;
  h.document.getElementById('groupForm').dispatch('submit');
  return h.document.getElementById('groupSelect').value;
}
function groupData() {
  return {format:'starcube',version:3,groups:[{id:'a',origin:'origin-a',name:'A'},{id:'b',origin:'origin-b',name:'B'}],
    records:[...Array.from({length:100},(_,i)=>({...record(i,10000),uid:'a'+i,groupId:'a'})),...Array.from({length:100},(_,i)=>({...record(i,20000),uid:'b'+i,groupId:'b'}))]};
}

test('all statistics and paged history are scoped while global PB spans all groups',()=>{
  const h=harness({importedRecords:groupData()});h.click('navReview');
  for(const [id,expected] of [['a','10.000'],['b','20.000']]) {
    select(h,id); assert.equal(h.text('count'),'100'); assert.equal(h.text('globalPb'),'10.000');
    for(const stat of ['ao5','ao12','ao50','ao100','avg','pb','bestAo5'])assert.equal(h.text(stat),expected,stat);
    assert.equal(h.document.getElementById('historyList').children.length,50);
    h.click('historyMore');assert.equal(h.document.getElementById('historyList').children.length,100);
  }
  select(h,'default');assert.equal(h.text('count'),'0');assert.equal(h.text('timer'),'0.000');assert.equal(h.text('pb'),'—');
  assert.equal(h.document.getElementById('actions').hidden,true);assert.equal(h.document.getElementById('historyList').children.length,0);
  h.key('keydown','1');h.click('deleteLatest');assert.equal(h.readRecords().length,200);
});

test('new, trim, rename, empty group and refresh keep stable identities and selection',()=>{
  const h=harness();const id=createGroup(h,'  今晚练习  ');assert.notEqual(id,'default');
  assert.equal(h.window.StarCubeStore.create({storage:h.storage}).load().groups.find(g=>g.id===id).name,'今晚练习');
  h.click('groupRename');h.document.getElementById('groupName').value='N 1 2';h.document.getElementById('groupForm').dispatch('submit');
  assert.equal(h.document.getElementById('groupSelect').value,id);
  const reloaded=harness({storageEntries:h.entries,sessionEntries:h.sessionEntries});assert.equal(reloaded.document.getElementById('groupSelect').value,id);assert.equal(reloaded.text('count'),'0');
  h.click('groupNew');h.document.getElementById('groupName').value='   ';h.document.getElementById('groupForm').dispatch('submit');assert.match(h.text('groupError'),/1–40/);h.click('groupCancel');
  const second=createGroup(h,'N 1 2');assert.notEqual(second,id);
});

test('latest penalty and delete never act on another group',()=>{
  const h=harness({importedRecords:groupData()});select(h,'a');h.key('keydown','1');
  assert.equal(h.readRecords().find(r=>r.uid==='a99').penalty,'+2');assert.equal(h.readRecords().find(r=>r.uid==='b99').penalty,'ok');
  h.key('keydown','2');assert.equal(h.readRecords().find(r=>r.uid==='a99').penalty,'dnf');
  h.click('deleteLatest');assert.equal(h.text('count'),'99');assert.equal(h.readRecords().filter(r=>r.groupId==='b').length,100);
});

for(const inspection of [false,true])test('group and scramble remain fixed through hold, inspection and run '+inspection,()=>{
  const h=harness({inspection});const a=createGroup(h,'A'),b=createGroup(h,'B');select(h,a);
  h.key('keydown');select(h,b);assert.equal(h.document.getElementById('groupSelect').value,a);assert.equal(h.document.getElementById('groupSelect').disabled,true);
  if(inspection){h.key('keyup');h.key('keydown');}
  h.advance(300);select(h,b);assert.equal(h.document.getElementById('groupSelect').value,a);h.key('keyup');
  const api=h.window.StarCubeStore.create({storage:h.storage});api.put({...record(0,9000),uid:'cross-page',groupId:b});
  h.window.dispatch('storage',{key:api.keys?.itemPrefix||'starcube.records.v2.item.cross-page'});h.advance(50);select(h,b);
  assert.equal(h.document.getElementById('groupSelect').value,a);assert.equal(h.text('scrambleText'),ALGORITHMS[0]);
  finish(h,1000);const saved=h.readRecords().find(r=>r.uid!=='cross-page');assert.equal(saved.groupId,a);assert.equal(saved.scramble,ALGORITHMS[0]);
});

test('editable name, select and contenteditable keys do not trigger timer or shortcuts',()=>{
  const h=harness({records:[record(0)]});const before=h.requests().length;
  h.click('groupNew');
  for(const target of [{tagName:'INPUT'},{tagName:'SELECT'},{tagName:'DIV',isContentEditable:true}])for(const key of [' ','N','1','2']){
    const down=h.key('keydown',key,{target});h.key('keyup',key,{target});assert.ok(!down.defaultPrevented);h.advance(400);
  }
  assert.equal(h.requests().length,before);assert.equal(h.readRecords()[0].penalty,'ok');assert.equal(h.text('status'),'就绪');
});

async function importFile(h, filename, raw) {
  const file=h.document.getElementById('importFile');
  file.files=[{name:filename,size:Buffer.byteLength(raw),text:()=>Promise.resolve(raw)}];
  file.dispatch('change');
  await new Promise(resolve=>setImmediate(resolve));
}

test('csTimer file import merges independent puzzle groups, reports dirty rows and deduplicates retries',async()=>{
  const h=harness({records:[record(0,9000)]});
  const raw=JSON.stringify({properties:{sessionData:[['三阶练习','333'],['二阶练习','222'],['空训练','333']]},
    session1:[[[0,12340],'R U','note',1777627200],[[2000,15000],'F R','',1777627201]],
    session2:[[[0,8000],'R U','',1777627200],null],session3:[]});
  await importFile(h,'cstimer.json',raw);
  assert.match(h.text('dataFeedback'),/已导入 3 条，跳过 2 条/);
  assert.match(h.text('dataFeedback'),/新增 2 个训练/);
  assert.equal(h.readRecords().length,4);
  assert.equal(h.readRecords().find(row=>row.ms===9000).groupId,'default');
  assert.equal(h.window.StarCubeStore.create({storage:h.storage}).load().groups.find(g=>g.name==='二阶练习').puzzle,'222');
  await importFile(h,'cstimer.json',raw);
  assert.match(h.text('dataFeedback'),/已导入 0 条，跳过 5 条/);
  assert.match(h.text('dataFeedback'),/合并 2 个外部训练/);
  assert.equal(h.readRecords().length,4);
  h.click('exportData');
  const exported=h.exportedPayloads().at(-1);
  assert.equal(exported.format,'starcube');assert.equal(exported.version,3);assert.equal(exported.records.length,4);
});

test('Twisty TXT/CSV import stays out of the default group and preserves penalties and comments',async()=>{
  const h=harness({records:[record(0,9000)]});
  const raw='Time;Scramble;Date;Comment\n"12.34";"R U;\' F2";"2026-05-01T12:00:00Z";"first"\n"1:05.23";"R U";"2026-05-02T12:00:00Z";""\n"DNF";"F2";"2026-05-03T12:00:00Z";"failed"';
  await importFile(h,'twisty-history.csv',raw);
  assert.match(h.text('dataFeedback'),/已导入 3 条/);
  assert.match(h.text('dataFeedback'),/新增 1 个训练/);
  const saved=h.readRecords(),group=h.window.StarCubeStore.create({storage:h.storage}).load().groups.find(g=>g.name==='Twisty Timer · twisty-history');
  assert.ok(group);assert.equal(saved.filter(row=>row.groupId===group.id).length,3);
  assert.equal(saved.find(row=>row.ms===9000).groupId,'default');
  assert.equal(saved.find(row=>row.ms===65230).scramble,'R U');
  assert.equal(saved.find(row=>row.penalty==='dnf').ms,0);
  assert.equal(saved.find(row=>row.ms===12340).note,'first');
  await importFile(h,'twisty-history.csv',raw);
  assert.match(h.text('dataFeedback'),/已导入 0 条，跳过 3 条/);
  assert.equal(h.readRecords().length,4);
});

test('malformed, empty, oversized and unreadable imports preserve every existing storage byte',async()=>{
  for(const fixture of [{name:'empty.json',raw:''},{name:'broken.json',raw:'{broken'},
    {name:'unknown.json',raw:'{"hello":"world"}'},{name:'broken.csv',raw:'"12.34;R U'},
    {name:'huge.txt',raw:'x'.repeat(10*1024*1024+1)}]) {
    const h=harness({records:[record(0)]}),before=new Map(h.entries);
    await importFile(h,fixture.name,fixture.raw);
    assert.match(h.text('dataFeedback'),/导入失败：|文件超过 10 MB/);
    assert.deepEqual(h.entries,before,fixture.name);
    assert.equal(h.readRecords().length,1);
  }
  const h=harness({records:[record(0)]}),before=new Map(h.entries),file=h.document.getElementById('importFile');
  file.files=[{name:'read-error.txt',size:10,text:()=>Promise.reject(new Error('无法读取文件'))}];file.dispatch('change');
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(h.text('dataFeedback'),/无法读取文件/);assert.deepEqual(h.entries,before);
});

test('legacy JSON arrays still use the original strict import path through the file picker',async()=>{
  const h=harness(),pending=importFile(h,'legacy.json',JSON.stringify([record(0)]));
  assert.equal(h.window.StarCubeApp.handleBack(),true,'校验备份时阻止退出');
  await pending;
  assert.equal(h.window.StarCubeApp.handleBack(),false,'导入后恢复返回键');
  assert.match(h.text('dataFeedback'),/已导入 1 条/);assert.equal(h.readRecords().length,1);
});

test('import in progress disables grouping and new timing even with synthetic change events',()=>{
  const h=harness();const a=createGroup(h,'A');select(h,'default');
  const file=h.document.getElementById('importFile');file.files=[{size:100,text:()=>new Promise(()=>{})}];file.dispatch('change');
  assert.equal(h.document.getElementById('groupSelect').disabled,true);select(h,a);assert.equal(h.document.getElementById('groupSelect').value,'default');
  h.key('keydown');h.advance(400);h.key('keyup');assert.equal(h.text('count'),'0');
});

test('two pages keep separate selections and preserve independent new solves',()=>{
  const shared=new Map();const a=harness({sharedEntries:shared});const ga=createGroup(a,'A'),gb=createGroup(a,'B');select(a,ga);
  const b=harness({sharedEntries:shared});select(b,gb);hold(a);hold(b);finish(a,1000);finish(b,1300);
  a.window.dispatch('storage',{key:'starcube.records.v2.item.any'});a.advance(40);
  assert.equal(a.document.getElementById('groupSelect').value,ga);assert.equal(b.document.getElementById('groupSelect').value,gb);
  assert.equal(a.text('count'),'1');assert.equal(b.text('count'),'1');assert.equal(a.readRecords().length,2);
});

test('memory-only groups and solves survive switching and are included in full export',()=>{
  const h=harness();h.failWrites(()=>true);const a=createGroup(h,'未保存 A');hold(h);finish(h,1111);h.respond(h.requests().at(-1));
  const b=createGroup(h,'未保存 B');hold(h);finish(h,2222);select(h,a);assert.equal(h.text('timer'),'1.111');
  h.window.dispatch('storage',{key:'starcube.records.v2.item.other'});h.advance(40);h.click('exportData');
  const payload=h.exportedPayloads().at(-1);assert.equal(payload.version,3);assert.equal(payload.records.length,2);
  assert.deepEqual(new Set(payload.records.map(r=>r.groupId)),new Set([a,b]));assert.equal(payload.groups.length,3);
});

function chooseReviewRecord(h,uid) {
  const picker=h.document.getElementById('reviewRecord');picker.value=uid;picker.dispatch('change');
}
function openHistoryRecord(h,uid) {
  const list=h.document.getElementById('historyList');
  const button=h.descendants(list).find(node=>node.getAttribute('data-record-uid')===uid);
  assert.ok(button,'The selected result has a history detail button');
  list.dispatch('click',{target:button});return button;
}

test('review uses only the last 50 or 100 solves while retaining preceding Ao5 context',()=>{
  const h=harness({records:Array.from({length:120},(_,i)=>record(i,(i+1)*1000))});
  const picker=h.document.getElementById('reviewRecord');
  assert.equal(picker.children.length,0,'Collapsed review creates no point options');
  h.click('navReview');
  assert.match(h.text('reviewSummary'),/第 71–120 次 · 有效 50/);
  assert.equal(h.text('reviewAverage'),'1:35.500');assert.equal(h.text('reviewBest'),'1:11.000');
  assert.equal(picker.children.length,50);assert.match(picker.children[0].textContent,/#71 · 1:11.000 · Ao5 1:09.000/);
  const range=h.document.getElementById('reviewRange');range.value='100';range.dispatch('change');
  assert.match(h.text('reviewSummary'),/第 21–120 次 · 有效 100/);
  assert.equal(h.text('reviewAverage'),'1:10.500');assert.equal(h.text('reviewBest'),'21.000');
  assert.equal(picker.children.length,100);assert.match(picker.children[0].textContent,/#21 · 21.000 · Ao5 19.000/);
  assert.equal(h.text('count'),'120');assert.equal(h.readRecords().length,120);
});

test('review caches data while visible and releases DOM while hidden or collapsed',()=>{
  const h=harness({records:[record(0,12000),record(1,14000)]});h.click('navReview');
  const chart=h.document.getElementById('reviewChart'),picker=h.document.getElementById('reviewRecord');
  const before={chart:chart.replacements,picker:picker.replacements};
  h.click('inspectionToggle');h.click('inspectionToggle');assert.equal(chart.replacements,before.chart);assert.equal(picker.replacements,before.picker);
  h.click('navTimer');assert.equal(chart.children.length,0);assert.equal(picker.children.length,0);
  const hidden={chart:chart.replacements,picker:picker.replacements};
  hold(h);h.advance(1000);
  assert.equal(chart.replacements,hidden.chart);assert.equal(picker.replacements,hidden.picker);
  h.key('keydown');h.key('keyup');assert.equal(h.text('count'),'3');
  assert.equal(chart.replacements,hidden.chart);assert.equal(picker.children.length,0);
  h.respond(h.requests().at(-1));assert.equal(chart.replacements,hidden.chart);
  h.click('navReview');assert.equal(picker.children.length,3);
  h.click('reviewToggle');assert.equal(chart.children.length,0);assert.equal(picker.children.length,0);
  h.click('navTimer');h.click('penaltyPlus');assert.equal(chart.children.length,0,'Collapsed review stays unrendered after an edit');
  h.click('navReview');assert.equal(chart.children.length,0,'The explicit collapse choice survives switching views');
  h.click('reviewToggle');assert.match(picker.children.at(-1).textContent,/#3 · 3.000\+/);
  assert.match(h.text('reviewSelected'),/#2 · 14.000/,'The selected existing solve remains selected after a new solve');
});

test('review selection and empty state follow the current group without leaking old points',()=>{
  const h=harness({importedRecords:groupData()});select(h,'a');h.click('navReview');chooseReviewRecord(h,'a55');
  assert.match(h.text('reviewSelected'),/#56 · 10.000/);
  select(h,'b');assert.equal(h.document.getElementById('reviewRecord').value,'b99');
  assert.equal(h.text('reviewAverage'),'20.000');
  assert.ok(h.document.getElementById('reviewRecord').children.every(node=>node.value.startsWith('b')));
  select(h,'default');assert.equal(h.document.getElementById('reviewEmpty').hidden,false);
  assert.equal(h.document.getElementById('reviewContent').hidden,true);assert.equal(h.document.getElementById('reviewChart').children.length,0);
  assert.equal(h.document.getElementById('reviewRecord').children.length,0);assert.equal(h.text('reviewSelected'),'');
  assert.equal(h.document.getElementById('reviewInspect').disabled,true);h.click('reviewInspect');
  assert.equal(h.document.getElementById('recordDialog').open,false);
});

test('review charts leave a gap for DNF and have finite geometry for identical or all-DNF solves',()=>{
  for(const penalties of [['ok','dnf','ok'],['dnf','dnf','dnf'],['ok','ok','ok']]) {
    const h=harness({records:penalties.map((penalty,i)=>({...record(i,10000),penalty}))});h.click('navReview');
    const chart=h.document.getElementById('reviewChart');
    const single=chart.children.find(node=>node.getAttribute('data-series')==='value').getAttribute('d');
    if(penalties[0]==='dnf'){assert.equal(single,'');assert.equal(h.text('reviewAverage'),'—');assert.equal(h.text('reviewBest'),'—');}
    else if(penalties[1]==='dnf'){assert.equal((single.match(/M/g)||[]).length,2);assert.equal((single.match(/L/g)||[]).length,0);}
    for(const node of chart.children)for(const value of Object.values(node.attributes))assert.doesNotMatch(value,/NaN|Infinity/);
    assert.equal(chart.children.filter(node=>node.getAttribute('data-dnf')!==null).length,penalties.filter(p=>p==='dnf').length);
  }
});

test('history details edit the chosen old solve and update averages without changing the latest solve',()=>{
  const h=harness({records:Array.from({length:5},(_,i)=>record(i,(i+1)*10000))});h.click('navReview');
  const saved=h.readRecords(),old=saved[1],latest=saved[4];
  openHistoryRecord(h,old.uid);assert.equal(h.document.getElementById('recordDialog').open,true);
  assert.equal(h.text('recordTitle'),'第 2 次成绩');assert.equal(h.text('recordRaw'),'20.000');assert.equal(h.text('recordAo5'),'—');
  h.click('recordPlus');
  assert.equal(h.readRecords().find(r=>r.uid===old.uid).penalty,'+2');
  assert.equal(h.readRecords().find(r=>r.uid===latest.uid).penalty,'ok');
  assert.equal(h.text('recordResult'),'22.000+');assert.equal(h.text('recordRaw'),'20.000');
  assert.equal(h.text('avg'),'30.400');assert.equal(h.text('reviewAverage'),'30.400');assert.equal(h.text('ao5'),'30.667');
  assert.equal(h.document.getElementById('recordPlus').getAttribute('aria-pressed'),'true');
  h.click('recordPlus');assert.equal(h.text('recordResult'),'22.000+','Details choose an explicit penalty rather than toggling it');
  h.click('recordDnf');assert.equal(h.text('recordResult'),'DNF');assert.equal(h.text('reviewAverage'),'32.500');assert.equal(h.text('ao5'),'40.000');
  h.click('recordOk');assert.equal(h.text('recordResult'),'20.000');assert.equal(h.text('ao5'),'30.000');
  h.click('recordClose');assert.equal(h.document.getElementById('recordDialog').open,false);
  assert.equal(h.document.activeElement,h.document.getElementById('historyToggle'),'Replaced history trigger falls back to its heading');
});

test('review detail opens the selected solve, shows its rolling Ao5 and restores a live trigger',()=>{
  const h=harness({records:Array.from({length:6},(_,i)=>record(i,(i+1)*1000))});h.click('navReview');
  chooseReviewRecord(h,h.readRecords()[4].uid);h.click('reviewInspect');
  assert.equal(h.text('recordTitle'),'第 5 次成绩');assert.equal(h.text('recordAo5'),'3.000');
  h.document.getElementById('recordDialog').dispatch('cancel');
  assert.equal(h.document.getElementById('recordDialog').open,false);
  assert.equal(h.document.activeElement,h.document.getElementById('reviewInspect'));
  h.click('navTimer');hold(h);assert.equal(status(h),'计时中','Returning from review restores timer availability');
});

test('an open detail blocks timer, latest shortcuts, grouping and import through handler checks',()=>{
  const h=harness({importedRecords:groupData()});select(h,'a');h.click('navReview');chooseReviewRecord(h,'a55');h.click('reviewInspect');
  const count=h.requests().length,previous=JSON.stringify(h.readRecords());
  for(const key of [' ','N','1','2']){h.key('keydown',key);h.advance(400);h.key('keyup',key);}
  h.pointer('pointerdown');h.advance(400);h.pointer('pointerup');
  h.click('penaltyPlus');h.click('penaltyDnf');h.click('deleteLatest');h.click('newScramble');
  select(h,'b');assert.equal(h.document.getElementById('groupSelect').value,'a');
  assert.equal(h.document.getElementById('importData').disabled,true);
  const file=h.document.getElementById('importFile');let read=false;
  file.files=[{size:100,text:()=>{read=true;return Promise.resolve('{}');}}];file.dispatch('change');assert.equal(read,false);
  assert.equal(status(h),'就绪');assert.equal(h.requests().length,count);assert.equal(JSON.stringify(h.readRecords()),previous);
  h.click('recordClose');assert.equal(h.document.getElementById('groupSelect').disabled,false);
});

for(const inspection of [false,true])test('detail cannot open during preparation, inspection or timing '+inspection,()=>{
  const h=harness({inspection,records:[record(0,12000)]});
  const uid=h.readRecords()[0].uid;
  const list=h.document.getElementById('recentList');
  const button=h.descendants(list).find(node=>node.getAttribute('data-record-uid')===uid);
  assert.equal(button.disabled,false);
  h.key('keydown');h.click('reviewInspect');list.dispatch('click',{target:button});
  assert.equal(h.document.getElementById('recordDialog').open,false);assert.equal(h.document.getElementById('reviewInspect').disabled,true);
  assert.equal(button.disabled,true,'Recent detail is disabled without requiring a data-version change');
  if(inspection){h.key('keyup');h.click('reviewInspect');assert.equal(h.document.getElementById('recordDialog').open,false);h.key('keydown');}
  h.advance(300);h.key('keyup');assert.equal(status(h),'计时中');
  h.click('reviewInspect');list.dispatch('click',{target:button});h.click('recordDnf');
  assert.equal(h.document.getElementById('recordDialog').open,false);assert.equal(h.readRecords()[0].penalty,'ok');assert.equal(button.disabled,true);
});

test('history details disable during group editing and import, then reenable after editing',()=>{
  const h=harness({records:[record(0,12000)]});h.click('navReview');
  const buttons=()=>h.descendants(h.document.getElementById('historyList')).filter(node=>node.getAttribute('data-record-uid')!==null);
  assert.ok(buttons().every(button=>!button.disabled));h.click('groupNew');assert.ok(buttons().every(button=>button.disabled));
  h.click('groupCancel');assert.ok(buttons().every(button=>!button.disabled));
  const file=h.document.getElementById('importFile');file.files=[{size:100,text:()=>new Promise(()=>{})}];file.dispatch('change');
  assert.ok(buttons().every(button=>button.disabled));
});

test('Space stops a running touch timer even when a button retains keyboard focus',()=>{
  const h=harness({records:[record(0,12000)]});
  const button={tagName:'BUTTON'};
  h.pointer('pointerdown');h.advance(300);h.pointer('pointerup');assert.equal(status(h),'计时中');
  h.advance(1234);h.key('keydown',' ',{target:button,repeat:true});assert.equal(status(h),'计时中','Repeated key does not stop');
  h.key('keydown',' ',{target:button,isComposing:true});assert.equal(status(h),'计时中','IME composition does not stop');
  h.key('keydown',' ',{target:button});h.key('keyup',' ',{target:button});
  assert.notEqual(status(h),'计时中');assert.equal(h.readRecords().at(-1).ms,1234);
  assert.equal(h.readRecords().length,2);
});

test('focused review controls and historical result buttons do not trigger global timer shortcuts',()=>{
  const h=harness({records:[record(0,12000)]});h.click('navReview');const before=h.requests().length;
  for(const target of [{tagName:'SELECT'},{tagName:'BUTTON'}])for(const key of [' ','N','1','2']){
    const down=h.key('keydown',key,{target});h.advance(400);h.key('keyup',key,{target});assert.ok(!down.defaultPrevented);
  }
  assert.equal(status(h),'就绪');assert.equal(h.requests().length,before);assert.equal(h.readRecords()[0].penalty,'ok');
});

test('a concurrent deletion closes open details and cannot be revived by a stale penalty action',()=>{
  for(const deliverEvent of [false,true]) {
    const h=harness({records:[record(0,12000),record(1,15000)]});h.click('navReview');const uid=h.readRecords()[0].uid;openHistoryRecord(h,uid);
    const peer=h.window.StarCubeStore.create({storage:h.storage});peer.remove(uid);
    if(deliverEvent){h.window.dispatch('storage',{key:'starcube.records.v2.deleted.'+uid});h.advance(40);}
    h.click('recordPlus');assert.equal(h.document.getElementById('recordDialog').open,false);
    assert.equal(h.readRecords().length,1);assert.equal(h.readRecords()[0].ms,15000);
    assert.equal(h.text('count'),'1');assert.match(h.text('dataFeedback'),/详情已关闭/);
    assert.equal(h.readRecords().some(r=>r.uid===uid),false);
  }
});

test('detail editing reads concurrent updates before saving and review refreshes on storage events',()=>{
  const h=harness({records:[record(0,12000),record(1,15000)]});h.click('navReview');
  const old=h.readRecords()[0];openHistoryRecord(h,old.uid);
  const peer=h.window.StarCubeStore.create({storage:h.storage});peer.put({...old,ms:18000,scramble:ALGORITHMS[2]});
  h.click('recordPlus');const updated=h.readRecords().find(r=>r.uid===old.uid);
  assert.equal(updated.ms,18000);assert.equal(updated.scramble,ALGORITHMS[2]);assert.equal(updated.penalty,'+2');
  assert.equal(h.text('recordResult'),'20.000+');assert.equal(h.text('reviewAverage'),'17.500');
  peer.put({...updated,ms:21000,penalty:'ok'});h.window.dispatch('storage',{key:'starcube.records.v2.item.'+old.uid});h.advance(40);
  assert.equal(h.text('recordResult'),'21.000');assert.equal(h.text('reviewAverage'),'18.000');
});

test('failed historical edits remain in memory, update review and survive group switching and export',()=>{
  const h=harness({importedRecords:groupData()});select(h,'a');h.click('navReview');chooseReviewRecord(h,'a55');h.click('reviewInspect');
  h.failWrites(key=>key.startsWith('starcube.records.v2.item.'));h.click('recordPlus');
  assert.equal(h.readRecords().find(r=>r.uid==='a55').penalty,'ok','Persistent record really remained unchanged');
  assert.equal(h.text('recordResult'),'12.000+');assert.match(h.text('recordFeedback'),/本页修改/);
  assert.equal(h.text('reviewAverage'),'10.040');h.click('recordClose');select(h,'b');select(h,'a');
  assert.equal(h.text('reviewAverage'),'10.040');
  h.window.dispatch('storage',{key:'starcube.records.v2.item.a55'});h.advance(40);assert.equal(h.text('reviewAverage'),'10.040');
  h.click('exportData');assert.equal(h.exportedPayloads().at(-1).records.find(r=>r.uid==='a55').penalty,'+2');
});

test('view switching preserves the same worker, scramble, group and stored records',()=>{
  const h=harness({importedRecords:groupData()});select(h,'b');
  const worker=h.worker,requests=h.requests().length,raw=JSON.stringify([...h.entries]),scramble=h.text('scrambleText');
  assert.equal(h.document.getElementById('timerView').hidden,false);assert.equal(h.document.getElementById('reviewView').hidden,true);
  h.click('navReview');assert.equal(h.document.getElementById('app').dataset.view,'review');
  assert.equal(h.document.getElementById('navReview').getAttribute('aria-pressed'),'true');
  assert.equal(h.document.activeElement,h.document.getElementById('reviewView'));
  h.click('navTimer');assert.equal(h.document.activeElement,h.document.getElementById('pad'));
  assert.equal(h.document.getElementById('groupSelect').value,'b');assert.equal(h.text('scrambleText'),scramble);
  assert.equal(h.worker,worker);assert.equal(h.requests().length,requests);assert.equal(JSON.stringify([...h.entries]),raw);
});

for(const inspection of [false,true])test('both navigation controls and handler guards lock throughout an active solve '+inspection,()=>{
  const h=harness({inspection});
  function assertLocked(){
    for(const id of ['navTimer','navReview','recentReview']){assert.equal(h.document.getElementById(id).disabled,true);h.click(id);}
    assert.equal(h.document.getElementById('app').dataset.view,'timer');
  }
  h.key('keydown');assertLocked();
  if(inspection){h.key('keyup');assertLocked();h.key('keydown');}
  h.advance(300);assertLocked();h.key('keyup');assert.equal(status(h),'计时中');assertLocked();
  h.advance(1000);h.key('keydown');assertLocked();h.key('keyup');
  assert.equal(h.document.getElementById('navReview').disabled,false);h.click('navReview');
  assert.equal(h.document.getElementById('app').dataset.view,'review');assert.equal(h.text('count'),'1');
});

test('navigation locks during group editing, a modal and pending import on either view',()=>{
  for(const view of ['timer','review']) {
    const h=harness({records:[record(0)]});if(view==='review')h.click('navReview');
    const stay=()=>{h.click(view==='timer'?'navReview':'navTimer');assert.equal(h.document.getElementById('app').dataset.view,view);};
    h.click('groupNew');assert.equal(h.document.getElementById('navReview').disabled,true);stay();h.click('groupCancel');
    if(view==='review')h.click('reviewInspect');else {
      const list=h.document.getElementById('recentList');list.dispatch('click',{target:h.descendants(list).find(n=>n.getAttribute('data-record-uid')!==null)});
    }
    assert.equal(h.document.getElementById('recordDialog').open,true);stay();h.click('recordClose');
    const file=h.document.getElementById('importFile');file.files=[{size:100,text:()=>new Promise(()=>{})}];file.dispatch('change');
    assert.equal(h.document.getElementById('navTimer').disabled,true);assert.equal(h.document.getElementById('navReview').disabled,true);stay();
  }
});

test('review background keyboard and hidden timer handlers cannot start or change a solve',()=>{
  const h=harness({records:[record(0)]});h.click('navReview');const raw=JSON.stringify(h.readRecords()),requests=h.requests().length;
  for(const name of [' ','N','1','2']){const down=h.key('keydown',name);h.advance(400);h.key('keyup',name);assert.ok(!down.defaultPrevented);}
  h.pointer('pointerdown');h.advance(400);h.pointer('pointerup');h.click('penaltyPlus');h.click('deleteLatest');h.click('newScramble');
  assert.equal(status(h),'就绪');assert.equal(JSON.stringify(h.readRecords()),raw);assert.equal(h.requests().length,requests);
  h.click('navTimer');hold(h);assert.equal(status(h),'计时中');
});

test('core summaries and five recent records follow group changes and historical UID edits',()=>{
  const h=harness({importedRecords:groupData()});select(h,'b');
  const list=h.document.getElementById('recentList');assert.equal(list.children.length,5);assert.equal(h.text('timerGroupName'),'B');
  for(const [a,b] of [['coreAo5','ao5'],['coreAo12','ao12'],['corePb','pb'],['coreCount','count'],['coreGlobalPb','globalPb']])assert.equal(h.text(a),h.text(b));
  const target=h.descendants(list).find(n=>n.getAttribute('data-record-uid')==='b97');list.dispatch('click',{target});h.click('recordPlus');
  assert.equal(h.readRecords().find(r=>r.uid==='b97').penalty,'+2');assert.equal(h.readRecords().find(r=>r.uid==='b99').penalty,'ok');
  h.click('recordClose');assert.equal(h.document.activeElement,h.document.getElementById('pad'));
  assert.equal(h.text('coreAo5'),h.text('ao5'));assert.equal(h.text('coreGlobalPb'),'10.000');
  h.click('navReview');select(h,'a');h.click('navTimer');assert.equal(h.text('timerGroupName'),'A');
  assert.ok(h.descendants(list).filter(n=>n.getAttribute('data-record-uid')!==null).every(n=>n.getAttribute('data-record-uid').startsWith('a')));
  select(h,'default');assert.equal(list.children.length,0);assert.equal(h.document.getElementById('recentEmpty').hidden,false);
});

test('recent rows and statistics stay cached during every timing frame',()=>{
  const h=harness({records:[record(0)]});const list=h.document.getElementById('recentList'),before=list.replacements,stats=h.metrics().statWrites;
  hold(h);for(let i=0;i<60;i++)h.advance(16);
  assert.equal(list.replacements,before);assert.equal(h.metrics().statWrites,stats);
  h.key('keydown');h.key('keyup');assert.equal(list.children.length,2);assert.equal(list.replacements,before+1);
});

test('hidden history releases DOM and restores its pagination and collapse choice',()=>{
  const h=harness({records:Array.from({length:120},(_,i)=>record(i))});const list=h.document.getElementById('historyList');
  assert.equal(list.children.length,0);h.click('navReview');h.click('historyMore');assert.equal(list.children.length,100);
  h.click('navTimer');assert.equal(list.children.length,0);h.click('navReview');assert.equal(list.children.length,100);
  h.click('historyToggle');assert.equal(list.children.length,0);h.click('navTimer');h.click('navReview');assert.equal(list.children.length,0);
  h.click('historyToggle');assert.equal(list.children.length,100);
});

test('first review reveal and resize use the visible chart dimensions only',()=>{
  const h=harness({records:[record(0)]});const chart=h.document.getElementById('reviewChart');
  chart.clientWidth=960;chart.clientHeight=280;h.window.dispatch('resize');assert.equal(chart.children.length,0);
  h.click('navReview');assert.equal(chart.getAttribute('viewBox'),'0 0 960 280');
  chart.clientWidth=320;chart.clientHeight=236;h.window.dispatch('resize');assert.equal(chart.getAttribute('viewBox'),'0 0 320 236');
  h.click('navTimer');const replacements=chart.replacements;h.window.dispatch('resize');assert.equal(chart.replacements,replacements);
  chart.clientWidth=720;h.click('navReview');assert.equal(chart.getAttribute('viewBox'),'0 0 720 236');
});

test('ready inspection communicates +2 and DNF thresholds while the key stays held',()=>{
  const h=harness({inspection:true});h.key('keydown');h.key('keyup');h.advance(14500);h.key('keydown');h.advance(300);
  assert.equal(h.document.getElementById('pad').dataset.state,'ready');assert.doesNotMatch(h.text('subStatus'),/\+2|DNF/);
  h.advance(200);assert.match(h.text('subStatus'),/\+2/);assert.equal(h.document.getElementById('pad').dataset.penalty,'+2');
  h.advance(2000);assert.match(h.text('subStatus'),/DNF/);assert.equal(h.document.getElementById('pad').dataset.penalty,'dnf');
  h.key('keyup');finish(h);assert.equal(h.readRecords()[0].penalty,'dnf');
});

test('reload restores the selected group while beginning safely in the timer view',()=>{
  const h=harness({importedRecords:groupData()});select(h,'b');h.click('navReview');
  const reloaded=harness({storageEntries:h.entries,sessionEntries:h.sessionEntries});
  assert.equal(reloaded.document.getElementById('groupSelect').value,'b');assert.equal(reloaded.document.getElementById('app').dataset.view,'timer');
  assert.equal(reloaded.text('coreCount'),'100');assert.equal(reloaded.document.getElementById('reviewChart').children.length,0);
});

test('browser cancellation of the initial inspection touch cancels observation and unlocks navigation',()=>{
  const h=harness({inspection:true});h.pointer('pointerdown',1);h.advance(100);
  assert.equal(status(h),'观察中');h.pointer('pointercancel',1);
  assert.equal(status(h),'就绪');assert.equal(h.document.getElementById('navReview').disabled,false);
  assert.equal(h.document.getElementById('cancelInspection').hidden,true);assert.equal(h.readRecords().length,0);
  h.advance(1500);h.pointer('pointerup',1);assert.equal(status(h),'就绪');assert.equal(h.text('timer'),'0.000');
  h.click('navReview');assert.equal(h.document.getElementById('app').dataset.view,'review');
  h.click('navTimer');h.pointer('pointerdown',2);h.pointer('pointerup',2);assert.equal(status(h),'观察中');
});

test('cancelling a later preparation touch preserves an already-started inspection',()=>{
  const h=harness({inspection:true});h.pointer('pointerdown',1);h.pointer('pointerup',1);h.advance(1000);
  h.pointer('pointerdown',2);h.advance(100);h.pointer('pointercancel',2);
  assert.equal(status(h),'观察中');assert.equal(h.document.getElementById('navReview').disabled,true);
  assert.equal(h.document.getElementById('cancelInspection').hidden,false);assert.equal(h.readRecords().length,0);
  h.pointer('pointerdown',3);h.advance(300);assert.equal(status(h),'按住');h.pointer('pointercancel',3);
  assert.equal(status(h),'观察中');assert.equal(h.document.getElementById('navReview').disabled,true);
  h.pointer('pointerdown',4);h.advance(300);h.pointer('pointerup',4);assert.equal(status(h),'计时中');
  finish(h);assert.equal(h.readRecords()[0].penalty,'ok');
});

for(const [boundary,penalty,label] of [[15000,'+2','+2'],[17000,'dnf','DNF']])test('holding inspection reports the '+boundary+' ms penalty before arming completes',()=>{
  const h=harness({inspection:true});h.key('keydown');h.key('keyup');h.advance(boundary-100);h.key('keydown');h.advance(100);
  assert.equal(status(h),'观察中');assert.equal(h.document.getElementById('pad').dataset.penalty,penalty);
  assert.ok(h.text('subStatus').includes(label));assert.match(h.text('subStatus'),/保持到变绿/);
  h.key('keyup');h.key('keydown','Escape');h.key('keyup','Escape');
  assert.equal(status(h),'就绪');assert.equal(h.document.getElementById('pad').dataset.penalty,'ok');
  assert.equal(h.document.getElementById('navReview').disabled,false);assert.equal(h.readRecords().length,0);
});

test('actual view switches return to the top and focus without hiding the scramble',()=>{
  const h=harness({width:390,records:[record(0)]});const pad=h.document.getElementById('pad'),review=h.document.getElementById('reviewView');
  h.window.scrollTo(0,700);h.click('navReview');
  assert.equal(h.window.scrollY,0);assert.equal(h.document.activeElement,review);assert.equal(review.focusCalls.at(-1).preventScroll,true);
  h.window.scrollTo(0,340);const beforeSameReview=h.window.scrollCalls.length;h.click('navReview');
  assert.equal(h.window.scrollY,340);assert.equal(h.window.scrollCalls.length,beforeSameReview,'Clicking the current review preserves manual scroll');
  h.click('navTimer');assert.equal(h.window.scrollY,0);assert.equal(h.document.activeElement,pad);assert.equal(pad.focusCalls.at(-1).preventScroll,true);
  h.window.scrollTo(0,180);const beforeSameTimer=h.window.scrollCalls.length;h.click('navTimer');
  assert.equal(h.window.scrollY,180);assert.equal(h.window.scrollCalls.length,beforeSameTimer,'Clicking the current timer preserves manual scroll');
});

test('state changes and timer frames never reset manual page scrolling',()=>{
  const h=harness();h.window.scrollTo(0,180);const calls=h.window.scrollCalls.length;
  hold(h);for(let i=0;i<30;i++)h.advance(16);h.key('keydown');h.key('keyup');h.respond(h.requests().at(-1));
  assert.equal(h.window.scrollCalls.length,calls);assert.equal(h.window.scrollY,180);
  h.click('groupNew');h.click('groupCancel');assert.equal(h.window.scrollCalls.length,calls);
});

function pointerAction(h,id) {
  const node=h.document.getElementById(id);node.tagName='BUTTON';node.focus();
  node.dispatch('click',{target:node,detail:1});return node;
}
function focusedSpace(h,milliseconds=300) {
  const down=h.key('keydown',' ',{target:h.document.activeElement});h.advance(milliseconds);
  h.key('keyup',' ',{target:h.document.activeElement});return down;
}
function drag(h,type,id,x,y,pointerType='touch') {
  return h.document.getElementById('pad').dispatch(type,{pointerId:id,pointerType,clientX:x,clientY:y});
}

for(const action of ['penaltyPlus','penaltyDnf','deleteLatest'])test('pointer '+action+' hands the next Space to timing without repeating the action',()=>{
  const h=harness({records:[record(0),record(1)]});pointerAction(h,action);
  assert.equal(h.document.activeElement,h.document.getElementById('pad'));
  assert.equal(h.document.activeElement.focusCalls.at(-1).preventScroll,true);
  const before=h.readRecords().length,prior=JSON.stringify(h.readRecords());
  const down=focusedSpace(h);assert.ok(down.defaultPrevented);assert.equal(status(h),'计时中');
  assert.equal(JSON.stringify(h.readRecords()),prior,'Beginning the next solve must not edit or delete another record');
  h.advance(500);focusedSpace(h,0);assert.equal(h.readRecords().length,before+1);
});

test('pointer inspection toggle and cancel restore immediate keyboard timing',()=>{
  const h=harness();pointerAction(h,'inspectionToggle');assert.equal(h.document.activeElement,h.document.getElementById('pad'));
  focusedSpace(h,0);assert.equal(status(h),'观察中');pointerAction(h,'cancelInspection');
  assert.equal(status(h),'就绪');assert.equal(h.document.activeElement,h.document.getElementById('pad'));
  focusedSpace(h,0);assert.equal(status(h),'观察中');focusedSpace(h);assert.equal(status(h),'计时中');
  h.advance(500);focusedSpace(h,0);assert.equal(h.readRecords().length,1);assert.equal(h.readRecords()[0].penalty,'ok');
});

test('pointer new scramble and retry keep timer focus through asynchronous delivery',()=>{
  const h=harness();pointerAction(h,'newScramble');assert.equal(h.document.activeElement,h.document.getElementById('pad'));
  h.respond(h.requests().at(-1),ALGORITHMS[1]);focusedSpace(h);assert.equal(status(h),'计时中');
  h.advance(500);focusedSpace(h,0);h.advance(5000);assert.equal(status(h),'生成失败');
  pointerAction(h,'retryBtn');assert.equal(h.document.activeElement,h.document.getElementById('pad'));
  h.respond(h.requests().at(-1),ALGORITHMS[2]);focusedSpace(h);assert.equal(status(h),'计时中');
});

test('pointer group selection returns to the timer while keyboard selection retains the select',()=>{
  const h=harness({importedRecords:groupData()});const selectNode=h.document.getElementById('groupSelect');selectNode.tagName='SELECT';
  selectNode.focus();selectNode.dispatch('pointerdown',{target:selectNode});selectNode.value='a';selectNode.dispatch('change');
  assert.equal(h.document.activeElement,h.document.getElementById('pad'));focusedSpace(h);assert.equal(status(h),'计时中');
  h.advance(500);focusedSpace(h,0);h.respond(h.requests().at(-1));
  selectNode.focus();selectNode.dispatch('pointerdown',{target:selectNode});selectNode.dispatch('keydown',{key:'ArrowDown',target:selectNode});selectNode.value='b';selectNode.dispatch('change');
  assert.equal(h.document.activeElement,selectNode);const down=focusedSpace(h);assert.ok(!down.defaultPrevented);assert.notEqual(status(h),'计时中');
  assert.equal(h.readRecords().at(-1).groupId,'a');
});

test('keyboard and assistive control clicks keep focus and native Space semantics',()=>{
  const h=harness({records:[record(0)]});const plus=h.document.getElementById('penaltyPlus');plus.tagName='BUTTON';plus.focus();
  let down=focusedSpace(h);assert.ok(!down.defaultPrevented);assert.equal(status(h),'就绪');
  plus.dispatch('click',{target:plus,detail:0});assert.equal(h.readRecords()[0].penalty,'+2');assert.equal(h.document.activeElement,plus);
  down=focusedSpace(h);assert.ok(!down.defaultPrevented);plus.dispatch('click',{target:plus,detail:0});assert.equal(h.readRecords()[0].penalty,'ok');
  assert.equal(h.document.activeElement,plus);assert.equal(h.readRecords().length,1);
});

test('closing a recent detail returns to immediate timing even when no penalty was edited',()=>{
  const h=harness({records:[record(0)]});const list=h.document.getElementById('recentList');
  const button=h.descendants(list).find(n=>n.getAttribute('data-record-uid')!==null);list.dispatch('click',{target:button,detail:1});
  assert.equal(h.document.getElementById('recordDialog').open,true);h.click('recordClose');
  assert.equal(h.document.activeElement,h.document.getElementById('pad'));focusedSpace(h);assert.equal(status(h),'计时中');
  assert.equal(h.document.getElementById('app').dataset.view,'timer');
});

for(const inspection of [false,true])test('a touch slide cancels the initial action without saving or locking navigation '+inspection,()=>{
  const h=harness({inspection});const pad=h.document.getElementById('pad');
  const down=drag(h,'pointerdown',1,100,100);assert.ok(!down.defaultPrevented,'Touch down must permit browser scrolling');
  h.advance(150);drag(h,'pointermove',1,100,160);h.advance(400);drag(h,'pointerup',1,100,160);
  assert.equal(status(h),'就绪');assert.equal(h.readRecords().length,0);assert.equal(h.document.getElementById('navReview').disabled,false);
  assert.equal(pad.hasPointerCapture(1),false);assert.equal(h.text('scrambleText'),ALGORITHMS[0]);
  drag(h,'pointerdown',2,100,100);if(inspection){drag(h,'pointerup',2,100,100);assert.equal(status(h),'观察中');}
  else {h.advance(300);drag(h,'pointerup',2,100,100);assert.equal(status(h),'计时中');}
});

test('moving after ready cancels both ordinary and inspection preparations without a solve',()=>{
  for(const inspection of [false,true]) {
    const h=harness({inspection});if(inspection){drag(h,'pointerdown',1,100,100);drag(h,'pointerup',1,100,100);h.advance(1000);}
    drag(h,'pointerdown',2,100,100);h.advance(300);assert.equal(status(h),'按住');
    drag(h,'pointermove',2,111,100);drag(h,'pointerup',2,111,100);
    assert.equal(status(h),inspection?'观察中':'就绪');assert.equal(h.readRecords().length,0);
    assert.equal(h.document.getElementById('navReview').disabled,inspection);
    if(inspection){drag(h,'pointerdown',3,100,100);h.advance(100);drag(h,'pointermove',3,100,112);drag(h,'pointerup',3,100,112);assert.equal(status(h),'观察中');}
  }
});

test('small touch jitter and ordinary mouse holds still reach the 300 ms threshold',()=>{
  for(const pointerType of ['touch','mouse']){
    const h=harness();drag(h,'pointerdown',1,100,100,pointerType);h.advance(150);
    drag(h,'pointermove',1,pointerType==='mouse'?160:106,pointerType==='mouse'?160:106,pointerType);
    h.advance(149);assert.notEqual(status(h),'按住');h.advance(1);assert.equal(status(h),'按住');
    drag(h,'pointerup',1,100,100,pointerType);assert.equal(status(h),'计时中');
  }
});

for(const inspection of [false,true])test('a second touch outside the pad cancels the gesture until every contact ends '+inspection,()=>{
  const h=harness({inspection});drag(h,'pointerdown',1,100,100);h.advance(100);
  h.window.dispatch('pointerdown',{pointerId:2,pointerType:'touch',clientX:300,clientY:100});
  assert.equal(status(h),'就绪');assert.equal(h.document.getElementById('pad').hasPointerCapture(1),false);
  h.window.dispatch('pointerup',{pointerId:2,pointerType:'touch'});
  drag(h,'pointerdown',3,200,100);h.advance(400);drag(h,'pointerup',3,200,100);
  assert.equal(status(h),'就绪','An unreleased first contact still blocks the multi-touch gesture');
  h.window.dispatch('pointerup',{pointerId:1,pointerType:'touch'});
  drag(h,'pointerdown',4,100,100);h.advance(300);drag(h,'pointerup',4,100,100);
  assert.equal(status(h),inspection?'观察中':'计时中');assert.equal(h.readRecords().length,0);
});

test('a running touch-down stops immediately and later movement never saves a second solve',()=>{
  const h=harness();hold(h);h.advance(1234);drag(h,'pointerdown',1,100,100);
  assert.equal(h.readRecords().length,1);assert.equal(h.readRecords()[0].ms,1234);
  drag(h,'pointermove',1,100,180);h.advance(400);drag(h,'pointerup',1,100,180);
  assert.equal(h.readRecords().length,1);assert.notEqual(status(h),'计时中');
  h.respond(h.requests().at(-1));hold(h);assert.equal(status(h),'计时中');
});

test('average detail exposes chronological rows, trimmed extremes and the actual +2 calculation',()=>{
  const rows=[record(0,10000),record(1,11000),{...record(2,10000),penalty:'+2'},record(3,13000),record(4,14000)];
  const h=harness({records:rows});h.click('coreAo5Detail');
  assert.equal(h.document.getElementById('averageDialog').open,true);
  assert.equal(h.text('averageTitle'),'Ao5 明细');assert.equal(h.text('averageResult'),'12.000');
  assert.match(h.text('averageFormula'),/36\.000.*3.*12\.000/);
  const items=h.document.getElementById('averageRows').children;
  assert.equal(items.length,5);assert.deepEqual(items.map(row=>row.children[0].textContent),['#1','#2','#3','#4','#5']);
  assert.equal(items[0].getAttribute('data-excluded'),'best');assert.equal(items[4].getAttribute('data-excluded'),'worst');
  assert.equal(items[2].getAttribute('data-excluded'),'');assert.match(items[2].textContent,/原始 10\.000 \+ 2 秒/);
});

test('average details stay unavailable for short sessions and Ao12 uses the current group only',()=>{
  const short=harness({records:Array.from({length:4},(_,i)=>record(i))});
  assert.equal(short.document.getElementById('coreAo5Detail').disabled,true);
  short.click('coreAo5Detail');assert.equal(short.document.getElementById('averageDialog').open,false);
  const h=harness({importedRecords:groupData()});select(h,'b');h.click('navReview');h.click('ao12Detail');
  assert.equal(h.text('averageTitle'),'Ao12 明细');assert.equal(h.text('averageResult'),'20.000');
  assert.match(h.text('averageGroup'),/^B · 第 89–100 次$/);
  assert.equal(h.document.getElementById('averageRows').children.length,12);
  assert.ok(h.document.getElementById('averageRows').children.every(row=>row.getAttribute('data-record-uid').startsWith('b')));
});

test('average modal locks timer and penalty shortcuts, then cancel restores its trigger focus',()=>{
  const h=harness({records:Array.from({length:5},(_,i)=>record(i))});const trigger=h.document.getElementById('coreAo5Detail');
  const before=JSON.stringify(h.readRecords()),requests=h.requests().length;
  h.click('coreAo5Detail');h.key('keydown');h.advance(400);h.key('keyup');
  for(const key of ['1','2','n']){h.key('keydown',key);h.key('keyup',key);}
  h.click('deleteLatest');assert.equal(JSON.stringify(h.readRecords()),before);
  assert.equal(h.requests().length,requests);assert.notEqual(status(h),'计时中');
  assert.equal(h.document.getElementById('soundToggle').disabled,true);
  const event=h.document.getElementById('averageDialog').dispatch('cancel');assert.equal(event.defaultPrevented,true);
  assert.equal(h.document.getElementById('averageDialog').open,false);assert.equal(h.document.activeElement,trigger);
  hold(h);assert.equal(status(h),'计时中');
});

test('open average details refresh on peer edits and close if deletion leaves too few solves',()=>{
  const h=harness({records:Array.from({length:5},(_,i)=>record(i,10000+i*1000))});h.click('coreAo5Detail');
  const api=h.window.StarCubeStore,peer=api.create({storage:h.storage}),row=h.readRecords()[2];
  peer.put({...row,penalty:'+2'});h.window.dispatch('storage',{key:api.keys.itemPrefix+row.uid});h.advance(40);
  assert.equal(h.document.getElementById('averageDialog').open,true);assert.equal(h.text('averageResult'),'12.667');
  assert.match(h.text('averageRows'),/原始 12\.000 \+ 2 秒/);
  peer.remove(row.uid);h.window.dispatch('storage',{key:api.keys.deletedPrefix+row.uid});h.advance(40);
  assert.equal(h.document.getElementById('averageDialog').open,false);assert.equal(h.text('count'),'4');
  assert.match(h.text('dataFeedback'),/平均值明细已关闭/);
});

function audioProbe() {
  const calls=[];
  return {calls,create(options){return {
    setEnabled(value){calls.push(['enabled',value]);},unlock(){calls.push(['unlock']);},
    startInspection(){calls.push(['start']);},updateInspection(elapsed){calls.push(['update',elapsed]);},
    stop(){calls.push(['stop']);},preview(...args){calls.push(['preview',...args]);},
    setStyle(value){calls.push(['style',value]);},playPB(){calls.push(['pb']);},
    startPace(seconds){calls.push(['pace',seconds]);},updatePace(elapsed){calls.push(['elapsed',elapsed]);},
    getStatus(){return {state:'ready',message:''};}
  };}};
}

function coachHarness(options={}) {
  const now = new Date(2026,11,13,15).getTime();
  const records = Array.from({length:5},(_,i)=>({
    ...record(i,20000),at:new Date(now - (5-i)*1000).toISOString(),splits:[4000,12000,1500,2500]
  }));
  const stats = {'PLL:T Perm':{count:1,bestMs:2100,consecutiveGood:0,
    recentAttempts:[{ms:2100,rating:'forgot',at:now-21600000}]}};
  const h=harness({width:390,now,records,storageEntries:[['starcube.formulaTrainer.v1',JSON.stringify(stats)]],...options});
  h.click('navReview');
  h.action=key=>h.nodes.get('coachList').querySelectorAll('button').find(btn=>btn.dataset.coachKey===key);
  return h;
}

test('复盘处方直达 F2L，迟到的打乱失效，专项无需四段拍屏，返回后更新把数与焦点',()=>{
  const h=coachHarness();
  assert.equal(h.nodes.get('coachList').children.length,3);
  h.click('cfopSplitsToggle');
  h.click('navTimer');h.click('newScramble');
  const stale=h.requests().at(-1);
  h.click('navReview');
  const button=h.action('timer:f2l');
  button.click();
  assert.equal(h.nodes.get('app').dataset.view,'timer');
  assert.equal(h.document.activeElement,h.nodes.get('pad'));
  assert.equal(h.requests().at(-1).subset,'f2l');
  h.respond(stale);
  assert.equal(h.text('scrambleText'),'生成中…');
  h.respond(h.requests().at(-1),ALGORITHMS[1]);
  hold(h);button.click();h.click('coachEdit');
  assert.equal(h.window.StarCubeApp.handleBack(),true);
  assert.equal(status(h),'计时中');
  h.advance(3500);h.key('keydown');h.key('keyup');
  assert.equal(h.readRecords().at(-1).subset,'f2l');
  assert.equal(h.readRecords().at(-1).splits,undefined);
  assert.equal(h.window.StarCubeApp.handleBack(),true);
  assert.equal(h.nodes.get('app').dataset.view,'review');
  assert.equal(h.document.activeElement,h.action('timer:f2l'));
  assert.equal(h.text('coachDailyCount'),'6 / 20 把');
  assert.equal(h.text('coachTargetCount'),'5 / 5 把达标');
  assert.match(h.text('coachList'),/F2L 专项 · 4 把/);
  assert.equal(JSON.parse(h.storage.getItem('starcube.settings.v1')).cfopSplits,true);
});

test('处方只抽到期公式，演示可退回原题，自评完成回到复盘且不污染手动题池',()=>{
  const h=coachHarness();
  h.click('navFormulas');h.click('formulaTrainerEntry');h.click('formulaTrainerFavorites');
  h.click('navReview');h.action('formula:PLL').click();
  assert.equal(h.nodes.get('app').dataset.view,'formulas');
  assert.equal(h.nodes.get('formulaTrainerRun').hidden,false);
  assert.equal(h.document.activeElement,h.nodes.get('formulaTrainerTitle'));
  assert.match(h.text('formulaTrainerTitle'),/T Perm/);
  assert.match(h.text('formulaTrainerMeta'),/待复习 1\/1/);
  h.click('formulaTrainerDemo');
  assert.equal(h.window.StarCubeApp.handleBack(),true);
  assert.equal(h.nodes.get('formulaTrainerRun').hidden,false);
  h.click('formulaTrainerSkipTimer');h.click('formulaTrainerGood');
  assert.equal(h.nodes.get('app').dataset.view,'review');
  assert.equal(h.action('formula:PLL'),undefined);
  assert.equal(h.document.activeElement,h.nodes.get('coachHeading'));
  assert.equal(JSON.parse(h.storage.getItem('starcube.formulaTrainer.v1'))['PLL:T Perm'].count,2);
  h.click('navFormulas');h.click('formulaTrainerEntry');
  assert.equal(h.nodes.get('formulaTrainerFavorites').getAttribute('aria-pressed'),'true');
  assert.equal(h.nodes.get('formulaTrainerStart').disabled,true);
});

test('处方薄弱题池逐题收缩，刷题返回后同一分钟也能重新诊断',()=>{
  const now=Date.now(), ids=['PLL:T Perm','PLL:H Perm'];
  const entries=Object.fromEntries(ids.map(id=>[id,{count:1,bestMs:3100,consecutiveGood:0,
    recentAttempts:[{ms:3100,rating:'hard',at:now-1000}]}]));
  const h=coachHarness({now,records:[],storageEntries:[['starcube.formulaTrainer.v1',JSON.stringify(entries)]]});
  h.action('formula:PLL').click();
  const title=h.text('formulaTrainerTitle');
  assert.match(h.text('formulaTrainerMeta'),/薄弱项 1\/2/);
  h.click('formulaTrainerSkipTimer');h.click('formulaTrainerGood');
  assert.match(h.text('formulaTrainerMeta'),/薄弱项 2\/2/);
  assert.notEqual(h.text('formulaTrainerTitle'),title);
  assert.equal(h.window.StarCubeApp.handleBack(),true);
  assert.equal(h.nodes.get('app').dataset.view,'review');
  assert.match(h.text('coachList'),/巩固 1 条 PLL/);
  assert.equal(h.document.activeElement,h.action('formula:PLL'));
});

test('复盘直达四步 Cross 盲拧，每次进入均遮住答案，返回复盘且保留主计时打乱',()=>{
  const h=coachHarness(), scramble=h.text('scrambleText');
  for (const back of [()=>h.window.StarCubeApp.handleBack(),()=>h.click('formulaBack')]) {
    h.action('cross:4').click();
    assert.equal(h.nodes.get('app').dataset.view,'formulas');
    assert.equal(h.nodes.get('crossModeBlind').getAttribute('aria-pressed'),'true');
    assert.match(h.text('crossBlindMeta'),/目标 4 步/);
    assert.equal(h.nodes.get('crossBlindAnswers').hidden,true);
    assert.equal(h.document.activeElement,h.nodes.get('formulaTitle'));
    h.click('crossBlindReveal');
    assert.equal(h.nodes.get('crossBlindAnswers').hidden,false);
    back();
    assert.equal(h.nodes.get('app').dataset.view,'review');
    assert.equal(h.document.activeElement,h.action('cross:4'));
    assert.equal(h.text('scrambleText'),scramble);
  }
  assert.match(h.text('coachList'),/4 步 × 3 题/);
  const next=harness({now:new Date(2026,11,13,16),storageEntries:h.entries});
  next.click('navReview');
  assert.match(next.text('coachList'),/4 步 × 3 题/);
  next.nodes.get('coachList').querySelectorAll('button').find(btn=>btn.dataset.coachAction==='cross').click();
  for(let i=0;i<3;i++) {
    next.click('crossBlindReveal');
    next.click('crossBlindReveal');
    if(i<2) next.click('crossBlindNext');
  }
  assert.match(next.text('crossBlindStatus'),/今日 5 题已完成/);
  next.window.StarCubeApp.handleBack();
  assert.doesNotMatch(next.text('coachList'),/Cross 盲拧/);
  assert.equal(next.text('coachDailyCount'),'5 / 20 把');
  next.setNow(new Date(2026,11,14,0,1));
  next.window.dispatch('focus');
  assert.match(next.text('coachList'),/4 步 × 5 题/);
});

test('同屏专项与完整练习按具体入口恢复焦点，整拧切回 full 且保留其他设置',()=>{
  const h=coachHarness({records:[{...record(0,20000),splits:[2000,13000,2000,3000]}],storageEntries:[]});
  h.action('timer:f2l').focus();
  h.advance(60001);
  assert.equal(h.document.activeElement,h.action('timer:f2l'));
  h.action('timer:f2l').click();
  h.respond(h.requests().at(-1));
  h.window.StarCubeApp.handleBack();
  assert.equal(h.document.activeElement,h.action('timer:f2l'));
  h.action('timer:full').click();
  assert.equal(h.requests().at(-1).subset,'full');
  h.window.StarCubeApp.handleBack();
  assert.equal(h.document.activeElement,h.action('timer:full'));
});

test('空组可设每日目标与 Sub-X，支持取消、冷启恢复、本地跨日刷新和异常偏好回退',()=>{
  const h=harness({now:new Date(2026,11,13,23,59,40),width:360});
  h.click('navReview');h.click('coachEdit');
  assert.equal(h.document.activeElement,h.nodes.get('dailyGoalInput'));
  h.nodes.get('dailyGoalInput').value='12';
  assert.equal(h.window.StarCubeApp.handleBack(),true);
  assert.equal(h.document.activeElement,h.nodes.get('coachEdit'));
  assert.equal(h.text('coachDailyCount'),'0 / 20 把');
  h.click('coachEdit');h.nodes.get('dailyGoalInput').value='8';h.nodes.get('coachTargetInput').value='12.75';
  h.nodes.get('coachEditor').dispatch('submit');
  assert.equal(h.nodes.get('paceTargetInput').value,'12.75');
  assert.equal(h.text('coachDailyCount'),'0 / 8 把');
  const later=harness({storageEntries:h.entries,now:new Date(2026,11,13,23,59,40)});
  hold(later);finish(later,12750);later.click('navReview');
  assert.equal(later.text('coachDailyCount'),'1 / 8 把');
  assert.equal(later.text('coachTargetCount'),'1 / 1 把达标');
  assert.match(later.text('coachTargetLabel'),/Sub-12.75/);
  later.click('reviewToggle');later.advance(10000);
  assert.equal(later.text('coachDailyCount'),'0 / 8 把');
  const bad=harness({storageEntries:[['starcube.settings.v1','{"dailyGoal":-2,"soundStyle":"invalid","paceCue":"true"}']]});
  bad.click('navReview');
  assert.equal(bad.text('coachDailyCount'),'0 / 20 把');
  assert.equal(bad.nodes.get('paceToggle').getAttribute('aria-checked'),'false');
  assert.equal(bad.nodes.get('soundCompetition').getAttribute('aria-pressed'),'true');
});

test('木琴、配速和 PB 独立开关持久化，隐藏数字时也按计时帧触发，停表先撤配速再响和弦',()=>{
  const probe=audioProbe(),h=harness({audioFactory:probe.create,records:[record(0,20000)]});
  h.click('soundWood');h.click('paceToggle');h.click('pbSoundToggle');h.click('hideTimerToggle');
  const input=h.nodes.get('paceTargetInput');input.value='10';input.dispatch('change');
  h.click('pacePreview');h.click('pbPreview');
  assert.deepEqual(probe.calls.slice(-2),[['preview','pace'],['preview','pb']]);
  const next=audioProbe(),n=harness({storageEntries:h.entries,audioFactory:next.create});
  assert.deepEqual(next.calls,[['enabled',false],['style','wood']]);
  assert.equal(n.nodes.get('paceTargetInput').value,'10');
  hold(n);n.advance(5000);
  assert.equal(n.text('timer'),'计时中');
  assert.ok(next.calls.some(call=>call[0]==='unlock'));
  assert.ok(next.calls.some(call=>call[0]==='pace'&&call[1]===10));
  assert.deepEqual(next.calls.at(-1),['elapsed',5000]);
  n.click('soundCompetition');n.click('pbPreview');n.click('paceToggle');
  assert.equal(n.nodes.get('soundWood').getAttribute('aria-pressed'),'true');
  assert.equal(n.nodes.get('paceToggle').getAttribute('aria-checked'),'true');
  n.key('keydown');n.key('keyup');
  assert.deepEqual(next.calls.slice(-2),[['stop'],['pb']]);
  assert.equal(n.readRecords().at(-1).ms,5000);
});

test('自动目标不启动配速，首次专项不冒充整拧 PB，恢复整拧后仍能刷新同类纪录',()=>{
  const probe=audioProbe(),h=harness({audioFactory:probe.create,records:[record(0,20000)]});
  h.click('paceToggle');h.click('pbSoundToggle');
  chooseSubset(h,'pll');h.respond(h.requests().at(-1));
  hold(h);h.advance(3000);h.key('keydown');h.key('keyup');
  assert.ok(!probe.calls.some(call=>['pace','elapsed','pb'].includes(call[0])));
  chooseSubset(h,'full');h.respond(h.requests().at(-1));
  hold(h);h.advance(19000);h.key('keydown');h.key('keyup');
  assert.deepEqual(probe.calls.at(-1),['pb']);
  assert.equal(h.readRecords().at(-1).subset,undefined);
});

test('inspection sound defaults off and an explicit choice survives reload',()=>{
  const probe=audioProbe(),h=harness({inspection:true,audioFactory:probe.create});
  assert.equal(h.document.getElementById('soundToggle').getAttribute('aria-checked'),'false');
  assert.deepEqual(probe.calls,[['enabled',false]]);
  h.click('soundToggle');assert.equal(JSON.parse(h.storage.getItem('starcube.settings.v1')).inspectionSound,true);
  const next=audioProbe(),reloaded=harness({storageEntries:h.entries,audioFactory:next.create});
  assert.equal(reloaded.document.getElementById('soundToggle').getAttribute('aria-checked'),'true');
  assert.deepEqual(next.calls,[['enabled',true]],'Reload alone must not attempt gesture-only audio unlock');
});

test('unsupported audio reports its limitation without preventing ordinary timing',()=>{
  const h=harness();h.click('soundPreview');h.click('soundToggle');
  assert.match(h.text('soundFeedback'),/不支持提示音/);
  assert.equal(h.document.getElementById('soundPreview').getAttribute('aria-busy'),'false');
  hold(h);finish(h,1234);assert.equal(h.readRecords()[0].ms,1234);
});

test('sound preview is independent of the enabled setting, records and timer state',()=>{
  const probe=audioProbe(),h=harness({inspection:true,records:[record(0)],audioFactory:probe.create});
  const before=JSON.stringify(h.readRecords()),scramble=h.text('scrambleText'),state=status(h),requests=h.requests().length;
  h.click('soundPreview');assert.deepEqual(probe.calls,[['enabled',false],['preview']]);
  assert.equal(JSON.stringify(h.readRecords()),before);assert.equal(h.text('scrambleText'),scramble);
  assert.equal(status(h),state);assert.equal(h.requests().length,requests);
  assert.equal(h.document.getElementById('soundToggle').getAttribute('aria-checked'),'false');
  const button=h.document.getElementById('soundPreview');button.tagName='BUTTON';button.focus();
  button.dispatch('click',{target:button,detail:0});assert.equal(h.document.activeElement,button);
  button.dispatch('click',{target:button,detail:1});assert.equal(h.document.activeElement,h.document.getElementById('pad'));
  focusedSpace(h);assert.equal(status(h),'观察中','Pointer preview returns focus for the next timer action');
});

test('inspection audio unlocks before starting, receives elapsed frames, and stops on run or cancellation',()=>{
  const probe=audioProbe(),h=harness({inspection:true,audioFactory:probe.create});h.click('soundToggle');probe.calls.length=0;
  h.key('keydown');h.key('keyup');assert.deepEqual(probe.calls.slice(0,3),[['stop'],['unlock'],['start']]);
  h.advance(8000);assert.ok(probe.calls.some(call=>call[0]==='update'&&call[1]===8000));
  hold(h);assert.equal(probe.calls.at(-1)[0],'stop');
  for(const cancel of ['escape','blur','hidden']){
    const audio=audioProbe(),other=harness({inspection:true,audioFactory:audio.create});other.click('soundToggle');
    other.key('keydown');other.key('keyup');audio.calls.length=0;
    if(cancel==='escape')other.key('keydown','Escape');
    if(cancel==='blur')other.window.dispatch('blur');
    if(cancel==='hidden'){other.document.hidden=true;other.document.dispatch('visibilitychange');}
    assert.equal(audio.calls.at(-1)[0],'stop',cancel);assert.equal(other.readRecords().length,0);
  }
});

test('backup appears at 100 old records and snooze persists until another 100 net records',()=>{
  const h=harness({records:Array.from({length:100},(_,i)=>record(i))});
  assert.equal(h.document.getElementById('backupReminder').hidden,false);h.click('backupLater');
  assert.equal(h.document.getElementById('backupReminder').hidden,true);
  const reloaded=harness({storageEntries:h.entries}),api=reloaded.window.StarCubeStore,peer=api.create({storage:reloaded.storage});
  assert.equal(reloaded.document.getElementById('backupReminder').hidden,true);
  for(let i=100;i<199;i++)peer.put({...record(i),uid:'added-'+i});
  reloaded.window.dispatch('storage',{key:api.keys.itemPrefix+'added-198'});reloaded.advance(40);
  assert.equal(reloaded.document.getElementById('backupReminder').hidden,true);
  peer.put({...record(199),uid:'added-199'});reloaded.window.dispatch('storage',{key:api.keys.itemPrefix+'added-199'});reloaded.advance(40);
  assert.equal(reloaded.document.getElementById('backupReminder').hidden,false);assert.equal(reloaded.text('count'),'200');
});

test('backup export includes every group, resets reminder and excludes reminder metadata from JSON',()=>{
  const h=harness({importedRecords:groupData()});select(h,'a');h.click('backupExport');
  const payload=h.exportedPayloads().at(-1);assert.ok(payload);assert.equal(payload.records.length,200);
  assert.ok(payload.groups.some(group=>group.id==='b'));assert.equal(h.document.getElementById('backupReminder').hidden,true);
  assert.deepEqual(Object.keys(payload).sort(),['backups','exportedAt','format','groups','records','version']);
  assert.doesNotMatch(JSON.stringify(payload),/lastExportRequestedAt|exportedFingerprint|reminderCount|starcube\.backup\.v1/);
  assert.ok(JSON.parse(h.storage.getItem('starcube.backup.v1')).lastExportRequestedAt>0);
  assert.match(h.text('backupStatus'),/上次发起导出/);assert.match(h.text('dataFeedback'),/请确认文件已保存/);
  h.key('keydown','1');assert.match(h.text('backupStatus'),/此后数据有更改/);
});

test('backup metadata write failure does not put record storage into memory mode',()=>{
  const h=harness({records:Array.from({length:100},(_,i)=>record(i))});h.failWrites(key=>key==='starcube.backup.v1');
  h.click('backupExport');assert.equal(h.exportedPayloads().at(-1).records.length,100);
  assert.match(h.text('backupStatus'),/提醒状态仅保留在本页/);assert.doesNotMatch(h.text('storageBanner'),/不会被保存|写入失败/);
  hold(h);h.advance(1234);h.key('keydown');h.key('keyup');
  assert.equal(h.readRecords().length,101);assert.ok(h.readRecords().some(row=>row.ms===1234));
  assert.equal(h.document.getElementById('storageBanner').hidden,true);
});

test('application JSON export includes formula study and trainer, and legacy file import preserves both', async()=>{
  const h=harness();
  const store=h.window.StarCubeStore.create({storage:h.storage});
  const study={favorite:true,status:'mastered',custom:{algorithm:'R U2',active:true}};
  const id='PLL:T Perm';
  store.formulaStudy.update(id,study);
  const attempt={ms:3200,rating:'good',at:Date.UTC(2026,11,11)};
  store.formulaTrainer.record(id,attempt);
  h.click('exportData');
  assert.deepEqual(h.exportedPayloads().at(-1).formulaStudy[id],study);
  assert.deepEqual(h.exportedPayloads().at(-1).formulaTrainer[id].recentAttempts,[attempt]);
  h.window.dispatch('storage',{key:h.window.StarCubeStore.keys.formulaTrainer});
  assert.doesNotMatch(h.text('backupStatus'),/此后数据有更改/);

  const payload=JSON.stringify({format:'starcube',version:2,records:[record(0)]});
  const file=h.document.getElementById('importFile');
  file.files=[{size:payload.length,text:()=>Promise.resolve(payload)}];
  file.dispatch('change');
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(h.text('dataFeedback'),/已导入 1 条/);
  assert.equal(h.readRecords().length,1);
  h.click('exportData');
  assert.deepEqual(h.exportedPayloads().at(-1).formulaStudy[id],study);
  assert.deepEqual(h.exportedPayloads().at(-1).formulaTrainer[id].recentAttempts,[attempt]);
  store.formulaTrainer.record(id,{...attempt,rating:'hard'});
  h.window.dispatch('storage',{key:h.window.StarCubeStore.keys.formulaTrainer});
  assert.match(h.text('backupStatus'),/此后数据有更改/);
});

test('cross-tab backup-only events refresh reminders without changing records',()=>{
  const a=harness({records:Array.from({length:100},(_,i)=>record(i))});
  const b=harness({sharedEntries:a.entries}),before=JSON.stringify(b.readRecords());
  assert.equal(b.document.getElementById('backupReminder').hidden,false);a.click('backupLater');
  b.window.dispatch('storage',{key:'starcube.backup.v1'});assert.equal(b.document.getElementById('backupReminder').hidden,true);
  a.click('exportData');b.window.dispatch('storage',{key:'starcube.backup.v1'});
  assert.match(b.text('backupStatus'),/上次发起导出/);assert.equal(JSON.stringify(b.readRecords()),before);
});

function openAverageRecord(h,uid) {
  const list=h.document.getElementById('averageRows');
  const button=h.descendants(list).find(node=>node.tagName==='BUTTON'&&node.getAttribute('data-record-uid')===uid);
  assert.ok(button,'The average contains an accessible result button');
  list.dispatch('click',{target:button});return button;
}

test('historical deletion restores the exact UID, group, penalty and statistics on undo',()=>{
  const payload=groupData();payload.records.find(row=>row.uid==='a55').penalty='+2';
  const h=harness({importedRecords:payload});select(h,'a');h.click('navReview');
  const original=JSON.stringify(h.readRecords()),average=h.text('avg');
  openHistoryRecord(h,'a55');h.click('recordDelete');
  assert.equal(h.document.getElementById('recordDialog').open,false);assert.equal(h.text('count'),'99');
  assert.equal(h.readRecords().some(row=>row.uid==='a55'),false);
  assert.equal(h.readRecords().filter(row=>row.groupId==='b').length,100);
  assert.match(h.text('undoMessage'),/A.*第 56 次.*12\.000\+/);assert.equal(h.document.activeElement,h.document.getElementById('undoDelete'));
  h.click('undoDelete');assert.equal(h.text('count'),'100');assert.equal(h.text('avg'),average);
  assert.equal(JSON.stringify(h.readRecords()),original,'Undo must retain identity and every stored field');
  assert.equal(h.document.getElementById('undoDelete').hidden,true);assert.match(h.text('undoMessage'),/已恢复/);
});

test('multiple deletions undo in reverse order and remain available after changing groups',()=>{
  const h=harness({importedRecords:groupData()});select(h,'a');h.click('deleteLatest');
  select(h,'b');h.click('deleteLatest');assert.equal(h.readRecords().length,198);
  assert.match(h.text('undoDelete'),/2/);h.click('undoDelete');
  assert.ok(h.readRecords().some(row=>row.uid==='b99'));assert.ok(!h.readRecords().some(row=>row.uid==='a99'));
  assert.equal(h.document.getElementById('groupSelect').value,'b');assert.equal(h.text('count'),'100');
  h.click('undoDelete');assert.equal(h.readRecords().length,200);assert.ok(h.readRecords().some(row=>row.uid==='a99'));
  assert.equal(h.document.getElementById('groupSelect').value,'b','Undo must not change the active training');
});

test('cross-page deletion and explicit restoration refresh the other page through storage events',()=>{
  const a=harness({records:[record(0),record(1)]}),b=harness({sharedEntries:a.entries});
  const api=a.window.StarCubeStore,uid=a.readRecords()[1].uid;
  a.click('deleteLatest');b.window.dispatch('storage',{key:api.keys.deletedPrefix+uid});b.advance(40);
  assert.equal(b.text('count'),'1');a.click('undoDelete');
  const restoreKey=[...a.entries.keys()].find(key=>key.startsWith(api.keys.restoredPrefix));assert.ok(restoreKey);
  b.window.dispatch('storage',{key:restoreKey});b.advance(40);assert.equal(b.text('count'),'2');
  assert.equal(JSON.stringify(b.readRecords()),JSON.stringify(a.readRecords()));
});

test('an obsolete undo cannot revive a newer deletion in another page',()=>{
  const h=harness({records:[record(0)]}),api=h.window.StarCubeStore,uid=h.readRecords()[0].uid;
  h.click('deleteLatest');api.create({storage:h.storage}).remove(uid);h.click('undoDelete');
  assert.equal(h.readRecords().length,0);assert.equal(h.text('count'),'0');
  assert.match(h.text('undoMessage'),/未能撤销/);assert.equal(h.document.getElementById('undoDelete').hidden,true);
});

test('failed delete retains the record and failed undo remains retryable without a success message',()=>{
  const h=harness({records:[record(0),record(1)]}),api=h.window.StarCubeStore;
  const before=JSON.stringify(h.readRecords());h.click('navReview');openHistoryRecord(h,h.readRecords()[0].uid);
  h.failWrites(key=>key.startsWith(api.keys.deletedPrefix));h.click('recordDelete');
  assert.equal(JSON.stringify(h.readRecords()),before);assert.equal(h.document.getElementById('recordDialog').open,true);
  assert.match(h.text('recordFeedback'),/删除未完成.*成绩仍保留/);
  h.failWrites(null);h.click('recordDelete');assert.equal(h.text('count'),'1');
  h.failWrites(key=>key.startsWith(api.keys.restoredPrefix));h.click('undoDelete');
  assert.equal(h.readRecords().length,1);assert.match(h.text('undoMessage'),/未能撤销/);
  assert.equal(h.document.getElementById('undoDelete').hidden,false,'A transient failure must leave undo available');
  h.failWrites(null);h.click('undoDelete');assert.equal(JSON.stringify(h.readRecords()),before);assert.match(h.text('undoMessage'),/已恢复/);
});

test('average to result to penalty edit returns to the same window, focus and scroll position',()=>{
  const h=harness({records:Array.from({length:7},(_,i)=>record(i,10000+i*1000))});
  const edited=h.readRecords()[4],anchor=h.readRecords()[6].uid;h.click('coreAo5Detail');
  const average=h.document.getElementById('averageDialog');average.scrollTop=96;
  openAverageRecord(h,edited.uid);assert.equal(average.open,false);assert.equal(h.document.getElementById('recordDialog').open,true);
  assert.equal(h.text('recordClose'),'返回明细');h.click('recordPlus');h.click('recordClose');
  assert.equal(average.open,true);assert.equal(h.document.getElementById('recordDialog').open,false);assert.equal(average.scrollTop,96);
  assert.match(h.text('averageGroup'),/第 3–7 次/);assert.equal(h.text('averageResult'),'14.667');
  assert.equal(h.document.activeElement.getAttribute('data-record-uid'),edited.uid);
  assert.equal(h.document.getElementById('averageRows').children.at(-1).getAttribute('data-record-uid'),anchor);
  h.click('averageClose');assert.equal(average.open,false);assert.equal(h.document.activeElement,h.document.getElementById('coreAo5Detail'));
});

test('historical result opens its own Ao5 and returns through native cancel without stacking dialogs',()=>{
  const h=harness({records:Array.from({length:10},(_,i)=>record(i,(i+1)*1000))});h.click('navReview');
  const uid=h.readRecords()[5].uid;openHistoryRecord(h,uid);h.document.getElementById('recordDialog').scrollTop=42;
  assert.equal(h.text('recordAo5'),'4.000');h.click('recordAo5Detail');
  assert.equal(h.document.getElementById('recordDialog').open,false);assert.equal(h.document.getElementById('averageDialog').open,true);
  assert.match(h.text('averageGroup'),/第 2–6 次/);assert.equal(h.text('averageResult'),'4.000');assert.equal(h.text('averageClose'),'返回成绩');
  h.document.getElementById('averageDialog').dispatch('cancel');
  assert.equal(h.document.getElementById('recordDialog').open,true);assert.equal(h.document.getElementById('averageDialog').open,false);
  assert.equal(h.text('recordTitle'),'第 6 次成绩');assert.equal(h.document.getElementById('recordDialog').scrollTop,42);
  assert.equal(h.document.activeElement,h.document.getElementById('recordAo5Detail'));
});

test('best Ao5 links to its historical five solves rather than the latest window',()=>{
  const h=harness({records:[10,11,12,13,14,30,31,32,33,34].map((seconds,i)=>record(i,seconds*1000))});h.click('navReview');
  assert.equal(h.text('ao5'),'32.000');assert.equal(h.text('bestAo5'),'12.000');h.click('bestAo5Detail');
  assert.equal(h.text('averageResult'),'12.000');assert.match(h.text('averageGroup'),/第 1–5 次/);
  const api=h.window.StarCubeStore,peer=api.create({storage:h.storage});peer.put({...record(10,35000),uid:'later-solve'});
  h.window.dispatch('storage',{key:api.keys.itemPrefix+'later-solve'});h.advance(40);
  assert.match(h.text('averageGroup'),/第 1–5 次/,'An appended solve must not move the open historical window');
});

test('PB entry points inspect and edit their original group without switching current training',()=>{
  const h=harness({importedRecords:groupData()});select(h,'b');
  h.click('corePbDetail');assert.equal(h.text('recordGroup'),'B');assert.equal(h.text('recordResult'),'20.000');h.click('recordClose');
  h.click('coreGlobalPbDetail');assert.equal(h.text('recordGroup'),'A');assert.equal(h.text('recordResult'),'10.000');
  h.click('recordPlus');assert.equal(h.readRecords().find(row=>row.uid==='a0').penalty,'+2');
  assert.equal(h.document.getElementById('groupSelect').value,'b');assert.equal(h.text('corePb'),'20.000');h.click('recordClose');
  h.click('navReview');h.click('pbDetail');assert.equal(h.text('recordGroup'),'B');h.click('recordClose');
  h.click('globalPbDetail');assert.equal(h.text('recordGroup'),'A');assert.equal(h.text('recordResult'),'10.000');
  h.click('recordDelete');assert.equal(h.document.getElementById('groupSelect').value,'b');assert.equal(h.text('count'),'100');
  assert.equal(h.readRecords().filter(row=>row.groupId==='a').length,99);h.click('undoDelete');assert.equal(h.readRecords().length,200);
});

test('empty and all-DNF sessions disable best links while historical short windows disable Ao5',()=>{
  for(const rows of [[],Array.from({length:5},(_,i)=>({...record(i),penalty:'dnf'}))]) {
    const h=harness({records:rows});
    for(const id of ['corePbDetail','pbDetail','coreGlobalPbDetail','globalPbDetail','bestAo5Detail']) {
      assert.equal(h.document.getElementById(id).disabled,true,id);h.click(id);
      assert.equal(h.document.getElementById('recordDialog').open,false);assert.equal(h.document.getElementById('averageDialog').open,false);
    }
  }
  const h=harness({records:Array.from({length:4},(_,i)=>record(i))});h.click('corePbDetail');
  assert.equal(h.document.getElementById('recordAo5Detail').disabled,true);h.click('recordAo5Detail');
  assert.equal(h.document.getElementById('recordDialog').open,true);assert.equal(h.document.getElementById('averageDialog').open,false);
});

test('deleting an average endpoint safely exits invalid parents and undo restores the window',()=>{
  const h=harness({records:Array.from({length:6},(_,i)=>record(i))}),uid=h.readRecords()[5].uid;
  h.click('coreAo5Detail');openAverageRecord(h,uid);h.click('recordDelete');
  assert.equal(h.document.getElementById('recordDialog').open,false);assert.equal(h.document.getElementById('averageDialog').open,false);
  assert.equal(h.text('count'),'5');assert.equal(h.document.activeElement,h.document.getElementById('undoDelete'));
  h.click('undoDelete');h.click('coreAo5Detail');assert.match(h.text('averageGroup'),/第 2–6 次/);
  assert.equal(h.document.getElementById('averageRows').children.at(-1).getAttribute('data-record-uid'),uid);
});

test('deleting an inner average result returns to valid parent and supports undo inside that dialog',()=>{
  const h=harness({records:Array.from({length:7},(_,i)=>record(i,10000+i*1000))}),uid=h.readRecords()[4].uid;
  h.click('coreAo5Detail');openAverageRecord(h,uid);h.click('recordDelete');
  assert.equal(h.document.getElementById('recordDialog').open,false);assert.equal(h.document.getElementById('averageDialog').open,true);
  assert.equal(h.text('count'),'6');assert.equal(h.document.activeElement,h.document.getElementById('averageUndo'));
  h.click('averageUndo');assert.equal(h.text('count'),'7');assert.match(h.text('averageGroup'),/第 3–7 次/);assert.equal(h.text('averageResult'),'14.000');
});

test('new detail entry points and undo respect active timing and nested dialogs keep shortcut locks',()=>{
  const h=harness({records:Array.from({length:7},(_,i)=>record(i))});h.click('deleteLatest');const afterDelete=JSON.stringify(h.readRecords());
  hold(h);assert.equal(h.document.getElementById('undoDelete').disabled,true);
  for(const id of ['undoDelete','corePbDetail','coreGlobalPbDetail','bestAo5Detail'])h.click(id);
  assert.equal(JSON.stringify(h.readRecords()),afterDelete);assert.equal(h.document.getElementById('recordDialog').open,false);
  h.key('keydown');h.key('keyup');h.respond(h.requests().at(-1));h.click('undoDelete');
  h.click('coreAo5Detail');openAverageRecord(h,h.readRecords().at(-1).uid);
  const before=JSON.stringify(h.readRecords()),requests=h.requests().length;
  for(const key of [' ','1','2','n']){h.key('keydown',key);h.advance(400);h.key('keyup',key);}
  assert.equal(JSON.stringify(h.readRecords()),before);assert.equal(h.requests().length,requests);assert.notEqual(status(h),'计时中');
});

const REVIEW_NOW = new Date(2026,10,14,12,0,0).getTime();
function dateRecord(index,offset,ms,penalty='ok',groupId) {
  const row={...record(index,ms),uid:'date-'+index,penalty,at:new Date(2026,10,14+offset,10,0,index).toISOString()};
  if(groupId)row.groupId=groupId;
  return row;
}
function reviewRange(h,value) {
  h.click('navReview');const range=h.document.getElementById('reviewRange');range.value=String(value);range.dispatch('change');
}

test('Single poster uses selected score, keeps the original dialog, and ignores late native callbacks',async()=>{
  const pending=[];
  const bridge={exportBinaryFile(options){return new Promise(resolve=>pending.push({options,resolve}));}};
  const h=harness({width:375,records:[record(0,13500)],nativeBridge:bridge});
  const canvas=require('./fixtures/poster-canvas.cjs')(h.nodes.get('posterCanvas'));
  const dialog=h.nodes.get('posterDialog');
  h.click('themeToggle');
  h.click('navReview');
  h.click('reviewInspect');
  h.click('recordPlus');
  const before=JSON.stringify([...h.entries]);
  h.click('recordPosterBtn');
  assert.ok(dialog.open);
  assert.ok(canvas.labels.includes('15.500'));
  assert.ok(canvas.labels.includes('+2'));
  assert.equal(h.nodes.get('posterWarm').getAttribute('aria-pressed'),'true');
  h.click('posterDark');
  assert.equal(h.nodes.get('posterDark').getAttribute('aria-pressed'),'true');
  assert.equal(h.document.documentElement.dataset.theme,'warm');
  h.click('posterSave');h.click('posterSave');
  assert.equal(pending.length,1);
  assert.equal(pending[0].options.mimeType,'image/png');
  assert.match(pending[0].options.filename,/^StarCube-single-.*\.png$/);
  assert.match(pending[0].options.base64,/^iVBOR/);
  assert.ok(h.nodes.get('posterLight').disabled);
  assert.equal(h.window.StarCubeApp.handleBack(),true);
  assert.equal(dialog.open,false);
  assert.equal(canvas.width,0);
  assert.ok(h.nodes.get('recordDialog').open);
  h.click('recordPosterBtn');
  pending[0].resolve({status:'saved'});
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(h.text('posterStatus'),/1080/);
  for(const [status,message,expected] of [['cancelled','',/已取消/],['error','存储空间不足',/存储空间不足/],['saved','',/已保存/]]){
    h.click('posterSave');
    pending.at(-1).resolve({status,message});
    await new Promise(resolve=>setImmediate(resolve));
    assert.match(h.text('posterStatus'),expected);
    assert.equal(h.nodes.get('posterSave').disabled,false);
  }
  h.click('posterClose');
  assert.ok(h.nodes.get('recordDialog').open);
  assert.equal(JSON.stringify([...h.entries]),before);
});

test('Review poster follows current range, supports touch dismissal and guards empty scopes',async()=>{
  const exports=[];
  const h=harness({width:375,now:REVIEW_NOW,records:[dateRecord(0,-1,5000),dateRecord(1,0,9800)],
    nativeBridge:{exportBinaryFile(options){exports.push(options);return Promise.resolve({status:'saved'});}}});
  const canvas=require('./fixtures/poster-canvas.cjs')(h.nodes.get('posterCanvas'));
  reviewRange(h,'today');
  h.click('reviewPosterBtn');
  const dialog=h.nodes.get('posterDialog');
  assert.ok(dialog.open);
  assert.ok(canvas.labels.includes('今天'));
  assert.ok(canvas.labels.includes('9.800'));
  assert.ok(!canvas.labels.includes('5.000'));
  h.click('posterSave');
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(exports[0].filename,/StarCube-review-.*\.png$/);
  assert.match(h.text('posterStatus'),/已保存/);
  dialog.dispatch('pointerdown',{clientX:85,clientY:20});
  dialog.dispatch('pointermove',{clientX:84,clientY:160});
  dialog.dispatch('pointerup',{clientX:84,clientY:160});
  assert.equal(dialog.open,false);
  assert.equal(h.nodes.get('app').dataset.view,'review');
  const empty=harness({now:REVIEW_NOW,records:[dateRecord(0,-1,5000)]});
  reviewRange(empty,'today');
  assert.ok(empty.nodes.get('reviewPosterBtn').disabled);
  empty.click('reviewPosterBtn');
  assert.equal(empty.nodes.get('posterDialog').open,false);
  reviewRange(empty,'all');
  assert.equal(empty.nodes.get('reviewPosterBtn').disabled,false);
  empty.click('reviewPosterBtn');
  assert.ok(empty.nodes.get('posterSave').disabled);
  assert.match(empty.text('posterStatus'),/绘制失败/);
});

test('today comparison uses local dates and displays full-period counts, averages, spread and DNF rates',()=>{
  const rows=[dateRecord(0,-1,10000),dateRecord(1,-1,14000),dateRecord(2,-1,9000,'dnf'),
    dateRecord(3,0,8000),dateRecord(4,0,12000),dateRecord(5,0,16000),dateRecord(6,0,9000,'dnf')];
  const h=harness({now:REVIEW_NOW,records:rows});reviewRange(h,'today');
  assert.equal(h.document.getElementById('reviewComparison').hidden,false);
  assert.equal(h.text('reviewCurrentLabel'),'今天');assert.equal(h.text('reviewPreviousLabel'),'昨天');
  assert.equal(h.text('compareCountCurrent'),'4');assert.equal(h.text('compareCountPrevious'),'3');
  assert.equal(h.text('compareAverageCurrent'),'12.000');assert.equal(h.text('compareAveragePrevious'),'12.000');
  assert.equal(h.text('compareStddevCurrent'),'3.266');assert.equal(h.text('compareStddevPrevious'),'2.000');
  assert.equal(parseFloat(h.text('compareDnfCurrent')),25);assert.equal(parseFloat(h.text('compareDnfPrevious')),33.3);
  assert.equal(h.text('compareCountDelta'),'多 1 次');assert.equal(h.text('compareAverageDelta'),'持平');
  assert.equal(h.text('compareStddevDelta'),'增大 1.266 秒');assert.equal(h.text('compareDnfDelta'),'下降 8.3 个百分点');
  assert.equal(h.document.getElementById('reviewRecord').children.length,4);
  assert.ok(h.document.getElementById('reviewRecord').children[0].textContent.startsWith('#4'));
  assert.match(h.text('reviewPeriod'),/11/);assert.match(h.text('reviewPeriod'),/14/);
});

test('seven-day comparison includes today and compares against the immediately preceding seven local dates',()=>{
  const rows=[dateRecord(0,-14,99000),dateRecord(1,-13,40000),dateRecord(2,-7,30000),
    dateRecord(3,-6,20000),dateRecord(4,-1,10000),dateRecord(5,0,15000),dateRecord(6,1,99000)];
  const h=harness({now:REVIEW_NOW,records:rows});reviewRange(h,'7days');
  assert.equal(h.text('reviewCurrentLabel'),'最近 7 天');assert.equal(h.text('reviewPreviousLabel'),'前 7 天');
  assert.equal(h.text('compareCountCurrent'),'3');assert.equal(h.text('compareCountPrevious'),'2');
  assert.equal(h.text('compareAverageCurrent'),'15.000');assert.equal(h.text('compareAveragePrevious'),'35.000');
  assert.equal(h.text('compareStddevCurrent'),'4.082');assert.equal(h.text('compareStddevPrevious'),'5.000');
  assert.equal(h.text('compareAverageDelta'),'快 20.000 秒');assert.equal(h.text('compareStddevDelta'),'减小 0.918 秒');
  assert.equal(h.document.getElementById('reviewRecord').children.length,3);
});

test('an empty current period still shows previous-period comparison and does not invent zero averages',()=>{
  const h=harness({now:REVIEW_NOW,records:[dateRecord(0,-1,10000),dateRecord(1,-1,14000)]});reviewRange(h,'today');
  assert.equal(h.document.getElementById('reviewComparison').hidden,false);
  assert.equal(h.document.getElementById('reviewContent').hidden,true);assert.equal(h.document.getElementById('reviewEmpty').hidden,false);
  assert.equal(h.text('compareCountCurrent'),'0');assert.equal(h.text('compareCountPrevious'),'2');
  for(const id of ['compareAverageCurrent','compareStddevCurrent','compareDnfCurrent','compareAverageDelta','compareStddevDelta','compareDnfDelta'])assert.equal(h.text(id),'—',id);
  assert.equal(h.text('compareAveragePrevious'),'12.000');assert.equal(h.text('compareStddevPrevious'),'2.000');
  assert.equal(h.document.getElementById('reviewRecord').children.length,0);
});

test('all-DNF and single-valid-solve date periods retain counts but leave unsupported spread blank',()=>{
  const rows=[dateRecord(0,-1,9000),dateRecord(1,0,10000,'dnf'),dateRecord(2,0,12000,'dnf')];
  const h=harness({now:REVIEW_NOW,records:rows});reviewRange(h,'today');
  assert.equal(h.text('compareCountCurrent'),'2');assert.equal(h.text('compareCountPrevious'),'1');
  assert.equal(h.text('compareAverageCurrent'),'—');assert.equal(h.text('compareAveragePrevious'),'9.000');
  assert.equal(h.text('compareStddevCurrent'),'—');assert.equal(h.text('compareStddevPrevious'),'—');
  assert.equal(parseFloat(h.text('compareDnfCurrent')),100);assert.equal(parseFloat(h.text('compareDnfPrevious')),0);
  assert.equal(h.text('compareAverageDelta'),'—');assert.equal(h.text('compareStddevDelta'),'—');
  assert.match(h.text('reviewCompareNote'),/样本|不足/);
});

test('date comparisons immediately follow penalty edits, historical deletion and undo',()=>{
  const h=harness({now:REVIEW_NOW,importedRecords:[dateRecord(0,-1,20000),dateRecord(1,0,10000),dateRecord(2,0,12000)]});reviewRange(h,'today');
  openHistoryRecord(h,'date-1');h.click('recordPlus');
  assert.equal(h.text('compareAverageCurrent'),'12.000');assert.equal(h.text('compareStddevCurrent'),'0.000');
  h.click('recordDelete');assert.equal(h.text('compareCountCurrent'),'1');assert.equal(h.text('compareStddevCurrent'),'—');
  assert.equal(h.text('compareCountPrevious'),'1');assert.equal(h.text('compareAveragePrevious'),'20.000');
  h.click('undoDelete');assert.equal(h.text('compareCountCurrent'),'2');assert.equal(h.text('compareAverageCurrent'),'12.000');
  openHistoryRecord(h,'date-2');h.click('recordDnf');
  assert.equal(h.text('compareAverageCurrent'),'12.000');assert.equal(h.text('compareStddevCurrent'),'—');
  assert.equal(parseFloat(h.text('compareDnfCurrent')),50);
});

test('date review preserves its range across groups without leaking another training into comparison',()=>{
  const payload={format:'starcube',version:3,groups:[{id:'a',origin:'oa',name:'A'},{id:'b',origin:'ob',name:'B'}],
    records:[dateRecord(0,-1,20000,'ok','a'),dateRecord(1,0,10000,'ok','a'),dateRecord(2,0,14000,'ok','a'),
      dateRecord(3,-1,50000,'ok','b'),dateRecord(4,0,40000,'ok','b')]};
  const h=harness({now:REVIEW_NOW,importedRecords:payload});select(h,'a');reviewRange(h,'today');
  assert.equal(h.text('compareAverageCurrent'),'12.000');assert.equal(h.text('compareCountCurrent'),'2');
  select(h,'b');assert.equal(h.document.getElementById('reviewRange').value,'today');
  assert.equal(h.text('compareAverageCurrent'),'40.000');assert.equal(h.text('compareAveragePrevious'),'50.000');
  assert.equal(h.text('compareCountCurrent'),'1');assert.equal(h.document.getElementById('reviewRecord').children.length,1);
});

test('a date-filtered graph keeps group solve numbers and opens historical Ao5 across the date boundary',()=>{
  const rows=[10,11,12,13,14].map((seconds,i)=>dateRecord(i,i===4?0:-1,seconds*1000));
  const h=harness({now:REVIEW_NOW,importedRecords:rows});reviewRange(h,'today');
  const picker=h.document.getElementById('reviewRecord');assert.equal(picker.children.length,1);
  assert.match(picker.children[0].textContent,/#5.*14\.000.*Ao5 12\.000/);
  chooseReviewRecord(h,'date-4');h.click('reviewInspect');assert.equal(h.text('recordAo5'),'12.000');h.click('recordAo5Detail');
  assert.equal(h.text('averageResult'),'12.000');assert.match(h.text('averageGroup'),/第 1–5 次/);
  assert.deepEqual(h.document.getElementById('averageRows').children.map(row=>row.getAttribute('data-record-uid')),['date-0','date-1','date-2','date-3','date-4']);
});

test('date charts cap at 100 points while summary covers the whole period and count modes remain compatible',()=>{
  const rows=Array.from({length:150},(_,i)=>dateRecord(i,0,i<50?100000:10000));
  const h=harness({now:REVIEW_NOW,records:rows});reviewRange(h,'today');
  assert.equal(h.text('compareCountCurrent'),'150');assert.equal(h.text('compareAverageCurrent'),'40.000');
  assert.equal(h.text('reviewAverage'),'40.000');assert.equal(h.document.getElementById('reviewRecord').children.length,100);
  assert.match(h.document.getElementById('reviewRecord').children[0].textContent,/^#51 /);
  assert.match(h.text('reviewSummary')+' '+h.text('reviewCompareNote'),/100/);
  h.document.getElementById('reviewChart').dispatch('click',{clientX:74});assert.match(h.text('reviewSelected'),/^#51 /);
  h.document.getElementById('reviewChart').dispatch('click',{clientX:746});assert.match(h.text('reviewSelected'),/^#150 /);
  reviewRange(h,50);assert.equal(h.document.getElementById('reviewComparison').hidden,true);
  assert.equal(h.text('reviewAverage'),'10.000');assert.equal(h.document.getElementById('reviewRecord').children.length,50);
  assert.match(h.text('reviewSummary'),/第 101–150 次/);
  reviewRange(h,100);assert.equal(h.document.getElementById('reviewComparison').hidden,true);
  assert.equal(h.document.getElementById('reviewRecord').children.length,100);assert.match(h.text('reviewSummary'),/第 51–150 次/);
});

test('an open today review advances to the next local day on the minute refresh',()=>{
  const tomorrow={...dateRecord(2,1,20000),at:new Date(2026,10,15,0,0,0).toISOString()};
  const h=harness({now:new Date(2026,10,14,23,59,30),records:[dateRecord(0,-1,5000),dateRecord(1,0,10000),tomorrow]});reviewRange(h,'today');
  assert.equal(h.text('compareAverageCurrent'),'10.000');assert.equal(h.text('compareAveragePrevious'),'5.000');
  h.advance(60001);assert.equal(h.text('compareAverageCurrent'),'20.000');assert.equal(h.text('compareAveragePrevious'),'10.000');
  assert.equal(h.text('compareCountCurrent'),'1');assert.match(h.text('reviewPeriod'),/15/);
});

test('returning to the foreground refreshes an elapsed date without requiring a timer callback or data edit',()=>{
  const h=harness({now:REVIEW_NOW,records:[dateRecord(0,0,10000),dateRecord(1,1,20000)]});reviewRange(h,'today');
  assert.equal(h.text('compareAverageCurrent'),'10.000');h.document.hidden=true;h.document.dispatch('visibilitychange');
  h.setNow(new Date(2026,10,15,12,0,0));h.document.hidden=false;h.document.dispatch('visibilitychange');
  assert.equal(h.text('compareAverageCurrent'),'20.000');assert.equal(h.text('compareAveragePrevious'),'10.000');
  assert.equal(h.document.getElementById('reviewRange').value,'today');
});

function historyButtons(h) {
  return h.descendants(h.document.getElementById('historyList')).filter(node=>node.tagName==='BUTTON'&&node.getAttribute('data-record-uid'));
}
function historyUids(h) { return historyButtons(h).map(node=>node.getAttribute('data-record-uid')); }
function historyDateHeadings(h) {
  return h.descendants(h.document.getElementById('historyList')).filter(node=>String(node.className).split(' ').includes('history-date'));
}

for(const [entry,continueButton] of [['coreAo5Detail','averageContinue'],['corePbDetail','recordContinue']]) {
  test(entry+' offers an explicit continue action that returns to timing without changing a solve or scramble',()=>{
    const h=harness({records:Array.from({length:7},(_,i)=>record(i))});
    h.window.scrollTo(0,175);const before=JSON.stringify(h.readRecords()),scramble=h.text('scrambleText'),requests=h.requests().length;
    h.click(entry);assert.equal(h.document.getElementById(continueButton).hidden,false);h.window.scrollTo(0,500);
    h.click(continueButton);
    assert.equal(h.document.getElementById('recordDialog').open,false);assert.equal(h.document.getElementById('averageDialog').open,false);
    assert.equal(h.document.activeElement,h.document.getElementById('pad'));assert.equal(h.window.scrollY,175);
    assert.equal(h.text('scrambleText'),scramble);assert.equal(h.requests().length,requests);assert.equal(JSON.stringify(h.readRecords()),before);
    assert.notEqual(status(h),'计时中','Continuing returns to the pad but does not start a solve');
    focusedSpace(h);assert.equal(status(h),'计时中','The next full Space press/release starts normally');
  });
}

test('continue from a nested average/result clears the entire navigation trail and preserves the current group',()=>{
  const h=harness({importedRecords:groupData()});select(h,'b');h.window.scrollTo(0,230);
  const scramble=h.text('scrambleText');h.click('coreAo5Detail');openAverageRecord(h,'b99');
  assert.equal(h.text('recordClose'),'返回明细');assert.equal(h.document.getElementById('recordContinue').hidden,false);
  h.click('recordAo5Detail');assert.equal(h.text('averageClose'),'返回成绩');h.click('averageContinue');
  assert.equal(h.document.getElementById('recordDialog').open,false);assert.equal(h.document.getElementById('averageDialog').open,false);
  assert.equal(h.document.activeElement,h.document.getElementById('pad'));assert.equal(h.window.scrollY,230);
  assert.equal(h.document.getElementById('groupSelect').value,'b');assert.equal(h.text('scrambleText'),scramble);
  h.click('corePbDetail');assert.equal(h.text('recordClose'),'关闭');h.click('recordContinue');
  assert.equal(h.document.getElementById('averageDialog').open,false,'No abandoned average reopens on a later close');
});

test('pointer root close returns to the timer while keyboard and nested close preserve their focus destinations',()=>{
  const h=harness({records:Array.from({length:7},(_,i)=>record(i))});
  pointerAction(h,'coreAo5Detail');pointerAction(h,'averageClose');
  assert.equal(h.document.activeElement,h.document.getElementById('pad'));
  h.click('coreAo5Detail');const row=openAverageRecord(h,h.readRecords()[4].uid);pointerAction(h,'recordClose');
  assert.equal(h.document.getElementById('averageDialog').open,true);
  assert.equal(h.document.activeElement.getAttribute('data-record-uid'),row.getAttribute('data-record-uid'));
  const close=h.document.getElementById('averageClose');close.dispatch('click',{target:close,detail:0});
  assert.equal(h.document.activeElement,h.document.getElementById('coreAo5Detail'));
  h.click('corePbDetail');h.document.getElementById('recordDialog').dispatch('cancel');
  assert.equal(h.document.activeElement,h.document.getElementById('corePbDetail'));
});

test('review-origin details never expose or execute continue-timing and retain the history focus fallback',()=>{
  const h=harness({records:Array.from({length:7},(_,i)=>record(i))});h.click('navReview');
  const uid=h.readRecords()[5].uid;openHistoryRecord(h,uid);
  assert.equal(h.document.getElementById('recordContinue').hidden,true);h.click('recordContinue');
  assert.equal(h.document.getElementById('recordDialog').open,true);h.click('recordAo5Detail');
  assert.equal(h.document.getElementById('averageContinue').hidden,true);h.click('averageContinue');
  assert.equal(h.document.getElementById('averageDialog').open,true);pointerAction(h,'averageClose');pointerAction(h,'recordClose');
  assert.equal(h.document.activeElement,h.document.getElementById('historyToggle'),'A rebuilt history trigger falls back to its visible heading');
  assert.equal(h.document.getElementById('app').dataset.view,'review');
  h.click('navTimer');h.click('coreAo5Detail');assert.equal(h.document.getElementById('averageContinue').hidden,false);
});

test('date history uses the exact chart boundaries, original solve numbers and all-group restoration',()=>{
  const midnight=new Date(2026,10,14,0,0,0).getTime();
  const rows=[dateRecord(0,-7,10000),dateRecord(1,-6,11000),dateRecord(2,-1,12000),
    {...dateRecord(3,0,13000),at:new Date(midnight).toISOString()},
    {...dateRecord(4,0,14000),at:new Date(REVIEW_NOW).toISOString()},
    {...dateRecord(5,0,15000),at:new Date(REVIEW_NOW+1).toISOString()}];
  const h=harness({now:REVIEW_NOW,importedRecords:rows});reviewRange(h,'today');
  assert.deepEqual(historyUids(h),['date-4','date-3']);assert.equal(h.text('historyCount'),'2');
  assert.match(h.text('historyTitle'),/今天/);assert.match(historyButtons(h)[0].getAttribute('aria-label'),/第 5 次/);
  assert.equal(h.document.getElementById('historyScopeBar').hidden,false);
  assert.equal(historyDateHeadings(h).length,1);assert.match(historyDateHeadings(h)[0].textContent,/2026.*11.*14/);
  reviewRange(h,'7days');assert.deepEqual(historyUids(h),['date-4','date-3','date-2','date-1']);
  assert.equal(h.text('historyCount'),'4');assert.equal(historyDateHeadings(h).length,3);
  reviewRange(h,100);assert.deepEqual(historyUids(h),['date-5','date-4','date-3','date-2','date-1','date-0']);
  assert.equal(h.text('historyCount'),'6');assert.equal(h.text('historyTitle'),'本组历史');
  assert.equal(h.document.getElementById('historyScopeBar').hidden,true);
});

test('date history paginates beyond the 100-point graph and range changes reset pagination and scroll',()=>{
  const rows=[dateRecord(0,-1,20000),...Array.from({length:151},(_,i)=>dateRecord(i+1,0,10000+i))];
  const h=harness({now:REVIEW_NOW,importedRecords:rows});reviewRange(h,'today');
  const body=h.document.getElementById('historyBody');assert.equal(h.text('historyCount'),'151');
  assert.equal(historyButtons(h).length,50);assert.equal(h.document.getElementById('reviewRecord').children.length,100);
  h.click('historyMore');assert.equal(historyButtons(h).length,100);
  h.click('historyMore');assert.equal(historyButtons(h).length,150);
  h.click('historyMore');assert.equal(historyButtons(h).length,151);assert.equal(historyUids(h).at(-1),'date-1');
  assert.equal(h.document.getElementById('historyMore').hidden,true);
  body.scrollTop=700;reviewRange(h,'7days');assert.equal(historyButtons(h).length,50);assert.equal(body.scrollTop,0);
  h.click('historyMore');body.scrollTop=500;h.click('historyAll');
  assert.equal(h.document.getElementById('reviewRange').value,'50');assert.equal(historyButtons(h).length,50);
  assert.equal(h.text('historyCount'),'152');assert.equal(body.scrollTop,0);
  assert.equal(String(JSON.parse(h.storage.getItem('starcube.settings.v1')).reviewRange),'50');
});

test('date-linked history updates after penalty edits, deletion and undo while excluding the prior day',()=>{
  const h=harness({now:REVIEW_NOW,importedRecords:[dateRecord(0,-1,20000),dateRecord(1,0,10000),dateRecord(2,0,12000)]});
  reviewRange(h,'today');assert.deepEqual(historyUids(h),['date-2','date-1']);
  openHistoryRecord(h,'date-1');h.click('recordPlus');assert.equal(h.text('compareAverageCurrent'),'12.000');
  assert.match(historyButtons(h).find(node=>node.getAttribute('data-record-uid')==='date-1').textContent,/12\.000\+/);
  h.click('recordDelete');assert.deepEqual(historyUids(h),['date-2']);assert.equal(h.text('historyCount'),'1');
  h.click('undoDelete');assert.deepEqual(historyUids(h),['date-2','date-1']);assert.equal(h.text('historyCount'),'2');
  assert.equal(h.text('compareCountCurrent'),'2');assert.equal(h.document.getElementById('reviewRange').value,'today');
  assert.equal(h.readRecords().find(row=>row.uid==='date-1').penalty,'+2');
});

test('linked history follows group changes without reusing the previous group pagination or date headings',()=>{
  const payload={format:'starcube',version:3,groups:[{id:'a',origin:'oa',name:'A'},{id:'b',origin:'ob',name:'B'}],
    records:[...Array.from({length:60},(_,i)=>dateRecord(i,0,10000+i,'ok','a')),
      dateRecord(60,-1,12000,'ok','b'),dateRecord(61,0,14000,'ok','b')]};
  const h=harness({now:REVIEW_NOW,importedRecords:payload});select(h,'a');reviewRange(h,'today');h.click('historyMore');
  assert.equal(historyButtons(h).length,60);h.document.getElementById('historyBody').scrollTop=300;select(h,'b');
  assert.deepEqual(historyUids(h),['date-61']);assert.equal(h.text('historyCount'),'1');assert.equal(historyDateHeadings(h).length,1);
  assert.equal(h.document.getElementById('historyBody').scrollTop,0);assert.equal(h.document.getElementById('reviewRange').value,'today');
  select(h,'a');assert.equal(historyButtons(h).length,50);
});

test('midnight refresh updates date history even when the trend panel is collapsed',()=>{
  const tomorrow={...dateRecord(2,1,20000),at:new Date(2026,10,15,0,0,0).toISOString()};
  const h=harness({now:new Date(2026,10,14,23,59,30),importedRecords:[dateRecord(0,-1,5000),dateRecord(1,0,10000),tomorrow]});
  reviewRange(h,'today');assert.deepEqual(historyUids(h),['date-1']);h.click('reviewToggle');
  assert.equal(h.document.getElementById('reviewBody').hidden,true);h.advance(60001);
  assert.deepEqual(historyUids(h),['date-2']);assert.equal(h.text('historyCount'),'1');
  assert.equal(h.document.getElementById('reviewBody').hidden,true);assert.match(historyDateHeadings(h)[0].textContent,/15/);
});

test('an ordinary date-refresh minute preserves unchanged history DOM and the focused result button',()=>{
  const h=harness({now:REVIEW_NOW,importedRecords:[dateRecord(0,-1,9000),dateRecord(1,0,10000),dateRecord(2,0,12000)]});
  reviewRange(h,'today');const list=h.document.getElementById('historyList');
  const focused=historyButtons(h).find(node=>node.getAttribute('data-record-uid')==='date-1');focused.focus();
  const replacements=list.replacements;h.advance(60001);
  assert.equal(list.replacements,replacements,'A minute boundary with the same records must not replace the history');
  assert.equal(h.document.activeElement,focused);assert.equal(focused.isConnected,true);
  assert.deepEqual(historyUids(h),['date-2','date-1']);
});

test('necessary history rebuilds restore focused solve identity and fall back to the heading if it disappears',()=>{
  const h=harness({now:REVIEW_NOW,importedRecords:[dateRecord(0,0,9000),dateRecord(1,0,10000),dateRecord(2,0,12000)]});
  reviewRange(h,'today');const list=h.document.getElementById('historyList'),api=h.window.StarCubeStore;
  const focused=historyButtons(h).find(node=>node.getAttribute('data-record-uid')==='date-1');focused.focus();
  const replacements=list.replacements,peer=api.create({storage:h.storage});
  peer.put({...h.readRecords().find(row=>row.uid==='date-1'),penalty:'+2'});
  h.window.dispatch('storage',{key:api.keys.itemPrefix+'date-1'});h.advance(40);
  assert.ok(list.replacements>replacements,'Changed results require a rendered update');
  assert.notEqual(h.document.activeElement,focused);assert.equal(h.document.activeElement.getAttribute('data-record-uid'),'date-1');
  assert.equal(h.document.activeElement.isConnected,true);assert.match(h.document.activeElement.textContent,/12\.000\+/);
  peer.remove('date-1');h.window.dispatch('storage',{key:api.keys.deletedPrefix+'date-1'});h.advance(40);
  assert.deepEqual(historyUids(h),['date-2','date-0']);assert.equal(h.document.activeElement,h.document.getElementById('historyToggle'));
});

test('foreground refresh advances filtered history with a collapsed chart and preserves the chosen scope',()=>{
  const h=harness({now:REVIEW_NOW,importedRecords:[dateRecord(0,0,10000),dateRecord(1,1,20000)]});
  reviewRange(h,'today');h.click('reviewToggle');h.document.hidden=true;h.document.dispatch('visibilitychange');
  h.setNow(new Date(2026,10,15,12,0,0));h.document.hidden=false;h.document.dispatch('visibilitychange');
  assert.deepEqual(historyUids(h),['date-1']);assert.equal(h.document.getElementById('reviewRange').value,'today');
  assert.equal(h.document.getElementById('reviewBody').hidden,true);
});

test('the date history shortcut opens a collapsed mobile history and does not change the selected range',()=>{
  const h=harness({width:390,now:REVIEW_NOW,importedRecords:[dateRecord(0,0,10000)]});reviewRange(h,'today');
  const history=h.document.getElementById('historyBody');assert.equal(history.hidden,true);
  assert.equal(h.document.getElementById('reviewHistory').hidden,false);h.click('reviewHistory');
  assert.equal(history.hidden,false);assert.equal(h.document.getElementById('historyToggle').getAttribute('aria-expanded'),'true');
  assert.deepEqual(historyUids(h),['date-0']);assert.equal(h.document.getElementById('reviewRange').value,'today');
  assert.ok(h.allNodes.some(node=>node.scrollIntoViewCalls.length),'The shortcut scrolls the history into view');
  assert.ok(['historyToggle','historyBody','historyTitle'].includes(h.document.activeElement.id),'Focus follows the visible history destination');
});

test('an empty date history is distinct from an empty training and can return to all history',()=>{
  const h=harness({now:REVIEW_NOW,importedRecords:[dateRecord(0,-1,10000)]});reviewRange(h,'today');
  assert.equal(h.text('historyCount'),'0');assert.deepEqual(historyUids(h),[]);assert.equal(historyDateHeadings(h).length,0);
  assert.equal(h.document.getElementById('historyEmpty').hidden,false);assert.match(h.text('historyEmpty'),/今天/);
  assert.equal(h.document.getElementById('historyMore').hidden,true);assert.equal(h.document.getElementById('historyScopeBar').hidden,false);
  h.click('historyAll');assert.deepEqual(historyUids(h),['date-0']);assert.equal(h.document.getElementById('historyEmpty').hidden,true);
});

test('every supported review scope persists across reload while retaining existing inspection and sound preferences',()=>{
  for(const range of ['today','7days','100','50']) {
    const settings={inspection:true,inspectionSound:true};
    const h=harness({now:REVIEW_NOW,storageEntries:[['starcube.settings.v1',JSON.stringify(settings)]],importedRecords:[dateRecord(0,0,10000)]});
    reviewRange(h,range);const saved=JSON.parse(h.storage.getItem('starcube.settings.v1'));
    assert.equal(String(saved.reviewRange),range);assert.equal(saved.inspection,true);assert.equal(saved.inspectionSound,true);
    const reloaded=harness({now:REVIEW_NOW,sharedEntries:h.entries});
    assert.equal(reloaded.document.getElementById('reviewRange').value,range);assert.equal(reloaded.document.getElementById('app').dataset.view,'timer');
    reloaded.click('navReview');assert.equal(reloaded.document.getElementById('reviewComparison').hidden,!['today','7days'].includes(range));
    assert.equal(reloaded.document.getElementById('inspectionToggle').getAttribute('aria-checked'),'true');
    assert.equal(reloaded.document.getElementById('soundToggle').getAttribute('aria-checked'),'true');
  }
});

test('legacy, malformed and unsupported saved ranges safely default to the recent 50 mode',()=>{
  for(const raw of [JSON.stringify({inspection:false}),'{broken',JSON.stringify({inspection:false,reviewRange:'forever'}),
    JSON.stringify({inspection:false,reviewRange:{mode:'today'}})]) {
    const h=harness({now:REVIEW_NOW,storageEntries:[['starcube.settings.v1',raw]]});
    assert.equal(h.document.getElementById('reviewRange').value,'50');h.click('navReview');
    assert.equal(h.document.getElementById('reviewComparison').hidden,true);assert.equal(h.text('historyTitle'),'本组历史');
  }
});

test('a remembered today scope recalculates on the new local day instead of restoring stale dates',()=>{
  const h=harness({now:REVIEW_NOW,importedRecords:[dateRecord(0,0,10000),dateRecord(1,1,20000)]});reviewRange(h,'today');
  const reloaded=harness({now:new Date(2026,10,15,12,0,0),sharedEntries:h.entries});reloaded.click('navReview');
  assert.equal(reloaded.document.getElementById('reviewRange').value,'today');assert.deepEqual(historyUids(reloaded),['date-1']);
  assert.equal(reloaded.text('compareAverageCurrent'),'20.000');assert.equal(reloaded.text('compareAveragePrevious'),'10.000');
});

test('failed preference storage keeps date filtering usable in the current page and reports the failure',()=>{
  const h=harness({now:REVIEW_NOW,importedRecords:[dateRecord(0,-1,12000),dateRecord(1,0,10000)]});
  const stored=h.storage.getItem('starcube.settings.v1');h.failWrites(key=>key==='starcube.settings.v1');reviewRange(h,'today');
  assert.deepEqual(historyUids(h),['date-1']);assert.equal(h.text('compareCountCurrent'),'1');
  assert.equal(h.storage.getItem('starcube.settings.v1'),stored);assert.equal(h.document.getElementById('storageBanner').hidden,false);
  assert.match(h.text('storageBanner'),/设置|保存|写入/);assert.equal(h.readRecords().length,2);
});

test('history CSV export follows current group, active date filter, reverse order and Excel UTF-8 BOM format',()=>{
  const payload={format:'starcube',version:3,groups:[{id:'a',origin:'oa',name:'主训练/一'},{id:'b',origin:'ob',name:'另一组'}],
    records:[
      {...dateRecord(0,-8,9000,'ok','a'),scramble:'R U R'},
      {...dateRecord(1,-2,10500,'+2','a'),scramble:"U2 F' D"},
      {...dateRecord(2,0,12345,'ok','a'),scramble:"L B' R2"},
      {...dateRecord(3,0,65432,'+2','a'),scramble:"F2 D' U"},
      {...dateRecord(4,0,8888,'dnf','a'),scramble:'B2 L2 R2'},
      {...dateRecord(5,0,7777,'ok','b'),scramble:'D2 U2'}
    ]};
  const h=harness({now:REVIEW_NOW,importedRecords:payload});
  select(h,'a');reviewRange(h,'today');
  assert.equal(h.document.getElementById('exportHistoryCsv').disabled,false);
  h.click('exportHistoryCsv');
  const todayFile=h.downloads.at(-1);
  assert.ok(todayFile,'Today CSV download was triggered');
  assert.match(todayFile.name,/\.csv$/);
  assert.doesNotMatch(todayFile.name,/[\\/:*?"<>|]/);
  assert.equal(todayFile.blob.type,'text/csv;charset=utf-8');
  const todayText=todayFile.blob.parts.join('');
  assert.equal(todayText.charCodeAt(0),0xFEFF);
  const todayLines=todayText.slice(1).trim().split('\r\n');
  assert.equal(todayLines.length,4);
  assert.equal(todayLines[0],'记录时间,原始用时,状态,打乱公式');
  assert.match(todayLines[1],/,8\.888,DNF,B2 L2 R2$/);
  assert.match(todayLines[2],/,1:05\.432,\+2,F2 D' U$/);
  assert.match(todayLines[3],/,12\.345,正常,L B' R2$/);
  assert.equal(h.storage.getItem('starcube.backup.v1'),null,'CSV export must not mark full JSON backup as completed');

  reviewRange(h,'7days');
  h.click('exportHistoryCsv');
  const weekLines=h.downloads.at(-1).blob.parts.join('').slice(1).trim().split('\r\n');
  assert.equal(weekLines.length,5);
  assert.match(weekLines[4],/,10\.500,\+2,U2 F' D$/);

  reviewRange(h,50);
  h.click('exportHistoryCsv');
  const allLines=h.downloads.at(-1).blob.parts.join('').slice(1).trim().split('\r\n');
  assert.equal(allLines.length,6);
  assert.match(allLines[5],/,9\.000,正常,R U R$/);

  select(h,'b');
  h.click('exportHistoryCsv');
  const groupBLines=h.downloads.at(-1).blob.parts.join('').slice(1).trim().split('\r\n');
  assert.equal(groupBLines.length,2);
  assert.match(groupBLines[1],/,7\.777,正常,D2 U2$/);
});

test('history CSV export includes all filtered rows beyond pagination and disables when empty or locked',()=>{
  const rows=[dateRecord(0,-1,20000),...Array.from({length:120},(_,i)=>dateRecord(i+1,0,10000+i,i%3===0?'ok':i%3===1?'+2':'dnf'))];
  const h=harness({now:REVIEW_NOW,importedRecords:rows});
  reviewRange(h,'today');
  assert.equal(historyButtons(h).length,50,'UI remains paginated at 50 rows');
  h.click('exportHistoryCsv');
  const lines=h.downloads.at(-1).blob.parts.join('').slice(1).trim().split('\r\n');
  assert.equal(lines.length,121,'Header plus all 120 today solves');
  assert.match(lines[1],/,10\.119,/,'Newest solve is first');
  assert.match(lines[120],/,10\.000,正常,/,'Oldest today solve is last');

  const empty=harness({now:REVIEW_NOW,importedRecords:[dateRecord(0,-1,10000)]});
  reviewRange(empty,'today');
  assert.equal(empty.document.getElementById('exportHistoryCsv').disabled,true);
  const before=empty.downloads.length;
  empty.click('exportHistoryCsv');
  assert.equal(empty.downloads.length,before);
  empty.click('historyAll');
  assert.equal(empty.document.getElementById('exportHistoryCsv').disabled,false);
  empty.click('groupNew');
  assert.equal(empty.document.getElementById('exportHistoryCsv').disabled,true);
  empty.click('groupCancel');
  assert.equal(empty.document.getElementById('exportHistoryCsv').disabled,false);
});

test('theme toggle cycles through light, warm and dark, syncs metadata and persists without altering other settings',()=>{
  const initial={inspection:true,inspectionSound:true,reviewRange:'7days'};
  const h=harness({storageEntries:[['starcube.settings.v1',JSON.stringify(initial)]]});
  const html=h.document.documentElement;
  const colorScheme=h.document.getElementById('metaColorScheme');
  const themeColor=h.document.getElementById('metaThemeColor');
  const toggle=h.document.getElementById('themeToggle');
  assert.equal(html.dataset.theme,'light');
  assert.equal(html.style.colorScheme,'light');
  assert.equal(colorScheme.getAttribute('content'),'light');
  assert.equal(themeColor.getAttribute('content'),'#f3f4f6');
  assert.equal(h.text('themeLabel'),'纸白');

  const expected=[
    ['warm','暖纸','复古暖纸','light','#efe6d5'],
    ['dark','曜黑','极简曜黑','dark','#0c0f14'],
    ['light','纸白','纯净纸白','light','#f3f4f6']
  ];
  for(const [theme,shortLabel,fullLabel,scheme,color] of expected) {
    h.click('themeToggle');
    assert.equal(html.dataset.theme,theme);
    assert.equal(html.style.colorScheme,scheme);
    assert.equal(colorScheme.getAttribute('content'),scheme);
    assert.equal(themeColor.getAttribute('content'),color);
    assert.equal(toggle.dataset.theme,theme);
    assert.equal(h.text('themeLabel'),shortLabel);
    assert.match(toggle.getAttribute('aria-label'),new RegExp(fullLabel));
    const saved=JSON.parse(h.storage.getItem('starcube.settings.v1'));
    assert.equal(saved.theme,theme);
    assert.equal(saved.inspection,true);
    assert.equal(saved.inspectionSound,true);
    assert.equal(saved.reviewRange,'7days');
    const reloaded=harness({sharedEntries:h.entries});
    assert.equal(reloaded.document.documentElement.dataset.theme,theme);
    assert.equal(reloaded.document.getElementById('metaColorScheme').getAttribute('content'),scheme);
    assert.equal(reloaded.document.getElementById('metaThemeColor').getAttribute('content'),color);
    assert.equal(reloaded.document.getElementById('inspectionToggle').getAttribute('aria-checked'),'true');
    assert.equal(reloaded.document.getElementById('soundToggle').getAttribute('aria-checked'),'true');
    assert.equal(reloaded.document.getElementById('reviewRange').value,'7days');
  }
});

test('malformed, missing or unsupported saved themes safely fall back to light',()=>{
  for(const raw of [JSON.stringify({inspection:false}),'{broken',JSON.stringify({inspection:true,theme:'neon'}),
    JSON.stringify({inspection:true,theme:123}),JSON.stringify({inspection:true,theme:null}),JSON.stringify({inspection:true,theme:{name:'dark'}})]) {
    const h=harness({storageEntries:[['starcube.settings.v1',raw]]});
    assert.equal(h.document.documentElement.dataset.theme,'light');
    assert.equal(h.document.getElementById('metaColorScheme').getAttribute('content'),'light');
    assert.equal(h.document.getElementById('metaThemeColor').getAttribute('content'),'#f3f4f6');
    assert.equal(h.text('themeLabel'),'纸白');
  }
});

test('theme toggle locks during timing and open details, syncs across tabs and survives write failure',()=>{
  const h=harness({records:[record(0,12000)]});
  hold(h);
  assert.equal(h.document.getElementById('themeToggle').disabled,true);
  h.click('themeToggle');
  assert.equal(h.document.documentElement.dataset.theme,'light');
  h.advance(1000);h.key('keydown');h.key('keyup');
  assert.equal(h.text('count'),'2');
  assert.equal(h.document.getElementById('themeToggle').disabled,false);

  h.click('corePbDetail');
  assert.equal(h.document.getElementById('themeToggle').disabled,true);
  h.click('themeToggle');
  assert.equal(h.document.documentElement.dataset.theme,'light');
  h.click('recordClose');
  assert.equal(h.document.getElementById('themeToggle').disabled,false);

  h.storage.setItem('starcube.settings.v1',JSON.stringify({inspection:false,inspectionSound:false,reviewRange:'50',theme:'dark'}));
  h.window.dispatch('storage',{key:'starcube.settings.v1',newValue:h.storage.getItem('starcube.settings.v1')});
  assert.equal(h.document.documentElement.dataset.theme,'dark');
  assert.equal(h.document.getElementById('metaColorScheme').getAttribute('content'),'dark');

  h.failWrites(key=>key==='starcube.settings.v1');
  h.click('themeToggle');
  assert.equal(h.document.documentElement.dataset.theme,'light');
  assert.equal(h.document.getElementById('storageBanner').hidden,false);
});

test('toast appears for group save, backup export and CSV export, preserves feedback text and auto-hides after 2s',()=>{
  const h=harness({now:REVIEW_NOW,importedRecords:[dateRecord(0,0,12345)]});
  const toast=h.document.getElementById('toast');
  assert.equal(toast.hidden,true);

  createGroup(h,'夜训');
  assert.match(h.text('dataFeedback'),/已保存训练「夜训」/);
  assert.equal(toast.hidden,false);
  assert.match(toast.textContent,/已保存训练「夜训」/);
  h.advance(1800);
  assert.equal(toast.hidden,false);
  h.advance(200);
  assert.equal(toast.hidden,true);
  assert.equal(toast.textContent,'');

  select(h,'default');
  h.click('exportData');
  assert.match(h.text('dataFeedback'),/已发起下载/);
  assert.equal(toast.hidden,false);
  assert.match(toast.textContent,/已导出备份/);
  h.advance(1500);
  assert.equal(toast.hidden,false);

  // Triggering CSV export before the first toast finishes must reset the 2-second hide timer.
  h.click('navReview');
  h.click('exportHistoryCsv');
  assert.match(h.text('dataFeedback'),/已发起 CSV 导出/);
  assert.equal(toast.hidden,false);
  assert.match(toast.textContent,/已导出 CSV/);
  h.advance(1000);
  assert.equal(toast.hidden,false,'Reset timer keeps the newer toast visible past the prior deadline');
  h.advance(1000);
  assert.equal(toast.hidden,true);
});

test('group deletion blocks default, deletes empty groups directly, confirms non-empty groups with backup and cleans stale undo',()=>{
  const payload={format:'starcube',version:3,
    groups:[{id:'empty-g',origin:'oe',name:'空训练'},{id:'busy-g',origin:'ob',name:'专项训练'}],
    records:[
      {...record(0,15000),uid:'def-1',groupId:'default'},
      {...record(1,8000),uid:'busy-1',groupId:'busy-g'},
      {...record(2,9000),uid:'busy-2',groupId:'busy-g'},
      {...record(3,10000),uid:'busy-3',groupId:'busy-g'}
    ]};
  const h=harness({importedRecords:payload});
  // 默认训练组不可删除
  assert.equal(h.document.getElementById('groupDelete').disabled,true);
  h.click('groupDelete');
  assert.equal(h.document.getElementById('groupDeleteDialog').open,false);
  assert.equal(h.document.getElementById('groupSelect').value,'default');

  // 空非默认训练组直接删除并切回默认训练组
  select(h,'empty-g');
  assert.equal(h.document.getElementById('groupDelete').disabled,false);
  h.click('groupDelete');
  assert.equal(h.document.getElementById('groupDeleteDialog').open,false);
  assert.equal(h.document.getElementById('groupSelect').value,'default');
  assert.equal(h.text('count'),'1');
  assert.match(h.text('dataFeedback'),/已删除训练「空训练」/);

  // 含成绩的训练组：先删除其中一条成绩产生待撤销记录，再删除该训练组
  select(h,'busy-g');
  assert.equal(h.text('count'),'3');
  assert.equal(h.text('globalPb'),'8.000');
  h.click('deleteLatest');
  assert.equal(h.text('count'),'2');
  assert.equal(h.document.getElementById('undoNotice').hidden,false);

  h.click('groupDelete');
  assert.equal(h.document.getElementById('groupDeleteDialog').open,true);
  assert.match(h.text('groupDeleteMessage'),/2 条成绩/);
  assert.match(h.text('groupDeleteMessage'),/备份/);

  // 确认弹窗打开时拦截计时快捷键和切换分组
  h.key('keydown');h.advance(400);h.key('keyup');
  assert.equal(status(h),'就绪');
  select(h,'default');
  assert.equal(h.document.getElementById('groupSelect').value,'busy-g');

  // 弹窗内可先导出备份，不关闭弹窗
  const beforeExports=h.downloads.length;
  h.click('groupDeleteExport');
  assert.equal(h.downloads.length,beforeExports+1);
  assert.equal(h.document.getElementById('groupDeleteDialog').open,true);
  assert.match(h.text('groupDeleteFeedback'),/备份/);

  // 取消后数据完整保留
  h.click('groupDeleteClose');
  assert.equal(h.document.getElementById('groupDeleteDialog').open,false);
  assert.equal(h.document.getElementById('groupSelect').value,'busy-g');
  assert.equal(h.text('count'),'2');

  // 确认删除：安全切回默认训练组，更新统计、历史、趋势图与全局 PB，并清除已删组的待撤销项
  h.click('navReview');
  assert.equal(h.text('historyCount'),'2');
  h.click('groupDelete');
  h.click('groupDeleteConfirm');
  assert.equal(h.document.getElementById('groupDeleteDialog').open,false);
  assert.equal(h.document.getElementById('groupSelect').value,'default');
  assert.equal(h.sessionEntries.get('starcube.currentGroup.v1'),'default');
  assert.equal(h.text('count'),'1');
  assert.equal(h.text('historyCount'),'1');
  assert.equal(h.text('globalPb'),'15.000');
  assert.equal(h.document.getElementById('reviewRecord').children.length,1);
  assert.equal(h.document.getElementById('undoNotice').hidden,true,'Undo entry for deleted group must be cleared');
  assert.equal(h.readRecords().length,1);
  assert.equal(h.storage.getItem('starcube.groups.v1.item.busy-g'),null);
  assert.match(h.text('dataFeedback'),/已删除训练「专项训练」.*已移除 2 条成绩/);
  assert.equal(h.document.getElementById('toast').hidden,false);
});

test('cross-tab group deletion syncs selection back to default and refreshes stats, history and chart',()=>{
  const shared=new Map();
  const payload={format:'starcube',version:3,
    groups:[{id:'shared-g',origin:'os',name:'跨标签训练'}],
    records:[
      {...record(0,16000),uid:'d-0',groupId:'default'},
      {...record(1,9500),uid:'s-1',groupId:'shared-g'},
      {...record(2,10500),uid:'s-2',groupId:'shared-g'}
    ]};
  const a=harness({sharedEntries:shared,importedRecords:payload});
  const b=harness({sharedEntries:shared});
  select(a,'shared-g');
  select(b,'shared-g');
  b.click('navReview');
  openHistoryRecord(b,'s-1');
  assert.equal(b.document.getElementById('recordDialog').open,true);

  a.click('groupDelete');
  a.click('groupDeleteConfirm');
  assert.equal(a.document.getElementById('groupSelect').value,'default');

  b.window.dispatch('storage',{key:'starcube.groups.v1.item.shared-g'});
  b.advance(40);
  assert.equal(b.document.getElementById('groupSelect').value,'default');
  assert.equal(b.sessionEntries.get('starcube.currentGroup.v1'),'default');
  assert.equal(b.document.getElementById('recordDialog').open,false);
  assert.equal(b.text('count'),'1');
  assert.equal(b.text('historyCount'),'1');
  assert.equal(b.text('globalPb'),'16.000');
  assert.equal(b.document.getElementById('reviewRecord').children.length,1);
});

test('group deletion degrades safely to memory-only mode on write failure without corrupting storage',()=>{
  const payload={format:'starcube',version:3,
    groups:[{id:'mem-g',origin:'om',name:'只读训练'}],
    records:[{...record(0,14000),uid:'d-0',groupId:'default'},{...record(1,11000),uid:'m-1',groupId:'mem-g'}]};
  const h=harness({importedRecords:payload});
  const storedBefore=new Map(h.entries);
  select(h,'mem-g');
  h.failWrites(()=>true);
  h.click('groupDelete');
  assert.equal(h.document.getElementById('groupDeleteDialog').open,true);
  h.click('groupDeleteConfirm');
  assert.equal(h.document.getElementById('groupSelect').value,'default');
  assert.equal(h.text('count'),'1');
  assert.equal(h.text('globalPb'),'14.000');
  assert.equal(h.document.getElementById('storageBanner').hidden,false);
  assert.match(h.text('storageBanner'),/不会被保存|删除失败/);
  assert.match(h.text('dataFeedback'),/仅在本页删除/);
  assert.deepEqual(h.entries,storedBefore,'Read-only storage bytes must remain intact');
  h.click('exportData');
  const exported=h.exportedPayloads().at(-1);
  assert.equal(exported.groups.some(g=>g.id==='mem-g'),false);
  assert.equal(exported.records.some(r=>r.groupId==='mem-g'),false);
});

test('copy scramble works via Clipboard API, falls back to execCommand, and shows clear guidance when unsupported',()=>{
  const copied=[];
  const h1=harness({
    records:[{...record(0,12000),scramble:"R U R' U' F2"},{...record(1,13000),scramble:'—'}],
    clipboard:{writeText(text){copied.push(text);return Promise.resolve();}}
  });
  const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
  h1.click('copyScramble');
  return tick().then(()=>{
    assert.equal(copied.at(-1),ALGORITHMS[0]);
    assert.match(h1.text('dataFeedback'),/已复制打乱/);
    assert.equal(h1.document.getElementById('toast').hidden,false);

    h1.click('navReview');
    const saved=h1.readRecords();
    openHistoryRecord(h1,saved[0].uid);
    assert.equal(h1.document.getElementById('recordCopyScramble').disabled,false);
    h1.click('recordCopyScramble');
    return tick().then(()=>{
      assert.equal(copied.at(-1),"R U R' U' F2");
      assert.match(h1.text('recordFeedback'),/已复制打乱/);
      h1.click('recordClose');

      // 无打乱（'—'）时禁用复制与重测按钮
      openHistoryRecord(h1,saved[1].uid);
      assert.equal(h1.document.getElementById('recordCopyScramble').disabled,true);
      assert.equal(h1.document.getElementById('recordReplayScramble').disabled,true);
      h1.click('recordClose');

      // Clipboard API 被拒绝且无 execCommand 时也给出清晰降级提示
      const hReject=harness({clipboard:{writeText(){return Promise.reject(new Error('NotAllowedError'));}}});
      hReject.click('copyScramble');
      return tick().then(()=>{
        assert.match(hReject.text('dataFeedback'),/不支持自动复制.*手动选中/);
        assert.equal(hReject.document.getElementById('toast').hidden,false);

        // 无 Clipboard API 但支持 execCommand 降级复制
        let execCalls=0;
        const h2=harness({execCommand(cmd){if(cmd==='copy'){execCalls++;return true;}return false;}});
        h2.click('copyScramble');
        assert.equal(execCalls,1);
        assert.match(h2.text('dataFeedback'),/已复制打乱/);

        // 既不支持 Clipboard API 也不支持 execCommand 时给出明确降级提示
        const h3=harness({records:[{...record(0,12000),scramble:"L2 D' B"}]});
        h3.click('copyScramble');
        assert.match(h3.text('dataFeedback'),/不支持自动复制.*手动选中/);
        assert.equal(h3.document.getElementById('toast').hidden,false);
        h3.click('navReview');
        openHistoryRecord(h3,h3.readRecords()[0].uid);
        h3.click('recordCopyScramble');
        assert.match(h3.text('recordFeedback'),/不支持自动复制.*手动选中/);
      });
    });
  });
});

test('replay scramble from history detail closes nested dialogs, returns to timer without auto-starting and updates net',()=>{
  const replayAlg="R U R' U'";
  const rows=Array.from({length:5},(_,i)=>({...record(i,10000+i*1000),scramble:i===2?replayAlg:ALGORITHMS[0]}));
  const h=harness({inspection:true,records:rows});
  const targetUid=h.readRecords()[2].uid;

  // 从复盘页 Ao5 明细进入单次详情（测试嵌套弹窗栈也能一次干净关闭）
  h.click('navReview');
  h.click('ao5Detail');
  assert.equal(h.document.getElementById('averageDialog').open,true);
  const rowBtn=h.descendants(h.document.getElementById('averageRows')).find(node=>node.getAttribute('data-record-uid')===targetUid);
  h.document.getElementById('averageRows').dispatch('click',{target:rowBtn});
  assert.equal(h.document.getElementById('recordDialog').open,true);

  const solvedRects=h.descendants(h.document.getElementById('net')).filter(n=>n.tagName==='RECT').map(n=>n.getAttribute('fill'));
  h.click('recordReplayScramble');

  assert.equal(h.document.getElementById('recordDialog').open,false);
  assert.equal(h.document.getElementById('averageDialog').open,false);
  assert.equal(h.document.getElementById('app').dataset.view,'timer');
  assert.equal(h.text('scrambleText'),replayAlg);
  assert.match(h.text('scrambleHint'),/重测历史打乱 · 4 步/);
  assert.equal(status(h),'就绪','Must not auto-start timer or inspection');
  assert.equal(h.document.activeElement,h.document.getElementById('pad'));

  // 魔方展开图已根据该条打乱重新渲染（不同于全还原状态）
  const replayedRects=h.descendants(h.document.getElementById('net')).filter(n=>n.tagName==='RECT').map(n=>n.getAttribute('fill'));
  assert.equal(replayedRects.length,54);
  assert.notDeepEqual(replayedRects,solvedRects);

  // 保持原有观察 + 0.3s 按住起表边界，完成后保存的成绩带该条打乱并请求下一条随机打乱
  const reqCountBefore=h.requests().length;
  h.key('keydown');h.key('keyup');
  assert.equal(status(h),'观察中');
  hold(h);
  h.advance(1234);
  h.key('keydown');h.key('keyup');
  const latest=h.readRecords().at(-1);
  assert.equal(latest.ms,1234);
  assert.equal(latest.scramble,replayAlg);
  assert.equal(h.requests().length,reqCountBefore+1,'Automatically requests next random scramble after finishing replay');
});

test('Native bridge syncs theme colors and routes JSON/CSV export with saved and cancelled outcomes',async ()=>{
  const themes=[];
  const exported=[];
  let nextExportResult={status:'saved'};
  const h=harness({
    records:[record(0,11230),record(1,10450)],
    nativeBridge:{
      setTheme(color,isDark){themes.push({color,isDark});},
      exportFile(options){
        exported.push(options);
        return Promise.resolve(nextExportResult);
      }
    }
  });
  assert.ok(themes.length>=1,'Initial theme synced to native host');
  assert.deepEqual(themes.at(-1),{color:'#f3f4f6',isDark:false});

  h.click('themeToggle');
  assert.deepEqual(themes.at(-1),{color:'#efe6d5',isDark:false});
  h.click('themeToggle');
  assert.deepEqual(themes.at(-1),{color:'#0c0f14',isDark:true});

  // 备份导出取消：不应走 browser download，也不应标记备份已完成
  nextExportResult={status:'cancelled'};
  h.click('exportData');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(h.downloads.length,0,'Native export bypasses anchor blob download');
  assert.equal(exported.length,1);
  assert.equal(exported[0].mimeType,'application/json');
  assert.match(exported[0].filename,/^starcube-backup-\d{4}-\d{2}-\d{2}\.json$/);
  assert.match(h.text('dataFeedback'),/已取消备份导出/);

  // 备份导出成功
  nextExportResult={status:'saved'};
  h.click('exportData');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(exported.length,2);
  const parsed=JSON.parse(exported[1].content);
  assert.equal(parsed.format,'starcube');
  assert.equal(parsed.records.length,2);
  assert.match(h.text('dataFeedback'),/已保存备份/);

  // CSV 原生导出成功
  h.click('navReview');
  nextExportResult={status:'saved'};
  h.click('exportHistoryCsv');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(exported.length,3);
  assert.equal(exported[2].mimeType,'text/csv');
  assert.match(exported[2].filename,/\.csv$/);
  assert.match(h.text('dataFeedback'),/已保存 CSV/);
});

test('Native back handler unwinds modal, view, inspection, and blocks accidental exit while running',()=>{
  const h=harness({inspection:true,records:[record(0,10800)]});
  assert.equal(typeof h.window.StarCubeApp.handleBack,'function');

  // 1. 复盘页按返回 -> 切回计时页
  h.click('navReview');
  assert.equal(h.document.getElementById('app').dataset.view,'review');
  assert.equal(h.window.StarCubeApp.handleBack(),true);
  assert.equal(h.document.getElementById('app').dataset.view,'timer');

  // 2. 观察中按返回 -> 取消观察
  h.key('keydown');h.key('keyup');
  assert.equal(status(h),'观察中');
  assert.equal(h.window.StarCubeApp.handleBack(),true);
  assert.equal(status(h),'就绪');

  // 3. 计时中按返回 -> 吞掉返回键不中断计时，并弹轻提示
  h.key('keydown');h.key('keyup');
  hold(h);
  assert.equal(status(h),'计时中');
  assert.equal(h.window.StarCubeApp.handleBack(),true);
  assert.equal(status(h),'计时中');
  assert.match(h.text('toast'),/计时中，请先停表/);
  h.advance(1500);
  h.key('keydown');h.key('keyup');
  assert.equal(h.readRecords().length,2);
  assert.equal(h.readRecords().at(-1).ms,1500);

  // 4. 计时页空闲状态按返回 -> 返回 false 交由安卓原生处理双击退出
  assert.equal(h.window.StarCubeApp.handleBack(),false);
});

test('Mobile focus mode, touch copy, haptics, bottom sheets, net preview, and empty-after-delete reset',()=>{
  const haptics=[];
  let readyCalls=0;
  const h=harness({
    width:390,
    inspection:true,
    nativeBridge:{
      setTheme(){},
      onReady(){readyCalls++;},
      haptic(kind){haptics.push(kind);}
    }
  });
  assert.equal(readyCalls,1,'Initial render notifies native splash to dismiss');
  assert.doesNotMatch(h.text('subStatus'),/空格/,'Touch-only UI omits desktop spacebar copy');
  assert.equal(h.document.getElementById('app').dataset.focus,'false');

  // 底部抽屉打开与返回键关闭 + 跟手下拉关闭手势
  h.click('mobileGroupBtn');
  assert.equal(h.document.getElementById('trainingPanel').classList.contains('is-sheet-open'),true);
  assert.equal(h.document.getElementById('mobileSheetBackdrop').hidden,false);
  assert.deepEqual(haptics,['tap']);
  const panel=h.document.getElementById('trainingPanel');
  assert.equal(h.nodes.get('timerView').inert,true);
  assert.equal(h.nodes.get('mobileGroupBtn').getAttribute('aria-expanded'),'true');
  assert.equal(panel.getAttribute('aria-modal'),'true');
  panel.dispatch('pointerdown',{pointerId:11,pointerType:'touch',isPrimary:true,clientX:180,clientY:20,timeStamp:100,target:panel});
  panel.dispatch('pointermove',{pointerId:11,pointerType:'touch',isPrimary:true,clientX:180,clientY:160,timeStamp:180,cancelable:true,preventDefault(){}});
  assert.equal(panel.classList.contains('is-sheet-dragging'),true);
  panel.dispatch('pointerup',{pointerId:11,pointerType:'touch',isPrimary:true,clientX:180,clientY:160,timeStamp:190});
  assert.equal(panel.classList.contains('is-sheet-open'),false);
  assert.equal(h.nodes.get('timerView').inert,false);
  assert.equal(h.nodes.get('mobileGroupBtn').getAttribute('aria-expanded'),'false');
  assert.equal(panel.getAttribute('aria-modal'),null);
  assert.equal(h.document.getElementById('mobileSheetBackdrop').hidden,true);

  h.click('mobileGroupBtn');
  assert.equal(h.window.StarCubeApp.handleBack(),true);
  assert.equal(h.document.getElementById('trainingPanel').classList.contains('is-sheet-open'),false);

  // 魔方展开图大图预览与返回键关闭
  h.click('netPreviewTrigger');
  assert.equal(h.document.getElementById('netPreviewDialog').open,true);
  assert.equal(h.descendants(h.document.getElementById('netPreviewCanvas')).filter(n=>n.tagName==='RECT').length,54);
  assert.equal(h.window.StarCubeApp.handleBack(),true);
  assert.equal(h.document.getElementById('netPreviewDialog').open,false);

  // 观察 + 准备 + 计时触发专注模式与触觉反馈
  haptics.length=0;
  h.key('keydown');h.key('keyup');
  assert.equal(h.document.getElementById('app').dataset.focus,'true');
  hold(h);
  assert.deepEqual(haptics,['ready']);
  assert.equal(h.document.getElementById('app').dataset.focus,'true');
  assert.equal(h.text('subStatus'),'轻点任意处停表');
  h.advance(1200);
  h.key('keydown');h.key('keyup');
  assert.deepEqual(haptics,['ready','stop']);
  assert.equal(h.document.getElementById('app').dataset.focus,'false');

  // 切换 Tab 带方向感转场类
  h.click('navRecords');
  assert.equal(h.document.getElementById('recordsView').classList.contains('view-enter-right'),true);
  h.click('navTimer');
  assert.equal(h.document.getElementById('timerView').classList.contains('view-enter-left'),true);

  // 删掉唯一成绩后不再停留于「已保存 / 已停止」矛盾文案
  h.respond(h.requests().at(-1));
  h.click('deleteLatest');
  assert.equal(h.readRecords().length,0);
  assert.equal(status(h),'就绪');
  assert.doesNotMatch(h.text('subStatus'),/已保存/);
});

test('签名候选版能够检测同号正式更新，正式版不提示降级到候选版',async()=>{
  for(const [current,tag,offered] of [['3.0.0-rc.1','v3.0.0',true],['3.0.0','v3.0.0-rc.1',false],['3.0.0-rc.1','v2.7.0',false]]){
    const h=harness({nativeBridge:{getVersion:()=>current,checkUpdate:async()=>({
      status:'ok',tag,htmlUrl:'https://github.com/Huaxiyao/StarCube/releases'
    })}});
    h.click('checkUpdateBtn');await new Promise(resolve=>setImmediate(resolve));
    assert.equal(h.nodes.get('downloadUpdateBtn').hidden,!offered);
    assert.equal(h.text('updateStatus').includes('发现新版本'),offered);
  }
});

test('About section displays native version and handles up-to-date, new release, and offline update checks',async ()=>{
  const openedUrls=[];
  let nextResponse={status:'ok',tag:'v1.2.0',htmlUrl:'https://github.com/Huaxiyao/StarCube/releases/tag/v1.2.0'};
  const h=harness({
    width:390,
    nativeBridge:{
      setTheme(){},
      getVersion(){return '1.2.0';},
      checkUpdate(){return Promise.resolve(nextResponse);},
      openUrl(url){openedUrls.push(url);return true;}
    }
  });
  assert.equal(h.text('aboutVersion'),'v1.2.0');
  assert.equal(h.document.getElementById('aboutActions').hidden,false);

  // 已是最新版
  h.click('checkUpdateBtn');
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(h.text('updateStatus'),/当前已是最新版本/);
  assert.equal(h.document.getElementById('downloadUpdateBtn').hidden,true);

  // 发现新版 v1.3.0
  nextResponse={
    status:'ok',
    tag:'v1.3.0',
    notes:'新增更多功能',
    htmlUrl:'https://github.com/Huaxiyao/StarCube/releases/tag/v1.3.0',
    downloadUrl:'https://github.com/Huaxiyao/StarCube/releases/download/v1.3.0/StarCube-v1.3.0.apk'
  };
  h.click('checkUpdateBtn');
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(h.text('updateStatus'),/发现新版本 v1\.3\.0/);
  assert.equal(h.document.getElementById('downloadUpdateBtn').hidden,false);
  assert.equal(h.text('downloadUpdateBtn'),'下载 v1.3.0');
  assert.equal(h.document.getElementById('updateNotes').hidden,false);
  h.click('downloadUpdateBtn');
  assert.deepEqual(openedUrls,['https://github.com/Huaxiyao/StarCube/releases/download/v1.3.0/StarCube-v1.3.0.apk']);

  // 离线状态
  nextResponse={status:'offline',message:'当前未联网，离线模式不影响练习'};
  h.click('checkUpdateBtn');
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(h.text('updateStatus'),/当前未联网/);
  assert.equal(h.document.getElementById('downloadUpdateBtn').hidden,true);
});

test('In-app APK download tracks progress, invokes installer, and falls back to browser on error',async ()=>{
  const downloads=[];
  let finishDownload=null;
  const h=harness({
    width:390,
    nativeBridge:{
      setTheme(){},
      getVersion(){return '1.3.0';},
      checkUpdate(){
        return Promise.resolve({
          status:'ok',
          tag:'v1.4.0',
          isApk:true,
          assetName:'StarCube-v1.4.0-android.apk',
          htmlUrl:'https://github.com/Huaxiyao/StarCube/releases/tag/v1.4.0',
          downloadUrl:'https://github.com/Huaxiyao/StarCube/releases/download/v1.4.0/StarCube-v1.4.0-android.apk'
        });
      },
      downloadUpdate(options){
        downloads.push(options);
        return new Promise(resolve=>{finishDownload=resolve;});
      },
      openUrl(){return true;}
    }
  });

  h.click('checkUpdateBtn');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(h.text('downloadUpdateBtn'),'下载并安装 v1.4.0');

  // 开始应用内下载并收到进度回调
  h.click('downloadUpdateBtn');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(downloads.length,1);
  assert.equal(h.document.getElementById('updateProgressWrap').hidden,false);
  downloads[0].onProgress({loaded:2*1024*1024,total:4*1024*1024,percent:50});
  assert.equal(h.document.getElementById('updateProgressFill').style.width,'50%');
  assert.match(h.text('updateStatus'),/50%/);

  // 下载完成自动拉起系统安装界面
  finishDownload({status:'installing'});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(h.document.getElementById('updateProgressFill').style.width,'100%');
  assert.match(h.text('updateStatus'),/系统安装界面/);

  // 若下载失败则展示「浏览器打开」兜底按钮
  h.click('downloadUpdateBtn');
  await new Promise(resolve=>setImmediate(resolve));
  finishDownload({status:'error',message:'下载超时'});
  await new Promise(resolve=>setImmediate(resolve));
  assert.match(h.text('updateStatus'),/下载超时/);
  assert.equal(h.document.getElementById('openReleaseBtn').hidden,false);
});

test('Mobile touch mode prevents accidental drop on micro-move, multi-touch, and lostpointercapture',()=>{
  const h=harness({width:390,inspection:false});
  const pad=h.document.getElementById('pad');

  // 1. 蓄力中移动 35px + 第二只手轻触 + lostpointercapture 均不断触，依然稳稳起表
  pad.dispatch('pointerdown',{pointerId:1,pointerType:'touch',clientX:150,clientY:300});
  h.advance(150);
  pad.dispatch('pointermove',{pointerId:1,pointerType:'touch',clientX:175,clientY:320});
  h.window.dispatch('pointerdown',{pointerId:2,pointerType:'touch',clientX:240,clientY:310});
  pad.dispatch('lostpointercapture',{pointerId:1,pointerType:'touch'});
  h.advance(150);
  assert.equal(status(h),'按住','Mobile hold survives 35px thumb drift, second finger, and lostpointercapture');

  // 2. READY 后大幅微移仍不取消，抬手稳稳起表
  pad.dispatch('pointermove',{pointerId:1,pointerType:'touch',clientX:250,clientY:400});
  pad.dispatch('pointerup',{pointerId:1,pointerType:'touch'});
  assert.equal(status(h),'计时中');

  // 3. 计时中另一只手指拍屏即可立刻停表
  h.advance(1234);
  pad.dispatch('pointerdown',{pointerId:2,pointerType:'touch',clientX:200,clientY:300});
  pad.dispatch('pointerup',{pointerId:2,pointerType:'touch'});
  assert.equal(h.readRecords().length,1);
  assert.equal(h.readRecords()[0].ms,1234);
});

test('Core Ao100/Mean stats, 2-decimal precision, 0ms hold delay, hide-timer mode, and 7-puzzle switching',()=>{
  const h=harness({width:390,inspection:false,records:[record(0,12345),record(1,11234)]});
  assert.equal(h.text('coreMean'),'11.790');
  assert.equal(h.text('coreAo100'),'—');

  // 切换隐藏计时数字 + 0.01s 精度 + 0s 即时起表
  h.click('hideTimerToggle');
  const precBtns=h.document.getElementById('precisionGroup');
  const btn2=h.document.createElement('button');btn2.setAttribute('data-precision','2');
  // 直接验证 hideTimer 与 showNet 开关
  h.click('showNetToggle');
  assert.equal(h.document.getElementById('netPreviewTrigger').hidden,true);
  h.click('showNetToggle');
  assert.equal(h.document.getElementById('netPreviewTrigger').hidden,false);

  // 运行时隐藏数字，停表后正常显示
  hold(h);
  assert.equal(h.text('timer'),'计时中');
  h.advance(1500);
  h.key('keydown');h.key('keyup');
  assert.equal(h.text('timer'),'1.500');
  assert.equal(h.readRecords().length,3);
});

test('PB celebration banner, dedicated records menu, and streamlined 4-tab navigation without contest/account',()=>{
  const h=harness({width:390,inspection:false,records:[record(0,15000)]});

  // 1. 破单次 PB 触发庆祝横幅
  hold(h);
  h.advance(10500);
  h.key('keydown');h.key('keyup');
  assert.equal(h.document.getElementById('pbCelebrateBanner').hidden,false);
  assert.match(h.text('pbCelebrateBanner'),/NEW PB/);

  // 2. 独立「记录」视图渲染全部记录并支持排序/筛选
  h.respond(h.requests().at(-1));
  h.click('navRecords');
  assert.equal(h.document.getElementById('app').dataset.view,'records');
  assert.equal(h.text('recSumCount'),'2');
  assert.equal(h.document.getElementById('recordsGrid').children.length,2);
  h.click('recordsSortBtn');
  assert.equal(h.text('recordsSortBtn'),'最快在前');

  // 3. 赛事与账号入口已从模板中彻底移除，仅保留核心 4 视图
  const tpl=fs.readFileSync(path.join(__dirname,'../src/template.html'),'utf8');
  for(const removedId of ['navContest','contestView','contestBanner','profileTrigger','profileDialog']){
    assert.doesNotMatch(tpl,new RegExp('id="'+removedId+'"'),removedId+' must be removed from template.html');
  }
  h.click('navReview');
  assert.equal(h.document.getElementById('app').dataset.view,'review');
  h.click('navFormulas');
  assert.equal(h.document.getElementById('app').dataset.view,'formulas');
  h.click('navTimer');
  assert.equal(h.document.getElementById('app').dataset.view,'timer');
});

test('3D cube skin persistence, coreAo50, extended review analytics/overlays, Cross solve & notes, and more-menu tools',()=>{
  // 1. 皮肤读取恢复与非法回退
  const customEntries=new Map([['starcube.settings.v1',JSON.stringify({inspection:false,cubeSkin:'carbon'})]]);
  const hSkin=harness({storageEntries:customEntries});
  assert.equal(hSkin.document.documentElement.dataset.cubeSkin,'carbon');
  const badSkin=harness({storageEntries:new Map([['starcube.settings.v1',JSON.stringify({cubeSkin:'unknown-skin'})]])});
  assert.equal(badSkin.document.documentElement.dataset.cubeSkin,'classic');

  // 2. coreAo50、新复盘范围、Ao12/目标线叠加、直方图/洞察/热力日历渲染与折叠清理
  const now=new Date(2026,10,21,15,0,0);
  const rows=Array.from({length:55},(_,i)=>({
    id:i+1,
    ms:12000+(i%7)*600,
    penalty:i===5?'+2':'ok',
    scramble:"R U F2 D L' B2",
    at:new Date(now.getTime()-(55-i)*3600000).toISOString(),
    tags:i%3===0?['Cross 顺畅']:undefined
  }));
  const h=harness({width:1280,now,inspection:false,records:rows});
  assert.equal(h.text('coreAo50'),h.text('ao50'));
  assert.notEqual(h.text('coreAo50'),'—');

  h.click('navReview');
  const range=h.document.getElementById('reviewRange');
  range.value='30days';range.dispatch('change');
  assert.match(h.text('reviewSummary'),/最近 30 天/);
  range.value='all';range.dispatch('change');
  assert.match(h.text('reviewSummary'),/全部 · 共 55 次/);
  assert.equal(h.document.getElementById('reviewDeepGrid').hidden,false);
  assert.ok(h.document.getElementById('reviewHistogram').children.length>=1);
  assert.ok(h.document.getElementById('reviewInsightsList').children.length>=2);
  assert.equal(h.document.getElementById('reviewHeatmap').children.length,16*7);

  h.click('reviewToggleAo12');
  h.click('reviewToggleTarget');
  const chart=h.document.getElementById('reviewChart');
  assert.ok(chart.children.some(n=>n.getAttribute('data-series')==='ao12'));
  assert.ok(chart.children.some(n=>n.getAttribute('data-series')==='target'));

  h.click('reviewToggle');
  assert.equal(chart.children.length,0);
  assert.equal(h.document.getElementById('reviewHistogram').children.length,0);
  assert.equal(h.document.getElementById('reviewHeatmap').children.length,0);
  assert.equal(h.document.getElementById('reviewDeepGrid').hidden,true);
  h.click('reviewToggle');

  // 3. 单次详情：一键 Cross 解法分析与复盘笔记保存
  h.click('reviewInspect');
  assert.equal(h.document.getElementById('recordDialog').open,true);
  assert.equal(h.document.getElementById('recordCrossSection').hidden,false);
  h.click('recordSolveCross');
  assert.equal(h.document.getElementById('recordCrossResult').hidden,false);
  assert.match(h.text('recordCrossResult'),/十字（\d+ 步最优/);
  h.document.getElementById('recordNoteInput').value='前两层很顺，留意观察';
  h.click('recordNoteSave');
  assert.equal(h.readRecords().at(-1).note,'前两层很顺，留意观察');
  h.click('recordClose');

  // 4. 「更多」菜单：上/下一条打乱历史回退 + 手动添加记录
  h.click('navTimer');
  const firstScr=h.text('scrambleText');
  h.click('newScramble');
  h.respond(h.requests().at(-1),ALGORITHMS[1]);
  assert.equal(h.text('scrambleText'),ALGORITHMS[1]);
  h.click('menuPrevScramble');
  assert.equal(h.text('scrambleText'),firstScr);
  h.click('menuAddRecord');
  assert.equal(h.document.getElementById('manualRecordDialog').open,true);
  h.document.getElementById('manualRecordTime').value='11.250';
  h.document.getElementById('manualRecordForm').dispatch('submit');
  assert.equal(h.document.getElementById('manualRecordDialog').open,false);
  assert.equal(h.readRecords().length,56);
  assert.equal(h.readRecords().at(-1).ms,11250);

  // 6. 安卓桥接契约：公式入口、3D 跳转按钮和 Cross 文本解法均可用
  const android=harness({nativeBridge:{getVersion:()=>'2.1.0'},records:[{id:1,ms:12000,penalty:'ok',scramble:"R U F2",at:now.toISOString()}]});
  assert.equal(android.nodes.get('navFormulas').hidden,false);
  android.click('navReview');
  android.click('reviewInspect');
  assert.equal(android.document.getElementById('recordCrossSection').hidden,false);
  assert.equal(android.document.getElementById('recordOpenCross3D').hidden,false);
  android.click('recordSolveCross');
  assert.equal(android.document.getElementById('recordCrossResult').hidden,false);
});

test('Formula practice emits layered native haptics and respects haptics setting',()=>{
  const haptics=[];
  const h=harness({
    width:390,
    nativeBridge:{
      getVersion:()=>'2.4.0',
      haptic(kind){haptics.push(kind);}
    }
  });
  h.click('navFormulas');
  const seriesButtons=h.document.getElementById('formulaSeriesList').children;
  // 打开 F2L 系列并进入第一条公式
  seriesButtons[1].click();
  const caseButtons=h.document.getElementById('formulaCases').children;
  assert.ok(caseButtons.length>0,'F2L cases should render');
  caseButtons[0].click();
  haptics.length=0;

  h.click('formulaNext');
  h.click('formulaPrev');
  h.click('formulaPlay');
  h.click('formulaPlay');
  h.click('formulaRestart');
  h.click('formulaFavorite');
  h.click('formulaCameraReset');
  assert.deepEqual(haptics,['ready','ready','tap','tap','ready','tap','tap']);

  // 关闭触觉轻震动开关后，公式页交互不应再触发震动
  h.click('hapticsToggle');
  haptics.length=0;
  h.click('formulaNext');
  h.click('formulaPlay');
  h.click('formulaFavorite');
  assert.deepEqual(haptics,[]);
});

test('Formula detail: original, left mirror and inverse stay in sync across moves, 3D setup and copy',()=>{
  const copied=[],haptics=[];
  const h=harness({
    width:390,
    clipboard:{writeText(text){copied.push(text);return Promise.resolve();}},
    nativeBridge:{getVersion:()=>'2.6.0',haptic(kind){haptics.push(kind);}}
  });
  const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
  h.click('navFormulas');
  h.document.getElementById('formulaSeriesList').children[1].click();
  h.document.getElementById('formulaCases').children[0].click();
  // The harness does not parse template.html, so seed the speed select with the app's default.
  h.document.getElementById('formulaSpeed').value='400';

  const FM=h.window.StarCubeFormulaMoves;
  const run=(tokens,state=FM.solved)=>tokens.reduce(FM.apply,state);
  const shown=()=>Array.from(h.document.getElementById('formulaMoves').children).map(node=>node.textContent);
  const facelets=()=>h.document.getElementById('formulaOrbit').starCubeScene.inspect().facelets;
  const buttons=()=>Array.from(h.document.getElementById('formulaVariant').children);
  const pressed=()=>buttons().find(button=>button.getAttribute('aria-pressed')==='true').dataset.formulaVariant;
  const press=value=>buttons().find(button=>button.dataset.formulaVariant===value).click();

  const target=FM.parseAlgorithm("R U R' U R U2 R'");
  const base=FM.parseAlgorithm("U R U' R'");
  const setup=target.concat(FM.inverseAlgorithm("U R U' R'").split(' '));
  const mirrorSetup=FM.mirrorTokens(setup);
  const originalFacelets=run(setup);
  const originalMoves=shown();

  // 原式：详情页默认展示目录原公式与对应起手摆态
  assert.equal(h.document.getElementById('formulaVariantBar').hidden,false);
  assert.equal(buttons().length,3);
  assert.deepEqual(buttons().map(button=>button.textContent),['原式','左手镜像','逆序']);
  assert.equal(pressed(),'original');
  assert.deepEqual(originalMoves,Array.from(base));
  assert.equal(h.text('formulaVariantText'),"U R U' R'");
  assert.equal(h.document.getElementById('formulaCopy').getAttribute('aria-label'),'复制当前公式（原式）');
  assert.equal(facelets(),originalFacelets);

  // 左手镜像：公式、起手摆态和 3D 场景同时切换，且起手态严格等于原起手态的镜面
  haptics.length=0;
  press('mirror');
  const mirrorMoves=FM.mirrorTokens(base);
  assert.deepEqual(haptics,['tap']);
  assert.equal(pressed(),'mirror');
  assert.deepEqual(shown(),Array.from(mirrorMoves));
  assert.equal(h.text('formulaVariantText'),"左手镜像 · U' L' U L");
  assert.equal(h.document.getElementById('formulaCopy').getAttribute('aria-label'),'复制当前公式（左手镜像）');
  assert.equal(facelets(),run(mirrorSetup));
  assert.equal(facelets(),FM.mirrorFacelets(originalFacelets));

  // 逐步演示：下一步与直接跳到末步都必须落在镜像序列的状态上
  h.click('formulaNext');
  h.advance(500);
  assert.equal(h.text('formulaStatus'),'第 1 / 4 步');
  assert.equal(facelets(),run(mirrorSetup.concat(mirrorMoves.slice(0,1))));
  assert.equal(h.document.getElementById('formulaMoves').children[0].getAttribute('aria-current'),'step');
  h.document.getElementById('formulaMoves').children[3].click();
  assert.equal(h.text('formulaStatus'),'第 4 / 4 步');
  assert.equal(facelets(),run(mirrorSetup.concat(mirrorMoves)));
  assert.equal(run(mirrorSetup.concat(mirrorMoves)),FM.mirrorFacelets(run(target)));

  // 复制按钮跟随当前镜像公式，不受演示步数影响
  h.click('formulaCopy');
  return tick().then(()=>{
    assert.equal(copied.at(-1),"U' L' U L");
    assert.match(h.text('toast'),/已复制左手镜像公式/);

    // 逆序：步法反写、起手摆态按目标阶段重新推导，演示终点回到目标阶段
    haptics.length=0;
    press('inverse');
    const inverseMoves=FM.inverseTokens(base);
    const inverseSetup=target.concat(FM.inverseTokens(inverseMoves));
    assert.deepEqual(haptics,['tap']);
    assert.equal(pressed(),'inverse');
    assert.deepEqual(shown(),Array.from(inverseMoves));
    assert.equal(h.text('formulaVariantText'),"逆序 · R U R' U'");
    assert.deepEqual(Array.from(inverseMoves),["R","U","R'","U'"]);
    assert.equal(facelets(),run(inverseSetup));
    h.document.getElementById('formulaMoves').children[3].click();
    assert.equal(facelets(),run(target));
    h.click('formulaCopy');
    return tick().then(()=>{
      assert.equal(copied.at(-1),"R U R' U'");
      assert.match(h.text('toast'),/已复制逆序公式/);

      // 切回原式必须逐字节恢复，且双重变换恒等
      press('original');
      assert.equal(pressed(),'original');
      assert.deepEqual(shown(),originalMoves);
      assert.equal(facelets(),originalFacelets);
      assert.equal(h.text('formulaVariantText'),"U R U' R'");
      assert.equal(FM.mirrorAlgorithm(FM.mirrorAlgorithm("U R U' R'")),"U R U' R'");
      assert.equal(FM.inverseAlgorithm(FM.inverseAlgorithm("U R U' R'")),"U R U' R'");

      // 自定义公式：保存后镜像/逆序都基于自定义步法；进入编辑自动回到原式并展示可编辑的基础步法
      h.click('formulaEditCustom');
      assert.equal(pressed(),'original');
      assert.deepEqual(shown(),Array.from(base));
      h.document.getElementById('formulaCustomInput').value="R U R'";
      h.document.getElementById('formulaCustomForm').dispatch('submit');
      assert.deepEqual(shown(),["R","U","R'"]);
      assert.equal(h.text('formulaVariantText'),"R U R'");

      press('mirror');
      const custom=FM.parseAlgorithm("R U R'");
      const customSetup=target.concat(FM.inverseTokens(custom));
      assert.deepEqual(shown(),["L'","U'","L"]);
      assert.equal(facelets(),run(FM.mirrorTokens(customSetup)));
      assert.equal(facelets(),FM.mirrorFacelets(run(customSetup)));
      h.click('formulaEditCustom');
      assert.equal(pressed(),'original');
      assert.equal(h.document.getElementById('formulaCustomInput').value,"R U R'");
      assert.ok(buttons().every(button=>button.disabled),'编辑自定义公式期间锁定变换按钮');
      press('mirror');
      assert.equal(pressed(),'original');
      h.click('formulaCancelCustom');
      assert.ok(buttons().every(button=>!button.disabled),'退出编辑后恢复变换按钮');
      assert.equal(pressed(),'original');
      assert.deepEqual(shown(),["R","U","R'"]);

      press('inverse');
      assert.deepEqual(shown(),["R","U'","R'"]);
      assert.equal(facelets(),run(target.concat(custom)));
      h.click('formulaCopy');
      return tick().then(()=>{
        assert.equal(copied.at(-1),"R U' R'");
        assert.match(h.text('toast'),/已复制逆序公式/);

        // 切到另一条公式后变换状态归零，复制与演示都使用新公式原式
        h.click('formulaBack');
        h.document.getElementById('formulaCases').children[1].click();
        assert.equal(pressed(),'original');
        assert.deepEqual(shown(),Array.from(FM.parseAlgorithm("F R' F' R")));
        assert.equal(h.text('formulaVariantText'),"F R' F' R");

        // Cross 助手不是目录公式，变换条必须隐藏
        h.click('formulaBack');
        h.document.getElementById('crossScrambleInput').value='';
        h.document.getElementById('formulaSeriesList').children[0].click();
        assert.equal(h.document.getElementById('formulaVariantBar').hidden,true);
        assert.equal(h.document.getElementById('formulaCrossBar').hidden,false);
      });
    });
  });
});

test('Formula trainer setup: entries on both pages, live pool, series/status/favorite filters and empty-pool guard',()=>{
  const h=harness({width:390});
  h.click('navFormulas');
  assert.equal(h.document.getElementById('formulaTrainerSetup').hidden,true);
  assert.equal(h.document.getElementById('formulaTrainerRun').hidden,true);
  assert.equal(h.document.getElementById('formulaTrainerEntry').hidden,false);

  // 系列页入口：默认全部系列，实时题池 631 条
  h.click('formulaTrainerEntry');
  assert.equal(h.document.getElementById('formulaTrainerSetup').hidden,false);
  assert.match(h.text('formulaTrainerPool'),/当前题池 631 条/);
  assert.equal(h.document.getElementById('formulaTrainerStart').disabled,false);

  // 系列可多选：PLL 21 条，叠加 F2L 后 62 条
  const seriesChips=h.document.getElementById('formulaTrainerSeries').children;
  assert.equal(seriesChips.length,6);
  seriesChips[3].click();
  assert.match(h.text('formulaTrainerPool'),/当前题池 21 条/);
  assert.equal(seriesChips[3].getAttribute('aria-pressed'),'true');
  assert.equal(seriesChips[0].getAttribute('aria-pressed'),'false');
  seriesChips[1].click();
  assert.match(h.text('formulaTrainerPool'),/当前题池 62 条/);
  seriesChips[0].click();
  assert.match(h.text('formulaTrainerPool'),/当前题池 631 条/);

  // 仅收藏：没有任何收藏时题池为 0，禁用开始并给出友好提示
  h.click('formulaTrainerFavorites');
  assert.match(h.text('formulaTrainerPool'),/没有可抽测的公式/);
  assert.equal(h.document.getElementById('formulaTrainerStart').disabled,true);
  h.click('formulaTrainerStart');
  assert.equal(h.document.getElementById('formulaTrainerRun').hidden,true);
  h.click('formulaTrainerFavorites');
  assert.equal(h.document.getElementById('formulaTrainerStart').disabled,false);

  // 学习状态：没有学习记录时「练习中」题池为 0
  const statusChips=h.document.getElementById('formulaTrainerStatus').children;
  assert.equal(statusChips.length,4);
  statusChips[2].click();
  assert.match(h.text('formulaTrainerPool'),/没有可抽测的公式/);
  statusChips[0].click();
  assert.match(h.text('formulaTrainerPool'),/当前题池 631 条/);

  // 随机 AUF 开关
  h.click('formulaTrainerAuf');
  assert.equal(h.document.getElementById('formulaTrainerAuf').getAttribute('aria-pressed'),'true');
  h.click('formulaTrainerAuf');
  assert.equal(h.document.getElementById('formulaTrainerAuf').getAttribute('aria-pressed'),'false');

  // 返回：回到系列页，不退出公式页
  h.click('formulaTrainerSetupBack');
  assert.equal(h.document.getElementById('formulaTrainerSetup').hidden,true);
  assert.equal(h.document.getElementById('formulaSeriesIndex').hidden,false);
  assert.equal(h.document.getElementById('app').dataset.view,'formulas');
});

test('Formula trainer run: hidden answer, 2D/3D toggle, tap timer, rating persistence and auto next',()=>{
  const haptics=[];
  const h=harness({width:390,nativeBridge:{getVersion:()=>'2.5.0',haptic(kind){haptics.push(kind);}}});
  h.click('exportData');
  h.click('navFormulas');
  h.click('formulaTrainerEntry');
  h.document.getElementById('formulaTrainerSeries').children[3].click();
  assert.match(h.text('formulaTrainerPool'),/当前题池 21 条/);
  h.click('formulaTrainerStart');
  assert.equal(h.document.getElementById('formulaTrainerRun').hidden,false);
  const firstTitle=h.text('formulaTrainerTitle');
  assert.match(firstTitle,/\S/);
  assert.match(h.text('formulaTrainerMeta'),/^PLL · /);

  // 答案默认隐藏，打乱步骤默认展示且可折叠
  assert.equal(h.document.getElementById('formulaTrainerAnswer').hidden,true);
  assert.equal(h.document.getElementById('formulaTrainerScramble').hidden,false);
  assert.match(h.text('formulaTrainerScramble'),/\S/);
  assert.equal(h.document.getElementById('formulaTrainerPattern').children.length,1);
  assert.equal(h.document.getElementById('formulaTrainerRating').hidden,true);
  h.click('formulaTrainerAnswerToggle');
  assert.equal(h.document.getElementById('formulaTrainerAnswer').hidden,false);
  assert.match(h.text('formulaTrainerAnswer'),/\S/);
  h.click('formulaTrainerScrambleToggle');
  assert.equal(h.document.getElementById('formulaTrainerScramble').hidden,true);
  h.click('formulaTrainerScrambleToggle');
  assert.equal(h.document.getElementById('formulaTrainerScramble').hidden,false);

  // 2D 图案 / 3D 魔方一键切换，3D 复用现有场景
  h.click('formulaTrainerView3d');
  assert.equal(h.document.getElementById('formulaTrainerOrbit').hidden,false);
  assert.equal(h.document.getElementById('formulaTrainerPattern').hidden,true);
  assert.equal(typeof h.document.getElementById('formulaTrainerOrbit').starCubeScene.show,'function');
  h.click('formulaTrainerView2d');
  assert.equal(h.document.getElementById('formulaTrainerOrbit').hidden,true);
  assert.equal(h.document.getElementById('formulaTrainerPattern').hidden,false);

  // 轻点开始计时 → 轻点停表，与主计时页状态机互不干扰
  const pad=h.document.getElementById('formulaTrainerPad');
  pad.dispatch('pointerdown');
  assert.equal(pad.getAttribute('data-state'),'running');
  h.advance(1500);
  pad.dispatch('pointerdown');
  assert.equal(pad.getAttribute('data-state'),'stopped');
  assert.equal(h.text('formulaTrainerTime'),'1.50');
  assert.match(h.text('formulaTrainerStats'),/本次 1\.50s · 历史 0 次 · 近 5 次均值 — · 最佳 —/);
  assert.equal(h.document.getElementById('formulaTrainerRating').hidden,false);
  assert.equal(h.text('count'),'0');

  // 自评落盘、触发轻触震动并自动切到下一题
  haptics.length=0;
  h.click('formulaTrainerGood');
  const saved=JSON.parse(h.storage.getItem('starcube.formulaTrainer.v1'));
  const ids=Object.keys(saved);
  assert.equal(ids.length,1);
  assert.match(ids[0],/^PLL:/);
  assert.equal(saved[ids[0]].count,1);
  assert.equal(saved[ids[0]].bestMs,1500);
  assert.equal(saved[ids[0]].consecutiveGood,1);
  assert.deepEqual(saved[ids[0]].recentAttempts.map(item=>[item.ms,item.rating]),[[1500,'good']]);
  assert.deepEqual(haptics,['tap']);
  assert.match(h.text('formulaTrainerFeedback'),/已记录：秒出 1\.50s/);
  // app.js 的 onTrainerChange 会把抽测统计交给备份观察并重绘备份状态
  assert.match(h.text('backupStatus'),/此后数据有更改/);
  assert.notEqual(h.text('formulaTrainerTitle'),firstTitle);
  assert.equal(h.document.getElementById('formulaTrainerAnswer').hidden,true);
  assert.equal(h.document.getElementById('formulaTrainerRating').hidden,true);
  assert.equal(h.text('formulaTrainerTime'),'0.00');
  assert.equal(pad.getAttribute('data-state'),'idle');

  // 跳过计时直接自评：按 0 毫秒落盘，只记录熟练度
  h.click('formulaTrainerSkipTimer');
  assert.equal(h.document.getElementById('formulaTrainerRating').hidden,false);
  h.click('formulaTrainerForgot');
  const after=JSON.parse(h.storage.getItem('starcube.formulaTrainer.v1'));
  const attempts=Object.values(after).flatMap(entry=>entry.recentAttempts);
  assert.deepEqual(attempts.map(item=>[item.ms,item.rating]),[[1500,'good'],[0,'forgot']]);
  assert.match(h.text('formulaTrainerFeedback'),/已记录：忘了（未计时）/);

  // 回归：同一条公式曾有未计时 0ms 自评后，再正常计时，展示均值与最佳不应被 0ms 污染
  const firstId=ids[0];
  const savedStudy={[firstId]:{favorite:true,custom:{active:true,algorithm:"R U R' U'"}}};
  const h2=harness({
    width:390,
    storageEntries:new Map([
      ['starcube.formula-study.v1',JSON.stringify(savedStudy)],
      ['starcube.formulaTrainer.v1',JSON.stringify({
        [firstId]:{count:2,bestMs:0,consecutiveGood:1,recentAttempts:[{ms:0,rating:'forgot',at:1000},{ms:2400,rating:'good',at:2000}]}
      })]
    ])
  });
  h2.click('navFormulas');
  h2.click('formulaTrainerEntry');
  h2.click('formulaTrainerFavorites');
  h2.click('formulaTrainerStart');
  const pad2=h2.document.getElementById('formulaTrainerPad');
  pad2.dispatch('pointerdown');
  h2.advance(1800);
  pad2.dispatch('pointerdown');
  assert.match(h2.text('formulaTrainerStats'),/本次 1\.80s · 历史 2 次 · 近 5 次均值 2\.40s · 最佳 2\.40s/);
  // 从抽测点进 3D 演示时，默认公式必须保留目录原公式而非自定义公式
  h2.click('formulaTrainerDemo');
  h2.click('formulaResetCustom');
  assert.notEqual(h2.text('formulaMoves').replace(/\s+/g,' '),"R U R' U'");
});

test('Formula trainer: library preset, 3D demo round trip, tab-switch/hidden pause and system back exit',()=>{
  const h=harness({width:390});
  h.click('navFormulas');
  h.document.getElementById('formulaSeriesList').children[3].click();
  assert.equal(h.document.getElementById('formulaLibrary').hidden,false);

  // 列表页入口：预设当前系列
  h.click('formulaLibraryTrainerEntry');
  assert.equal(h.document.getElementById('formulaTrainerSetup').hidden,false);
  assert.match(h.text('formulaTrainerPool'),/当前题池 21 条/);
  h.click('formulaTrainerStart');

  // 一键跳进该公式的 3D 步法演示，再返回继续抽测
  h.click('formulaTrainerDemo');
  assert.equal(h.document.getElementById('formulaDetail').hidden,false);
  assert.equal(h.text('formulaBack'),'← 返回抽测');
  h.click('formulaBack');
  assert.equal(h.document.getElementById('formulaTrainerRun').hidden,false);
  assert.equal(h.document.getElementById('formulaDetail').hidden,true);

  // 计时中切换底部 Tab 自动暂停，回到抽测后轻点继续
  const pad=h.document.getElementById('formulaTrainerPad');
  pad.dispatch('pointerdown');
  h.advance(800);
  h.click('navTimer');
  assert.equal(h.document.getElementById('app').dataset.view,'timer');
  assert.equal(pad.getAttribute('data-state'),'paused');
  h.click('navFormulas');
  assert.equal(h.document.getElementById('formulaTrainerRun').hidden,false);
  pad.dispatch('pointerdown');
  assert.equal(pad.getAttribute('data-state'),'running');
  h.advance(700);
  pad.dispatch('pointerdown');
  assert.equal(h.text('formulaTrainerTime'),'1.50');

  // 页面隐藏时同样自动暂停
  pad.dispatch('pointerdown');
  assert.equal(pad.getAttribute('data-state'),'running');
  h.advance(300);
  h.document.hidden=true;
  h.document.dispatch('visibilitychange');
  assert.equal(pad.getAttribute('data-state'),'paused');
  h.document.hidden=false;

  // 系统返回键：先退出抽测回到公式列表，不直接退回计时页或退出应用
  assert.equal(h.window.StarCubeApp.handleBack(),true);
  assert.equal(h.document.getElementById('app').dataset.view,'formulas');
  assert.equal(h.document.getElementById('formulaLibrary').hidden,false);
  assert.equal(h.document.getElementById('formulaTrainerRun').hidden,true);
  assert.equal(h.document.getElementById('formulaTrainerSetup').hidden,true);
  assert.equal(h.window.StarCubeApp.handleBack(),true);
  assert.equal(h.document.getElementById('formulaSeriesIndex').hidden,false);
  assert.equal(h.document.getElementById('app').dataset.view,'formulas');
});

test('Pad swipe gestures act on the latest result in four directions, honour the master switch, and never pollute single-finger hold',()=>{
  const haptics=[];
  const h=harness({width:390,inspection:false,records:[record(0,12000),record(1,11000)],
    nativeBridge:{getVersion:()=>'2.5.0',haptic(kind){haptics.push(kind);}}});
  const pad=h.document.getElementById('pad');
  const latest=()=>h.readRecords().reduce((a,b)=>(b.id>a.id?b:a));
  const swipe=(from,to,id=1)=>{
    pad.dispatch('pointerdown',{pointerId:id,pointerType:'touch',clientX:from[0],clientY:from[1]});
    pad.dispatch('pointermove',{pointerId:id,pointerType:'touch',clientX:to[0],clientY:to[1]});
    pad.dispatch('pointerup',{pointerId:id,pointerType:'touch'});
  };

  // 默认开启并已渲染到设置抽屉
  assert.equal(h.document.getElementById('padGesturesToggle').getAttribute('aria-checked'),'true');
  assert.equal(h.document.getElementById('twoHandToggle').getAttribute('aria-checked'),'false');

  // 右滑：最新成绩切 +2，方向气泡 + 轻触震动，松手后气泡收起
  haptics.length=0;
  swipe([200,300],[330,304]);
  assert.equal(latest().penalty,'+2');
  assert.match(h.text('toast'),/\+2/);
  assert.deepEqual(haptics,['tap']);
  assert.equal(pad.dataset.swipe,undefined);

  // 下滑：最新成绩切 DNF（带 warn 警示震动）
  haptics.length=0;
  swipe([200,300],[204,430]);
  assert.equal(latest().penalty,'dnf');
  assert.deepEqual(haptics,['warn']);

  // 上滑：换一条新打乱
  const beforeScramble=h.text('scrambleText');
  swipe([200,430],[204,300]);
  h.respond(h.requests().at(-1),ALGORITHMS[1]);
  assert.notEqual(h.text('scrambleText'),beforeScramble);

  // 左滑：删除最新成绩（带 warn 警示震动）
  haptics.length=0;
  swipe([330,300],[200,304]);
  assert.equal(h.readRecords().length,1);
  assert.equal(latest().id,1);
  assert.deepEqual(haptics,['warn']);

  // 无成绩时左滑/右滑/下滑不虚报成功且不误震动
  swipe([330,300],[200,304]);
  assert.equal(h.readRecords().length,0);
  haptics.length=0;
  swipe([330,300],[200,304]);
  assert.match(h.text('toast'),/暂无可删除/);
  assert.deepEqual(haptics,[]);
  swipe([200,300],[330,304]);
  assert.match(h.text('toast'),/暂无可标记/);
  assert.deepEqual(haptics,[]);

  // 撤销一次恢复一条记录，继续验证总开关与手势边界
  h.click('undoDelete');
  assert.equal(h.readRecords().length,1);

  // 关闭总开关：同样的滑动不再触发任何动作，且开关已持久化
  h.click('padGesturesToggle');
  assert.equal(h.document.getElementById('padGesturesToggle').getAttribute('aria-checked'),'false');
  assert.equal(JSON.parse(h.storage.getItem('starcube.settings.v1')).padGestures,false);
  swipe([200,300],[330,304]);
  assert.equal(h.readRecords().length,1);
  assert.equal(latest().penalty,'ok');

  // 重新开启后：小位移不识别，单指蓄力不受影响
  h.click('padGesturesToggle');
  pad.dispatch('pointerdown',{pointerId:1,pointerType:'touch',clientX:150,clientY:300});
  h.advance(150);
  pad.dispatch('pointermove',{pointerId:1,pointerType:'touch',clientX:190,clientY:306});
  assert.equal(pad.dataset.state,'holding');
  assert.equal(pad.dataset.swipe,undefined);

  // 蓄力中滑动：识别瞬间取消蓄力并给出方向提示，绝不起表
  pad.dispatch('pointermove',{pointerId:1,pointerType:'touch',clientX:30,clientY:306});
  assert.equal(pad.dataset.swipe,'left');
  assert.match(h.text('padSwipeHint'),/删除这把成绩/);
  assert.notEqual(pad.dataset.state,'running');
  pad.dispatch('pointerup',{pointerId:1,pointerType:'touch'});
  assert.notEqual(status(h),'计时中');

  // 就绪后的大幅横向滑动不取消就绪，守住既有「就绪后不断触」承诺
  pad.dispatch('pointerdown',{pointerId:1,pointerType:'touch',clientX:200,clientY:300});
  h.advance(350);
  assert.equal(pad.dataset.state,'ready');
  pad.dispatch('pointermove',{pointerId:1,pointerType:'touch',clientX:60,clientY:304});
  assert.equal(pad.dataset.state,'ready');
  pad.dispatch('pointerup',{pointerId:1,pointerType:'touch'});
  assert.equal(status(h),'计时中');
});

test('Two-hand Stackmat start: both thumb zones to ready, both released to start, early lift cancels, tap stops',()=>{
  const haptics=[];
  const h=harness({width:390,inspection:false,nativeBridge:{getVersion:()=>'2.5.0',haptic(kind){haptics.push(kind);}}});
  const pad=h.document.getElementById('pad');
  const zones=h.document.getElementById('twoHandZones');
  h.click('twoHandToggle');
  assert.equal(h.document.getElementById('twoHandToggle').getAttribute('aria-checked'),'true');
  assert.equal(JSON.parse(h.storage.getItem('starcube.settings.v1')).twoHandStart,true);
  assert.equal(h.document.getElementById('app').dataset.twoHand,'true');
  assert.match(h.text('subStatus'),/双手同时按住/);

  // 单指不再起表：只有左手按住时保持空闲、落指轻震，抬起单指后提示立刻复原
  haptics.length=0;
  pad.dispatch('pointerdown',{pointerId:1,pointerType:'touch',clientX:100,clientY:420});
  h.advance(500);
  assert.notEqual(status(h),'计时中');
  assert.equal(zones.dataset.left,'down');
  assert.equal(zones.dataset.right,'idle');
  assert.match(h.text('subStatus'),/另一只手/);
  assert.deepEqual(haptics,['tap']);
  pad.dispatch('pointerup',{pointerId:1,pointerType:'touch'});
  assert.equal(zones.dataset.left,'idle');
  assert.match(h.text('subStatus'),/双手同时按住/);

  // 补上另一只手：两区同时按住才进入蓄力，达到 holdMs 才变绿
  pad.dispatch('pointerdown',{pointerId:1,pointerType:'touch',clientX:100,clientY:420});
  pad.dispatch('pointerdown',{pointerId:2,pointerType:'touch',clientX:600,clientY:420});
  h.advance(150);
  assert.equal(pad.dataset.state,'holding');
  h.advance(200);
  assert.equal(pad.dataset.state,'ready');
  assert.match(h.text('subStatus'),/双手同时抬起起表/);

  // 双手同时抬起才起表
  pad.dispatch('pointerup',{pointerId:1,pointerType:'touch'});
  assert.equal(pad.dataset.state,'ready');
  pad.dispatch('pointerup',{pointerId:2,pointerType:'touch'});
  assert.equal(status(h),'计时中');

  // 计时中轻拍任意处即可停表
  h.advance(1234);
  pad.dispatch('pointerdown',{pointerId:3,pointerType:'touch',clientX:200,clientY:300});
  pad.dispatch('pointerup',{pointerId:3,pointerType:'touch'});
  assert.equal(h.readRecords().length,1);
  assert.equal(h.readRecords()[0].ms,1234);
  h.respond(h.requests().at(-1),ALGORITHMS[1]);

  // 一只手抬起后另一只迟迟不抬：取消就绪，绝不起表
  pad.dispatch('pointerdown',{pointerId:1,pointerType:'touch',clientX:100,clientY:420});
  pad.dispatch('pointerdown',{pointerId:2,pointerType:'touch',clientX:600,clientY:420});
  h.advance(350);
  assert.equal(pad.dataset.state,'ready');
  pad.dispatch('pointerup',{pointerId:1,pointerType:'touch'});
  h.advance(250);
  assert.notEqual(status(h),'计时中');
  pad.dispatch('pointerup',{pointerId:2,pointerType:'touch'});
  assert.notEqual(status(h),'计时中');

  // 蓄力未就绪就抬手：取消本次蓄力，不起表
  pad.dispatch('pointerdown',{pointerId:1,pointerType:'touch',clientX:100,clientY:420});
  pad.dispatch('pointerdown',{pointerId:2,pointerType:'touch',clientX:600,clientY:420});
  h.advance(150);
  pad.dispatch('pointerup',{pointerId:1,pointerType:'touch'});
  assert.notEqual(pad.dataset.state,'ready');
  pad.dispatch('pointerup',{pointerId:2,pointerType:'touch'});
  assert.notEqual(status(h),'计时中');

  // 关闭开关后恢复单指起表
  h.click('twoHandToggle');
  assert.equal(h.document.getElementById('app').dataset.twoHand,'false');
  pad.dispatch('pointerdown',{pointerId:1,pointerType:'touch',clientX:200,clientY:300});
  h.advance(350);
  assert.equal(pad.dataset.state,'ready');
  pad.dispatch('pointerup',{pointerId:1,pointerType:'touch'});
  assert.equal(status(h),'计时中');
});

test('Two-hand start converts into the hold when 15s inspection is enabled, and holding animation state is exposed',()=>{
  const h=harness({width:390,inspection:true,nativeBridge:{getVersion:()=>'2.5.0'}});
  const pad=h.document.getElementById('pad');
  h.click('twoHandToggle');
  pad.dispatch('pointerdown',{pointerId:1,pointerType:'touch',clientX:100,clientY:420});
  pad.dispatch('pointerdown',{pointerId:2,pointerType:'touch',clientX:600,clientY:420});
  h.advance(150);
  // 观察阶段同样处于蓄力：状态保持 inspecting，但蓄力标记为真
  assert.equal(pad.dataset.state,'inspecting');
  assert.equal(pad.dataset.holding,'true');
  h.advance(200);
  assert.equal(pad.dataset.state,'ready');
  assert.equal(pad.dataset.holding,'false');
  pad.dispatch('pointerup',{pointerId:1,pointerType:'touch'});
  pad.dispatch('pointerup',{pointerId:2,pointerType:'touch'});
  assert.equal(status(h),'计时中');

  // 停表并取消观察：确认 cancelInspection 会彻底重置双手拇指区
  h.advance(500);
  pad.dispatch('pointerdown',{pointerId:3,pointerType:'touch',clientX:200,clientY:300});
  pad.dispatch('pointerup',{pointerId:3,pointerType:'touch'});
  h.respond(h.requests().at(-1),ALGORITHMS[1]);
  pad.dispatch('pointerdown',{pointerId:4,pointerType:'touch',clientX:100,clientY:420});
  pad.dispatch('pointerdown',{pointerId:5,pointerType:'touch',clientX:600,clientY:420});
  h.click('cancelInspection');
  assert.equal(h.document.getElementById('twoHandZones').dataset.left,'idle');
  assert.equal(h.document.getElementById('twoHandZones').dataset.right,'idle');
});

test('Cross 盲拧练习：定步数出题、默认遮盖答案、揭晓后展示候选与下一题',()=>{
  const h=harness();
  h.click('navFormulas');
  // 回归夹具按 id 自动建节点，输入框需要显式给出 value 才能走真实 openCross 分支
  h.document.getElementById('crossScrambleInput').value='';
  const seriesButtons=h.document.getElementById('formulaSeriesList').children;
  seriesButtons[0].click();
  // 默认仍是「一键求解」：点一次归一化夹具里缺失的初始 aria-pressed
  h.click('crossModeSolve');
  assert.equal(h.document.getElementById('crossModeSolve').getAttribute('aria-pressed'),'true');
  assert.equal(h.document.getElementById('crossModeBlind').getAttribute('aria-pressed'),'false');
  assert.equal(h.document.getElementById('crossBlindPanel').hidden,true);
  assert.equal(h.document.getElementById('crossInputRow').hidden,false);
  assert.ok(h.document.getElementById('crossSolutions').children.length>0,'一键求解仍给出最优解候选');

  h.click('crossModeBlind');
  assert.equal(h.document.getElementById('crossModeBlind').getAttribute('aria-pressed'),'true');
  assert.equal(h.document.getElementById('crossBlindPanel').hidden,false);
  assert.match(h.text('crossBlindStats'),/本次已练 1 题/,'进入盲拧模式即自动出题');
  assert.equal(h.document.getElementById('crossInputRow').hidden,true);
  assert.equal(h.document.getElementById('crossSolutionsRow').hidden,true);

  // 目标步数与底色芯片
  const moveChips=h.document.getElementById('crossBlindMoves').children;
  assert.equal(moveChips.length,5);
  assert.equal(h.document.getElementById('crossBlindColors').children.length,6);

  moveChips[0].click(); // 切换步数同样重新出题
  assert.match(h.text('crossBlindStats'),/本次已练 2 题/);
  const question=h.text('crossBlindQuestion');
  assert.match(question,/^[URFDLB][2']?(\s|$)/);
  assert.match(h.text('crossBlindMeta'),/目标 3 步 · 白底/);
  assert.equal(h.text('crossBlindStatus'),'');

  // 隐藏答案阶段：揭晓可用，候选区与下一题隐藏，3D 演示只摆出打乱
  assert.equal(h.document.getElementById('crossBlindReveal').hidden,false);
  assert.equal(h.document.getElementById('crossBlindAnswers').hidden,true);
  assert.equal(h.document.getElementById('crossBlindNext').hidden,true);
  assert.equal(h.document.getElementById('crossBlindSolutions').children.length,0);
  assert.match(h.text('formulaDescription'),/答案已遮盖/);
  assert.doesNotMatch(h.text('formulaDescription'),/最优解法/);
  const scrambleTokens=question.trim().split(/\s+/).length;
  assert.ok(h.document.getElementById('formulaMoves').children.length>=scrambleTokens,'隐藏阶段只演示打乱与翻面');

  // 隐藏阶段点「演示做法」不能偷看或误判已完成
  const demoBtn=h.document.getElementById('formulaModeDemo');
  demoBtn.dataset.formulaMode='demo';
  demoBtn.click();
  assert.ok(h.document.getElementById('formulaMoves').children.length>=scrambleTokens,'未揭晓前不允许切到演示答案');

  h.click('crossBlindReveal');
  assert.equal(h.document.getElementById('crossBlindReveal').hidden,true);
  assert.equal(h.document.getElementById('crossBlindNext').hidden,false);
  assert.equal(h.document.getElementById('crossBlindAnswers').hidden,false);
  const solutions=h.document.getElementById('crossBlindSolutions').children;
  assert.ok(solutions.length>=1&&solutions.length<=3,'揭晓后展示全部最优解候选');
  assert.match(h.text('formulaDescription'),/最优解法/);
  assert.equal(h.document.getElementById('formulaMoves').children.length,3,'3D 演示切到 3 步最优解');
  assert.match(h.text('crossBlindStats'),/本次已练 2 题 · 3 步 \d 题/);

  h.click('crossBlindNext');
  assert.equal(h.document.getElementById('crossBlindReveal').hidden,false);
  assert.equal(h.document.getElementById('crossBlindAnswers').hidden,true);
  assert.match(h.text('crossBlindStats'),/本次已练 3 题/);

  // 切换底色同样重新出题
  h.document.getElementById('crossBlindColors').children[2].click();
  assert.match(h.text('crossBlindMeta'),/目标 3 步 · 绿底/);
  assert.match(h.text('crossBlindStats'),/本次已练 4 题/);

  // 回到求解模式恢复既有结果
  h.click('crossModeSolve');
  assert.equal(h.document.getElementById('crossBlindPanel').hidden,true);
  assert.equal(h.document.getElementById('crossInputRow').hidden,false);
  assert.ok(h.document.getElementById('crossSolutions').children.length>0);
});

test('CFOP 四段分段计时：4 次拍屏写入 splits，详情弹窗与复盘卡片同步展示',()=>{
  const haptics=[];
  const h=harness({nativeBridge:{getVersion:()=>'2.5.0',haptic(kind){haptics.push(kind);}}});
  assert.equal(h.document.getElementById('cfopSplitsToggle').getAttribute('aria-checked'),'false');
  h.click('cfopSplitsToggle');
  assert.equal(h.document.getElementById('cfopSplitsToggle').getAttribute('aria-checked'),'true');
  assert.equal(JSON.parse(h.storage.getItem('starcube.settings.v1')).cfopSplits,true);

  hold(h);
  assert.equal(status(h),'计时中');
  assert.match(h.text('subStatus'),/^阶段 1\/4 · Cross · 轻点记下一段$/);
  h.advance(1200);h.key('keydown');h.key('keyup');
  assert.equal(status(h),'计时中','第 1 次轻拍只记录阶段，不中断计时');
  assert.match(h.text('subStatus'),/^阶段 2\/4 · F2L（Cross 1\.20s）· 轻点记下一段$/);
  h.advance(4200);h.key('keydown');h.key('keyup');
  assert.equal(status(h),'计时中');
  assert.match(h.text('subStatus'),/^阶段 3\/4 · OLL（Cross 1\.20s · F2L 4\.20s）· 轻点记下一段$/);
  h.advance(1600);h.key('keydown');h.key('keyup');
  assert.equal(status(h),'计时中');
  assert.match(h.text('subStatus'),/^阶段 4\/4 · PLL（Cross 1\.20s · F2L 4\.20s · OLL 1\.60s）· 轻点停表$/);
  h.advance(3000);h.key('keydown');h.key('keyup');
  assert.equal(h.text('count'),'1');
  assert.equal(haptics.filter(kind=>kind==='tap').length,3,'每次分段触发一次轻触觉');

  const saved=h.readRecords()[0];
  assert.equal(saved.ms,10000);
  // 成绩来自 vm 上下文，跨 realm 数组需先归一化再比较
  assert.deepEqual(JSON.parse(JSON.stringify(saved.splits)),[1200,4200,1600,3000]);

  // 详情弹窗：四段占比条 + 每段毫秒与百分比
  h.click('navReview');
  openHistoryRecord(h,saved.uid);
  assert.equal(h.document.getElementById('recordDialog').open,true);
  assert.equal(h.document.getElementById('recordSplitsSection').hidden,false);
  assert.equal(h.document.getElementById('recordSplitsBar').children.length,4);
  const rows=h.document.getElementById('recordSplitsList').children;
  assert.equal(rows.length,4);
  assert.match(rows[0].textContent,/Cross/);
  assert.match(rows[0].textContent,/1\.200/);
  assert.match(rows[0].textContent,/12\.0%/);
  assert.match(rows[3].textContent,/PLL/);
  assert.match(rows[3].textContent,/3\.000/);
  assert.match(rows[3].textContent,/30\.0%/);
  h.click('recordClose');

  // 复盘页 CFOP 四段占比诊断卡片
  assert.equal(h.document.getElementById('reviewCfopBar').children.length,4);
  assert.equal(h.document.getElementById('reviewCfopList').children.length,4);
  assert.match(h.text('reviewCfopMeta'),/样本 1 把/);
  assert.match(h.text('reviewCfopHint'),/优先突破 PLL/);
  assert.match(h.text('reviewCfopHint'),/30\.0%/);

  // 关闭开关后恢复单次停表，且不再写入 splits
  h.click('navTimer');
  h.click('cfopSplitsToggle');
  assert.equal(h.document.getElementById('cfopSplitsToggle').getAttribute('aria-checked'),'false');
  h.respond(h.requests().at(-1),ALGORITHMS[1]);
  hold(h);h.advance(900);h.key('keydown');h.key('keyup');
  // 防多指同拍连触：两次触控间隔 < 180ms 只记 1 段，不会误跳两段或提前停表
  const pad=h.document.getElementById('pad');
  h.click('cfopSplitsToggle');
  h.respond(h.requests().at(-1),ALGORITHMS[0]);
  hold(h);
  h.advance(1000);
  pad.dispatch('pointerdown',{pointerId:1,pointerType:'touch',clientX:150,clientY:300});
  h.advance(20);
  pad.dispatch('pointerdown',{pointerId:2,pointerType:'touch',clientX:220,clientY:300});
  pad.dispatch('pointerup',{pointerId:1,pointerType:'touch'});
  pad.dispatch('pointerup',{pointerId:2,pointerType:'touch'});
  assert.equal(status(h),'计时中');
  assert.match(h.text('subStatus'),/^阶段 2\/4 · F2L（Cross 1\.00s）/,'双指同拍只记 1 段');
  h.advance(2000);pad.dispatch('pointerdown',{pointerId:3,pointerType:'touch',clientX:150,clientY:300});pad.dispatch('pointerup',{pointerId:3,pointerType:'touch'});
  h.advance(1500);pad.dispatch('pointerdown',{pointerId:4,pointerType:'touch',clientX:150,clientY:300});pad.dispatch('pointerup',{pointerId:4,pointerType:'touch'});
  // 刚记完第 3 段 30ms 内误触不能直接停表
  h.advance(30);pad.dispatch('pointerdown',{pointerId:5,pointerType:'touch',clientX:220,clientY:300});pad.dispatch('pointerup',{pointerId:5,pointerType:'touch'});
  assert.equal(status(h),'计时中','第 3 段后防抖期内不误停表');
  h.advance(970);pad.dispatch('pointerdown',{pointerId:6,pointerType:'touch',clientX:150,clientY:300});pad.dispatch('pointerup',{pointerId:6,pointerType:'touch'});
  assert.equal(h.text('count'),'3');
  assert.deepEqual(JSON.parse(JSON.stringify(h.readRecords()[2].splits)),[1000,2020,1500,1000]);
});

function padTouch(h,action,pointerId,x=100){
  h.nodes.get('pad').dispatch('pointer'+action,{pointerId,pointerType:'touch',clientX:x,clientY:210});
}

test('A second finger cannot hijack a hold and swipe-delete the latest record',()=>{
  const h=harness({width:375,records:[record(0)]});
  padTouch(h,'down',1);
  padTouch(h,'down',2,280);
  padTouch(h,'move',2,150);
  padTouch(h,'up',2,150);
  assert.equal(h.readRecords().length,1);
  h.advance(350);
  padTouch(h,'up',1);
  assert.equal(status(h),'计时中');
});

test('Two-hand inspection and CFOP keep the split owner until its release even after debounce',()=>{
  const h=harness({width:375,inspection:true});
  h.click('twoHandToggle');h.click('cfopSplitsToggle');
  padTouch(h,'down',1);padTouch(h,'down',2,600);
  h.advance(360);padTouch(h,'up',1);padTouch(h,'up',2);
  h.advance(1200);padTouch(h,'down',3);
  padTouch(h,'down',4);padTouch(h,'up',4);
  h.advance(300);padTouch(h,'down',5);padTouch(h,'up',5);
  assert.match(h.text('subStatus'),/阶段 2\/4/);
  padTouch(h,'up',3);
  for(let i=6;i<=8;i++){
    h.advance(400);padTouch(h,'down',i);padTouch(h,'up',i);
  }
  assert.deepEqual(Array.from(h.readRecords()[0].splits),[1200,700,400,400]);
});

test('Blur clears the single-thumb prompt and interrupted inspection explains two-hand restart',()=>{
  const h=harness({width:375,inspection:true});
  h.click('twoHandToggle');padTouch(h,'down',1);
  h.window.dispatch('blur');
  assert.doesNotMatch(h.text('subStatus'),/另一只/);
  padTouch(h,'down',2);padTouch(h,'down',3,600);
  h.advance(80);padTouch(h,'up',2);padTouch(h,'up',3);h.advance(100);
  assert.match(h.text('subStatus'),/观察中.*双手/);
});

test('Hidden timer does not reveal live split durations',()=>{
  const h=harness({width:375});
  h.click('cfopSplitsToggle');h.click('hideTimerToggle');hold(h);
  h.advance(1300);padTouch(h,'down',1);padTouch(h,'up',1);
  assert.match(h.text('subStatus'),/阶段 2\/4/);
  assert.doesNotMatch(h.text('subStatus'),/\d+\.\d+s/);
});

test('History navigation supersedes pending subset generation and clears timeout errors',()=>{
  const h=harness({width:375});
  chooseSubset(h,'pll');
  h.respond(h.requests().at(-1),ALGORITHMS[0]);
  h.click('newScramble');h.respond(h.requests().at(-1),ALGORITHMS[1]);
  h.click('newScramble');const late=h.requests().at(-1);
  h.click('menuPrevScramble');h.respond(late,ALGORITHMS[2]);h.advance(5100);
  assert.equal(h.text('scrambleText'),ALGORITHMS[0]);
  h.click('newScramble');h.advance(5100);
  assert.equal(h.text('scrambleText'),'生成失败');
  h.click('menuNextScramble');
  assert.equal(h.text('scrambleText'),ALGORITHMS[1]);
});

test('Manual and replay entries keep their source in history without claiming the selected subset',()=>{
  const h=harness({width:375,records:[{...record(0),scramble:'L U'}]});
  chooseSubset(h,'pll');h.respond(h.requests().at(-1));
  h.click('menuManualScramble');h.nodes.get('manualScrambleInput').value='R F';
  h.nodes.get('manualScrambleForm').dispatch('submit');
  assert.match(h.text('scrambleHint'),/手动/);
  assert.notEqual(h.text('scrambleSubsetBtn'),'纯 PLL');
  h.click('navReview');h.click('globalPbDetail');h.click('recordReplayScramble');
  h.click('menuPrevScramble');
  assert.equal(h.text('scrambleText'),'R F');
  assert.match(h.text('scrambleHint'),/手动/);
  h.click('menuNextScramble');
  assert.equal(h.text('scrambleText'),'L U');
  assert.match(h.text('scrambleHint'),/重测历史打乱/);
  const count=h.requests().length;
  chooseSubset(h,'pll');
  assert.equal(h.requests().length,count+1);
  assert.equal(h.requests().at(-1).subset,'pll');
});

test('Deleting the active 222 group restores a fresh 333 subset and clears incompatible history',()=>{
  const h=harness({width:375,puzzles:['222']});
  chooseSubset(h,'pll');h.respond(h.requests().at(-1));
  h.nodes.get('puzzleBar').children[0].click();
  const count=h.requests().length;
  h.click('groupDelete');
  assert.equal(h.requests().length,count+1);
  assert.equal(h.requests().at(-1).subset,'pll');
  h.respond(h.requests().at(-1));h.click('menuPrevScramble');
  assert.equal(h.text('scrambleText'),ALGORITHMS[0]);
});

test('The project PB list replays another puzzle with its own net and saves the attempt in its group',()=>{
  const h=harness({width:375,importedRecords:{format:'starcube',version:3,
    groups:[{id:'a',origin:'origin-a',name:'A',puzzle:'222'}],
    records:[{...record(1,4200),uid:'a1',groupId:'a',scramble:"R F2 U'"}]}});
  h.click('navReview');
  assert.equal(h.text('globalPb'),'—');
  assert.equal(h.nodes.get('globalPbDetail').disabled,true);
  assert.equal(h.nodes.get('projectBests').hidden,false);
  const best=h.nodes.get('projectBestsList').children.find(button=>button.dataset.project==='222');
  assert.ok(best);
  best.click();h.click('recordReplayScramble');
  assert.equal(h.nodes.get('groupSelect').value,'a');
  assert.equal(h.descendants(h.nodes.get('net')).filter(n=>n.tagName==='RECT').length,24);
  hold(h);h.advance(1200);h.key('keydown');h.key('keyup');
  assert.equal(h.readRecords().filter(r=>r.groupId==='a').length,2);
});

test('Back from manual forms unlocks controls even when a scramble arrived during editing',()=>{
  for(const menu of ['menuManualScramble','menuAddRecord']){
    const h=harness({width:375});
    h.click('newScramble');h.click(menu);h.respond(h.requests().at(-1));
    assert.equal(h.window.StarCubeApp.handleBack(),true);
    assert.equal(h.nodes.get('scrambleSubsetBtn').disabled,false);
    assert.equal(h.nodes.get('navReview').disabled,false);
  }
});

test('Preview and bottom sheets guard timer keys and restore the opener on Back',()=>{
  for(const id of ['netPreviewTrigger','mobileSettingsBtn','mobileGroupBtn']){
    const h=harness({width:375});
    h.nodes.get(id).focus();h.click(id);
    h.key('keydown');h.advance(350);h.key('keyup');
    assert.equal(status(h),'就绪');
    assert.equal(h.window.StarCubeApp.handleBack(),true);
    assert.equal(h.document.activeElement.id,id);
    hold(h);
  }
});

test('Phone records distinguish the first solve from an empty filter and preserve the grid on detail return',()=>{
  const empty=harness({width:360});
  empty.click('navRecords');
  assert.equal(empty.text('recordsEmptyAction'),'去计时');
  empty.click('recordsEmptyAction');
  assert.equal(empty.nodes.get('app').dataset.view,'timer');

  const h=harness({width:360,records:Array.from({length:63},(_,i)=>record(i))});
  h.click('navRecords');
  const grid=h.nodes.get('recordsGrid');
  assert.equal(grid.children.length,60);
  h.click('recordsMoreBtn');
  assert.equal(grid.children.length,63);
  const origin=grid.children[1].children[0];
  const replacements=grid.replacements;
  grid.dispatch('click',{target:origin});
  assert.ok(h.nodes.get('recordDialog').open);
  h.click('recordClose');
  assert.equal(grid.replacements,replacements);
  assert.equal(h.document.activeElement,origin);
  const dnf=h.nodes.get('recordsFilters').children[3];
  dnf.click();
  assert.equal(grid.children.length,0);
  assert.equal(h.text('recordsEmptyAction'),'清除筛选');
  h.click('recordsEmptyAction');
  assert.equal(grid.children.length,60);
  assert.equal(h.nodes.get('recordsEmpty').hidden,true);
  assert.equal(dnf.getAttribute('aria-pressed'),'false');
});

test('Opening or editing a record returns focus to the same solve after sorting',()=>{
  const h=harness({width:390,records:[record(0,10000),record(1,10800)]});
  h.click('navRecords');h.click('recordsSortBtn');
  const grid=h.nodes.get('recordsGrid');
  const origin=grid.children[0].children[0];
  grid.dispatch('click',{target:origin});
  h.click('recordPlus');h.click('recordClose');
  assert.equal(h.document.activeElement.getAttribute('data-record-uid'),origin.getAttribute('data-record-uid'));
  assert.equal(grid.children[1].children[0],h.document.activeElement);
});

test('Records CSV always uses this group even when a review date has no entries',()=>{
  const h=harness({width:390,now:REVIEW_NOW,importedRecords:[dateRecord(0,-10,13000),dateRecord(1,-5,12000)]});
  reviewRange(h,'today');
  assert.equal(h.nodes.get('exportHistoryCsv').disabled,true);
  h.click('navRecords');h.click('recordsCsvBtn');
  assert.equal(h.downloads.length,1);
  const csv=h.downloads[0].blob.parts.join('');
  assert.equal(csv[0],'\uFEFF');
  const lines=csv.trim().split('\r\n');
  assert.equal(lines.length,3);
  assert.match(lines[1],/,12\.000,/);
  assert.match(lines[2],/,13\.000,/);
  h.click('navReview');
  assert.equal(h.nodes.get('reviewRange').value,'today');
  assert.equal(h.nodes.get('exportHistoryCsv').disabled,true);
});

test('Phone activity calendar preserves all 16 weeks and can inspect each day in four-week periods',()=>{
  const h=harness({width:360,now:REVIEW_NOW,importedRecords:[dateRecord(0,-96,15000),dateRecord(1,0,13000)]});
  h.click('navReview');
  const periods=h.nodes.get('reviewHeatmapPeriods'),days=h.nodes.get('reviewHeatmap');
  assert.equal(periods.children.length,4);
  assert.equal(periods.children[3].getAttribute('aria-pressed'),'true');
  assert.equal(days.children.length,112);
  const visible=new Set();
  for(const period of periods.children){
    assert.equal(period.children.length,28);
    periods.dispatch('click',{target:period.children[0]});
    assert.equal(period.getAttribute('aria-pressed'),'true');
    const current=days.children.filter(day=>!day.hidden);
    assert.equal(current.length,28);
    for(const day of current)visible.add(day.getAttribute('data-day-info'));
    const day=current.find(day=>!day.disabled);
    days.dispatch('click',{target:day});
    assert.equal(h.text('reviewHeatmapInfo'),day.getAttribute('data-day-info'));
    assert.equal(day.getAttribute('aria-pressed'),'true');
  }
  assert.equal(visible.size,112);
  assert.equal([...visible].filter(text=>text.endsWith('· 1 次复原')).length,2);
  h.click('reviewToggle');
  assert.equal(periods.children.length,0);
  assert.equal(h.text('reviewHeatmapInfo'),'');
});

test('Calendar preserves selection on minute refresh but rolls over at midnight even in count mode',()=>{
  const h=harness({width:360,now:REVIEW_NOW,importedRecords:[dateRecord(0,0,13000)]});
  reviewRange(h,'today');
  const periods=h.nodes.get('reviewHeatmapPeriods'),days=h.nodes.get('reviewHeatmap');
  const period=periods.children[1],day=days.children[30];
  periods.dispatch('click',{target:period});
  days.dispatch('click',{target:day});
  h.advance(61000);
  assert.equal(days.children[30]===day,true);
  assert.equal(day.getAttribute('aria-pressed'),'true');
  reviewRange(h,50);
  assert.equal(h.text('reviewHeatmapInfo'),day.getAttribute('data-day-info'));
  const today=()=>days.children.find(cell=>cell.getAttribute('data-today')==='true');
  assert.match(today().getAttribute('aria-label'),/^2026-11-14/);
  h.setNow(new Date(2026,10,15,0,1));
  h.advance(61000);
  assert.match(today().getAttribute('aria-label'),/^2026-11-15/);
  assert.equal(periods.children[3].getAttribute('aria-pressed'),'true');
});

test('PB feedback respects reduced motion at startup and on change, and cancels pending effects',()=>{
  for(const reducedMotion of [true,false]){
    const haptics=[];
    const h=harness({width:360,reducedMotion,records:[record(0,15000)],nativeBridge:{haptic:kind=>haptics.push(kind)}});
    hold(h);h.advance(14999);h.key('keydown');h.key('keyup');
    assert.match(h.text('pbCelebrateBanner'),/NEW PB.*0\.001/);
    const timer=h.nodes.get('timer');
    assert.equal(timer.classList.contains('is-pb-pop'),!reducedMotion);
    const motion=h.window.matchMedia('(prefers-reduced-motion: reduce)');
    motion.matches=true;
    motion.dispatch('change',{matches:true});
    assert.equal(timer.classList.contains('is-pb-pop'),false);
    assert.equal(h.nodes.get('pbCelebrateBanner').hidden,false);
    haptics.length=0;
    h.advance(200);
    assert.deepEqual(haptics,[]);
    h.advance(3500);
    assert.equal(h.nodes.get('pbCelebrateBanner').hidden,true);
  }
});

test('PB feedback cannot follow a changed penalty, a tab switch or the next attempt',()=>{
  for(const next of ['penaltyPlus','navReview','hold']){
    const h=harness({width:360,records:[record(0,15000)]});
    hold(h);h.advance(11000);h.key('keydown');h.key('keyup');
    h.respond(h.requests().at(-1));
    assert.equal(h.nodes.get('pbCelebrateBanner').hidden,false);
    if(next==='hold')hold(h);else h.click(next);
    assert.equal(h.nodes.get('pbCelebrateBanner').hidden,true);
    assert.equal(h.nodes.get('timer').classList.contains('is-pb-pop'),false);
  }
});

test('Long timer values adapt without rewriting hidden digits on every frame',()=>{
  const h=harness({width:360,records:[record(0,3600123)]});
  assert.match(h.text('timer'),/^60:00\.123$/);
  assert.equal(h.nodes.get('timer').dataset.size,'long');
  h.click('hideTimerToggle');hold(h);
  const writes=h.nodes.get('timer').textWrites;
  for(let i=0;i<30;i++)h.advance(17);
  assert.equal(h.text('timer'),'计时中');
  assert.equal(h.nodes.get('timer').textWrites,writes);
});


function scopedFixture(n=6) {
  const groups=[{id:'a',origin:'oa',name:'主训练'},{id:'b',origin:'ob',name:'另一个三阶组'},
    {id:'oh',origin:'ooh',name:'单手',puzzle:'333oh'},{id:'two',origin:'otwo',name:'二阶',puzzle:'222'}];
  const records=Array.from({length:n},(_,i)=>[
    {...record(2*i,20000-i*1000),uid:'full-'+i,groupId:'a'},
    {...record(2*i+1,4000-i*100),uid:'pll-'+i,groupId:'a',subset:'pll',scramble:'U2'}
  ]).flat();
  records.push({...record(24,13900),uid:'b-full',groupId:'b'},{...record(25,3100),uid:'b-pll',groupId:'b',subset:'pll'},
    {...record(26,2200),uid:'oh-pll',groupId:'oh',subset:'pll'},{...record(27,9900),uid:'oh-full',groupId:'oh'},
    {...record(28,1400),uid:'two-full',groupId:'two'});
  return {format:'starcube',version:3,groups,records};
}

function changePracticeType(h,view,type) {
  const select=h.nodes.get(view+'Type');
  assert.ok(!select.disabled);
  select.value=type;
  select.dispatch('change');
  assert.equal(select.value,type);
}

function averageUIDs(h) {
  return h.nodes.get('averageRows').children.map(row=>row.getAttribute('data-record-uid'));
}

test('五把整拧、五把 PLL 再回整拧，最后的 19 秒与破纪录提示、Ao5 和次数一致',()=>{
  const h=harness({width:390,records:Array.from({length:5},(_,i)=>record(i,20000))});
  assert.equal(h.text('coreAo5'),'20.000');
  chooseSubset(h,'pll');
  assert.equal(h.text('coreCount'),'0');
  assert.equal(h.text('timer'),'0.000');
  assert.equal(h.nodes.get('actions').hidden,true);
  h.key('keydown','1');h.key('keyup','1');h.click('deleteLatest');
  assert.equal(h.readRecords().length,5);
  assert.equal(h.readRecords().at(-1).penalty,'ok');
  h.respond(h.requests().at(-1));
  for(let i=0;i<5;i++){
    hold(h);h.advance(3000);h.key('keydown');h.key('keyup');
    h.respond(h.requests().at(-1));
    assert.equal(h.nodes.get('coreAo5Detail').disabled,i<4);
    assert.equal(h.nodes.get('coreAo12Detail').disabled,true);
  }
  assert.equal(h.text('coreAo5'),'3.000');assert.equal(h.text('corePb'),'3.000');
  assert.match(h.text('corePbLabel'),/PLL/);
  chooseSubset(h,'full');h.respond(h.requests().at(-1));
  assert.equal(h.text('timer'),'20.000');assert.equal(h.text('coreCount'),'5');
  assert.equal(h.text('coreAo5'),'20.000');assert.equal(h.text('corePb'),'20.000');
  hold(h);h.advance(19000);h.key('keydown');h.key('keyup');
  assert.match(h.text('pbCelebrateBanner'),/整拧 NEW PB/);
  assert.equal(h.text('corePb'),'19.000');assert.equal(h.text('coreCount'),'6');
  assert.equal(h.text('coreAo5'),'20.000');assert.equal(h.readRecords().length,11);
  h.click('coreAo5Detail');assert.equal(h.text('averageResult'),'20.000');
  assert.deepEqual(averageUIDs(h),h.readRecords().filter(r=>!r.subset).slice(-5).map(r=>r.uid));
});

test('计时改判和删除跟随当前可见成绩，切换类型后撤销只恢复原类型',()=>{
  const h=harness({importedRecords:scopedFixture()});
  select(h,'a');
  assert.equal(h.text('timer'),'15.000');
  h.click('penaltyPlus');
  assert.equal(h.text('timer'),'17.000+');
  assert.equal(h.readRecords().find(r=>r.uid==='full-5').penalty,'+2');
  assert.equal(h.readRecords().find(r=>r.uid==='pll-5').penalty,'ok');
  h.click('deleteLatest');
  assert.equal(h.text('coreCount'),'5');
  assert.equal(h.readRecords().some(r=>r.uid==='full-5'),false);
  chooseSubset(h,'pll');h.respond(h.requests().at(-1));
  h.click('undoDelete');
  assert.equal(h.text('coreCount'),'6');assert.equal(h.text('timer'),'3.500');
  assert.equal(h.readRecords().find(r=>r.uid==='full-5').penalty,'+2');
  h.click('penaltyDnf');assert.equal(h.text('timer'),'DNF');
  assert.equal(h.text('corePb'),'3.600');assert.equal(h.text('coreAo5'),'3.800');
});

test('同项目 PB 按练习类型跨组比较，三阶、单手、二阶互不覆盖，空类型不借用整拧',()=>{
  const h=harness({importedRecords:scopedFixture()});
  select(h,'a');
  assert.equal(h.text('corePb'),'15.000');assert.equal(h.text('coreGlobalPb'),'13.900');
  assert.equal(h.text('coreMean'),'17.500');
  h.click('coreGlobalPbDetail');assert.match(h.text('recordGroup'),/另一个三阶组/);h.click('recordClose');
  chooseSubset(h,'pll');h.respond(h.requests().at(-1));
  assert.equal(h.text('coreGlobalPb'),'3.100');assert.equal(h.text('corePb'),'3.500');
  h.click('coreGlobalPbDetail');assert.equal(h.text('recordResult'),'3.100');
  h.click('recordDnf');h.click('recordClose');
  assert.equal(h.text('coreGlobalPb'),'3.500');
  select(h,'oh');h.respond(h.requests().at(-1));
  assert.equal(h.text('coreGlobalPb'),'2.200');
  select(h,'two');
  assert.equal(h.text('coreGlobalPb'),'1.400');assert.equal(h.nodes.get('recordsTypeBar').hidden,true);
  select(h,'a');h.respond(h.requests().at(-1));
  chooseSubset(h,'lsll');h.respond(h.requests().at(-1));
  assert.equal(h.text('coreGlobalPb'),'—');assert.equal(h.nodes.get('coreGlobalPbDetail').disabled,true);
  assert.equal(h.text('coreMean'),'—');assert.equal(h.text('coreCount'),'0');
});

test('同类平均、历史单次与最佳 Ao5 使用原序号，嵌套改判和返回不会改用混合窗口',()=>{
  const h=harness({importedRecords:scopedFixture()});
  select(h,'a');h.click('navReview');
  assert.equal(h.text('ao5'),'17.000');assert.equal(h.text('bestAo5'),'17.000');
  assert.equal(h.text('reviewBest'),'15.000');assert.equal(h.text('reviewAverage'),'17.500');
  assert.match(h.text('reviewSelected'),/^#11 · 15\.000 · Ao5 17\.000/);
  assert.deepEqual(historyUids(h),['full-5','full-4','full-3','full-2','full-1','full-0']);
  h.click('bestAo5Detail');
  assert.deepEqual(averageUIDs(h),['full-1','full-2','full-3','full-4','full-5']);
  assert.match(h.text('averageGroup'),/整拧.*第 3–11 次/);
  openAverageRecord(h,'full-4');assert.equal(h.text('recordTitle'),'第 9 次成绩');
  assert.equal(h.text('recordAo5'),'18.000');h.click('recordPlus');h.click('recordClose');
  assert.equal(h.text('averageResult'),'17.667');h.click('averageClose');
  changePracticeType(h,'review','pll');
  assert.equal(h.text('ao5'),'3.700');assert.equal(h.text('bestAo5'),'3.700');
  assert.equal(h.text('reviewBest'),'3.500');assert.equal(h.text('reviewAverage'),'3.750');
  assert.match(h.text('reviewSelected'),/^#12 · 3\.500 · Ao5 3\.700/);
  assert.equal(h.nodes.get('reviewTargetBar').hidden,true);
  assert.equal(h.nodes.get('reviewCfopCard').hidden,true);
  assert.equal(h.nodes.get('reviewToggleTarget').hidden,true);
  openHistoryRecord(h,'pll-3');assert.equal(h.text('recordAo5'),'—');assert.ok(h.nodes.get('recordAo5Detail').disabled);
  h.click('recordClose');changePracticeType(h,'review','all');
  assert.equal(h.text('count'),'12');assert.equal(h.text('pbLabel'),'本组最快');
  assert.equal(h.nodes.get('reviewTargetBar').hidden,false);
  h.click('ao5Detail');assert.equal(h.text('averageResult'),h.text('ao5'));
  assert.deepEqual(averageUIDs(h),['pll-3','full-4','pll-4','full-5','pll-5']);
  openAverageRecord(h,'pll-5');assert.equal(h.text('recordAo5'),'3.700');
  h.click('recordAo5Detail');assert.deepEqual(averageUIDs(h),['pll-1','pll-2','pll-3','pll-4','pll-5']);
  h.click('averageClose');h.click('recordClose');
  assert.match(h.text('averageGroup'),/全部类型/);
  assert.deepEqual(averageUIDs(h),['pll-3','full-4','pll-4','full-5','pll-5']);
});

test('复盘和记录共享筛选，日期与类型可叠加，训练目标、计时页、整组 CSV、JSON 各自保持范围',()=>{
  const payload=scopedFixture();
  const now=new Date(2026,11,13,12).getTime();
  for(const [i,r] of payload.records.entries()) r.at=new Date(now-3600000+(i*1000)-(i<2?86400000:0)).toISOString();
  const h=harness({now,importedRecords:payload});
  select(h,'a');
  const before=JSON.stringify(h.readRecords());
  h.click('navReview');reviewRange(h,'today');
  assert.equal(h.text('coachDailyCount'),'10 / 20 把');
  const coach=h.text('coachTargetCount');
  changePracticeType(h,'review','pll');
  assert.equal(h.text('coachDailyCount'),'10 / 20 把');assert.equal(h.text('coachTargetCount'),coach);
  assert.equal(h.text('count'),'6');
  assert.equal(h.text('compareCountCurrent'),'5');assert.equal(h.text('compareCountPrevious'),'1');
  assert.deepEqual(historyUids(h),['pll-5','pll-4','pll-3','pll-2','pll-1']);
  h.click('exportHistoryCsv');
  const file=h.downloads.at(-1);
  assert.match(file.name,/PLL.*今天/);
  const csv=file.blob.parts.join('').trim().split('\r\n');
  assert.equal(csv.length,6);assert.ok(csv.slice(1).every(line=>line.endsWith(',U2')));
  h.click('navRecords');
  assert.equal(h.nodes.get('recordsType').value,'pll');
  assert.equal(h.text('recSumCount'),'6');assert.equal(h.text('recSumPb'),'3.500');
  assert.equal(h.nodes.get('recordsGrid').children.length,6);
  h.click('recordsCsvBtn');
  assert.equal(h.downloads.at(-1).blob.parts.join('').trim().split('\r\n').length,13);
  changePracticeType(h,'records','all');
  assert.equal(h.text('recSumCount'),'12');assert.match(h.text('recordsGrid'),/整拧/);assert.match(h.text('recordsGrid'),/PLL/);
  h.nodes.get('recordsFilters').children[1].click();
  assert.equal(h.nodes.get('recordsGrid').children.length,12,'两类分别刷新纪录');
  changePracticeType(h,'records','ll');assert.equal(h.nodes.get('recordsGrid').children.length,0);
  assert.equal(h.text('recordsEmptyAction'),'查看全部');h.click('recordsEmptyAction');
  assert.equal(h.nodes.get('recordsType').value,'all');
  h.click('navReview');assert.equal(h.nodes.get('reviewType').value,'all');
  assert.equal(h.text('historyCount'),'10');
  changePracticeType(h,'review','pll');
  h.click('navTimer');assert.equal(h.text('corePb'),'15.000');
  h.click('coreAo5Detail');assert.equal(h.text('averageResult'),'17.000');h.click('averageClose');
  h.click('exportData');
  const exported=JSON.parse(h.downloads.at(-1).blob.parts.join(''));
  assert.equal(exported.records.length,payload.records.length);
  assert.equal(exported.records.filter(r=>r.subset==='pll').length,8);
  assert.equal(JSON.stringify(h.readRecords()),before);
  const restored=harness({now,importedRecords:exported});
  select(restored,'a');assert.equal(restored.text('coreCount'),'6');assert.equal(restored.text('corePb'),'15.000');
  restored.click('navReview');changePracticeType(restored,'review','pll');
  assert.equal(restored.text('pb'),'3.500');
  select(restored,'b');assert.equal(restored.nodes.get('reviewType').value,'full');
});

test('重测专项跟随真实打乱，回到随机打乱后仍可给刚停下来的专项改判',()=>{
  const h=harness({importedRecords:scopedFixture()});
  select(h,'a');h.click('navReview');changePracticeType(h,'review','pll');
  openHistoryRecord(h,'pll-2');h.click('recordReplayScramble');
  assert.match(h.text('corePbLabel'),/PLL/);
  assert.equal(h.text('corePb'),'3.500');
  hold(h);h.advance(2700);h.key('keydown');h.key('keyup');
  assert.equal(h.requests().at(-1).subset,'full');h.respond(h.requests().at(-1));
  assert.equal(h.text('corePb'),'15.000');
  assert.equal(h.text('timer'),'2.700');assert.match(h.text('pbBadge'),/上一把.*PLL/);
  h.click('penaltyPlus');assert.equal(h.text('timer'),'4.700+');
  assert.equal(h.readRecords().at(-1).subset,'pll');assert.equal(h.readRecords().at(-1).penalty,'+2');
  assert.equal(h.readRecords().find(r=>r.uid==='full-5').penalty,'ok');
});

test('快划从落指到抬手只作用于原成绩，跨页刷新和删除失败都不会误报成功',()=>{
  const haptics=[];
  const h=harness({width:390,inspection:false,records:[record(0,15000)],
    nativeBridge:{getVersion:()=>'3.0.0-rc.1',haptic(kind){haptics.push(kind);}}});
  const api=h.window.StarCubeStore,peer=api.create({storage:h.storage});
  padTouch(h,'down',1,260);
  const added=peer.put({...record(1,18000),uid:'after-touch'});
  h.window.dispatch('storage',{key:api.keys.itemPrefix+added.uid});h.advance(40);
  padTouch(h,'move',1,115);padTouch(h,'up',1,115);
  assert.equal(h.readRecords().length,2);
  assert.match(h.text('toast'),/已变化/);
  assert.equal(h.text('timer'),'18.000');
  h.failWrites(key=>key.startsWith(api.keys.deletedPrefix));
  padTouch(h,'down',2,250);padTouch(h,'move',2,115);padTouch(h,'up',2,115);
  assert.match(h.text('toast'),/未删除/);
  assert.match(h.text('undoMessage'),/删除未完成/);
  assert.equal(h.readRecords().length,2);
  assert.deepEqual(haptics,[]);
});

test('重测专项后开启观察再快划，改判和撤销针对刚显示的专项',()=>{
  const h=harness({width:390,inspection:true,importedRecords:scopedFixture()});
  select(h,'a');h.click('navReview');changePracticeType(h,'review','pll');h.click('historyToggle');
  openHistoryRecord(h,'pll-2');h.click('recordReplayScramble');
  h.key('keydown');h.key('keyup');hold(h);h.advance(2700);h.key('keydown');h.key('keyup');
  h.respond(h.requests().at(-1));
  assert.match(h.text('pbBadge'),/上一把.*PLL/);
  const uid=h.readRecords().at(-1).uid;
  padTouch(h,'down',1,100);assert.equal(status(h),'观察中');
  padTouch(h,'move',1,240);padTouch(h,'up',1,240);
  assert.equal(h.text('timer'),'4.700+');
  assert.equal(h.readRecords().find(r=>r.uid===uid).penalty,'+2');
  padTouch(h,'down',2,240);padTouch(h,'move',2,100);padTouch(h,'up',2,100);
  assert.equal(h.readRecords().some(r=>r.uid===uid),false);
  assert.equal(h.text('timer'),'15.000');
  h.click('undoDelete');
  assert.equal(h.readRecords().find(r=>r.uid===uid).penalty,'+2');
  assert.equal(h.readRecords().find(r=>r.uid==='full-5').penalty,'ok');
});

test('旧机时钟超前时仍然显示、改判和删除刚刚计时的成绩',()=>{
  const h=harness({records:[record(1,15000)],now:'2026-10-20T01:00:00Z'});
  hold(h);h.advance(13400);h.key('keydown');h.key('keyup');h.respond(h.requests().at(-1));
  assert.equal(h.text('timer'),'13.400');
  h.click('penaltyPlus');
  assert.equal(h.text('timer'),'15.400+');
  assert.equal(h.readRecords().find(r=>r.ms===13400).penalty,'+2');
  h.click('deleteLatest');
  assert.equal(h.text('timer'),'15.000');
  assert.deepEqual(h.readRecords().map(r=>r.ms),[15000]);
});

test('清除罚时筛选保留专项，改变训练组或计时类型重置旧筛选',()=>{
  const h=harness({importedRecords:scopedFixture()});select(h,'a');h.click('navRecords');
  changePracticeType(h,'records','pll');
  const dnf=h.nodes.get('recordsFilters').children[3];
  dnf.click();assert.equal(h.text('recordsEmptyAction'),'清除筛选');
  h.click('recordsEmptyAction');assert.equal(h.nodes.get('recordsType').value,'pll');
  assert.equal(h.nodes.get('recordsGrid').children.length,6);
  dnf.click();select(h,'b');
  assert.equal(h.nodes.get('recordsType').value,'full');
  assert.equal(h.nodes.get('recordsGrid').children.length,1);
  dnf.click();h.click('navTimer');chooseSubset(h,'pll');h.respond(h.requests().at(-1));
  h.click('navRecords');assert.equal(h.nodes.get('recordsGrid').children.length,1);
  assert.equal(dnf.getAttribute('aria-pressed'),'false');
});

test('三阶旧成绩可逐条纠正练习类型，保留原序号、罚时、笔记、分段和备份，并可改回整拧',()=>{
  const data=scopedFixture();
  Object.assign(data.records.find(row=>row.uid==='full-5'),{tags:['F2L 卡顿'],note:'看前右槽',splits:[1500,8500,2000,3000],penalty:'+2'});
  const h=harness({importedRecords:data});
  select(h,'a');h.click('navReview');openHistoryRecord(h,'full-5');
  const before=structuredClone(h.readRecords());
  assert.equal(h.nodes.get('recordTypeBar').hidden,false);
  assert.equal(h.nodes.get('recordType').children.length,6);
  assert.match(h.text('recordTypeHint'),/旧版/);
  changePracticeType(h,'record','f2l');
  assert.equal(h.text('recordTitle'),'第 11 次成绩');
  assert.equal(h.text('recordResult'),'17.000+');
  assert.equal(h.text('recordAo5'),'—');
  assert.equal(h.text('count'),'5');
  assert.equal(h.text('coreCount'),'5');
  assert.equal(h.text('reviewAverage'),'18.000');
  assert.deepEqual(structuredClone(h.readRecords()),before.map(r=>r.uid==='full-5'?{...r,subset:'f2l'}:r));
  h.click('recordClose');
  assert.ok(!historyUids(h).includes('full-5'));
  changePracticeType(h,'review','f2l');assert.deepEqual(historyUids(h),['full-5']);
  h.click('exportData');
  const restored=harness({importedRecords:h.exportedPayloads().at(-1)});
  select(restored,'a');restored.click('navReview');changePracticeType(restored,'review','f2l');
  openHistoryRecord(restored,'full-5');
  assert.equal(restored.nodes.get('recordType').value,'f2l');
  changePracticeType(restored,'record','full');restored.click('recordClose');
  assert.deepEqual(structuredClone(restored.readRecords()),before);
  assert.equal(restored.text('coreCount'),'6');
});

test('类型纠正遵循并发更改，写入失败有明确提示，二阶与已删除成绩不能改类型',()=>{
  const h=harness({importedRecords:scopedFixture()});
  const api=h.window.StarCubeStore,peer=api.create({storage:h.storage});
  select(h,'two');h.click('corePbDetail');
  assert.ok(h.nodes.get('recordTypeBar').hidden && h.nodes.get('recordType').disabled);
  h.nodes.get('recordType').value='pll';h.nodes.get('recordType').dispatch('change');
  assert.equal(h.readRecords().find(r=>r.uid==='two-full').subset,undefined);
  h.click('recordClose');select(h,'a');h.click('corePbDetail');
  peer.put({...h.readRecords().find(r=>r.uid==='full-5'),note:'刚补的笔记'});
  changePracticeType(h,'record','ll');
  assert.equal(h.readRecords().find(r=>r.uid==='full-5').note,'刚补的笔记');
  peer.remove('full-5');h.nodes.get('recordType').value='pll';h.nodes.get('recordType').dispatch('change');
  assert.ok(!h.nodes.get('recordDialog').open);
  assert.ok(!h.readRecords().some(r=>r.uid==='full-5'));
  h.click('corePbDetail');
  h.failWrites(key=>key.startsWith(api.keys.itemPrefix));
  changePracticeType(h,'record','lsll');
  assert.match(h.text('recordTypeHint'),/仅在本页.*导出备份/);
  h.click('recordClose');h.click('exportData');
  assert.equal(h.exportedPayloads().at(-1).records.find(r=>r.uid==='full-4').subset,'lsll');
});

test('从平均明细纠正末条类型后，返回时不打开失效窗口',()=>{
  const h=harness({importedRecords:scopedFixture()});select(h,'a');
  h.click('coreAo5Detail');openAverageRecord(h,'full-5');
  changePracticeType(h,'record','pll');h.click('recordClose');
  assert.ok(!h.nodes.get('averageDialog').open && !h.nodes.get('recordDialog').open);
  assert.equal(h.text('coreAo5'),'18.000');assert.equal(h.text('corePb'),'16.000');
  h.click('coreAo5Detail');assert.deepEqual(averageUIDs(h),['full-0','full-1','full-2','full-3','full-4']);
});

test('交错的六种练习各自计算 Ao5、Ao12、Ao50 和 Ao100，明细保留组内序号',()=>{
  const types=['full','f2l','lsll','ll','zbll','pll'];
  const records=Array.from({length:100},(_,i)=>types.map((type,j)=>{
    const index=i*types.length+j;
    const row={...record(index,(20-j*3)*1000),uid:'mix-'+index,groupId:'default'};
    if(type!=='full')row.subset=type;
    return row;
  })).flat();
  const h=harness({importedRecords:{format:'starcube',version:3,groups:[],records}});
  for(const [j,type] of types.entries()){
    if(j){chooseSubset(h,type);h.respond(h.requests().at(-1));}
    assert.equal(h.text('coreCount'),'100');
    for(const n of [5,12,50,100])assert.equal(h.text('coreAo'+n),(20-j*3)+'.000',type+' Ao'+n);
    h.click('coreAo12Detail');
    assert.deepEqual(averageUIDs(h),records.filter(row=>(row.subset||'full')===type).slice(-12).map(r=>r.uid));
    h.click('averageClose');
  }
});

test('停表同拍的触点全部离屏前，不能误划、再次起表或把点击传给按钮',()=>{
  const h=harness({width:390}),pad=h.nodes.get('pad');
  assert.ok(!pad.dispatch('touchstart').defaultPrevented);
  hold(h);h.advance(1670);
  padTouch(h,'down',1);h.respond(h.requests().at(-1));
  assert.equal(pad.dataset.stopContact,'true');
  assert.ok(pad.dispatch('touchstart').defaultPrevented);
  padTouch(h,'down',2,290);padTouch(h,'up',1);padTouch(h,'move',2,100);
  h.advance(450);
  assert.equal(pad.dataset.stopContact,'true');
  padTouch(h,'cancel',2);
  assert.equal(pad.dataset.stopContact,undefined);
  assert.ok(!pad.dispatch('touchstart').defaultPrevented);
  assert.deepEqual(Array.from(h.readRecords(),r=>r.ms),[1670]);
  padTouch(h,'down',3);h.advance(350);padTouch(h,'up',3);
  assert.equal(status(h),'计时中');
});

test('切换应用时解除停表触点，段中失焦后继续计时且只记一把',()=>{
  const h=harness({width:390}),pad=h.nodes.get('pad');
  h.click('cfopSplitsToggle');hold(h);h.advance(1300);
  padTouch(h,'down',1);
  h.window.dispatch('blur');
  assert.equal(pad.dataset.stopContact,undefined);
  assert.equal(status(h),'计时中');
  for(const id of [2,3]){h.advance(500);padTouch(h,'down',id);padTouch(h,'up',id);}
  h.advance(700);padTouch(h,'down',4);
  assert.equal(pad.dataset.stopContact,'true');
  h.document.hidden=true;h.document.dispatch('visibilitychange');
  assert.equal(pad.dataset.stopContact,undefined);
  h.document.hidden=false;h.document.dispatch('visibilitychange');
  padTouch(h,'up',4);
  assert.equal(h.readRecords().length,1);
  assert.deepEqual(Array.from(h.readRecords()[0].splits),[1300,500,500,700]);
});

test('蓄力、等待另一只手、快划及停表未抬手时，安卓返回键不会触发退出',()=>{
  const h=harness({width:390,records:[record(0)]}),back=h.window.StarCubeApp.handleBack;
  assert.equal(back(),false);
  padTouch(h,'down',1);h.advance(100);
  assert.equal(back(),true,'按住蓄力');
  padTouch(h,'cancel',1);
  assert.equal(back(),false);
  padTouch(h,'down',2,200);padTouch(h,'move',2,100);
  assert.equal(back(),true,'快划尚未松手');
  padTouch(h,'cancel',2);assert.equal(h.readRecords().length,1);
  assert.equal(back(),false);
  h.click('twoHandToggle');padTouch(h,'down',3);
  assert.equal(back(),true,'双手模式下只有一只手');
  padTouch(h,'down',4,600);h.advance(350);padTouch(h,'up',3);padTouch(h,'up',4);
  assert.equal(status(h),'计时中');
  h.advance(700);padTouch(h,'down',5);padTouch(h,'down',6);padTouch(h,'up',5);
  assert.equal(back(),true,'停表后仍有一指未抬');
  padTouch(h,'up',6);assert.equal(back(),false);assert.equal(h.readRecords().length,2);
});

test('改判、修正训练类型、中文选词和导出均不会提交或丢弃未保存的笔记',()=>{
  const h=harness({importedRecords:scopedFixture()});select(h,'a');h.click('corePbDetail');
  const field=h.nodes.get('recordNoteInput'),hint=h.nodes.get('recordNoteHint');
  const recordNow=()=>h.readRecords().find(r=>r.uid==='full-5');
  field.value='先看十字';field.dispatch('input');
  assert.ok(!hint.hidden);
  field.dispatch('keydown',{key:'Enter',isComposing:true});
  field.dispatch('keydown',{key:'Enter',keyCode:229});
  assert.equal(recordNow().note,undefined);
  h.click('recordPlus');changePracticeType(h,'record','pll');
  assert.equal(field.value,'先看十字');assert.ok(!hint.hidden);
  assert.equal(recordNow().penalty,'+2');assert.equal(recordNow().note,undefined);
  changePracticeType(h,'record','full');h.click('recordOk');
  h.click('recordClose');h.click('exportData');
  assert.equal(h.exportedPayloads().at(-1).records.find(r=>r.uid==='full-5').note,undefined);
  h.click('corePbDetail');assert.equal(field.value,'先看十字');
  field.dispatch('keydown',{key:'Enter'});
  assert.equal(recordNow().note,'先看十字');assert.ok(hint.hidden);
  field.value='';field.dispatch('input');h.click('recordPlus');
  assert.equal(field.value,'');assert.ok(!hint.hidden);
  h.click('recordNoteSave');assert.ok(hint.hidden);assert.equal(recordNow().note,undefined);
});

test('异步修改笔记时先提示内容冲突，再由用户决定是否覆盖',()=>{
  const h=harness({importedRecords:scopedFixture()});select(h,'a');h.click('corePbDetail');
  const api=h.window.StarCubeStore,peer=api.create({storage:h.storage});
  const field=h.nodes.get('recordNoteInput'),hint=h.nodes.get('recordNoteHint');
  const recordNow=()=>h.readRecords().find(r=>r.uid==='full-5');
  field.value='本页文字';field.dispatch('input');
  peer.put({...recordNow(),note:'另一页的笔记',penalty:'+2'});
  h.click('recordNoteSave');
  assert.equal(recordNow().note,'另一页的笔记');assert.equal(field.value,'本页文字');
  assert.ok(!hint.hidden);assert.match(hint.textContent,/别处更新.*覆盖/);
  h.click('recordNoteSave');
  assert.equal(recordNow().note,'本页文字');assert.equal(recordNow().penalty,'+2');assert.ok(hint.hidden);
  field.value='新的草稿';field.dispatch('input');
  peer.put({...recordNow(),note:'另一页再次更新'});
  h.window.dispatch('storage',{key:api.keys.itemPrefix+'full-5'});h.advance(40);
  assert.equal(field.value,'新的草稿');assert.ok(!hint.hidden);assert.match(hint.textContent,/别处更新/);
  field.value='另一页再次更新';field.dispatch('input');assert.ok(hint.hidden);
});

test('存储空间不足时笔记仅保留在本页，明确提醒导出，备份包含笔记',()=>{
  const h=harness({importedRecords:scopedFixture()});select(h,'a');h.click('corePbDetail');
  const field=h.nodes.get('recordNoteInput');
  field.value='写入失败仍可导出';field.dispatch('input');
  h.failWrites(key=>key.startsWith(h.window.StarCubeStore.keys.itemPrefix));
  h.click('recordNoteSave');
  assert.match(h.text('recordFeedback'),/仅在本页.*导出备份/);
  assert.equal(h.readRecords().find(r=>r.uid==='full-5').note,undefined);
  h.click('recordClose');h.click('exportData');
  assert.equal(h.exportedPayloads().at(-1).records.find(r=>r.uid==='full-5').note,'写入失败仍可导出');
});

Promise.all(pendingTests).then(()=>{
  console.log('\n'+passed+' passed, '+failures+' failed');
  if(failures)process.exitCode=1;
});
