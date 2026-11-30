'use strict';

// Enumerate reduced sequences backwards from the phase-two subgroup. A raw
// phase-one coordinate identifies every tail that brings that coset to zero.
function makeTails(tables, length) {
  if (length !== 5 && length !== 6) throw new Error('Unsupported tail length');
  const slots = 1 << (length === 5 ? 18 : 21);
  const capacity = length === 5 ? 350000 : 5000000;
  const keys = new Uint32Array(slots);
  const heads = new Uint32Array(slots);
  const next = new Uint32Array(capacity);
  const words = new Uint32Array(capacity);
  const place = Array.from({length: length + 1}, (_, i) => 18 ** i);
  const tm = tables.twist.moves, fm = tables.flip.moves, sm = tables.slice.moves;
  let size = 0;

  function slot(t, f, s) {
    const key = ((t * 2048 + f) * 495 + s + 1) >>> 0;
    let at = Math.imul(key ^ (key >>> 16), 0x9e3779b1) >>> (length === 5 ? 14 : 11);
    while (keys[at] !== 0 && keys[at] !== key) at = (at + 1) & (slots - 1);
    return at;
  }

  function expand(t, f, s, depth, lastFace, word) {
    if (depth === length) {
      const at = slot(t, f, s);
      keys[at] = ((t * 2048 + f) * 495 + s + 1) >>> 0;
      if (++size >= capacity) throw new Error('Tail capacity exceeded');
      words[size] = word;
      // A bucket typically has only a few words. Keep them in the same order
      // as prefix DFS, including its same-face pruning on phase-two failure.
      let link = heads[at], previous = 0;
      while (link && words[link] < word) {
        previous = link;
        link = next[link];
      }
      next[size] = link;
      if (previous) next[previous] = size;
      else heads[at] = size;
      return;
    }
    // The forward DFS hands a solved projection to phase two when fewer than
    // five turns remain. Earlier hits are therefore absent from its fixed tails.
    if (depth > 0 && depth < 5 && (t | f | s) === 0) return;
    for (let face = 0; face < 6; ++face) {
      if (face === lastFace || (lastFace >= 0 && face === lastFace + 3)) continue;
      for (let power = 0; power < 3; ++power) {
        const m = face * 3 + power;
        const inverse = face * 3 + 2 - power;
        expand(tm[t * 18 + m], fm[f * 18 + m], sm[s * 18 + m],
          depth + 1, face, word + inverse * place[depth]);
      }
    }
  }
  expand(0, 0, 0, 0, -1, 0);

  return function visitTails(search, t, f, s, offset, lastFace) {
    // Retain the saved cursor across calls to next(), exactly as prefix DFS does.
    let resumeWord = 0;
    if (search.isRec) {
      for (let i = 0; i < length; ++i) resumeWord = resumeWord * 18 + search.move[offset + i];
    }
    let skipBefore = 0;
    for (let i = heads[slot(t, f, s)]; i !== 0; i = next[i]) {
      let word = words[i];
      if (word < skipBefore || (search.isRec && word !== resumeWord)) continue;
      const face = (word / (3 * place[length - 1])) | 0;
      if (face === lastFace || face === lastFace - 3) continue;
      for (let j = length - 1; j >= 0; --j) {
        search.move[offset + j] = word % 18;
        word = (word / 18) | 0;
      }
      search.valid1 = Math.min(search.valid1, offset);
      const result = search.initPhase2Pre();
      if (result === 0) return 0;
      if (result === 2) skipBefore = words[i] - words[i] % 3 + 3;
    }
    return 1;
  };
}

module.exports = {makeTails};
