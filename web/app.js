const $ = selector => document.querySelector(selector);
const form = $('form');
const results = $('#resultCard');

const inputs = Array.from({length:10}, (_, i) => {
  const field = document.createElement('div');
  field.innerHTML = `<label><b aria-hidden="true">${String(i+1).padStart(2,'0')}</b>
    <input placeholder="Word ${i+1}" aria-label="Word ${i+1}" aria-describedby="err${i}"
    autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="80"></label>
    <small id="err${i}"></small>`;
  $('#fields').append(field);
  const input = field.querySelector('input');
  input.onpaste = event => {
    if (input.readOnly || (deadline && Date.now() >= deadline)) {
      event.preventDefault();
      return;
    }
    const words = event.clipboardData.getData('text').trim().split(/[\s,;]+/);
    if (words.length < 2) return;
    event.preventDefault();
    const bridge = mode.value === 'bridge';
    const start = bridge && words.length === 8 ? 1 : words.length === 10 ? 0 : i;
    if (words.length + start > (bridge ? 9 : 10)) {
      $('#notice').textContent = bridge ? 'Paste only the eight connecting words.' : 'Paste ten words or fewer.';
      return;
    }
    words.forEach((word,j) => inputs[start+j].value = word);
    inputs[Math.min(9,start+words.length)].focus();
    refresh();
  };
  return input;
});

function refresh() {
  $('#notice').textContent = '';
  inputs.forEach((input,i) => {
    input.removeAttribute('aria-invalid');
    $('#err'+i).textContent = '';
  });
  const count = inputs.filter(input => input.value.trim()).length;
  $('output').value = count + ' / 10';
  $('output').style.background = count === 10 ? 'var(--mint)' : 'white';
}

const originalTitle = $('.intro h1').innerHTML;
const mode = $('#mode');
const modes = {
  classic: ['Classic', 'Pick ten English nouns that are as unrelated to each other as possible.'],
  reverse: ['Reverse Challenge', 'Pick ten different English nouns that are closely related. Aim for a low score.'],
  speed: ['Speed Challenge', 'Enter ten unrelated nouns in 60 seconds. Submit early or let the timer submit them. Leaving the challenge ends the round.'],
  bridge: ['Word Bridge', 'Connect the two fixed words with eight nouns in numbered order. Keep each step small. A lower score is better.']
};
const endpoints = [['ocean','algorithm'],['volcano','nostalgia'],['pyramid','silence'],['telescope','apple']];
let pairIndex = 0;
let deadline = 0;
let interval;
let busy = false;
let round = 0;

function bridgeLinks(matrix) {
  return Array.from({length:9}, (_,i) => matrix[i][i+1]*100);
}

function stopTimer() {
  clearInterval(interval);
  deadline = 0;
}

function controls() {
  const timed = mode.value === 'speed';
  const waiting = timed && !deadline;
  const bridge = mode.value === 'bridge';
  for (const control of form.elements) control.disabled = busy;
  $('#start').hidden = !waiting;
  $('#clock').hidden = !timed;
  $('#newPair').hidden = !bridge;
  $('form .primary').hidden = waiting;
  $('form [type=reset]').hidden = waiting;
  for (const input of inputs) input.disabled = busy || waiting;
}

function setupMode(name, words) {
  round++;
  stopTimer();
  mode.value = name;
  $('#instructions').textContent = modes[name][1];
  if (name === 'classic') $('.intro h1').innerHTML = originalTitle;
  else $('.intro h1').textContent = modes[name][0];
  $('#clock').textContent = '60 s';
  $('#start').textContent = 'Start 60 seconds';
  inputs.forEach((input,i) => {
    input.readOnly = name === 'bridge' && (i===0 || i===9);
    input.value = words?.[i] ?? (input.readOnly ? endpoints[pairIndex][i===0 ? 0 : 1] : '');
  });
  controls();
  refresh();
}

function expire() {
  stopTimer();
  controls();
  $('#clock').textContent = '0 s';
  $('#start').textContent = 'Restart';
  $('#notice').textContent = 'Time is up. Start a new round to try again.';
}

function tick() {
  const remaining = Math.ceil((deadline-Date.now())/1000);
  $('#clock').textContent = Math.max(remaining,0)+' s';
  if (remaining <= 0 && !busy) {
    if (inputs.every(input => input.value.trim())) submitWords(true);
    else expire();
  }
}

$('#start').onclick = () => {
  setupMode('speed');
  deadline = Date.now()+60000;
  interval = setInterval(tick,200);
  controls();
  inputs[0].focus();
};
mode.onchange = () => setupMode(mode.value);
$('#newPair').onclick = () => {
  pairIndex = (pairIndex+1)%endpoints.length;
  setupMode('bridge');
};
form.onreset = event => {
  event.preventDefault();
  if (mode.value === 'speed') {
    inputs.forEach(input => input.value = '');
    refresh();
  } else {
    const values = inputs.map(input => input.readOnly ? input.value : '');
    setupMode(mode.value,values);
  }
  inputs[mode.value === 'bridge' ? 1 : 0].focus();
};
form.onbeforeinput = event => {
  if (deadline && Date.now() >= deadline) event.preventDefault();
};
form.oninput = refresh;
form.onsubmit = event => {
  event.preventDefault();
  submitWords(false);
};

async function submitWords(automatic) {
  if (busy) return;
  const name = mode.value;
  if (name === 'speed' && !automatic && (!deadline || Date.now() >= deadline)) return;
  const ticket = round;
  busy = true;
  controls();
  let saved = false;
  refresh();
  const words = inputs.map(input => input.value.trim());
  const button = $('form .primary');
  const original = button.innerHTML;
  button.textContent = 'Comparing words…';

  let firstError;
  try {
    const response = await fetch('/api/v1/analyze', {
      method:'POST', headers:{'Content-Type':'application/json'},
      body:JSON.stringify({words}), signal:AbortSignal.timeout(10000)
    });
    const data = await response.json();
    if (ticket !== round) return;
    if (response.status === 422) {
      for (const [i,input] of inputs.entries()) {
        if (!data.detail[i]) continue;
        firstError ??= input;
        input.setAttribute('aria-invalid','true');
        $('#err'+i).textContent = data.detail[i];
      }
      $('#notice').textContent = 'Check the highlighted words and try again.';
    } else if (!response.ok) {
      $('#notice').textContent = 'Scoring unavailable. Check the local model setup.';
    } else {
      saveResult(data,name);
      saved = true;
      stopTimer();
    }
  } catch {
    $('#notice').textContent = 'Could not reach Diverge. Check the local server and try again.';
  } finally {
    busy = false;
    controls();
    if (!saved && ticket === round && deadline && Date.now() >= deadline) expire();
    button.innerHTML = original;
    if (currentPage() === 'challenge') firstError?.focus();
  }
};

function showResult(data) {
  const name = data.mode || 'classic';
  const bridge = name === 'bridge';
  $('#resultMode').textContent = modes[name][0];
  $('#pairCount').textContent = bridge ? '9 links' : '45 pairs';
  $('#meaning').textContent = bridge ? 'Average step between consecutive words. Lower is better.' :
    name === 'reverse' ? 'Lower is better. The closer your words are in meaning, the lower the score.' :
    'Higher scores mean more variety. This score can exceed 100.';
  $('#edit').hidden = name === 'speed';
  $('#links').replaceChildren();
  $('#pairs').hidden = bridge;
  if (bridge) {
    bridgeLinks(data.matrix).forEach((value,i) => {
      const row = document.createElement('div');
      const number = document.createElement('b');
      number.textContent = value.toFixed(2);
      row.append(data.words[i]+' → '+data.words[i+1],number);
      $('#links').append(row);
    });
  }
  $('.score').textContent = data.score.toFixed(2);
  $('#pairs').replaceChildren();
  for (const key of ['closest','farthest']) {
    const p = document.createElement('p');
    const heading = document.createElement('strong');
    heading.textContent = key === 'closest' ? 'Closest' : 'Farthest apart';
    const names = data[key].map(({i,j}) => data.words[i]+' + '+data.words[j]);
    p.append(heading,document.createElement('br'),names.join(', '));
    $('#pairs').append(p);
  }
  $('details').open = false;
  $('ol').replaceChildren();
  data.words.map((word,i) => ({word,value:data.contributions[i]}))
    .sort((a,b) => b.value-a.value).forEach(({word,value}) => {
      const row = document.createElement('li');
      const number = document.createElement('b');
      number.textContent = value.toFixed(2);
      row.append(number,word);
      $('ol').append(row);
    });
  results.hidden = false;
  $('#wordList').textContent = data.words.join(' · ');
}

const storageKey = 'diverge.attempts.v1';
let temporary = [];

function attempts() {
  try {
    const records = JSON.parse(localStorage.getItem(storageKey) || '[]');
    return [...temporary, ...records.filter(record =>
      record && typeof record.id === 'string' && Number.isFinite(record.score) &&
      Array.isArray(record.words) && record.words.length === 10 &&
      ['closest','farthest','contributions'].every(key => Array.isArray(record[key])))];
  } catch {
    return temporary;
  }
}

function saveResult({score, words, closest, farthest, contributions, matrix, model, scoring_version}, name) {
  const id = crypto.randomUUID();
  const record = {id, time:Date.now(), mode:name, score, words, closest, farthest, contributions, matrix, model, scoring_version};
  if (name === 'bridge') record.score = bridgeLinks(matrix).reduce((a,b) => a+b,0)/9;
  try {
    localStorage.setItem(storageKey, JSON.stringify([record,...attempts()]));
    temporary = [];
  } catch {
    temporary.unshift(record);
  }
  if (currentPage() === 'challenge') location.hash = 'results/' + id;
}

function showHistory(records) {
  const list = $('#attempts');
  list.replaceChildren();
  $('#clear').hidden = !records.length;
  if (!records.length) list.textContent = 'No attempts yet. Complete a challenge to see it here.';
  for (const record of records) {
    const link = document.createElement('a');
    link.href = '#results/' + record.id;
    const score = document.createElement('b');
    score.textContent = record.score.toFixed(2);
    const label = document.createElement('div');
    const date = document.createElement('small');
    date.textContent = modes[record.mode || 'classic'][0]+' · '+new Date(record.time).toLocaleString();
    label.append(date, record.words.join(' · '));
    link.append(score, label, '→');
    list.append(link);
  }
}

const pages = {home:'Home', challenge:'Challenge', results:'Results', history:'History',
               how:'How it works', about:'About'};
function currentPage() {
  const key = location.hash.slice(1).split('/')[0];
  return Object.hasOwn(pages,key) ? key : 'home';
}

function selected(records) {
  const id = location.hash.split('/')[1];
  return id ? records.find(record => record.id === id) : records[0];
}

function render() {
  const page = currentPage();
  if (page !== 'challenge' && deadline) setupMode('speed');
  for (const section of document.querySelectorAll('[data-page]')) {
    section.hidden = section.dataset.page !== page;
  }
  for (const link of document.querySelectorAll('nav a')) {
    if (link.hash === '#' + page) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
  document.title = pages[page] + ' · Diverge';
  $('#explorer').hidden = true;
  if (page === 'history') showHistory(attempts());
  if (page === 'results') {
    const record = selected(attempts());
    results.hidden = true;
    $('#wordList').textContent = '';
    const status = $('#resultStatus');
    if (record) {
      status.textContent = temporary.includes(record)
        ? 'Browser storage unavailable. This result will disappear on refresh.'
        : new Date(record.time).toLocaleString();
      showResult(record);
      exploreResult(record);
    } else {
      status.textContent = 'No result available. ';
      const start = document.createElement('a');
      start.href = '#challenge';
      start.textContent = 'Start a challenge →';
      status.append(start);
    }
  }
  $('main').focus({preventScroll:true});
  window.scrollTo(0,0);
}

$('#edit').onclick = () => {
  const record = selected(attempts());
  if (!record) return render();
  setupMode(record.mode || 'classic',record.words);
  location.hash = 'challenge';
};
$('#again').onclick = () => {
  const name = selected(attempts())?.mode || 'classic';
  if (name === 'bridge') pairIndex = (pairIndex+1)%endpoints.length;
  setupMode(name);
  location.hash = 'challenge';
};
$('#clear').onclick = () => {
  if (!confirm('Delete all Diverge results from this browser?')) return;
  try {
    localStorage.removeItem(storageKey);
  } catch {
    if (!temporary.length) return alert('Could not clear browser storage.');
  }
  temporary = [];
  setupMode('classic');
  render();
};
setupMode('classic');
window.addEventListener('hashchange', render);
window.addEventListener('storage', event => {
  if ((!event.key || event.key === storageKey) && ['history','results'].includes(currentPage())) render();
});
render();
