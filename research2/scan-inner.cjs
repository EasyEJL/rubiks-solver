'use strict';

const min2phase = require('../vendor/min2phase.cjs');
const { SymMultInv } = min2phase.internals;
const { rightAction } = require('../right-action.cjs');
const { makeSymmetricBank } = require('../coset-bank.cjs');

// Group the radius-seven ball by flip/slice. Right multiplication by a fixed
// cube maps each such row into exactly one other row and permutes its twists.
// Intersect the shorter of their two twist lists with a bitset for the other.
function makeScanner(tables, radius = 7, cornerGate = null, existingBank = null) {
  const { distance, classOf, twist } = tables;
  const ts = twist.symmetries,
    rows = 64430,
    twists = 2187,
    stride = 69;
  const ball = new Uint32Array(rows * stride),
    offsets = new Uint32Array(rows + 1);
  const cutoff = tables.depth + 1 - radius;
  for (let row = 0; row < rows; row++) {
    let count = 0;
    for (let t = 0; t < twists; t++) {
      const k = row * twists + t;
      if (((distance[k >>> 1] >>> ((k & 1) * 4)) & 15) < cutoff) continue;
      ball[row * stride + (t >>> 5)] |= 1 << (t & 31);
      ++count;
    }
    offsets[row + 1] = offsets[row] + count;
  }
  const members = new Uint16Array(offsets[rows]);
  const bucketMask = new Uint32Array(rows);
  const sizes = new Uint16Array(rows);
  for (let row = 0; row < rows; row++) sizes[row] = offsets[row + 1] - offsets[row];
  for (let row = 0; row < rows; row++) {
    let dest = offsets[row];
    for (let w = 0; w < stride; ++w) {
      let bits = ball[row * stride + w];
      bucketMask[row] |= bits;
      while (bits) {
        const bit = bits & -bits;
        members[dest++] = (w << 5) + 31 - Math.clz32(bit);
        bits ^= bit;
      }
    }
  }
  const active = new Uint32Array(classOf.length);
  let count = 0;
  for (let raw = 0; raw < classOf.length; raw++) {
    const row = classOf[raw] >>> 4;
    if (offsets[row] !== offsets[row + 1]) active[count++] = raw;
  }
  const bank = existingBank || makeSymmetricBank(tables, radius, cornerGate);
  const forward = new Uint16Array(256 * twists),
    backward = new Uint16Array(forward.length);
  const inverse = SymMultInv[0];
  function intersect(cube, callback, limit = count) {
    const action = rightAction(cube);
    const values = new Uint16Array(twists);
    for (let a = 0; a < 16; a++) {
      for (let t = 0; t < twists; t++) values[t] = action.twists[ts[t * 16 + inverse[a]]] * 16;
      for (let b = 0; b < 16; b++) {
        const base = (a * 16 + b) * twists;
        for (let t = 0; t < twists; t++) {
          const tb = ts[values[t] + b];
          forward[base + t] = tb;
          backward[base + tb] = t;
        }
      }
    }
    let intersections = 0;
    for (let i = 0; i < Math.min(count, limit); i++) {
      const raw = active[i],
        f = raw & 2047,
        s = raw >>> 11;
      const nf = action.flips[f],
        ns = action.slices[s];
      const pa = classOf[raw],
        pb = classOf[(ns << 11) + nf];
      const a = pa >>> 4,
        b = pb >>> 4;
      const af = offsets[a],
        az = offsets[a + 1],
        bf = offsets[b],
        bz = offsets[b + 1];
      if (bf === bz) continue;
      const map = ((pa & 15) * 16 + (pb & 15)) * twists;
      const first = az - af <= bz - bf;
      const from = first ? af : bf,
        to = first ? az : bz,
        bitBase = (first ? b : a) * stride;
      const mapping = first ? forward : backward;
      const targetRow = first ? b : a;
      const simple = bucketMask[targetRow];
      const single = sizes[targetRow] === 1 ? members[offsets[targetRow]] : -1;
      for (let k = from; k < to; k++) {
        const u = members[k],
          v = mapping[map + u];
        const bit = 1 << (v & 31);
        if (!(simple & bit)) continue;
        if (single >= 0 ? v !== single : !(ball[bitBase + (v >>> 5)] & bit)) continue;
        const ta = ts[(first ? u : v) * 16 + inverse[pa & 15]];
        ++intersections;
        const ka = a * twists + (first ? u : v),
          kb = b * twists + (first ? v : u);
        const da = tables.depth + 1 - ((distance[ka >>> 1] >>> ((ka & 1) * 4)) & 15);
        const db = tables.depth + 1 - ((distance[kb >>> 1] >>> ((kb & 1) * 4)) & 15);
        if (callback(ta, f, s, action.twists[ta], nf, ns, da, db)) return intersections;
      }
    }
    return intersections;
  }
  return { bank, intersect, rows: count, symmetricMembers: members.length };
}
module.exports = { makeScanner };
