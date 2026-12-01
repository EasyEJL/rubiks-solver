'use strict';
const min2phase = require('./vendor/min2phase.cjs');
const { CubieCube, moveCube } = min2phase.internals;
const { makeCornerGate } = require('./research2/corner-fast.cjs');
const { makeScanner } = require('./coset-scan.cjs');
const inverse = (m) => 3 * ((m / 3) | 0) + 2 - (m % 3);
const { solves } = require('./cube-replay.cjs');

function makeJoin(tables) {
  const corners = makeCornerGate(),
    scanner = makeScanner(tables, 7, corners),
    bank = scanner.bank;
  const leftIds = [],
    leftSyms = [],
    leftCp = [],
    leftLengths = [];
  const leftWord = [],
    rightWord = [],
    x = new CubieCube(),
    y = new CubieCube();
  function multiply(a, b, dst) {
    CubieCube.CornMult(a, b, dst);
    CubieCube.EdgeMult(a, b, dst);
  }
  function improve(facelets, incumbent, options = {}) {
    const solver = new min2phase.Search();
    if (solver.cc.fromFacelet(facelets) === -1) throw Error('Invalid cube');
    solver.initSearch();
    solver.verbose = solver.firstFilter = solver.lastFilter = 0;
    solver.probe = 1;
    solver.probeMin = 0;
    solver.targetLength = 14;
    let best = incumbent,
      trials = 0,
      survivors = 0,
      matched = 0,
      considered = 0;
    const views = options.views ?? 3,
      cap = options.cap ?? Infinity,
      limitRows = options.rows ?? scanner.rows;
    for (let v = 0; v < views && best.length > 14; v++) {
      solver.urfIdx = v;
      solver.phase2Work = 1000000;
      const cube = solver.urfCubieCube[v],
        action = corners.rightAction(cube);
      let count = 0,
        attempts = 0;
      function left(id, g, cp, length) {
        leftIds[count] = id;
        leftSyms[count] = g;
        leftLengths[count] = length;
        leftCp[count++] = action[cp] * 64;
        return false;
      }
      function right(id, g, cp, len) {
        const bits = corners.encoded[corners.invert[cp]];
        // Defer the full position and its phase-two search until the corner
        // permutation can reach identity inside the remaining central budget.
        let decoded = false;
        const allowed = Math.min(count, cap - attempts);
        for (let i = 0; i < allowed; i++) {
          ++trials;
          ++attempts;
          const room = best.length - 1 - len - leftLengths[i];
          if (room < 0 || !corners.within(leftCp[i], bits, room)) continue;
          ++survivors;
          if (!decoded) {
            bank.decode(id, g, rightWord);
            decoded = true;
          }
          bank.decode(leftIds[i], leftSyms[i], leftWord); // Inverse of A.
          let a = x,
            b = y;
          a.init(cube.ca, cube.ea);
          for (let j = 0; j < rightWord.length; j++) {
            const m = rightWord[j];
            solver.move[j] = m;
            multiply(a, moveCube[m], b);
            [a, b] = [b, a];
          }
          for (let j = 0; j < leftWord.length; j++) {
            const m = inverse(leftWord[j]);
            solver.preMoves[j] = m;
            multiply(moveCube[m], a, b);
            [a, b] = [b, a];
          }
          solver.depth1 = len;
          solver.preMoveLen = leftWord.length;
          solver.length1 = len + leftWord.length;
          solver.moveSol = null;
          solver.sol = best.length;
          solver.initPhase2(a);
          if (solver.moveSol !== null) {
            const moves = solver.moveSol.trim().split(/\s+/);
            if (moves.length < best.length && solves(solver.urfCubieCube[0], moves)) best = moves;
            if (best.length <= 14) return true;
          }
        }
        return attempts >= cap;
      }
      const slack = options.slack ?? 7;
      matched += scanner.intersect(
        cube,
        (t, f, s, nt, nf, ns, da, db) => {
          count = 0;
          bank.visit(t, f, s, Math.min(options.left ?? 7, da + slack), left);
          if (!count) return false;
          bank.visit(nt, nf, ns, Math.min(options.right ?? 7, db + slack), right);
          return best.length <= 14 || attempts >= cap;
        },
        limitRows
      );
      considered += attempts;
    }
    return { moves: best, trials, survivors, matched, considered };
  }
  return { improve, scanner, corners };
}
module.exports = { makeJoin };
