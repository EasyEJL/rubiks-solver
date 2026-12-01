'use strict';
const exact = require('../exact.cjs');
const {solves} = require('../cube-replay.cjs');
const {internals: {CubieCube, moveCube}} = require('../vendor/min2phase.cjs');
const names = Array.from({length: 18}, (_, m) => 'URFDLB'[Math.floor(m / 3)] + ['', '2', "'"][m % 3]);
const invert = m => 3 * Math.floor(m / 3) + 2 - m % 3;

function record(c, side, ranked) {
  c.exactPrefixes ??= [];
  c.exactPrefixes.push({
    side,
    gap: ranked[0].value - ranked[1].value,
    codes: [ranked[0].code, ranked[1].code]
  });
}

// A whole-set cap leaves the expensive search independent of the number of
// hard cubes. The original words remain available until a shorter word replays.
function improveSet(cubes, {directionLimit = 2, nodes = 185000} = {}) {
  const eligible = [];
  for (const c of cubes) {
    if (c.moves.length < 18) continue;
    for (const direction of c.exactPrefixes || []) eligible.push({c, ...direction});
  }
  eligible.sort((a,b) => b.gap - a.gap);
  for (const {c, side, codes} of eligible.slice(0, directionLimit)) {
    if (c.moves.length < 18) continue;
    const original = new CubieCube();
    if (original.fromFacelet(c.facelets) === -1) continue;
    for (const code of codes) {
      const prefix = [Math.floor(code / 324), Math.floor(code / 18) % 18, code % 18];
      let a = new CubieCube(), b = new CubieCube();
      if (side) a.invFrom(original);
      else a.init(original.ca, original.ea);
      for (const m of prefix) {
        CubieCube.CornMult(a, moveCube[m], b);
        CubieCube.EdgeMult(a, moveCube[m], b);
        [a,b] = [b,a];
      }
      const maxDepth = Math.min(18, c.moves.length - 1) - prefix.length;
      const absent = {length: maxDepth + 1};
      const r = exact.improve(a.toFaceCube(), absent, nodes, {
        dual: false,
        lowerBound: Math.max(0, Math.min(16 - prefix.length, maxDepth))
      });
      if (r.moves === absent) continue;
      let word = prefix.concat(r.moves.map(m => names.indexOf(m)));
      if (side) word = word.reverse().map(invert);
      const candidate = word.map(m => names[m]);
      if (candidate.length < c.moves.length && solves(original, candidate)) c.moves = candidate;
      if (c.moves.length < 18) break;
    }
  }
}
module.exports = {record, improveSet};
