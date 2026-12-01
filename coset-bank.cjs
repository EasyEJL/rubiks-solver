'use strict';

const {
  internals: { CubieCube, SymMove, SymMult, SymMultInv }
} = require('./vendor/min2phase.cjs');

// Index the phase-one cosets of words starting with R. The 16 symmetries
// preserving the U/D axis carry R to every possible non-subgroup boundary
// move. Rotate each hit back to the query's frame before inverting the word.
function makeSymmetricBank(tables, radius = 7, cornerGate = null) {
  if (radius < 5 || radius > 7) throw Error('Supported bank radii are 5 through 7');
  const { classOf, twist, flip, slice } = tables;
  const tm = twist.moves,
    fm = flip.moves,
    sm = slice.moves;
  const ts = twist.symmetries,
    fs = flip.symmetries,
    ss = slice.symmetries;
  const offsets = new Uint16Array(495 * 16),
    cube = new CubieCube(),
    moved = new CubieCube();
  for (let s = 0; s < 495; ++s) {
    cube.setSlice(s);
    for (let g = 0; g < 16; ++g) {
      CubieCube.EdgeConjugate(cube, g, moved);
      offsets[s * 16 + g] = moved.getFlip();
    }
  }
  // Some flip/slice representatives have stabilizers. Canonicalize twist
  // over that stabilizer too so all 16 orientations hash to the same bucket.
  const byRow = new Uint8Array(64430).fill(255),
    groups = [],
    memo = new Map();
  for (let raw = 0; raw < classOf.length; raw++) {
    const pack = classOf[raw],
      row = pack >>> 4;
    if (byRow[row] !== 255) continue;
    const g = pack & 15,
      sl = raw >>> 11,
      fl = raw & 2047;
    const sr = ss[sl * 16 + g],
      fr = fs[fl * 16 + g] ^ offsets[sl * 16 + g];
    let stabilizer = 0;
    for (let a = 0; a < 16; ++a) {
      if (ss[sr * 16 + a] === sr && (fs[fr * 16 + a] ^ offsets[sr * 16 + a]) === fr)
        stabilizer |= 1 << a;
    }
    if (!memo.has(stabilizer)) {
      memo.set(stabilizer, groups.length);
      const best = new Uint16Array(2187),
        same = new Uint16Array(2187);
      for (let t = 0; t < 2187; ++t) {
        let value = t,
          which = 0;
        for (let a = 0; a < 16; ++a)
          if ((stabilizer >> a) & 1) {
            const u = ts[t * 16 + a];
            if (u < value) {
              value = u;
              which = a;
            }
            if (u === t) same[t] |= 1 << a;
          }
        best[t] = (value << 4) | which;
      }
      groups.push({ best, same });
    }
    byRow[row] = memo.get(stabilizer);
  }
  const composition = Uint8Array.from(SymMult.flat());
  function canonical(t, f, s) {
    const packed = classOf[(s << 11) + f],
      row = packed >>> 4,
      g = packed & 15;
    const oriented = ts[t * 16 + g],
      sorted = groups[byRow[row]].best[oriented];
    return ((row * 2187 + (sorted >>> 4)) * 16 + composition[g * 16 + (sorted & 15)]) >>> 0;
  }
  const bits = radius === 7 ? 21 : radius === 6 ? 18 : 15;
  const keys = new Uint32Array(1 << bits);
  let heads = new Uint32Array(keys.length);
  const counts = [0, 1, 16, 214, 2860, 38176, 509596, 6802324];
  let next = new Uint32Array(counts[radius] + 1),
    words = new Uint32Array(next.length);
  let corner = cornerGate ? new Uint16Array(next.length) : null;
  const reflection = SymMove.findIndex((m, g) => g !== 0 && m[3] === 3);
  const reflected = SymMove[reflection];
  let size = 0;
  let lengths = new Uint8Array(next.length);
  function slot(key) {
    let at = Math.imul(key ^ (key >>> 16), 0x9e3779b1) >>> (32 - bits);
    while (keys[at] && keys[at] !== key) at = (at + 1) & (keys.length - 1);
    return at;
  }
  function store(t, f, s, depth, last, word, cp, order, mirrorReduced) {
    if (depth === goalDepth) {
      // If both orientations of this word have reduced notation, its smaller
      // reflection already indexes exactly the same full set of cube states.
      if (mirrorReduced && order > 0) return;
      const coord = canonical(t, f, s),
        key = (coord >>> 4) + 1,
        at = slot(key);
      keys[at] = key;
      words[++size] = word * 16 + (coord & 15);
      if (corner) corner[size] = cp;
      lengths[size] = depth;
      next[size] = heads[at];
      heads[at] = size;
      return;
    }
    for (let m = 0; m < 18; ++m) {
      const face = (m / 3) | 0;
      if (face === last || face === last - 3) continue;
      const rm = reflected[m],
        previous = (reflected[last * 3] / 3) | 0;
      store(
        tm[t * 18 + m],
        fm[f * 18 + m],
        sm[s * 18 + m],
        depth + 1,
        face,
        word * 19 + m + 1,
        corner ? cornerGate.move[cp * 18 + m] : 0,
        order || m - rm,
        mirrorReduced && ((rm / 3) | 0) !== previous - 3
      );
    }
  }
  // Longest first at insertion makes bucket traversal shortest first.
  let goalDepth = radius;
  for (; goalDepth >= 1; --goalDepth)
    store(tm[3], fm[3], sm[3], 1, 1, 1, corner ? cornerGate.move[3] : 0, 0, true);
  // Pack each bucket contiguously. The scoring pass repeatedly scans the
  // same lists, and only needs the actual turn word when a corner test passes.
  const starts = new Uint32Array(heads.length + 1),
    codes = new Uint32Array(size + 1);
  const metadata = new Uint32Array(size + 1);
  let dest = 1;
  for (let bucket = 0; bucket < heads.length; bucket++) {
    starts[bucket] = dest;
    for (let i = heads[bucket]; i; i = next[i]) {
      const g = words[i] & 15;
      const cp = cornerGate ? cornerGate.conjugate[corner[i] * 16 + g] : 0;
      metadata[dest] = (cp << 8) | (g << 4) | lengths[i];
      codes[dest++] = words[i] >>> 4;
    }
  }
  starts[heads.length] = dest;
  heads = next = words = corner = lengths = null;
  const invMove = Array.from({ length: 18 }, (_, m) => 3 * ((m / 3) | 0) + 2 - (m % 3));
  const movesBySym = Array.from({ length: 16 }, (_, a) =>
    invMove.map((m) => SymMove[SymMultInv[0][a]][m])
  );
  function decode(id, transform, word = []) {
    word.length = 0;
    if (!id) return word;
    const moveMap = movesBySym[transform];
    let w = codes[id];
    while (w > 1) {
      word.push(moveMap[(w % 19) - 1]);
      w = (w / 19) | 0;
    }
    word.push(moveMap[3]);
    return word;
  }
  function visit(t, f, s, maxLength, callback) {
    if (!(t | f | s) && callback(0, 0, 0, 0)) return true;
    if (maxLength < 1) return false;
    const canon = canonical(t, f, s),
      key = canon >>> 4,
      at = slot(key + 1);
    const row = (key / 2187) | 0,
      canonTwist = key % 2187,
      queryInv = SymMultInv[0][canon & 15];
    const stab = groups[byRow[row]].same[canonTwist];
    const end = starts[at + 1],
      limit = Math.min(radius, maxLength);
    for (let id = starts[at]; id < end; ++id) {
      const packed = metadata[id],
        len = packed & 15;
      if (len > limit) break;
      const a = (packed >>> 4) & 15;
      for (let active = stab; active; active &= active - 1) {
        const g = 31 - Math.clz32(active & -active);
        const frame = composition[g * 16 + queryInv];
        const transform = composition[a * 16 + frame];
        const cp = cornerGate ? cornerGate.conjugate[(packed >>> 8) * 16 + frame] : 0;
        if (callback(id, transform, cp, len)) return true;
      }
    }
    return false;
  }
  function lookup(t, f, s, maxLength, callback) {
    return visit(t, f, s, maxLength, (id, g) => callback(decode(id, g)));
  }
  function firstMove(id, transform) {
    const code = codes[id];
    return movesBySym[transform][code > 1 ? code % 19 - 1 : 3];
  }
  return { lookup, visit, decode, firstMove, size, radius };
}

module.exports = { makeSymmetricBank };
