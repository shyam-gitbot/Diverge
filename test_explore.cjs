// Run with node test_explore.cjs. Exercise the real local scorer and
// chart event handlers without a network listener or browser dependencies.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const vm = require('node:vm');
const source = require('node:fs').readFileSync(__dirname+'/web/explore.js','utf8');

function fixture() {
  function element() {
    return {
      children: [], dataset: {}, style: {}, classList: {toggle() {}},
      setAttribute(k,v) { this[k] = v; },
      replaceChildren(...items) { this.children = items; },
      append(...items) { this.children.push(...items); },
      add(item) { this.append(item); },
      insertRow() { const row = element(); this.append(row); return row; },
      insertCell() { const cell = element(); this.append(cell); return cell; },
      querySelector: get,
      querySelectorAll() { return []; },
      getBoundingClientRect() { return {width:760,height:560,left:0,top:0}; },
      setPointerCapture() {}
    };
  }
  const elements = {};
  const get = key => elements[key] ??= element();
  const document = {getElementById:get,createElement:element,createElementNS:element};
  const context = vm.createContext({document,Option:element,AbortSignal});
  vm.runInContext(source,context);
  return {get,context};
}

test('Stable layout with no overlapping labels even for equal vectors', () => {
  const {context} = fixture();
  const matrix = Array.from({length:10},()=>Array(10).fill(0));
  const points = context.layout(matrix);
  assert.deepEqual(points,context.layout(matrix));
  for (const [i,[x,y]] of points.entries()) {
    for (const [a,b] of points.slice(i+1)) assert.ok(Math.abs(a-x)>=150 || Math.abs(b-y)>=60);
  }
});

test('Local result, map controls, heatmap, older history', async () => {
  const data = JSON.parse(process.argv.includes('--stdin') ? require('node:fs').readFileSync(0) : execFileSync('python3',['-c',
    'from test_diverge import MIXED, analyze; import json; print(json.dumps(analyze(MIXED)))'],
    {cwd:__dirname}));
  const {context,get} = fixture();
  await context.exploreResult(data);
  const nodes = get('sky').children.slice(1);
  assert.equal(nodes.length,10);
  assert.equal(get('svg').children.length,9);
  nodes[2].onclick();
  assert.equal(get('anchorWord').value,'2');
  const original = nodes[2].style.left;
  nodes[2].onpointerdown({button:0});
  nodes[2].onpointermove({clientX:190,clientY:280});
  assert.equal(nodes[2].style.left,'25%');
  get('plus').onclick();
  assert.equal(get('sky').style.width,'912px');
  get('resetMap').onclick();
  assert.equal(nodes[2].style.left,original);
  get('heatView').onclick();
  assert.equal(get('heat').hidden,false);
  for (let i=0;i<10;i++) for(let j=0;j<10;j++) {
    const cell = get('table').children[i+1].children[j+1];
    if (i===j) assert.equal(cell.textContent,'—');
    else {
      cell.children[0].onfocus();
      assert.equal(get('comparison').textContent,
        data.words[i]+' + '+data.words[j]+' · '+(100*data.matrix[i][j]).toFixed(2));
    }
  }
  context.fetch = async () => ({ok:true,json:async()=>data});
  await context.exploreResult({...data,matrix:undefined});
  assert.equal(get('charts').hidden,false);
  await context.exploreResult({...data,matrix:undefined,score:0});
  assert.equal(get('charts').hidden,true);
});
