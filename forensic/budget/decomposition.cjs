'use strict';

const fs = require('node:fs');
const opposite = { U: 'D', D: 'U', F: 'B', B: 'F', R: 'L', L: 'R' };
const inGroup = (word, axis) => word.endsWith('2') || word[0] === axis || word[0] === opposite[axis];
const inverse = word => word.endsWith('2') ? word : word.endsWith("'") ? word[0] : word + "'";

function enumerate(word, at, visit) {
  if (at >= word.length - 1) { visit(word); return; }
  enumerate(word, at + 1, visit);
  if (opposite[word[at][0]] === word[at + 1][0]) {
    const a = word.slice();
    [a[at], a[at + 1]] = [a[at + 1], a[at]];
    enumerate(a, at + 2, visit);
  }
}

function portions(words, allowOpposite) {
  const best = Array(5).fill(100);
  for (const source of words) {
    for (const direction of [source, source.slice().reverse().map(inverse)]) {
      enumerate(direction, 0, word => {
        for (const axis of ['U','F','R']) {
          for (let p = 0; p <= 4; p++) {
            const tail = word.slice(word.length - p);
            if (p && inGroup(tail[0], axis)) continue;
            if (!allowOpposite && tail.some((m, j) => j && m[0] === opposite[tail[j - 1][0]])) continue;
            let phase = word.length - p;
            while (phase && inGroup(word[phase - 1], axis)) phase--;
            const total = p + Math.max(phase, p ? 7 : 0);
            best[p] = Math.min(best[p], total);
          }
        }
      });
    }
  }
  return best.map(n => n === 100 ? null : n);
}

const cases = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
for (const c of cases) {
  console.log(c.index, portions(c.words, false), portions(c.words, true));
}
