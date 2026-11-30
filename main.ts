import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import solver from './solver.cjs';

// The kit sets these directory overrides for local replays.
const input = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const output = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
solver.initialize();
const cubes = readdirSync(input).sort().map(id => {
  const facelets = readFileSync(join(input, id, 'cube.txt'), 'utf8').trim();
  const session = solver.start(facelets);
  mkdirSync(join(output, id), {recursive: true});
  const file = join(output, id, 'solution.txt');
  writeFileSync(file, session.moves.join(' ') + '\n');
  return {facelets, session, file};
});

for (const {session, file} of cubes) {
  solver.improve(session, 8000, 14);
  writeFileSync(file, session.moves.join(' ') + '\n');
}
