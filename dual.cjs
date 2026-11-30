'use strict';

const {internals: {CubieCube, moveCube}} = require('./vendor/min2phase.cjs');
const levels = [0, 1, 19, 343, 6175, 111151];
const width = 18 ** 5;
let words;

// Coordinates for inverse words. Prepending a move to the word appends its
// inverse to the reversed word, so DFS can use the ordinary right-turn tables.
function inverseWords(tables) {
    if (words) return words;
    const {twist, flip, slice, axisMove} = tables;
    const tw = new Uint16Array(levels[5] + width);
    const fl = new Uint16Array(tw.length);
    const sl = new Uint16Array(tw.length);
    function build(depth, code, radix, first, t, f, s) {
        tw[levels[depth] + code] = t;
        fl[levels[depth] + code] = f;
        sl[levels[depth] + code] = s;
        if (depth === 5) return;
        for (let m = 0; m < 18; ++m) {
            const face = (m / 3) | 0;
            if (face === first || face === first + 3) continue;
            const inv = face * 3 + 2 - m % 3;
            build(depth+1, code + m * radix, radix * 18, face,
                twist.moves[t * 18 + inv], flip.moves[f * 18 + inv], slice.moves[s * 18 + inv]);
        }
    }
    build(0,0,1,-10,0,0,0);
    words = {tw,fl,sl,axisMove};
    return words;
}

function mapsFor(root) {
    const inv = new CubieCube().invFrom(root);
    const projected = [];
    const a = new CubieCube(), b = new CubieCube();
    for (let axis = 0; axis < 3; ++axis) {
        const tw = new Uint16Array(2187);
        const fl = new Uint16Array(2048);
        const sl = new Uint16Array(495);
        for (let i = 0; i < tw.length; ++i) {
            a.setTwst(i);
            CubieCube.CornMult(a, inv, b);
            tw[i] = b.getTwst();
        }
        for (let i = 0; i < fl.length; ++i) {
            a.setFlip(i);
            CubieCube.EdgeMult(a, inv, b);
            fl[i] = b.getFlip();
        }
        for (let i = 0; i < sl.length; ++i) {
            a.setSlice(i);
            CubieCube.EdgeMult(a, inv, b);
            sl[i] = b.getSlice();
        }
        projected.push({tw,fl,sl});
        inv.URFConjugate();
    }
    return projected;
}

// After the prefix P and a short word W, the inverse position is W^-1 P^-1.
// Right multiplication by fixed P^-1 induces three independent coordinate
// maps. All paths with this prefix can reuse the same maps, with no cubie
// permutation/inversion on the search's inner loop.
function forCube(root, tables) {
    const {tw,fl,sl,axisMove} = inverseWords(tables);
    const {h} = tables;
    const maps = mapsFor(root);
    const children = [];
    function forFirst(m) {
        if (!children[m]) {
            const cube = new CubieCube();
            CubieCube.EdgeMult(root, moveCube[m], cube);
            CubieCube.CornMult(root, moveCube[m], cube);
            children[m] = mapsFor(cube);
        }
        return children[m];
    }
    // Suffix of a tight inverse-subgroup path cannot be in its subgroup;
    // in the forward direction this excludes the corresponding next moves.
    const masks = [];
    for (let axis = 0; axis < 3; ++axis) {
        let mask = 0;
        for (let m = 0; m < 18; ++m) {
            const rotated = axisMove[axis * 18 + m], face = (rotated / 3) | 0;
            if (face !== 0 && face !== 3 && rotated % 3 !== 1) mask |= 1 << m;
        }
        masks.push(mask);
    }
    return function allowed(depth, firstMove, c0, c1, c2, remaining) {
        if (depth > 6 || remaining > tables.depth + 1) return 0x3ffff;
        const base = depth === 6 ? forFirst(firstMove) : maps;
        const off = levels[Math.min(depth,5)];
        let mask = 0x3ffff;
        for (let axis = 0; axis < 3; ++axis) {
            const code = off + (axis === 0 ? c0 : axis === 1 ? c1 : c2);
            const a = base[axis];
            const bound = h(a.tw[tw[code]], a.fl[fl[code]], a.sl[sl[code]]);
            if (bound > remaining) return 0;
            if (bound === remaining) mask &= masks[axis];
        }
        return mask;
    };
}
module.exports = {forCube, width};
