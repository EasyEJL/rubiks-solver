'use strict';

const solver = require('../../solver.cjs');
const { solves } = require('../../cube-replay.cjs');
const { prepare } = require('./phase-bank.cjs');
const { build } = require('./opposite.cjs');

function shared(deep) {
  return { suffixBank: deep.scanner.bank, corners: deep.corners, length: 7 };
}

// Installing the suffix search changes the order of phase-two leaves. Consume
// each saved baseline cursor once, after all ordinary continuations finish.
function prepareResume(tables, deep) {
  const phase = prepare(tables, { ...shared(deep), shorter: true });
  solver.initialize(tables, () => phase);
  return function resumeOne(cube, work) {
    const { session } = cube;
    if (session.finished || work <= 0) return 0;
    const previous = session.workUsed;
    session.search.sol = Math.min(session.search.sol, cube.moves.length);
    const moves = solver.improve(session, 100000000, cube.moves.length - 1, work);
    if (moves.length < cube.moves.length && solves(session.search.urfCubieCube[0], moves)) {
      cube.moves = moves;
    }
    return session.workUsed - previous;
  };
}

function improveSet(cubes, tables, deep) {
  const ranked = cubes.filter(c => c.moves.length >= 17)
    .sort((a, b) => b.moves.length - a.moves.length);
  if (!ranked.length) return;
  const hard = ranked.filter(c => c.moves.length >= 18);
  if (hard.length) {
    const opposite = build(tables, shared(deep));
    let pool = 2800000;
    for (const [i, cube] of hard.entries()) {
      const work = Math.min(1600000, Math.floor(pool / (hard.length - i)));
      const result = opposite.refine(cube.facelets, cube.moves, { work, deepestLong: true, stop: true });
      cube.moves = result.moves;
      pool -= result.nodes;
    }
  }
  resumeSet(ranked,tables,deep);
}

// The detour portfolio already explores commuting flanks. Spend its remaining
// budget on the saved ordinary search cursors, using their current bounds.
function resumeSet(cubes,tables,deep) {
  const ranked=cubes.filter(c=>c.moves.length>=17).sort((a,b)=>b.moves.length-a.moves.length);
  if(!ranked.length)return;
  const resume = prepareResume(tables, deep);
  const eligible = ranked.filter(c => !c.session.finished && c.moves.length >= 17);
  let pool = 10500000;
  for (const [i, cube] of eligible.entries()) {
    const work = Math.min(1500000, Math.floor(pool / (eligible.length - i)));
    pool -= resume(cube, work);
  }
}

module.exports = { prepareResume, improveSet, resumeSet };
