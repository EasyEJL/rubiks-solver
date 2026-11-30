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

let coordinateMaps;

function mapTables() {
    if (coordinateMaps) return coordinateMaps;
    const up = [], down = [];
    const masks = new Uint16Array(495), rank = new Uint16Array(4096);
    const a = new CubieCube();
    for (let slot = 0; slot < 8; ++slot) {
        const p = 3 ** (6-slot);
        const u = new Uint16Array(2187), d = new Uint16Array(2187);
        for (let t = 0; t < 2187; ++t) {
            const digit = Math.floor(t / p) % 3;
            u[t] = slot === 7 ? t : digit === 2 ? t - 2*p : t + p;
            d[t] = slot === 7 ? t : digit === 0 ? t + 2*p : t - p;
        }
        up.push(u);
        down.push(d);
    }
    for (let s = 0; s < 495; ++s) {
        a.setSlice(s);
        let m = 0;
        for (let i = 0; i < 12; ++i) if ((a.ea[i] & 12) === 8) m |= 1 << i;
        masks[s] = m;
        rank[m] = s;
    }
    coordinateMaps = {up,down,masks,rank};
    return coordinateMaps;
}

function mapsFor(root) {
    const inv = new CubieCube().invFrom(root);
    const projected = [];
    const {up,down,masks,rank} = mapTables();
    for (let axis = 0; axis < 3; ++axis) {
        const tw = new Uint16Array(2187), fl = new Uint16Array(2048), sl = new Uint16Array(495);
        const corner = new Uint8Array(8), edge = new Uint8Array(12);
        for (let i = 0; i < 8; ++i) corner[inv.ca[i] & 15] = i;
        for (let i = 0; i < 12; ++i) edge[inv.ea[i] & 15] = i;
        // Incrementing a free twist forces the opposite change in the parity
        // corner. Right multiplication transports those two slots independently.
        tw[0] = inv.getTwst();
        for (let n = 1, slot = 6; slot >= 0; --slot, n *= 3) {
            const inc = up[corner[slot]], dec = down[corner[7]];
            for (let i = 0; i < n*2; ++i) tw[i+n] = dec[inc[tw[i]]];
        }
        fl[0] = inv.getFlip();
        for (let n = 1, slot = 10; slot >= 0; --slot, n *= 2) {
            const p = edge[slot], q = edge[11];
            const delta = (p === 11 ? 0 : 1 << (10-p)) ^ (q === 11 ? 0 : 1 << (10-q));
            for (let i = 0; i < n; ++i) fl[i+n] = fl[i] ^ delta;
        }
        const lo = new Uint16Array(64), hi = new Uint16Array(64);
        for (let slot = 0; slot < 6; ++slot) {
            const bit = 1 << slot;
            for (let i = 0; i < bit; ++i) {
                lo[i + bit] = lo[i] | (1 << edge[slot]);
                hi[i + bit] = hi[i] | (1 << edge[slot+6]);
            }
        }
        for (let i = 0; i < 495; ++i) sl[i] = rank[lo[masks[i]&63] | hi[masks[i]>>6]];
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
    const children = [], pairs = [];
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
    return function allowed(depth, path, c0, c1, c2, remaining) {
        if (depth > 7 || remaining > tables.depth + 1) return 0x3ffff;
        let base = maps;
        if (depth === 6) base = forFirst(path[0]);
        if (depth === 7) {
            const prefix = path[0] * 18 + path[1];
            if (!pairs[prefix]) {
                const a = new CubieCube(), b = new CubieCube();
                CubieCube.EdgeMult(root, moveCube[path[0]], a);
                CubieCube.CornMult(root, moveCube[path[0]], a);
                CubieCube.EdgeMult(a, moveCube[path[1]], b);
                CubieCube.CornMult(a, moveCube[path[1]], b);
                pairs[prefix] = mapsFor(b);
            }
            base = pairs[prefix];
        }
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
