'use strict';

// At distance eight every shortest free end starts with a move decreasing
// the distance to seven. The complete indexed radius-seven ball supplies the
// rest. An optional second decreasing step extends the same search to nine.
function extendCoset(tables, bank, radius = 8, maxTails = Infinity, minDistance = 0) {
  if (radius !== 8 && radius !== 9) throw Error('Expected radius eight or nine');
  const tm = tables.twist.moves,
    fm = tables.flip.moves,
    sm = tables.slice.moves;
  const prefix = [],
    out = [];
  function lookup(t, f, s, limit, callback) {
    const depth = tables.h(t, f, s);
    if (depth < minDistance || depth > Math.min(radius, limit)) return false;
    if (depth <= 7) return bank.lookup(t, f, s, Math.min(7, limit), callback);
    let hits = 0,
      halt = false;
    function extend(t, f, s, left, previous) {
      if (left === 7) {
        bank.lookup(t, f, s, 7, (tail) => {
          const face = (tail[0] / 3) | 0;
          if (face === previous || face === previous - 3) return false;
          out.length = prefix.length + tail.length;
          for (let i = 0; i < prefix.length; i++) out[i] = prefix[i];
          for (let i = 0; i < tail.length; i++) out[prefix.length + i] = tail[i];
          halt = callback(out);
          return halt || ++hits >= maxTails;
        });
        return;
      }
      for (let face = 0; face < 6 && !halt && hits < maxTails; face++) {
        if (face === previous || face === previous - 3) continue;
        for (let m = 3 * face; m < 3 * face + 3 && !halt && hits < maxTails; m++) {
          const x = tm[t * 18 + m],
            y = fm[f * 18 + m],
            z = sm[s * 18 + m],
            h = tables.h(x, y, z);
          if (h > left) break;
          if (h !== left - 1) continue;
          prefix.push(m);
          extend(x, y, z, left - 1, face);
          prefix.pop();
        }
      }
    }
    extend(t, f, s, depth, -1);
    return halt;
  }
  return { lookup };
}
module.exports = { extendCoset };
