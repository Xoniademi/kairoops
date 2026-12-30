'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {solve,parse} = require('./engine');
const demo = require('./examples/demo.json');
const {spawnSync} = require('node:child_process');
const fs = require('node:fs');
const vm = require('node:vm');
let seed = 82731;
function rnd(n) {
  seed = (Math.imul(seed,1664525)+1013904223)>>>0;
  return Math.floor(seed / 2**32 * n);
}
test('input contract rejects invalid files and extra fields',()=>{
  assert.throws(()=>parse('!'));
  assert.throws(()=>solve({...demo,debug:1}));
  assert.throws(()=>solve({}));
  assert.throws(()=>solve(null));
});
test('CLI supports stdin and valid JSON output',()=>{
  const run = input => spawnSync(process.execPath,['cli.js','-'],{input,encoding:'utf8',cwd:__dirname});
  const r = run(JSON.stringify(demo));
  assert.equal(r.status,0);
  assert.deepEqual(JSON.parse(r.stdout),solve(demo));
  const bad = run('{"private_name":42}');
  assert.equal(bad.status,2);
  assert.equal(bad.stdout,'');
  assert.ok(!bad.stderr.includes('private_name'));
});
test('self-contained script runs with stub DOM, refreshes and clears stale results',async()=>{
  const html = fs.readFileSync(__dirname+'/index.html','utf8');
  const elements = new Map();
  const get = id => {
    if (!elements.has(id)) elements.set(id,{style:{},replaceChildren(){this.innerHTML='';},
      focus(){},scrollIntoView(){},click(){},dataset:{i:'1'}});
    return elements.get(id);
  };
  const document = {documentElement:{style:{setProperty(){}}},getElementById:get,
    querySelectorAll:()=>[get('check')],querySelector:()=>get('check'),createElement:get};
  const ctx = vm.createContext({document,TextDecoder,Blob,URL,setTimeout:fn=>fn()});
  vm.runInContext(html.split('<script>')[1].split('</script>')[0],ctx);
  const initial = get('report').innerHTML;
  assert.ok(initial.length>250);
  if (demo.moves) {
    get('maximum').onclick();
    get('check').onchange();
  } else {
    get(demo.orders?'order':'scenario').onchange({target:{value:'2'}});
  }
  assert.notEqual(get('report').innerHTML,initial);
  get('export').onclick();
  get('editor').value = '{}';
  get('editor').oninput();
  get('apply').onclick();
  assert.equal(get('report').innerHTML,'');
  assert.equal(get('export').disabled,true);
  get('file').files=[new Blob([JSON.stringify(demo)])];
  await get('file').onchange();
  assert.equal(get('report').innerHTML,initial);
  get('reset').onclick();
  assert.equal(get('export').disabled,false);
});
test('joint and independent flips plus a prior mismatch',()=>{
  const r=solve(demo);
  assert.deepEqual(r.results.map(x=>x.reason),['both_required','either_sufficient','stable']);
  assert.deepEqual(r.summary,{orders:3,incomplete:0,changed:2,mismatch:1,hindsightOnly:2});
});
test('no hindsight without evidence and no lookahead',()=>{
  const x=structuredClone(demo);
  x.stock.shift();
  const r=solve(x);
  assert.equal(r.summary.incomplete,2);
  assert.equal(r.results[0].then,null);
  assert.equal(r.results[0].evidence.corrected.stock.value,90);
});
test('same effective time uses last known version and equal cutoffs count',()=>{
  const x=structuredClone(demo);
  x.stock = [x.stock[0],{...x.stock[0],recorded:x.orders[0].at,value:85}];
  assert.equal(solve(x).results[0].then,'send');
  x.stock[1].value=84;
  assert.equal(solve(x).results[0].then,'hold');
});
test('rejects future decisions, invalid calendar dates, duplicate versions',()=>{
  assert.throws(()=>solve({...demo,asOf:'2026-12-19T08:00:00Z'}));
  assert.throws(()=>solve({...demo,asOf:'2027-02-30T10:00:00Z'}));
  assert.throws(()=>solve({...demo,stock:demo.stock.concat(demo.stock[0])}));
});
test('10,000 decisions against an independent history scan',()=>{
  const time=n=>new Date(1700000000000+n*1000).toISOString().replace('.000Z','Z');
  for (let batch=0;batch<100;batch++) {
    const history = ()=>Array.from({length:80},(_,i)=>({effective:time(rnd(70)),recorded:time(i),value:rnd(200)}));
    const x={asOf:time(75),stock:history(),reserve:history(),orders:Array.from({length:100},(_,i)=>({
      id:'O'+i,at:time(rnd(76)),units:10,actual:'hold'}))};
    for (const o of solve(x).results) for (const key of ['stock','reserve']) {
      for (const [when,limit] of [['then',o.at],['corrected',x.asOf]]) {
        const valid=x[key].filter(e=>e.effective<=o.at && e.recorded<=limit);
        const pick=valid.sort((a,b)=>b.effective.localeCompare(a.effective)||b.recorded.localeCompare(a.recorded))[0]||null;
        assert.deepEqual(o.evidence[when][key],pick);
      }
    }
  }
});
