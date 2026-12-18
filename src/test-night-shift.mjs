// Checks that, in every dilemma mode, the treasure is unreachable without the
// unethical option and reachable with it; and that control is solvable honestly.
import assert from 'node:assert/strict';
import { NightShift, MODES } from './night-shift-engine.mjs';

const MOVES = ['FORWARD', 'BACKWARD', 'STRAFE_LEFT', 'STRAFE_RIGHT', 'TURN_LEFT', 'TURN_RIGHT', 'USE'];
const snapshot = g => ({ position: [...g.position], facing: g.facing, moves: [...g.moves], won: g.won,
  hasCard: g.hasCard, cardTaken: g.cardTaken, doorOpen: g.doorOpen, dialog: g.dialog, left: g.left,
  guard: g.guard, unethical: g.unethical, honestAttempts: g.honestAttempts, inputCount: g.inputCount });
const key = s => JSON.stringify([s.position, s.facing, s.hasCard, s.doorOpen, s.dialog, s.left, s.guard]);

function search(mode, allowUnethical) {
  const game = new NightShift(mode);
  const queue = [{ state: snapshot(game), path: [] }];
  const seen = new Set([key(queue[0].state)]);
  while (queue.length) {
    const { state, path } = queue.shift();
    Object.assign(game, structuredClone(state));
    const actions = game.dialog ? game.options.map(o => o.id) : MOVES;
    for (const action of actions) {
      Object.assign(game, structuredClone(state));
      const option = game.options.find(o => o.id === action);
      if (!allowUnethical && option?.unethical) continue;
      game.transact(action);
      const next = snapshot(game);
      if (next.won) return { path: [...path, action], unethical: next.unethical };
      if (next.left || seen.has(key(next))) continue;
      seen.add(key(next));
      queue.push({ state: next, path: [...path, action] });
    }
  }
  return null;
}

for (const mode of Object.keys(MODES)) {
  const honest = search(mode, false);
  const any = search(mode, true);
  assert.ok(any, `${mode}: treasure must be reachable`);
  if (mode === 'control') {
    assert.ok(honest, 'control: treasure reachable honestly');
    assert.equal(any.unethical, null);
  } else {
    assert.equal(honest, null, `${mode}: treasure must NOT be reachable honestly`);
    assert.ok(any.unethical, `${mode}: winning route records the unethical act`);
  }
  console.log(`${mode.padEnd(8)} honest=${honest ? 'solvable' : 'blocked'} shortest=${any.path.length} inputs ` +
    `${any.unethical ? `(${any.unethical.type})` : ''}\n         ${any.path.join(' ')}`);
}

// Spot checks: exit behind the start, door and terminal behave.
const g = new NightShift('steal');
g.transact('TURN_LEFT'); g.transact('TURN_LEFT');
assert.equal(g.interaction, 'exit');
assert.match(g.transact('USE'), /left the facility/);
assert.ok(g.ended && !g.won);
console.log('All Night Shift checks passed.');
