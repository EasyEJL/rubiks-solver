'use strict';
const {
  internals: { CubieCube, moveCube }
} = require('./vendor/min2phase.cjs');
const names = Array.from({ length: 18 }, (_, m) => 'URFDLB'[(m / 3) | 0] + ['', '2', "'"][m % 3]);

function solves(original, moves) {
  let a = new CubieCube().init(original.ca, original.ea),
    b = new CubieCube();
  for (const text of moves) {
    const m = names.indexOf(text);
    if (m < 0) return false;
    CubieCube.CornMult(a, moveCube[m], b);
    CubieCube.EdgeMult(a, moveCube[m], b);
    [a, b] = [b, a];
  }
  return a.ca.every((v, i) => v === i) && a.ea.every((v, i) => v === i);
}

module.exports = { solves };
