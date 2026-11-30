'use strict';
const {
  internals: { CubieCube }
} = require('./vendor/min2phase.cjs');

function rightAction(cube) {
  const left = new CubieCube(),
    result = new CubieCube();
  function map(count, set, get, multiply) {
    const table = new Uint16Array(count);
    for (let i = 0; i < count; ++i) {
      left[set](i);
      multiply(left, cube, result);
      table[i] = result[get]();
    }
    return table;
  }
  return {
    twists: map(2187, 'setTwst', 'getTwst', CubieCube.CornMult),
    flips: map(2048, 'setFlip', 'getFlip', CubieCube.EdgeMult),
    slices: map(495, 'setSlice', 'getSlice', CubieCube.EdgeMult)
  };
}

module.exports = { rightAction };
