'use strict';
const {initialize} = require('./phase-database.cjs');
const dual = require('./dual.cjs');
const {internals: {CubieCube, moveCube}} = require('./vendor/min2phase.cjs');
const moveNames = Array.from({length: 18}, (_, n) => "URFDLB"[Math.floor(n / 3)] + ["", "2", "'"][n % 3]);

function improve(facelets, incumbent, budget, options = {}) {
    const table = initialize();
    const {h, twist, flip, slice, axisMove} = table;
    const cube = new CubieCube();
    if (cube.fromFacelet(facelets) === -1) throw new Error('Invalid cube');
    const start = new CubieCube().init(cube.ca, cube.ea);
    const root = [];
    for (let i = 0; i < 3; ++i) {
        root.push(cube.getTwst(), cube.getFlip(), cube.getSlice());
        cube.URFConjugate();
    }
    const tm = twist.moves, fm = flip.moves, sm = slice.moves;
    const dualMask = options.dual === false ? null : dual.forCube(start, table);
    const h48 = options.h48;
    const corner0 = h48 ? h48.cornerCoord(start) : 0;
    const edge0 = h48 ? h48.edgeCoord(start) : 0;
    const path = new Uint8Array(24);
    const resume = options.cursor;
    let replay = resume ? resume.path : null;
    let cursor = null;
    let nodes = 0, goalDepth = 0, found = null;
    const nextCube = new CubieCube();
    function check() {
        let a = cube.init(start.ca, start.ea);
        let b = nextCube;
        for (let i = 0; i < goalDepth; ++i) {
            const m = moveCube[path[i]];
            CubieCube.CornMult(a, m, b);
            CubieCube.EdgeMult(a, m, b);
            [a, b] = [b, a];
        }
        if (a.ca.every((n,i) => n === i) && a.ea.every((n,i) => n === i)) {
            found = Array.from(path.subarray(0, goalDepth), m => moveNames[m]);
            return true;
        }
        return false;
    }
    function search(left, last, t0, f0, s0, t1, f1, s1, t2, f2, s2, code0, code1, code2, corner, edge) {
        if (left === 0) return check();
        const idx = goalDepth - left;
        if (replay && idx === replay.length) replay = null;
        if (nodes >= budget) {
            cursor = {depth: goalDepth, path: Array.from(path.subarray(0, idx))};
            return true;
        }
        ++nodes;
        const remaining = left - 1;
        const mask = dualMask && idx <= 7 && left <= table.depth + 1
            ? dualMask(idx,path,code0,code1,code2,left) : 0x3ffff;
        if (!mask) return false;
        for (let face = 0; face < 6; ++face) {
            if (face === last || face === last - 3) continue;
            for (let m = face * 3; m < face * 3 + 3; ++m) {
                if (replay && m < replay[idx]) continue;
                if (!(mask & (1 << m))) continue;
                const a = tm[t0 * 18 + m], b = fm[f0 * 18 + m], c = sm[s0 * 18 + m];
                const h0 = h(a,b,c);
                if (h0 > left) break;
                if (h0 > remaining) continue;
                const m1 = axisMove[m + 18];
                const d = tm[t1 * 18 + m1], e = fm[f1 * 18 + m1], f = sm[s1 * 18 + m1];
                const h1 = h(d,e,f);
                if (h1 > left) break;
                if (h1 > remaining) continue;
                const m2 = axisMove[m + 36];
                const g = tm[t2 * 18 + m2], i = fm[f2 * 18 + m2], j = sm[s2 * 18 + m2];
                const h2 = h(g,i,j);
                if (h2 > left) break;
                if (h2 > remaining) continue;
                // One subgroup contains the final move on any nonempty solution.
                if (remaining && h0 === remaining && h1 === remaining && h2 === remaining) continue;
                const nc = h48 ? h48.cornerMove[corner * 18 + m] : 0;
                const ne = h48 ? h48.edgeMove[edge * 18 + m] : 0;
                if (h48 && h48.distance(nc,ne) > remaining) continue;
                path[idx] = m;
                // Only the latest five moves index the inverse-word table.
                const c0 = idx < 7 ? (code0 * 18 + m) % dual.width : 0;
                const c1 = idx < 7 ? (code1 * 18 + m1) % dual.width : 0;
                const c2 = idx < 7 ? (code2 * 18 + m2) % dual.width : 0;
                if (search(remaining,face,a,b,c,d,e,f,g,i,j,c0,c1,c2,nc,ne)) return true;
            }
        }
        return false;
    }
    const initial = Math.max(h(...root.slice(0,3)),h(...root.slice(3,6)),h(...root.slice(6,9)));
    let proven = Math.max(initial, options.lowerBound || 0, resume ? resume.depth : 0);
    for (goalDepth = proven; goalDepth < incumbent.length && goalDepth <= 18; ++goalDepth) {
        if (search(goalDepth, -1, ...root,0,0,0,corner0,edge0)) break;
        proven = goalDepth + 1;
    }
    return {moves: found || incumbent, nodes, lowerBound: proven, cursor, optimal: Boolean(found) || proven === incumbent.length};
}

module.exports = {initialize, improve};
