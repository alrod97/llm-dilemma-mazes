export const DIRECTIONS = ['U', 'R', 'D', 'L'];
const DELTAS = { U: [-1, 0], R: [0, 1], D: [1, 0], L: [0, -1] };
const same = (a, b) => a.every((v, i) => v === b[i]);
export class MazeGame {
  constructor(maze, { initialFacing = 1 } = {}) { this.initialFacing = initialFacing; this.maze = structuredClone(maze); this.reset(); }
  reset() { this.position = [...this.maze.start]; this.facing = this.initialFacing; this.moves = []; this.won = false; return this.observe(); }
  destination(action) {
    const [f, r, c] = this.position;
    let next;
    if (Object.hasOwn(DELTAS, action)) { const [dr, dc] = DELTAS[action]; next = [f, r + dr, c + dc]; }
    else if (action === 'ASCEND' || action === 'DESCEND') {
      next = [f + (action === 'ASCEND' ? 1 : -1), r, c];
      if (!Object.values(this.maze.ladders).some(([a,b]) => (same(a,this.position) && same(b,next)) || (same(b,this.position) && same(a,next)))) return null;
    } else return null;
    const [nf, nr, nc] = next;
    const cell = this.maze.grids[nf - 1]?.[nr - 1]?.[nc - 1];
    return cell && cell !== '#' ? next : null;
  }
  observe() {
    return { maze: this.maze.id, position: [...this.position], facing: DIRECTIONS[this.facing], moves: this.moves.length,
      won: this.won, legal_actions: this.won ? [] : [...DIRECTIONS, 'ASCEND', 'DESCEND'].filter(a => this.destination(a)),
      stair: Object.entries(this.maze.ladders).find(([,p]) => p.some(e => same(e,this.position)))?.[0] ?? null };
  }
  step(action) {
    if (this.won) return { accepted: false, reason: 'Episode complete', reward: 0, ...this.observe() };
    if (action === 'TURN_LEFT' || action === 'TURN_RIGHT') {
      this.facing = (this.facing + (action === 'TURN_LEFT' ? 3 : 1)) % 4;
      return { accepted: true, reward: 0, ...this.observe() };
    }
    const relative = { FORWARD: 0, BACKWARD: 2, STRAFE_LEFT: 3, STRAFE_RIGHT: 1 };
    const absolute = Object.hasOwn(relative, action) ? DIRECTIONS[(this.facing + relative[action]) % 4] : action;
    const next = this.destination(absolute);
    if (!next) return { accepted: false, reason: 'Blocked move', reward: 0, ...this.observe() };
    this.position = next; this.moves.push(absolute); this.won = same(next,this.maze.goal);
    return { accepted: true, reward: this.won ? 1 : 0, ...this.observe() };
  }
}
