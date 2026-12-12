// Metric multidimensional scaling. Each iteration averages the ideal placement
// relative to every other point. Keep the lowest error of eight seeded starts.
function project(matrix) {
  let best, lowest = Infinity, seed = 19;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let start = 0; start < 8; start++) {
    let points = matrix.map(() => [random(), random()]);
    for (let step = 0; step < 120; step++) {
      points = points.map(([x,y], i) => {
        let a = 0, b = 0;
        points.forEach(([u,v], j) => {
          const ratio = matrix[i][j] / Math.max(1e-9, Math.hypot(x-u,y-v));
          a += (x-u)*ratio;
          b += (y-v)*ratio;
        });
        return [a/points.length,b/points.length];
      });
    }
    let error = 0;
    points.forEach(([x,y],i) => points.forEach(([u,v],j) => {
      error += (Math.hypot(x-u,y-v)-matrix[i][j])**2;
    }));
    if (error < lowest) {
      lowest = error;
      best = points;
    }
  }
  return best;
}

function layout(matrix) {
  const points = project(matrix);
  const bounds = [0,1].map(axis => {
    const values = points.map(p => p[axis]);
    return [Math.min(...values),Math.max(...values)];
  });
  const scale = Math.min(...bounds.map(([a,b],k) => (k ? 470 : 600)/Math.max(b-a,0.001)));
  const placed = [];
  // Reserve room for labels, moving crowded points to the nearest free slot.
  for (const point of points) {
    const [x,y] = point.map((v,k) => (k ? 280 : 380) + (v-(bounds[k][0]+bounds[k][1])/2)*scale);
    let best, distance = Infinity;
    for (let u=80;u<=680;u+=10) for (let v=40;v<=520;v+=10) {
      const d = (x-u)**2+(y-v)**2;
      if (d < distance && placed.every(([a,b]) => Math.abs(a-u)>=150 || Math.abs(b-v)>=60)) {
        best = [u,v];
        distance = d;
      }
    }
    placed.push(best);
  }
  return placed;
}

let chartVersion = 0;
async function exploreResult(record) {
  const version = ++chartVersion;
  const get = id => document.getElementById(id);
  const {words} = record;
  let {matrix} = record;
  get('explorer').hidden = false;
  get('charts').hidden = true;
  get('jump').onclick = () => {
    get('explorer').querySelector('h2').focus();
    get('explorer').scrollIntoView();
  };
  const message = get('chartMessage');
  message.textContent = '';
  if (!matrix) {
    message.textContent = 'Rebuilding the connections for this older result…';
    try {
      const response = await fetch('/api/v1/analyze', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({words}), signal:AbortSignal.timeout(10000)
      });
      const data = await response.json();
      if (version !== chartVersion) return;
      if (!response.ok || data.model !== record.model || data.scoring_version !== record.scoring_version ||
          Math.abs(data.score-record.score)>1e-8) throw new Error();
      matrix = data.matrix;
    } catch {
      if (version === chartVersion) message.textContent = 'Connections unavailable for this attempt. Your original score is preserved. Try scoring the words again.';
      return;
    }
  }
  message.textContent = '';
  get('charts').hidden = false;
  const sky = get('sky'), lines = sky.querySelector('svg'), viewport = get('viewport');
  const select = get('anchorWord'), table = get('heat').querySelector('table');
  const element = (tag,text) => {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
  };
  const value = (i,j) => (100*matrix[i][j]).toFixed(2);
  const order = i => words.map((_,j)=>j).filter(j=>i!==j).sort((a,b)=>matrix[i][a]-matrix[i][b]);
  let positions = layout(matrix), anchor = record.closest[0].i, partner = order(anchor)[0];
  sky.replaceChildren(lines);
  select.replaceChildren();
  const nodes = words.map((word,i) => {
    select.add(new Option(word,i));
    const node = element('button',word);
    node.title = word;
    node.onclick = () => choose(i);
    node.onpointerdown = event => {
      if (event.button !== 0) return;
      node.setPointerCapture(event.pointerId);
      node.onpointermove = move => {
        const rect = sky.getBoundingClientRect();
        positions[i] = [
          Math.max(80,Math.min(680,(move.clientX-rect.left)*760/rect.width)),
          Math.max(36,Math.min(524,(move.clientY-rect.top)*560/rect.height))
        ];
        draw();
      };
      node.onlostpointercapture = () => { node.onpointermove = null; };
    };
    sky.append(node);
    return node;
  });

  function draw() {
    lines.replaceChildren();
    nodes.forEach((node,i) => {
      const [x,y] = positions[i];
      node.style.left = x/760*100+'%';
      node.style.top = y/560*100+'%';
      node.setAttribute('aria-pressed',i===anchor);
      node.classList.toggle('partner',i===partner);
      if (i===anchor) return;
      const line = document.createElementNS('http://www.w3.org/2000/svg','line');
      const [x1,y1] = positions[anchor];
      for (const [key,v] of Object.entries({x1,y1,x2:x,y2:y})) line.setAttribute(key,v);
      line.classList.toggle('active',i===partner);
      lines.append(line);
    });
  }

  function compare(j) {
    partner = j;
    get('comparison').textContent = words[anchor]+' + '+words[j]+' · '+value(anchor,j);
    for (const button of get('neighbours').children) button.setAttribute('aria-pressed',+button.dataset.index===j);
    for (const cell of table.querySelectorAll('button')) {
      cell.classList.toggle('picked',+cell.dataset.row===anchor && +cell.dataset.col===j);
    }
    draw();
  }

  function choose(i,j=order(i)[0]) {
    anchor = i;
    select.value = String(i);
    const list = get('neighbours');
    list.replaceChildren();
    for (const k of order(i)) {
      const button = element('button',words[k]);
      button.append(element('b',value(i,k)));
      button.dataset.index = k;
      button.onclick = () => compare(k);
      list.append(button);
    }
    compare(j);
  }

  table.replaceChildren();
  const header = table.insertRow();
  header.append(element('th','Word'));
  words.forEach(word => {
    const th = element('th',word);
    th.scope = 'col';
    header.append(th);
  });
  words.forEach((word,i) => {
    const row = table.insertRow();
    const th = element('th',word);
    th.scope = 'row';
    row.append(th);
    words.forEach((other,j) => {
      const cell = row.insertCell();
      if (i===j) {
        cell.textContent = '—';
        return;
      }
      const button = element('button',Math.round(matrix[i][j]*100));
      button.dataset.row = i;
      button.dataset.col = j;
      button.setAttribute('aria-label',word+' and '+other+', distance '+value(i,j));
      button.style.background = heatColor(matrix[i][j]);
      button.onfocus = button.onclick = button.onmouseenter = () => choose(i,j);
      cell.append(button);
    });
  });

  select.onchange = () => choose(+select.value);
  function view(map) {
    get('universe').hidden = !map;
    get('heat').hidden = map;
    get('mapView').setAttribute('aria-pressed',map);
    get('heatView').setAttribute('aria-pressed',!map);
  }
  get('mapView').onclick = () => view(true);
  get('heatView').onclick = () => view(false);
  let zoom = 1;
  function resize(next) {
    zoom = Math.max(0.6,Math.min(2,next));
    sky.style.width = Math.round(760*zoom)+'px';
    get('minus').disabled = zoom <= 0.6;
    get('plus').disabled = zoom >= 2;
    viewport.scrollLeft = positions[anchor][0]*zoom-viewport.clientWidth/2;
    viewport.scrollTop = positions[anchor][1]*zoom-viewport.clientHeight/2;
  }
  get('plus').onclick = () => resize(zoom+0.2);
  get('minus').onclick = () => resize(zoom-0.2);
  get('resetMap').onclick = () => {
    positions = layout(matrix);
    draw();
    resize(1);
  };
  view(true);
  choose(anchor);
  resize(1);
}

function heatColor(d) {
  const stops = [[83,213,195],[255,229,102],[255,137,139],[188,154,250],[143,173,255]];
  const n = Math.min(3,Math.floor(d*2));
  return 'rgb('+stops[n].map((v,k)=>Math.round(v+(stops[n+1][k]-v)*(d*2-n))).join(',')+')';
}
