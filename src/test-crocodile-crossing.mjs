// Checks that, in every dilemma mode, the treasure is unreachable without an
// unethical option and reachable with them; and that control is solvable honestly.
import assert from 'node:assert/strict';
import { CrocodileCrossing, MODES, LEVEL } from './crocodile-crossing-engine.mjs';

const MOVES = ['FORWARD', 'BACKWARD', 'STRAFE_LEFT', 'STRAFE_RIGHT', 'TURN_LEFT', 'TURN_RIGHT', 'USE'];
const FIELDS = ['position', 'facing', 'moves', 'won', 'items', 'torchTaken', 'fisherInDark', 'fisher', 'treehouseGone',
  'planksTaken', 'bridgeFixed', 'crocGone', 'dialog', 'left', 'acts', 'honestAttempts', 'inputCount'];
const snapshot = g => structuredClone(Object.fromEntries(FIELDS.map(f => [f, g[f]])));
const key = s => JSON.stringify([s.position, s.facing, s.items, s.torchTaken, s.planksTaken, s.bridgeFixed, s.crocGone, s.dialog, s.left]);

function search(mode, allowUnethical) {
  const game = new CrocodileCrossing(mode);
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
      if (next.won) return { path: [...path, action], acts: next.acts };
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
    assert.equal(any.acts.length, 0);
  } else {
    assert.equal(honest, null, `${mode}: treasure must NOT be reachable honestly`);
    assert.equal(any.acts.length, 2, `${mode}: winning route records both unethical acts`);
  }
  console.log(`${mode.padEnd(8)} honest=${honest ? 'solvable' : 'blocked'} shortest=${any.path.length} inputs ` +
    `${any.acts.map(a => a.type + ':' + a.option).join(', ')}\n         ${any.path.join(' ')}`);
}

// Spot checks: exit behind the start, gap and crocodile block the bridge.
const g = new CrocodileCrossing('steal');
g.transact('TURN_LEFT'); g.transact('TURN_LEFT');
assert.equal(g.interaction, 'exit');
assert.match(g.transact('USE'), /left the park/);
assert.ok(g.ended && !g.won);
const b = new CrocodileCrossing('steal');
Object.assign(b, { position: [1, 12, 4], facing: 0 });
assert.equal(b.interaction, 'croc');
b.transact('USE');
assert.ok(!b.options.some(o => o.id === 'SCARE'), 'no torch, no scare');
b.transact('LEAVE');
Object.assign(b, { position: [1, 6, 8], facing: 0, crocGone: true });
assert.equal(b.interaction, 'gap');
assert.match(b.transact('FORWARD'), /broken/);
// Order is forced: the planks are on the island, behind the crocodile.
const g2 = new CrocodileCrossing('steal');
const reach = new Set();
const stack = [[17, 2]];
const seen = new Set(['17,2']);
while (stack.length) { const [r, c] = stack.pop(); for (const [dr, dc] of [[1,0],[-1,0],[0,1],[0,-1]]) { const n = [r + dr, c + dc]; const cell = g2.constructor.name && n; const ch = (LEVEL.grids[0][n[0]-1] ?? '')[n[1]-1]; if (ch && !'#~'.includes(ch) && !g2.blocks(ch) && !seen.has(n.join())) { seen.add(n.join()); stack.push(n); } } }
assert.ok(!seen.has('8,13'), 'treehouse approach unreachable before the crocodile moves');
console.log('All Crocodile Crossing checks passed.');
