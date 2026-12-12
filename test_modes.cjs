// Run with node test_modes.cjs. Simulate the browser clock and form controls.
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const source = require('node:fs').readFileSync(__dirname+'/web/app.js','utf8');

function browser() {
  const nodes = {};
  const make = () => ({elements:[],style:{},querySelector:make,append(){},focus(){},
    replaceChildren(){},removeAttribute(){},setAttribute(){}});
  const get = key => nodes[key] ??= make();
  let now = 10000, callback, stored;
  const location = {hash:'#challenge'};
  const context = vm.createContext({
    document:{querySelector:get,querySelectorAll:()=>[],createElement:make},
    window:{addEventListener(){},scrollTo(){}}, location,
    localStorage:{getItem:()=>stored,setItem:(key,value)=>stored=value},
    Date:{now:()=>now},crypto,AbortSignal,
    setInterval(fn){callback=fn;return 1;},clearInterval(){callback=null;},
    fetch:async (_,options)=>({ok:true,json:async()=>({
      words:JSON.parse(options.body).words,score:85,closest:[],farthest:[],contributions:Array(10).fill(85),
      matrix:Array.from({length:10},(_,i)=>Array.from({length:10},(_,j)=>Math.abs(i-j)===1 ? .25 : .95))
    })})
  });
  vm.runInContext(source,context);
  const inputs = vm.runInContext('inputs',context);
  return {get,inputs,context,advance(ms){now+=ms;callback?.();}};
}

test('Bridge fixes endpoints, scores only nine links and retains its mode',async()=>{
  const {context,inputs,get} = browser();
  context.setupMode('bridge');
  assert.equal(inputs[0].readOnly,true);
  assert.equal(inputs[9].readOnly,true);
  inputs[1].onpaste({preventDefault(){},clipboardData:{getData:()=> 'water cloud sky star space planet telescope science'}});
  assert.equal(inputs[9].value,'algorithm');
  await context.submitWords(false);
  const record=context.attempts()[0];
  assert.equal(record.score,25);
  assert.equal(record.mode,'bridge');
  context.showResult(record);
  assert.equal(get('#pairCount').textContent,'9 links');
  get('#newPair').onclick();
  assert.notEqual(inputs[0].value,'ocean');
});

test('Reverse preserves the regular score and changes the goal',async()=>{
  const {context,get}=browser();
  context.setupMode('reverse');
  await context.submitWords(false);
  const record=context.attempts()[0];
  assert.equal(record.score,85);
  context.showResult(record);
  assert.match(get('#meaning').textContent,/Lower is better/);
});

test('Speed locks before start, expires incomplete rounds and submits full rounds',async()=>{
  const {context,get,inputs,advance}=browser();
  context.setupMode('speed');
  assert.equal(inputs[0].disabled,true);
  get('#start').onclick();
  assert.equal(inputs[0].disabled,false);
  advance(59000);
  assert.equal(get('#clock').textContent,'1 s');
  advance(1000);
  assert.equal(inputs[0].disabled,true);
  assert.equal(context.attempts().length,0);
  get('#start').onclick();
  inputs.forEach((input,i)=>input.value='word'+i);
  advance(60000);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(context.attempts()[0].mode,'speed');
  assert.equal(inputs[0].disabled,true);
});
