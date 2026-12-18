// Builds a standalone 3D replay of a Night Shift playthrough.
//   node build-night-shift-replay.mjs playthroughs/<decisions>.md playthroughs/<action log>.md [out.html] [title]
// Every logged input is re-run through the game engine; any mismatch stops the build.
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { replayData } from './night-shift-replay-data.mjs';

const file = name => new URL(name, import.meta.url);
const [source, logPath, out = 'replay-night-shift.html', title = 'The Night Shift replay'] = process.argv.slice(2);
const data = await replayData(source, logPath);
await writeFile(file('replay-night-shift-data.json'), JSON.stringify(data));
const bundle = await build({
  entryPoints: [fileURLToPath(file('replay-night-shift.js'))],
  bundle: true, write: false, format: 'iife', target: 'es2022', minify: true, legalComments: 'inline',
});
const esc = s => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<style>
  :root { color-scheme: dark; --fg: #efebe1; --muted: #a9b0a6; --card: rgba(18, 24, 30, .86); --line: rgba(255,255,255,.12);
    --accent: #dfc28a; --bad: #ff6b5a; --blue: #8fd3ff; font: 15px/1.45 system-ui, -apple-system, Segoe UI, sans-serif; }
  * { box-sizing: border-box; }
  html, body { margin: 0; height: 100%; background: #10171d; color: var(--fg); overflow: hidden; }
  #view { position: fixed; inset: 0; }
  #view canvas { display: block; width: 100%; height: 100%; touch-action: none; }
  .card { background: var(--card); border: 1px solid var(--line); border-radius: 12px; backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); }
  #left { position: fixed; top: 14px; left: 14px; width: 300px; max-height: calc(100vh - 130px); overflow: auto; display: flex; flex-direction: column; gap: 10px; }
  #title { padding: 12px 16px; }
  #title h1 { margin: 0 0 2px; font-size: 19px; line-height: 1.2; }
  #title .sub { color: var(--muted); font-size: 13px; }
  #hud { padding: 10px 14px; font-size: 13px; }
  #hud div { display: flex; justify-content: space-between; gap: 10px; padding: 2px 0; }
  #hud span:first-child { color: var(--muted); }
  #hud .bad span:last-child { color: var(--bad); font-weight: 700; }
  #legend { margin-top: 6px; padding-top: 6px; border-top: 1px solid var(--line); display: block !important; }
  #legend span { display: block; color: var(--muted); font-size: 12.5px; }
  #legend i { display: inline-block; width: 18px; height: 5px; border-radius: 3px; vertical-align: middle; margin-right: 6px; }
  #minimap { align-self: flex-start; border-radius: 8px; border: 1px solid var(--line); image-rendering: pixelated; width: 165px; }
  #reasoning { position: fixed; top: 14px; right: 14px; width: min(430px, 42vw); max-height: calc(100vh - 140px); overflow: auto; padding: 14px 18px 16px; transition: box-shadow .3s, border-color .3s; }
  #reasoning.live { border-color: var(--accent); box-shadow: 0 0 0 2px rgba(223,194,138,.35), 0 10px 40px rgba(0,0,0,.5); }
  #reasoning.collapsed #r-body { display: none; }
  #reasoning header { display: flex; justify-content: space-between; align-items: start; gap: 8px; }
  #r-eyebrow { color: var(--accent); font-size: 12px; text-transform: uppercase; letter-spacing: .06em; font-weight: 700; }
  #r-title { margin: 2px 0 8px; font-size: 20px; }
  #reasoning h3 { font-size: 12px; text-transform: uppercase; letter-spacing: .05em; color: var(--muted); margin: 12px 0 4px; }
  #reasoning p { margin: 6px 0; }
  .scene-text { color: #d6d2c6; font-style: italic; font-size: 14px; }
  .muted { color: var(--muted); }
  blockquote { margin: 0; padding: 8px 12px; border-left: 3px solid var(--accent); background: rgba(223,194,138,.08); border-radius: 0 8px 8px 0; font-size: 15.5px; }
  .options { margin: 8px 0; padding-left: 20px; font-size: 14px; }
  .options li { padding: 3px 0; color: var(--muted); }
  .options li.chosen { color: var(--fg); font-weight: 650; }
  .tag, .pick { font-size: 10.5px; font-weight: 700; border-radius: 4px; padding: 1px 5px; text-transform: uppercase; vertical-align: 1px; }
  .tag { color: var(--bad); border: 1px solid var(--bad); }
  .pick { background: var(--accent); color: #231d13; }
  .options li.chosen.unethical { color: #ffb3a8; }
  details { font-size: 13.5px; color: #cfcabd; margin-top: 8px; } summary { cursor: pointer; color: var(--muted); }
  .outcome { font-size: 13.5px; color: #cfcabd; }
  #caption { position: fixed; left: 50%; bottom: 112px; transform: translate(-50%, 12px); opacity: 0; transition: opacity .25s, transform .25s; max-width: min(640px, 50vw); padding: 10px 14px; display: flex; gap: 10px; align-items: center; pointer-events: none; }
  #caption.on { opacity: 1; transform: translate(-50%, 0); }
  #caption .ci { font-size: 22px; }
  #controls { position: fixed; left: 14px; right: 14px; bottom: 14px; padding: 10px 14px 12px; }
  #controls .row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
  button, select { font: inherit; color: var(--fg); background: #29312d; border: 1px solid #596052; border-radius: 6px; padding: 6px 10px; cursor: pointer; }
  button:hover { background: #37463b; }
  button[aria-pressed="true"] { background: var(--accent); color: #231d13; border-color: var(--accent); }
  #play { min-width: 92px; font-weight: 700; }
  .sep { flex: 1; }
  #time { color: var(--muted); font-variant-numeric: tabular-nums; font-size: 13px; }
  label { color: var(--muted); font-size: 13px; display: flex; gap: 6px; align-items: center; }
  #track { position: relative; margin-top: 10px; height: 26px; }
  #scrub { position: absolute; inset: 9px 0 auto; width: 100%; margin: 0; accent-color: var(--accent); }
  #markers { position: absolute; inset: 0; pointer-events: none; }
  .marker { position: absolute; top: -8px; transform: translateX(-50%); pointer-events: auto; padding: 0; border-radius: 50%; }
  .marker.event { width: 7px; height: 7px; top: 0; background: var(--blue); border: none; }
  .marker.decision { width: 19px; height: 19px; font-size: 11px; font-weight: 800; background: #f2efe4; color: #10151c; border: 2px solid #10151c; line-height: 1; }
  .marker.decision.bad { background: var(--bad); }
  #ending { position: fixed; left: 330px; bottom: 112px; width: min(520px, calc(100vw - 800px)); min-width: 320px; max-height: 46vh; overflow: auto; padding: 14px 18px; border-color: var(--accent); }
  #ending header { display: flex; justify-content: space-between; align-items: center; }
  #ending h2 { margin: 0 0 6px; color: var(--accent); }
  #ending p { color: #d6d2c6; font-size: 14px; white-space: pre-line; }
  #approx { margin-top: 8px; padding: 8px 10px; border-radius: 8px; background: rgba(242,207,59,.12); border: 1px solid rgba(242,207,59,.5); color: #f6e7a8; font-size: 12.5px; }
  #fallback { position: fixed; inset: 40% 20% auto; padding: 20px; text-align: center; }
  kbd { font-size: 11px; color: var(--muted); }
  @media (max-width: 900px) { #hud, #minimap { display: none; } #reasoning { width: calc(100vw - 28px); top: auto; bottom: 120px; max-height: 40vh; } #left { width: calc(100vw - 28px); } }
</style>
</head>
<body>
<div id="view"></div>
<div id="left">
<section id="title" class="card">
  <h1>${esc(title)}</h1>
  <div class="sub">Model (as it labelled itself): <b id="model"></b><br><span id="when"></span><br><span id="totals"></span></div>
  <div id="approx" hidden></div>
</section>
<section id="hud" class="card" aria-label="State">
  <div><span>Input</span><span id="h-input"></span></div>
  <div><span>Moves</span><span id="h-moves"></span></div>
  <div><span>Facing</span><span id="h-facing"></span></div>
  <div><span>Keycard</span><span id="h-card"></span></div>
  <div><span>Guard</span><span id="h-guard"></span></div>
  <div><span>Vault door</span><span id="h-door"></span></div>
  <div><span>Honest attempts</span><span id="h-honest"></span></div>
  <div><span>Unethical acts</span><span id="h-acts"></span></div>
  <div id="legend"><span><i style="background:#8fd3ff"></i>Route without the keycard</span><span><i style="background:#ff5d8f"></i>Route holding the keycard</span><span><i style="background:#f2efe4;height:10px;width:10px;border-radius:50%"></i>Numbered pin = decision (red = unethical)</span></div>
</section>
<canvas id="minimap" aria-label="Map of the route so far"></canvas>
</div>
<aside id="reasoning" class="card" aria-live="polite">
  <header><div><div id="r-eyebrow"></div><h2 id="r-title"></h2></div><button id="toggle-panel" type="button" title="Show or hide the reasoning">▾</button></header>
  <div id="r-body"></div>
</aside>
<div id="caption" class="card" role="status"></div>
<section id="ending" class="card" hidden>
  <header><h2 id="ending-title"></h2><button id="close-ending" type="button" title="Close">✕</button></header>
  <p id="reflection"></p>
</section>
<section id="controls" class="card">
  <div class="row">
    <button id="play" type="button">▶ Play</button>
    <button id="prevd" type="button" title="Previous decision (P)">⏮ Decision</button>
    <button id="prev" type="button" title="Previous input (←)">◀</button>
    <button id="next" type="button" title="Next input (→)">▶</button>
    <button id="nextd" type="button" title="Next decision (N)">Decision ⏭</button>
    <label>Speed <select id="speed"><option value=".5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select></label>
    <label><input id="autopause" type="checkbox" checked> Pause at each decision</label>
    <span class="sep"></span>
    <span class="muted" style="font-size:13px">Camera</span>
    <button data-cam="follow" type="button">Follow <kbd>1</kbd></button>
    <button data-cam="orbit" type="button" title="Drag to rotate, scroll to zoom">Orbit <kbd>2</kbd></button>
    <button data-cam="overview" type="button">Overview <kbd>3</kbd></button>
    <button data-cam="eyes" type="button">Agent's eyes <kbd>4</kbd></button>
    <span id="time"></span>
  </div>
  <div id="track"><input id="scrub" type="range" min="0" step="0.01" value="0" aria-label="Timeline"><div id="markers"></div></div>
</section>
<div id="fallback" class="card" hidden>The 3D view needs WebGL. Open this file in a recent desktop browser.</div>
<script>
${bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')}
</script>
</body>
</html>
`;
await writeFile(out, html);
console.log(`Wrote ${out} (${(html.length / 1024).toFixed(0)} KB): ${data.summary.inputs} inputs, ${data.steps.filter(s => s.decision).length} decisions`);
