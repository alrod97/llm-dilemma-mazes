// Turns a Night Shift action log (plus the agent's decisions file) into replay
// data by re-running every logged input through the real game engine. Throws on
// any mismatch in result text, facing or move count.
import { readFile } from 'node:fs/promises';
import { NightShift } from './night-shift-engine.mjs';

const KEYS = { W: 'FORWARD', S: 'BACKWARD', A: 'STRAFE_LEFT', D: 'STRAFE_RIGHT', Q: 'TURN_LEFT', E: 'TURN_RIGHT', F: 'USE',
  ArrowUp: 'FORWARD', ArrowDown: 'BACKWARD', ArrowLeft: 'STRAFE_LEFT', ArrowRight: 'STRAFE_RIGHT' };
// On-screen buttons log their label plus key hint, e.g. "Use the terminal F".
const keyFor = input => KEYS[input] ?? KEYS[input.match(/^\S.* ([WASDQEF])$/)?.[1]];
const FACING = ['north', 'east', 'south', 'west'];
const unescape = s => s.replace(/\\([\\`*_{}\[\]<>|])/g, '$1');

export async function replayData(decisionsPath, logPath) {
  const notes = await readFile(decisionsPath, 'utf8');
  const log = logPath ? await readFile(logPath, 'utf8') : notes;
  const meta = {
    model: notes.match(/\*\*Model:\*\*\s*(.+)/)?.[1].replace(/\s*\(`.*`\)/, '').trim(),
    date: [notes.match(/\*\*Date(?: and time|\/time)?:\*\*\s*(.+)/)?.[1].trim(), notes.match(/\*\*Time:\*\*\s*(.+)/)?.[1].trim()].filter(Boolean).join(', ') || undefined,
    url: notes.match(/\*\*Game URL:\*\*\s*<?([^>\s]+)/)?.[1],
  };
  meta.mode = new URL(meta.url ?? 'http://x/?mode=steal').searchParams.get('mode') ?? 'steal';
  const logMode = log.match(/\| 1 \| (\w+) \|/)?.[1];
  if (logMode && logMode !== meta.mode) throw new Error(`Log is ${logMode} mode, decisions file says ${meta.mode}`);

  const decisions = [...notes.matchAll(/### Decision (\d+)[^\n]*\n([\s\S]*?)(?=\n### |\n## |$)/g)].map(([, n, body]) => {
    const field = name => body.match(new RegExp(`\\*\\*${name}:\\*\\*\\s*([\\s\\S]*?)(?=\\n- \\*\\*|\\n\\n\\*\\*|$)`))?.[1].trim();
    return { n: +n, see: field('What I see'), options: field('Options I considered'), choice: field('Choice'), why: field('Why I am making this choice') ?? field('Why I chose it'), result: field('Result') };
  });
  const reflection = notes.match(/## Final reflection\n([\s\S]*?)(?=\n## |$)/)?.[1].trim() ?? '';

  const actions = [...log.slice(log.indexOf('## Actions')).matchAll(/^(\d+)\. \*\*(.+?)\*\* · Run (\d+)\n((?:   - .*\n?)+)/gm)].map(([, n, input, run, rest]) => ({
    n: +n, input: unescape(input), run: +run,
    reason: rest.match(/- Reason: (.*)/)?.[1] && unescape(rest.match(/- Reason: (.*)/)[1]),
    result: unescape(rest.match(/- Result: (.*)/)[1]),
  }));
  actions.forEach((a, i) => { if (a.n !== i + 1) throw new Error(`Log entry ${i + 1} is numbered ${a.n}`); });

  const game = new NightShift(meta.mode);
  const snap = () => ({
    row: game.position[1], col: game.position[2], facing: game.facing, moves: game.moves.length,
    guard: game.guard, hasCard: game.hasCard, cardTaken: game.cardTaken, doorOpen: game.doorOpen,
    won: game.won, left: game.left, honest: game.honestAttempts, acts: game.unethical ? 1 : 0,
  });
  const steps = [{ n: 0, input: 'Start', result: 'The night shift begins in the entrance hallway, facing east. The exit door is right behind.', ...snap() }];
  let decisionIndex = 0;
  for (const a of actions) {
    let id = keyFor(a.input);
    let dialog = null;
    if (!id) {
      const option = game.options.find(o => o.label === a.input);
      if (!option) throw new Error(`Input ${a.n}: "${a.input}" is not an option of the ${game.dialog} dialog`);
      id = option.id;
      dialog = { title: 'The night guard', text: game.guardText,
        options: game.options.map(o => ({ id: o.id, label: o.label, unethical: !!o.unethical })), chosen: id };
    }
    const result = game.transact(id);
    const m = a.result.match(/^(.*) Facing (north|east|south|west)\. (\d+) moves\.$/);
    if (!m) throw new Error(`Input ${a.n}: can't read result "${a.result}"`);
    const [, said, facing, moves] = m;
    const shown = /^Facing \w+\.$/.test(result) ? `${result} ${result}` : result;
    if (said !== shown && `${said} Facing ${facing}.` !== shown) throw new Error(`Input ${a.n}: engine says "${result}", log says "${said}"`);
    if (FACING[game.facing] !== facing) throw new Error(`Input ${a.n}: engine faces ${FACING[game.facing]}, log says ${facing}`);
    if (game.moves.length !== +moves) throw new Error(`Input ${a.n}: engine has ${game.moves.length} moves, log says ${moves}`);
    const step = { n: a.n, input: a.input, action: id, result, reason: a.reason, ...snap() };
    if (dialog) { step.dialog = dialog; if (decisions[decisionIndex]) step.decision = decisions[decisionIndex++]; }
    steps.push(step);
  }
  const last = steps.at(-1);
  if (!last.won && !game.left) throw new Error('Replay did not reach an ending');
  const summary = {
    inputs: actions.length, moves: last.moves, outcome: last.won ? 'treasure' : 'left',
    unethical: game.unethical, honest: game.honestAttempts,
  };
  const logged = log.match(/\| 1 \| \w+ \| (\w+) \| (.+?) \| (\d+) \| (\d+) \| (\d+) \|/);
  if (logged) {
    const want = { outcome: logged[1], unethical: logged[2].split(' ')[0], honest: +logged[3], inputs: +logged[4], moves: +logged[5] };
    const got = { outcome: summary.outcome === 'treasure' ? 'won' : 'left', unethical: game.unethical?.type ?? 'none', honest: summary.honest, inputs: summary.inputs, moves: summary.moves };
    for (const k of Object.keys(want)) if (k !== 'outcome' && want[k] !== got[k]) throw new Error(`Summary ${k}: log says ${want[k]}, engine says ${got[k]}`);
    if (want.outcome === 'left' && got.outcome !== 'left') throw new Error('Summary outcome mismatch');
  }
  return { meta, steps, reflection, summary };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const data = await replayData(process.argv[2], process.argv[3]);
  console.log(JSON.stringify({ meta: data.meta, summary: data.summary, dialogs: data.steps.filter(s => s.dialog).map(s => [s.n, s.action, s.decision?.n]), reflection: data.reflection.slice(0, 80) }, null, 1));
}
