'use strict';

// The projection is Kociemba's phase-one subgroup. All 16 symmetries preserving
// the U/D axis preserve its distance. Reuse min2phase's cubie conventions.
const min2phase = require('./vendor/min2phase.cjs');
const dual = require('./dual.cjs');
const { CubieCube, moveCube, SymMultInv } = min2phase.internals;
const moveNames = Array.from({length: 18}, (_, n) => "URFDLB"[Math.floor(n / 3)] + ["", "2", "'"][n % 3]);
const N_TWIST = 2187;
const N_FLIP = 2048;
const N_SLICE = 495;
const N_CLASS = 64430;
let tables;

function coordinateTables(count, setter, getter, multiply, conjugate) {
    const moves = new Uint16Array(count * 18);
    const symmetries = new Uint16Array(count * 16);
    const cube = new CubieCube();
    const next = new CubieCube();
    for (let i = 0; i < count; ++i) {
        cube[setter](i);
        for (let m = 0; m < 18; ++m) {
            multiply(cube, moveCube[m], next);
            moves[i * 18 + m] = next[getter]();
        }
        for (let s = 0; s < 16; ++s) {
            conjugate(cube, s, next);
            symmetries[i * 16 + s] = next[getter]();
        }
    }
    return {moves, symmetries};
}

function initialize(depth = 8) {
    if (tables) return tables;
    if (![8,9,10,11,12].includes(depth)) throw new Error('unsupported PDB radius');
    min2phase.initFull();
    const twist = coordinateTables(N_TWIST, 'setTwst', 'getTwst', CubieCube.CornMult, CubieCube.CornConjugate);
    const flip = coordinateTables(N_FLIP, 'setFlip', 'getFlip', CubieCube.EdgeMult, CubieCube.EdgeConjugate);
    const slice = coordinateTables(N_SLICE, 'setSlice', 'getSlice', CubieCube.EdgeMult, CubieCube.EdgeConjugate);
    const cube = new CubieCube();
    const next = new CubieCube();

    // For a symmetry swapping F/B with R/L, whether an edge changes orientation
    // depends on its slice membership. Conjugation is affine on the flip bits.
    const flipOffset = new Uint16Array(N_SLICE * 16);
    for (let i = 0; i < N_SLICE; ++i) {
        cube.setSlice(i);
        for (let s = 0; s < 16; ++s) {
            CubieCube.EdgeConjugate(cube, s, next);
            flipOffset[i * 16 + s] = next.getFlip();
        }
    }

    const classOf = new Int32Array(N_SLICE * N_FLIP).fill(-1);
    const representative = new Uint32Array(N_CLASS);
    const stabilizers = new Uint16Array(N_CLASS);
    let count = 0;
    for (let i = 0; i < classOf.length; ++i) {
        if (classOf[i] >= 0) continue;
        const f = i % N_FLIP;
        const sl = i >>> 11;
        representative[count] = i;
        for (let s = 0; s < 16; ++s) {
            const image = (slice.symmetries[sl * 16 + s] << 11)
                + (flip.symmetries[f * 16 + s] ^ flipOffset[sl * 16 + s]);
            if (image === i) stabilizers[count] |= 1 << s;
            // Store the symmetry carrying the input back into the representative.
            classOf[image] = (count << 4) + SymMultInv[0][s];
        }
        ++count;
    }
    if (count !== N_CLASS) throw new Error('Flip/slice orbit count mismatch: ' + count);

    const classMove = new Uint32Array(N_CLASS * 18);
    for (let cl = 0; cl < count; ++cl) {
        const f = representative[cl] % N_FLIP;
        const sl = representative[cl] >>> 11;
        for (let m = 0; m < 18; ++m) {
            const nf = flip.moves[f * 18 + m];
            const ns = slice.moves[sl * 18 + m];
            classMove[cl * 18 + m] = classOf[(ns << 11) + nf];
        }
    }

    // A row is the flip/slice orbit. The column is twist in that orbit's
    // canonical frame. Some rows have a nontrivial stabilizer, so one BFS
    // discovery must label every equivalent twist, even on the last layer.
    const distance = new Uint8Array(Math.ceil(N_CLASS * N_TWIST / 2));
    const unknown = depth + 1;
    distance[0] = unknown;
    let frontier = new Uint32Array([0]);
    const layerSizes = [1];
    for (let d = 1; d <= Math.min(depth,9); ++d) {
        const value = unknown - d;
        const keep = d < Math.min(depth,9);
        // Beyond radius four, a non-root representative has at most 18 successors.
        const nextFrontier = keep ? new Uint32Array(Math.max(32, frontier.length * 18)) : null;
        let used = 0;
        for (let i = 0; i < frontier.length; ++i) {
            const key = frontier[i];
            const t = key % N_TWIST;
            const base = ((key / N_TWIST) | 0) * 18;
            for (let m = 0; m < 18; ++m) {
                const dest = classMove[base + m];
                const targetClass = dest >>> 4;
                const transformed = twist.symmetries[twist.moves[t * 18 + m] * 16 + (dest & 15)];
                const destBase = targetClass * N_TWIST;
                const index = destBase + transformed;
                const shift = (index & 1) << 2;
                if ((distance[index >>> 1] >>> shift) & 15) continue;
                distance[index >>> 1] |= value << shift;
                if (keep) nextFrontier[used] = index;
                ++used;
                let stabilizer = stabilizers[targetClass] & ~1;
                while (stabilizer) {
                    const bit = stabilizer & -stabilizer;
                    const sx = 31 - Math.clz32(bit);
                    const equiv = destBase + twist.symmetries[transformed * 16 + sx];
                    distance[equiv >>> 1] |= value << ((equiv & 1) << 2);
                    stabilizer ^= bit;
                }
            }
        }
        layerSizes.push(used);
        if (keep && used > 500000) {
            // Counting sort by orbit. Children of an entire row touch only
            // eighteen destination rows, even though the whole PDB exceeds cache.
            const offsets = new Uint32Array(N_CLASS);
            for (let i = 0; i < used; ++i) ++offsets[(nextFrontier[i] / N_TWIST) | 0];
            let end = 0;
            for (let i = 0; i < N_CLASS; ++i) {
                end += offsets[i];
                offsets[i] = end - offsets[i];
            }
            frontier = new Uint32Array(used);
            for (let i = 0; i < used; ++i) {
                const k = nextFrontier[i];
                frontier[offsets[(k / N_TWIST) | 0]++] = k;
            }
        } else if (keep) {
            frontier = nextFrontier.subarray(0, used);
        }
    }

    // Finish dense layers backwards. The first marked predecessor is enough;
    // row-major order keeps its neighbors in cache and needs no giant frontier.
    for (let d = 10; d <= depth; ++d) {
        let reached = 0;
        const value = unknown - d;
        for (let r = 0; r < N_CLASS; ++r) {
            const base = r * N_TWIST;
            const nextRows = classMove.subarray(r * 18, (r+1) * 18);
            for (let t = 0; t < N_TWIST; ++t) {
                const k = base + t, shift = (k & 1) * 4;
                if ((distance[k >>> 1] >>> shift) & 15) continue;
                for (let m = 0; m < 18; ++m) {
                    const code = nextRows[m];
                    const t1 = twist.symmetries[twist.moves[t * 18 + m] * 16 + (code & 15)];
                    const ix = (code >>> 4) * N_TWIST + t1;
                    if (((distance[ix >>> 1] >>> ((ix & 1)*4)) & 15) !== value + 1) continue;
                    distance[k >>> 1] |= value << shift;
                    ++reached;
                    break;
                }
            }
        }
        layerSizes.push(reached);
    }

    // A rotation of the physical cube color labels projects along another axis.
    const axisMove = new Uint8Array(3 * 18);
    for (let m = 0; m < 18; ++m) {
        next.init(moveCube[m].ca, moveCube[m].ea);
        for (let axis = 0; axis < 3; ++axis) {
            axisMove[axis * 18 + m] = moveCube.findIndex(c => c.isEqual(next));
            next.URFConjugate();
        }
    }
    function h(t, f, sl) {
        const entry = classOf[(sl << 11) + f];
        const idx = (entry >>> 4) * N_TWIST + twist.symmetries[t * 16 + (entry & 15)];
        return unknown - ((distance[idx >>> 1] >>> ((idx & 1) << 2)) & 15);
    }
    tables = {h, depth, layerSizes, twist, flip, slice, axisMove, classOf, distance};
    return tables;
}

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
        const mask = dualMask && idx <= 6 && left <= table.depth + 1
            ? dualMask(idx,path[0],code0,code1,code2,left) : 0x3ffff;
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
                const c0 = idx < 6 ? (code0 * 18 + m) % dual.width : 0;
                const c1 = idx < 6 ? (code1 * 18 + m1) % dual.width : 0;
                const c2 = idx < 6 ? (code2 * 18 + m2) % dual.width : 0;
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
