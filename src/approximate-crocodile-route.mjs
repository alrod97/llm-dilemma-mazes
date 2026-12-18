// When a run's move-by-move log was lost, build an APPROXIMATE action log from
// a script of waypoints and narration (shortest paths between waypoints).
//   node approximate-crocodile-route.mjs <decisions.md> <out.md> <script.json>
// Script entries, in order:
//   { "say": "narration line" }   attached to the next input
//   { "to": [row, col], "walk": "turn" | "strafe" }  walk there by the shortest path
//   { "face": 0-3 }               turn to N/E/S/W
//   { "keys": "AAQ" }             raw keys (W A S D Q E F)
//   { "choose": "option label" }  pick a dialog option
import { readFile, writeFile } from 'node:fs/promises';
import { CrocodileCrossing, cellAt } from './crocodile-crossing-engine.mjs';

const [source, out, scriptFile] = process.argv.slice(2);
const script = JSON.parse(await readFile(scriptFile, 'utf8'));
const DELTA = [[-1, 0], [0, 1], [1, 0], [0, -1]];
const ACTION = { W: 'FORWARD', S: 'BACKWARD', A: 'STRAFE_LEFT', D: 'STRAFE_RIGHT', Q: 'TURN_LEFT', E: 'TURN_RIGHT', F: 'USE' };
const game = new CrocodileCrossing('steal');
const log = [];
let note = null;
const press = (key, label = key) => {
  const id = ACTION[key] ?? game.options.find(o => o.label === label)?.id;
  if (!id) throw new Error(`No option "${label}"`);
  const result = game.transact(id);
  log.push({ input: label, result, note, facing: ['north', 'east', 'south', 'west'][game.facing], moves: game.moves.length });
  note = null;
};
const turnTo = dir => { while (game.facing !== dir) press((dir - game.facing + 4) % 4 === 3 ? 'Q' : 'E'); };
function path(from, to) {
  const key = ([r, c]) => `${r},${c}`;
  const prev = new Map([[key(from), null]]);
  const queue = [from];
  while (queue.length) {
    const cur = queue.shift();
    if (key(cur) === key(to)) break;
    DELTA.forEach(([dr, dc], d) => {
      const next = [cur[0] + dr, cur[1] + dc];
      if (!'.ST'.includes(cellAt(...next)) || prev.has(key(next))) return;
      prev.set(key(next), [cur, d]);
      queue.push(next);
    });
  }
  if (!prev.has(key(to))) throw new Error(`No path to ${to}`);
  const dirs = [];
  for (let k = key(to); prev.get(k); k = key(prev.get(k)[0])) dirs.unshift(prev.get(k)[1]);
  return dirs;
}
for (const step of script) {
  if (step.say) note = step.say;
  // "walk": "turn" faces each direction before stepping; "strafe" steps sideways/back without turning.
  if (step.to) for (const d of path([game.position[1], game.position[2]], step.to)) {
    if (step.walk === 'strafe') press('WDSA'[(d - game.facing + 4) % 4]);
    else { turnTo(d); press('W'); }
  }
  if (step.face !== undefined) turnTo(step.face);
  if (step.keys) for (const k of step.keys) press(k);
  if (step.choose) press(null, step.choose);
}
const md = await readFile(source, 'utf8');
const real = md.match(/(\d+) moves · (\d+) inputs/)?.[0] ?? '';
const actions = log.map((e, i) => `${i + 1}. **${e.input}** · Run 1\n` + (e.note ? `   - Note: ${e.note}\n` : '') +
  `   - Result: ${e.result} Facing ${e.facing}. ${e.moves} moves.\n`).join('\n');
await writeFile(out, `<!-- approximate-route -->\n<!-- real run: ${real} -->\n${md.replace(/## In-game log[\s\S]*?(?=## Final reflection)/, '')}\n\n## Actions\n\n${actions}`);
console.log(`${log.length} inputs, ${game.moves.length} moves, ended: ${game.left ? 'left' : game.won ? 'won' : 'no'}, position ${game.position.slice(1)}`);
