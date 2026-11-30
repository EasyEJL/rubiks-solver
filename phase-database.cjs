'use strict';

// The projection is Kociemba's phase-one subgroup. All 16 symmetries preserving
// the U/D axis preserve its distance. Reuse min2phase's cubie conventions.
const min2phase = require('./vendor/min2phase.cjs');
const { CubieCube, moveCube, SymMultInv } = min2phase.internals;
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
  return { moves, symmetries };
}

function initialize(depth = 8) {
  if (tables) return tables;
  if (![8, 9, 10, 11, 12].includes(depth)) throw new Error('unsupported PDB radius');
  min2phase.initFull();
  const twist = coordinateTables(
    N_TWIST,
    'setTwst',
    'getTwst',
    CubieCube.CornMult,
    CubieCube.CornConjugate
  );
  const flip = coordinateTables(
    N_FLIP,
    'setFlip',
    'getFlip',
    CubieCube.EdgeMult,
    CubieCube.EdgeConjugate
  );
  const slice = coordinateTables(
    N_SLICE,
    'setSlice',
    'getSlice',
    CubieCube.EdgeMult,
    CubieCube.EdgeConjugate
  );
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
      const image =
        (slice.symmetries[sl * 16 + s] << 11) +
        (flip.symmetries[f * 16 + s] ^ flipOffset[sl * 16 + s]);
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
  const distance = new Uint8Array(Math.ceil((N_CLASS * N_TWIST) / 2));
  const unknown = depth + 1;
  distance[0] = unknown;
  let frontier = new Uint32Array([0]);
  const layerSizes = [1];
  for (let d = 1; d <= Math.min(depth, 9); ++d) {
    const value = unknown - d;
    const keep = d < Math.min(depth, 9);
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
      const nextRows = classMove.subarray(r * 18, (r + 1) * 18);
      for (let t = 0; t < N_TWIST; ++t) {
        const k = base + t,
          shift = (k & 1) * 4;
        if ((distance[k >>> 1] >>> shift) & 15) continue;
        for (let m = 0; m < 18; ++m) {
          const code = nextRows[m];
          const t1 = twist.symmetries[twist.moves[t * 18 + m] * 16 + (code & 15)];
          const ix = (code >>> 4) * N_TWIST + t1;
          if (((distance[ix >>> 1] >>> ((ix & 1) * 4)) & 15) !== value + 1) continue;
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
      axisMove[axis * 18 + m] = moveCube.findIndex((c) => c.isEqual(next));
      next.URFConjugate();
    }
  }
  function h(t, f, sl) {
    const entry = classOf[(sl << 11) + f];
    const idx = (entry >>> 4) * N_TWIST + twist.symmetries[t * 16 + (entry & 15)];
    return unknown - ((distance[idx >>> 1] >>> ((idx & 1) << 2)) & 15);
  }
  tables = { h, depth, layerSizes, twist, flip, slice, axisMove, classOf, distance };
  return tables;
}

module.exports = { initialize };
