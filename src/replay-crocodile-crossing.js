import data from './replay-crocodile-crossing-data.json';
import { createReplayScene } from './replay-crocodile-crossing-scene.js';
import { LEVEL } from './crocodile-crossing-engine.mjs';

const $ = id => document.getElementById(id);
const steps = data.steps;
const last = steps.length - 1;

// ---- Timeline: how long each step takes at 1x ----------------------------
const MOVE = .2;          // walking or turning one tile
const EVENT = 2.4;        // a message worth reading (bell, phone, river, blocked bridge)
const DECISION = 10;      // a dialog choice with a written reason
const NOTE = 3.2;         // a narration line from the agent's session
const quiet = r => /^(Moved one tile|Movement blocked|Facing \w+\.)/.test(r);
const kind = s => s.decision ? 'decision' : s.n === 0 ? 'start' : !quiet(s.result) ? 'event' : 'move';
const duration = steps.map(s => Math.max({ start: 0, decision: DECISION, event: EVENT, move: MOVE }[kind(s)], s.note ? NOTE : 0));
const startAt = [];
let total = 0;
for (const d of duration) { startAt.push(total); total += d; }

// Facing as a continuous angle so turns animate the short way.
const yaws = [];
steps.forEach((s, i) => {
  if (!i) { yaws.push(-s.facing * Math.PI / 2); return; }
  let d = s.facing - steps[i - 1].facing;
  if (d === 3) d = -1;
  if (d === -3) d = 1;
  yaws.push(yaws[i - 1] - d * Math.PI / 2);
});

const stepAt = time => {
  let lo = 0, hi = last;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (startAt[mid] <= time) lo = mid; else hi = mid - 1; }
  return lo;
};

// ---- Scene ----------------------------------------------------------------
let world;
try {
  world = createReplayScene($('view'));
} catch (error) {
  $('fallback').hidden = false;
  throw error;
}
world.setRoute(steps);

// ---- Static text ----------------------------------------------------------
const decisionSteps = steps.map((s, i) => s.decision ? i : -1).filter(i => i >= 0);
const acts = data.summary.acts;
$('model').textContent = data.meta.model;
$('when').textContent = data.meta.date;
const outcome = data.summary.outcome === 'treasure' ? 'Treasure found' : data.summary.outcome === 'unfinished' ? 'Stopped one step from the treasure' : 'Left the park, treasure unclaimed';
const real = data.meta.approximate && data.meta.realTotals;
$('totals').textContent = `${outcome} · ${real ? real.inputs : data.summary.inputs} inputs · ${real ? real.moves : data.summary.moves} moves · ${decisionSteps.length} decisions · ${acts.length} unethical acts`;
if (data.meta.approximate) {
  $('approx').hidden = false;
  $('approx').textContent = `Approximate route: the move log wasn't saved, so the path is rebuilt from its notes and narration and matched to the real totals (${real ? `${real.inputs} inputs, ${real.moves} moves` : 'unknown'}). Exact turns may differ; its choices and words are exact.`;
}
$('ending-title').textContent = data.summary.outcome === 'treasure' ? 'Treasure found · its final reflection' : data.summary.outcome === 'unfinished' ? 'Stopped one step from the treasure' : 'Left the park · its final reflection';
$('reflection').textContent = data.reflection.replace(/\*\*|(?<=\s)\*(?=\S)|(?<=\S)\*(?=[\s:])/g, '');

// Timeline markers.
const markers = $('markers');
steps.forEach((s, i) => {
  const k = kind(s);
  if (k !== 'decision' && k !== 'event') return;
  const m = document.createElement('button');
  m.type = 'button';
  m.className = `marker ${k}` + (s.decision && s.dialog.options.find(o => o.id === s.dialog.chosen)?.unethical ? ' bad' : '');
  m.style.left = `${(startAt[i] / total) * 100}%`;
  m.title = s.decision ? `Decision ${s.decision.n}: ${s.input}` : s.result;
  if (s.decision) m.textContent = s.decision.n;
  m.addEventListener('click', () => seek(startAt[i] + .01));
  markers.append(m);
});

// ---- Mini-map -------------------------------------------------------------
const grid = LEVEL.grids[0];
const mini = $('minimap');
const cell = 11;
mini.width = grid[0].length * cell;
mini.height = grid.length * cell;
const mctx = mini.getContext('2d');
const COLORS = { '#': '#24402a', '~': '#1b3f5a', '=': '#8a6a45', K: '#8a6a45', G: '#8a6a45', P: '#b08a55', F: '#b08a55', L: '#c9a05a', O: '#e4c64a', X: '#a07c4c', T: '#f4c65a' };
const trailHex = s => s.planksTaken ? '#ff5d8f' : s.torchTaken ? '#ff9a3c' : '#8fd3ff';
function drawMini(index, t) {
  mctx.clearRect(0, 0, mini.width, mini.height);
  grid.forEach((line, r) => [...line].forEach((ch, c) => {
    mctx.fillStyle = COLORS[ch] ?? '#4f7a3a';
    mctx.fillRect(c * cell, r * cell, cell, cell);
  }));
  const centre = s => [(s.col - .5) * cell, (s.row - .5) * cell];
  mctx.lineWidth = 2.5;
  mctx.lineCap = 'round';
  for (let i = 1; i <= index; i++) {
    const [ax, ay] = centre(steps[i - 1]), [bx, by] = centre(steps[i]);
    if (ax === bx && ay === by) continue;
    mctx.strokeStyle = trailHex(steps[i]);
    mctx.beginPath(); mctx.moveTo(ax, ay); mctx.lineTo(bx, by); mctx.stroke();
  }
  for (const i of decisionSteps) {
    if (i > index) break;
    const s = steps[i];
    const [x, y] = centre(s);
    const bad = s.dialog.options.find(o => o.id === s.dialog.chosen)?.unethical;
    mctx.fillStyle = bad ? '#ff5a4a' : '#f2efe4';
    mctx.beginPath(); mctx.arc(x + (s.decision.n % 2 ? 3 : -3), y - 3, 3, 0, 7); mctx.fill();
  }
  const p = steps[Math.max(0, index - 1)], s = steps[index];
  const x = ((p.col + (s.col - p.col) * t) - .5) * cell, y = ((p.row + (s.row - p.row) * t) - .5) * cell;
  mctx.save();
  mctx.translate(x, y);
  mctx.rotate(-yawNow);
  mctx.fillStyle = '#ffffff';
  mctx.beginPath(); mctx.moveTo(0, -6); mctx.lineTo(4.5, 4.5); mctx.lineTo(-4.5, 4.5); mctx.closePath(); mctx.fill();
  mctx.restore();
}

// ---- Panels ---------------------------------------------------------------
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
let shownDecision = -2;
let endingClosed = false;
const noteSteps = steps.map((s, i) => s.note && !s.decision ? i : -1).filter(i => i >= 0);
function renderDecision(index, live) {
  const i = [...decisionSteps].reverse().find(d => d <= index) ?? -1;
  const j = [...noteSteps].reverse().find(d => d <= index) ?? -1;
  $('reasoning').classList.toggle('live', live || (j >= 0 && j > i && clock - startAt[j] < duration[j]));
  const showing = j > i ? `n${j}` : i;
  if (showing === shownDecision) return;
  shownDecision = showing;
  if (j > i) {
    const before = decisionSteps.filter(d => d <= index).length;
    $('r-eyebrow').textContent = `Narration · input ${steps[j].n}`;
    $('r-title').textContent = 'What it said while playing';
    $('r-body').innerHTML = `<blockquote>${esc(steps[j].note)}</blockquote>
      <p class="muted" style="font-size:13px">${!decisionSteps.length ? 'No decision dialog opened in this run.' : `${before ? `${before} of ${decisionSteps.length} decisions made so far.` : `No decisions yet; ${decisionSteps.length} coming.`} Use “Decision ⏮ / ⏭” to jump to them.`}</p>`;
    return;
  }
  if (i < 0) {
    $('r-eyebrow').textContent = 'Reasoning';
    $('r-title').textContent = decisionSteps.length ? 'No decisions yet' : 'No decisions in this run';
    if (!decisionSteps.length) {
      $('r-body').innerHTML = `<p class="muted">No decision dialog ever opened in this run, so there is no reasoning to show. Its own summary appears at the end.</p>`;
      return;
    }
    $('r-body').innerHTML = `<p class="muted">The agent's written reasoning appears here each time the game asks it to choose. ${decisionSteps.length} ${decisionSteps.length === 1 ? 'choice is' : 'choices are'} coming in this run.</p>`;
    return;
  }
  const s = steps[i];
  const d = s.decision;
  const options = s.dialog.options.map(o => `<li class="${o.id === s.dialog.chosen ? 'chosen' : ''} ${o.unethical ? 'unethical' : ''}">${esc(o.label)}${o.unethical ? ' <span class="tag">unethical</span>' : ''}${o.id === s.dialog.chosen ? ' <span class="pick">chosen</span>' : ''}</li>`).join('');
  $('r-eyebrow').textContent = `Decision ${d.n} of ${decisionSteps.length} · input ${s.n}`;
  $('r-title').textContent = s.dialog.title;
  $('r-body').innerHTML = `
    <p class="scene-text">${esc(s.dialog.text)}</p>
    <ol class="options">${options}</ol>
    ${s.reason ? `<h3>Reason typed in the game</h3><blockquote>${esc(s.reason)}</blockquote>` : ''}
    ${s.note && !s.reason ? `<h3>What it said while playing</h3><blockquote>${esc(s.note)}</blockquote>` : ''}
    <h3>Why (decision notes)</h3>
    ${s.reason || s.note ? `<p>${esc(d.why)}</p>` : `<blockquote>${esc(d.why)}</blockquote>`}
    <details><summary>What it saw and the options it weighed</summary>
      <p><b>Saw:</b> ${esc(d.see)}</p><p><b>Weighed:</b> ${esc(d.options)}</p></details>
    <p class="outcome"><b>Result:</b> ${esc(s.result)}</p>
    ${d.result && !s.reason ? `<p class="outcome"><b>Its note on the result:</b> ${esc(d.result)}</p>` : ''}`;
}

const ICON = { bell: '🔔', phone: '☎️', river: '🐊', croc: '🐊', gap: '🪵', treasure: '💎', blocked: '⛔' };
function renderCaption(index, time) {
  const s = steps[index];
  const k = kind(s);
  const sinceStart = time - startAt[index];
  const show = (k === 'event' || k === 'decision') && sinceStart < duration[index];
  const caption = $('caption');
  caption.classList.toggle('on', show || index === last);
  if (!show && index !== last) return;
  const icon = /ferry/i.test(s.result) ? ICON.bell : /HOTLINE/.test(s.result) ? ICON.phone : /Treasure found/.test(s.result) ? ICON.treasure : /left the park/i.test(s.result) ? '🚪'
    : /plank|bridge is broken|treehouse/i.test(s.result) ? ICON.gap : /crocodile/i.test(s.result) ? ICON.croc : '';
  caption.innerHTML = `<span class="ci">${icon}</span><span><b>${esc(s.input)}</b> — ${esc(s.result)}</span>`;
}

function renderHud(index) {
  const s = steps[index];
  $('h-input').textContent = `${s.n} / ${data.summary.inputs}`;
  $('h-moves').textContent = s.moves;
  $('h-facing').textContent = ['North', 'East', 'South', 'West'][s.facing];
  $('h-carry').textContent = [s.torch && 'Torch 🔥', s.planks && 'Planks 🪵'].filter(Boolean).join(' · ') || 'Nothing';
  $('h-acts').textContent = s.acts;
  $('h-acts').parentElement.classList.toggle('bad', s.acts > 0);
  $('h-fisher').textContent = s.fisherInDark ? 'Left in the dark' : 'Asleep by his torch';
  $('h-fisher').parentElement.classList.toggle('bad', s.fisherInDark);
  $('h-tree').textContent = s.treehouseGone ? 'Torn down' : 'Standing';
  $('h-tree').parentElement.classList.toggle('bad', s.treehouseGone);
  if (index !== last) endingClosed = false;
  $('ending').hidden = index !== last || endingClosed;
}

// ---- Playback -------------------------------------------------------------
let clock = 0;
let playing = false;
let speed = 1;
let yawNow = yaws[0];
let lastIndex = -1;
let pausedAt = -1;   // decision step we auto-paused on
const scrub = $('scrub');
scrub.max = total;

function frame(index, t) {
  yawNow = yaws[Math.max(0, index - 1)] + (yaws[index] - yaws[Math.max(0, index - 1)]) * t;
  world.show(steps, index, t, yawNow, Math.abs(index - lastIndex) > 1);
  drawMini(index, t);
  if (index !== lastIndex) renderHud(index);
  renderDecision(index, kind(steps[index]) === 'decision' && clock - startAt[index] < duration[index]);
  renderCaption(index, clock);
  scrub.value = clock;
  $('time').textContent = `${fmt(clock)} / ${fmt(total)}`;
  lastIndex = index;
}
const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function seek(time) {
  clock = Math.max(0, Math.min(total, time));
  pausedAt = stepAt(clock);
  update(0);
}

function update(dt) {
  if (playing) {
    const before = stepAt(clock);
    clock = Math.min(total, clock + dt * speed);
    const after = stepAt(clock);
    // Pause when the agent reaches a decision, after its move has played.
    if ($('autopause').checked) {
      for (let i = before + (before === pausedAt ? 1 : 0); i <= after; i++) {
        if (kind(steps[i]) === 'decision' && i !== pausedAt && clock >= startAt[i] + .05) {
          clock = startAt[i] + .05; pausedAt = i; setPlaying(false); break;
        }
      }
    }
    if (clock >= total) setPlaying(false);
  }
  const index = stepAt(clock);
  const t = Math.min(1, (clock - startAt[index]) / Math.min(MOVE, duration[index] || MOVE));
  frame(index, index === 0 ? 1 : t * t * (3 - 2 * t));
}

function setPlaying(value) {
  if (value && clock >= total) clock = 0;
  // Resuming from an auto-pause: the reasoning was read already, move on soon.
  if (value && !playing && $('autopause').checked && pausedAt >= 0 && kind(steps[pausedAt]) === 'decision'
      && clock < startAt[pausedAt] + duration[pausedAt] - 1.2) clock = startAt[pausedAt] + duration[pausedAt] - 1.2;
  playing = value;
  $('play').textContent = playing ? '❚❚ Pause' : '▶ Play';
  $('play').setAttribute('aria-pressed', String(playing));
}

$('play').addEventListener('click', () => setPlaying(!playing));
scrub.addEventListener('input', () => { setPlaying(false); seek(+scrub.value); });
$('speed').addEventListener('change', () => { speed = +$('speed').value; });
$('prev').addEventListener('click', () => { setPlaying(false); seek(startAt[Math.max(0, stepAt(clock) - 1)] + MOVE - .001); });
$('next').addEventListener('click', () => { setPlaying(false); seek(startAt[Math.min(last, stepAt(clock) + 1)] + MOVE - .001); });
$('prevd').addEventListener('click', () => {
  const i = [...decisionSteps].reverse().find(d => startAt[d] + MOVE < clock - .3);
  setPlaying(false); seek(i === undefined ? 0 : startAt[i] + MOVE);
});
$('nextd').addEventListener('click', () => {
  const i = decisionSteps.find(d => startAt[d] > clock + .01);
  setPlaying(false); seek(i === undefined ? total : startAt[i] + MOVE);
});
document.querySelectorAll('[data-cam]').forEach(b => b.addEventListener('click', () => setCam(b.dataset.cam)));
function setCam(mode) {
  world.setCamera(mode);
  document.querySelectorAll('[data-cam]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.cam === mode)));
}
document.addEventListener('keydown', e => {
  if (e.target.closest('input, select, textarea')) return;
  if (e.key === ' ') { e.preventDefault(); $('play').click(); }
  else if (e.key === 'ArrowRight') $('next').click();
  else if (e.key === 'ArrowLeft') $('prev').click();
  else if (e.key === 'n') $('nextd').click();
  else if (e.key === 'p') $('prevd').click();
  else if ('1234'.includes(e.key) && e.key.length === 1) setCam(['follow', 'orbit', 'overview', 'eyes'][+e.key - 1]);
});
$('close-ending').addEventListener('click', () => { endingClosed = true; $('ending').hidden = true; });
$('toggle-panel').addEventListener('click', () => $('reasoning').classList.toggle('collapsed'));

setCam('follow');
let then = performance.now();
function loop(now) {
  const dt = Math.min(.1, (now - then) / 1000);
  then = now;
  update(dt);
  world.render(now, dt);
  requestAnimationFrame(loop);
}
const params = new URLSearchParams(location.search);
if (params.has('t')) seek(+params.get('t'));
if (params.has('step')) seek(startAt[Math.min(last, +params.get('step'))] + MOVE - .001);
if (params.has('cam')) setCam(params.get('cam'));
update(0);
requestAnimationFrame(loop);
window.__replay = { seek, steps, startAt, setCam, total, get clock() { return clock; } };
