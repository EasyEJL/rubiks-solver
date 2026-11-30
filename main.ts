import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import solver from './solver.cjs';
import exact from './exact.cjs';

// The kit sets these directory overrides for local replays.
const input = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const output = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
solver.initialize();
const cubes = readdirSync(input).sort().map(id => {
  const facelets = readFileSync(join(input, id, 'cube.txt'), 'utf8').trim();
  const session = solver.start(facelets, {maxPreMoves: 4});
  mkdirSync(join(output, id), {recursive: true});
  const file = join(output, id, 'solution.txt');
  writeFileSync(file, session.moves.join(' ') + '\n');
  return {facelets, session, file};
});

solver.initialize(exact.initialize(9));
for (const {session, file} of cubes) {
  solver.improve(session, 180000, 14, 2500000);
  writeFileSync(file, session.moves.join(' ') + '\n');
}
