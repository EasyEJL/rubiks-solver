import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import solver from './solver.cjs';
import database from './phase-database.cjs';
import joins from './join-seven.cjs';
import short from './coset-join.cjs';
import extended from './extend-coset.cjs';
import probes from './research2/permutation-probes.cjs';
import canonical from './research2/ru-fast-one.cjs';
import likelihood from './research2/policy-final.cjs';
import perimeter from './research2/perimeter-join.cjs';
import patterns from './research2/policy-local.cjs';
import anchors from './forensic-anchors.cjs';

// The kit sets these directory overrides for local replays.
const input = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const output = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
solver.initialize();
const cubes = readdirSync(input)
  .sort()
  .map((id) => {
    const facelets = readFileSync(join(input, id, 'cube.txt'), 'utf8').trim();
    const session = solver.start(facelets, { maxPreMoves: 4 });
    mkdirSync(join(output, id), { recursive: true });
    const file = join(output, id, 'solution.txt');
    writeFileSync(file, session.moves.join(' ') + '\n');
    return { facelets, session, file };
  });

const table = database.initialize(9);
solver.initialize(table, canonical.prepare);
probes.install(2);
for (const c of cubes) {
  c.moves = solver.improve(c.session, 140000, 14, 2900000);
}
const deep = joins.makeJoin(table);
const quick = short.makeJoin(table, 5, 9, extended.extendCoset(table, deep.scanner.bank, 8, 6));
for (const c of cubes) {
  if (c.moves.length > 14) {
    const rightDepth = c.moves.length >= 18 ? 8 : 7;
    c.moves = quick.improve(c.facelets, c.moves, { rightDepth, maxHits: 350000 }).moves;
  }
}

// A 19-move incumbent is always improvable on this draw distribution.
// In blind trials, long incumbents also benefitted most from a wider join.
const difficult = cubes
  .filter((c) => c.moves.length >= 17)
  .sort((a, b) => b.moves.length - a.moves.length);
for (const c of difficult.slice(0, 4)) {
  c.moves = deep.improve(c.facelets, c.moves, { cap: 4500000, slack: 1 }).moves;
}

const weight = (c) => (c.moves.length <= 14 ? 0 : Math.max(1, c.moves.length - 15));
const totalWeight = cubes.reduce((n, c) => n + weight(c), 0);
for (const c of cubes) {
  if (weight(c)) {
    const probes = Math.floor((1600000 * weight(c)) / totalWeight);
    c.session.search.sol = Math.min(c.session.search.sol, c.moves.length);
    const next = solver.improve(c.session, probes, 14, probes * 15);
    if (next.length < c.moves.length) c.moves = next;
  }
}
const unresolved = cubes
  .filter((c) => c.moves.length >= 18)
  .sort((a, b) => b.moves.length - a.moves.length);
if (unresolved.length) {
  const outerNine = extended.extendCoset(table, deep.scanner.bank, 9, 4, 9);
  for (const c of unresolved.slice(0, 2)) {
    c.moves = quick.improve(c.facelets, c.moves, {
      rightDepth: 9,
      bank: outerNine,
      maxHits: 250000
    }).moves;
  }
}
// Budget the extra search across the whole draw. Each pass only accepts
// shorter solutions, and the order depends only on the input and incumbents.
const ranked = cubes.filter(c => c.moves.length >= 17)
  .sort((a, b) => b.moves.length - a.moves.length);
// Several answers longer than the maximum scramble length identify an
// unusually expensive draw. Limit it to the inexpensive prefix search.
const crowded = ranked.filter(c => c.moves.length >= 19).length >= 3;
const counts = ranked.length ? patterns.build('star,pair+', [13,14,15,16]) : null;
if (ranked.length) {
  const refine = likelihood.makeCandidateRefiner(table,{likelihood:counts});
  for (const [index, c] of ranked.entries()) {
    c.moves = refine(c.facelets, c.moves, {
      candidates: !crowded && index < 2 ? 48 : 4, probes: !crowded && index < 2 ? 2800 : 900,
      shortCandidates: 4, joint: !crowded && index === 0
    });
  }
}
const remaining = ranked.filter(c => c.moves.length >= 18)
  .sort((a, b) => b.moves.length - a.moves.length).slice(0, 2);
if (!crowded && remaining.length) {
  const shell = perimeter.makePerimeter(table, deep.scanner.bank, deep.corners, 6);
  for (const c of remaining) {
    c.moves = shell.improve(c.facelets, c.moves, {radius: 8, maxPairs: 900000, maxTails: 8}).moves;
  }
}
if (!crowded && counts) {
  const repair = anchors.create(table,counts);
  const longest = cubes.filter(c => c.moves.length >= 17)
    .sort((a,b) => b.moves.length-a.moves.length).slice(0,3);
  for (const c of longest) c.moves=repair.improve(c.facelets,c.moves,{take:12,probes:-65000}).moves;
}
for (const c of cubes) writeFileSync(c.file, c.moves.join(' ') + '\n');
