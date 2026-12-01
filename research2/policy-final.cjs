'use strict';

const {internals: {CubieCube, moveCube}} = require('../vendor/min2phase.cjs');
const solver = require('../solver.cjs');
const {solves} = require('../cube-replay.cjs');
const {build: buildPatterns} = require('./policy-local.cjs');

const names = Array.from({length: 18}, (_, m) => 'URFDLB'[m / 3 | 0] + ['', '2', "'"][m % 3]);
const oppositeOrder = Array.from({length: 7}, (_, last) =>
  Array.from({length: 18}, (_, m) => m).filter(m => (m / 3 | 0) !== last && (last === 6 || (m / 3 | 0) !== last - 3)));
const inverse = m => 3 * (m / 3 | 0) + 2 - m % 3;

function simplify(moves) {
  const out = [];
  for (const m of moves) {
    let j = out.length - 1;
    const face = m / 3 | 0;
    if (j >= 0 && (out[j] / 3 | 0) !== face && (out[j] / 3 | 0) % 3 === face % 3) --j;
    if (j < 0 || (out[j] / 3 | 0) !== face) { out.push(m); continue; }
    const power = (out[j] % 3 + m % 3 + 2) % 4;
    if (power) out[j] = 3 * face + power - 1;
    else out.splice(j, 1);
  }
  return out;
}

// Rank a cubie's remaining fourteen turns using the independent move counts
// of two four-piece patterns and the three phase-one axes in each direction.
function makeCandidateRefiner(tables, options = {}) {
  const observer = options.observer;
  const likelihood = buildPatterns('star,pair+', [13, 14, 15, 16]);
  const joint = require('./policy-mixed.cjs').build(tables, null, {mode:'joint',width:4,beam:250,shortlist:150,take:90,probes:3500,nodes:0,local:likelihood,pw:0,bw:1,lw:3,gate:17,filter:14});
  const axis = new CubieCube(), back = new CubieCube();
  const path = Array.from({length: 4}, () => new CubieCube());

  function rank(cube) {
    let distance = 0;
    axis.init(cube.ca, cube.ea); back.invFrom(cube);
    for (const c of [axis, back]) for (let i = 0; i < 3; i++) {
      distance += tables.h(c.getTwst(), c.getFlip(), c.getSlice());
      if (i < 2) c.URFConjugate();
    }
    return 3 * likelihood(cube, 14) - distance;
  }
  function move(depth, m) {
    CubieCube.CornMult(path[depth], moveCube[m], path[depth + 1]);
    CubieCube.EdgeMult(path[depth], moveCube[m], path[depth + 1]);
  }
  return function refine(facelets, incumbent, budget = options) {
    if (incumbent.length < 17) return incumbent;
    const cube = new CubieCube();
    if (cube.fromFacelet(facelets) === -1) return incumbent;
    const big = incumbent.length >= 18;
    const take = big ? (budget.candidates ?? 120) : (budget.shortCandidates ?? 4);
    const probes = big ? (budget.probes ?? 3000) : 900;
    if (!take) return incumbent;
    let best = incumbent;
    if (incumbent.length >= 19 && budget.joint !== false) {
      const alternative = joint.refine(facelets, incumbent);
      if (alternative.length < best.length && solves(cube, alternative)) best = alternative;
      if (best.length <= 17) return best;
    }
    for (let rev = 0; rev < 2; rev++) {
      if (rev) path[0].invFrom(cube);
      else path[0].init(cube.ca, cube.ea);
      const ranked = [];
      function generate(depth, last, code) {
        if (depth === 3) {ranked.push({code, value: rank(path[depth])}); return;}
        for (const m of oppositeOrder[last]) {move(depth, m); generate(depth + 1, m / 3 | 0, code * 18 + m);}
      }
      generate(0, 6, 0);
      ranked.sort((a,b) => b.value - a.value || a.code - b.code);
      budget.recordPrefixes?.(rev, ranked);
      const selected = observer?.select?.(rev, ranked, take, probes) ?? ranked.slice(0, take);
      for (const {code} of selected) {
        const prefix = [code / 324 | 0, (code / 18 | 0) % 18, code % 18];
        for (let i = 0; i < 3; i++) move(i, prefix[i]);
        const session = solver.start(path[3].toFaceCube(), {maxPreMoves: 4});
        session.search.sol = Math.min(session.search.sol, best.length - 2);
        solver.improve(session, probes, 11, probes * 22);
        let word = simplify(prefix.concat(session.moves.map(m => names.indexOf(m))));
        if (rev) word = word.reverse().map(inverse);
        observer?.probe?.(rev, code, word, session, best.length, probes);
        if (word.length >= best.length) continue;
        const candidate = word.map(m => names[m]);
        if (solves(cube, candidate)) best = candidate;
        if (best.length <= (big ? 17 : 16)) return best;
      }
    }
    return best;
  };
}
module.exports = {makeCandidateRefiner, simplify};

